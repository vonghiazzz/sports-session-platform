#!/usr/bin/env python3
"""Disposable PostgreSQL 18 POC. No external DB connection options or provider calls."""
import hashlib
import json
from pathlib import Path
import queue
import re
import subprocess
import threading
import time
import uuid

HERE = Path(__file__).resolve().parent
BASE = "d52adf6eafb76027a32e5c1238024e48305f452f"
DB = "cr16b_poc"
IMAGE = "postgres:18"
ADMIN, APP, JOB, COORD, MIG = ("postgres", "sports_app_runtime", "sports_job_runtime",
                              "sports_release_coordinator", "sports_migrator")
NAME = "cr16b-poc-" + uuid.uuid4().hex[:12]
DB_ID = None
sessions = []
passed = 0
# Harness-only budgets, NOT the proposed production coordinator timeout policy.
LOCK_TIMEOUT_S = 60
STATEMENT_TIMEOUT_S = 90
OBSERVATION_TIMEOUT_S = 15
CLIENT_TIMEOUT_S = 110

def run(args, *, data=None, timeout=60, cwd=None):
    p = subprocess.run(args, input=data, text=True, capture_output=True,
                       timeout=timeout, cwd=cwd)
    if p.returncode:
        raise RuntimeError(f"{args[0]} {args[1]} exit={p.returncode}: {p.stderr[-4000:]} {p.stdout[-2000:]}")
    return p.stdout.strip()

def require(condition, message):
    if not condition:
        raise AssertionError(message)

def passed_case(label):
    global passed
    passed += 1
    print(f"PASS {label}", flush=True)

def psql_args(role, name):
    return ["docker", "exec", "-i", "-e", f"PGAPPNAME={name}", DB_ID,
            "psql", "-X", "-qAt", "-h", "/var/run/postgresql", "-U", role, "-d", DB]

def sql(text, role=ADMIN, timeout=30):
    return run(psql_args(role, "cr16b_admin_query") + ["-v", "ON_ERROR_STOP=1"],
               data=text + "\n", timeout=timeout)


def primary_errors(lines):
    # VERBOSITY=verbose includes the SQLSTATE. Match primary ERROR only,
    # not CONTEXT, echoed SQL, or a token mentioned in a traceback.
    return [m.group(1) for line in lines
            if (m := re.match(r"^ERROR:\s+(?:[0-9A-Z]{5}:\s+)?(.*)$", line))]


def validate_result(name, actual, lines, code, token=None):
    errors = primary_errors(lines)
    require(actual == code, f"{name}: expected SQLSTATE {code}, got {actual}: {lines}")
    if code == "00000":
        require(not any(re.search(r"\b(?:ERROR|FATAL|PANIC):", row) for row in lines),
                f"{name}: intermediate SQL failure: {lines}")
    else:
        require(len(errors) == 1, f"{name}: expected exactly one primary ERROR: {lines}")
    if token:
        require(errors == [token], f"{name}: expected primary ERROR {token}, got {errors}: {lines}")


class Conn:
    def __init__(self, role, name):
        self.name = name
        self.p = subprocess.Popen(psql_args(role, name) + ["-v", "ON_ERROR_STOP=0", "-v", "VERBOSITY=verbose", "-v", "SHOW_CONTEXT=always"],
                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                  stderr=subprocess.STDOUT, text=True, bufsize=1)
        self.lines = queue.Queue()
        self.busy = False
        def read():
            for line in self.p.stdout:
                self.lines.put(line.rstrip("\n"))
            self.lines.put(None)
        threading.Thread(target=read, daemon=True).start()
        sessions.append(self)
        self.ok(f"SET lock_timeout='{LOCK_TIMEOUT_S}s'; SET statement_timeout='{STATEMENT_TIMEOUT_S}s';")
        self.pid = int(self.ok("SELECT pg_backend_pid();"))
        print(f"CONNECTION {name} pid={self.pid} role={role} "
              f"lock_timeout={self.ok('SHOW lock_timeout;')} "
              f"statement_timeout={self.ok('SHOW statement_timeout;')}", flush=True)
    def send(self, text):
        require(not self.busy, f"{self.name} already busy")
        self.busy = True
        self.sent_at = time.monotonic()
        self.command = text
        print(f"SQL_SEND {self.name} t={self.sent_at:.3f} {text!r}", flush=True)
        self.p.stdin.write(text.rstrip() + "\n\\echo __CR16B_RESULT__ :SQLSTATE\n")
        self.p.stdin.flush()
    def receive(self, code="00000", token=None):
        require(self.busy, f"{self.name} not busy")
        deadline = self.sent_at + CLIENT_TIMEOUT_S
        lines = []
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError(f"{self.name}: {lines}")
            try:
                line = self.lines.get(timeout=remaining)
            except queue.Empty as exc:
                raise TimeoutError(f"{self.name}: {self.command!r}: {lines}") from exc
            if line is None:
                raise RuntimeError(f"{self.name} exited: {lines}")
            if line.startswith("__CR16B_RESULT__ "):
                self.busy = False
                actual = line.split()[-1]
                elapsed = time.monotonic() - self.sent_at
                print(f"SQL_RESULT {self.name} elapsed={elapsed:.3f}s SQLSTATE={actual} "
                      f"expected={code} primary_errors={primary_errors(lines)!r}", flush=True)
                if actual != "00000" or primary_errors(lines):
                    print(f"RAW_PSQL {self.name} BEGIN\n" + "\n".join(lines)
                          + f"\nRAW_PSQL {self.name} END", flush=True)
                validate_result(self.name, actual, lines, code, token)
                return "\n".join(lines).strip()
            lines.append(line)
    def ok(self, text):
        self.send(text)
        return self.receive()
    def reject(self, text, code, token=None):
        self.send(text)
        return self.receive(code, token)
    def close(self):
        if self.p.poll() is None:
            self.p.terminate()
            try:
                self.p.wait(timeout=3)
            except subprocess.TimeoutExpired:
                self.p.kill()
                self.p.wait(timeout=3)

def lock_snapshot(timeout=5):
    # Single observer statement: all worker PIDs, blocking edges and lock rows.
    # No sequential per-worker polling and no sleeps as evidence.
    raw = sql("""SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.pid),'[]'::jsonb)
        FROM (
          SELECT a.pid, a.application_name, a.usename, a.state,
                 a.wait_event_type, a.wait_event, a.query,
                 pg_blocking_pids(a.pid) AS blockers,
                 COALESCE((SELECT jsonb_agg(jsonb_build_object(
                     'type', l.locktype, 'classid', l.classid::bigint, 'objid', l.objid::bigint,
                     'objsubid', l.objsubid, 'mode', l.mode, 'granted', l.granted,
                     'relation', l.relation::regclass::text,
                     'transactionid', l.transactionid::text))
                     FROM pg_locks l WHERE l.pid=a.pid), '[]'::jsonb) AS locks
          FROM pg_stat_activity a
          WHERE a.datname=current_database()
            AND a.application_name IN ('cr16b_app','cr16b_job','cr16b_coord','cr16b_migr')
        ) s;""", timeout=timeout)
    return {row["pid"]: row for row in json.loads(raw)}


def matches_lock(snapshot, conn, key, mode, granted, blocker=None):
    row = snapshot.get(conn.pid, {})
    found = any(lock["type"] == "advisory" and lock["classid"] == 16416
                and lock["objid"] == key and lock["objsubid"] == 2
                and lock["mode"] == mode and lock["granted"] == granted
                for lock in row.get("locks", []))
    if blocker is not None:
        found = found and blocker.pid in row.get("blockers", []) and row.get("state") == "active"
    return found


def wait_locks(*expectations):
    deadline = time.monotonic() + OBSERVATION_TIMEOUT_S
    snapshot = {}
    while time.monotonic() < deadline:
        snapshot = lock_snapshot(timeout=min(5, max(0.1, deadline - time.monotonic())))
        if all(matches_lock(snapshot, *expectation) for expectation in expectations):
            for conn, key, mode, granted, *blocker in expectations:
                print(f"LOCK {conn.name} pid={conn.pid} key={key} mode={mode} "
                      f"granted={granted} blockers={snapshot[conn.pid]['blockers']}", flush=True)
            print("LOCK_SNAPSHOT " + json.dumps(snapshot, sort_keys=True), flush=True)
            return
        time.sleep(0.04)
    raise AssertionError(f"missing simultaneous lock evidence: "
                         f"{[(x[0].name, *x[1:4]) for x in expectations]} "
                         f"snapshot={snapshot}")


def wait_lock(conn, key, mode, granted):
    wait_locks((conn, key, mode, granted))


def server_logs():
    # Docker logs preserves container stdout/stderr streams; capture BOTH.
    result = subprocess.run(["docker", "logs", "--tail", "200", DB_ID],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=True, timeout=10, check=True)
    return result.stdout.strip()


def failure_diagnostics():
    if not DB_ID:
        return
    for label, action in (
        ("FAILURE_LOCK_SNAPSHOT", lambda: json.dumps(lock_snapshot(), sort_keys=True)),
        ("SERVER_LOG", server_logs),
    ):
        try:
            print(f"{label} BEGIN\n{action()}\n{label} END", flush=True)
        except Exception as exc:
            print(f"{label} unavailable: {exc}", flush=True)


def ident(n):
    return "'00000000-0000-0000-0000-" + f"{n:012d}" + "'"

A, B, C, D, CA, CB, PARTICIPANT = map(ident, (11, 12, 13, 14, 21, 22, 41))
REL = "'11111111-1111-1111-1111-111111111111'"
SHA = "a" * 40
DIGEST = "sha256:" + "b" * 64
QUIESCE = f"SELECT sports_ops.quiesce({REL},0,'{SHA}','{DIGEST}','fixture');"
DRAIN = f"SELECT sports_ops.drain({REL},1);"
OBS = "SELECT observation_status,active_session_count,anomaly_count FROM sports_ops.observe();"

def start_update(sid):
    return f"UPDATE public.sessions SET status='IN_PROGRESS',started_at=clock_timestamp() WHERE id={sid};"

def start_insert(sid):
    return f"""INSERT INTO public.sessions(id,venue_id,title,sport_code,match_format,planned_start_at,
       planned_end_at,status,started_at,version,created_at,updated_at)
       SELECT {sid},venue_id,'insert fixture',sport_code,match_format,now(),now()+interval '1 hour',
       'IN_PROGRESS',now(),0,now(),now() FROM public.sessions WHERE id={B};"""

def finish(sid):
    return f"UPDATE public.sessions SET status='COMPLETED',completed_at=clock_timestamp() WHERE id={sid};"

def reset():
    # Superuser fixture reset only, never a coordinator/reopen API.
    sql("""UPDATE sports_ops.release_gate_state SET mode='OPEN',state_version=0,
        release_id=NULL,release_class=NULL,source_commit_sha=NULL,artifact_digest=NULL,
        reason=NULL,active_session_count=NULL,active_state_anomaly_count=NULL,
        active_state_observed_at=NULL WHERE singleton_key=1;""")

def gate_mode():
    return sql("SELECT mode FROM sports_ops.release_gate_state WHERE singleton_key=1;")

def finance_values():
    return sql(f"""SELECT amount_owed,amount_paid FROM public.session_finance_participant_payments
        WHERE session_id={B} AND session_participant_id={PARTICIPANT};""")

def audit_count():
    return int(sql(f"SELECT count(*) FROM public.session_audit_events WHERE session_id={B};"))

def finance_save():
    # Source-derived SQL replacement semantics, not the Java service or HTTP API.
    return f"""INSERT INTO public.session_finances(session_id,male_count,male_fee_per_person)
        VALUES({B},1,50000) ON CONFLICT(session_id) DO UPDATE
        SET male_count=EXCLUDED.male_count,male_fee_per_person=EXCLUDED.male_fee_per_person,updated_at=now();
        DELETE FROM public.session_finance_shuttle_items WHERE session_id={B};
        INSERT INTO public.session_finance_shuttle_items(id,session_id,name,quantity,unit_price,sort_order)
        VALUES(gen_random_uuid(),{B},'fixture tube',1,10000,0);
        DELETE FROM public.session_finance_participant_payments WHERE session_id={B};
        INSERT INTO public.session_finance_participant_payments(session_id,session_participant_id,amount_owed,amount_paid)
        VALUES({B},{PARTICIPANT},50000,50000);"""

def test():
    app = Conn(APP, "cr16b_app")
    job = Conn(JOB, "cr16b_job")
    coord = Conn(COORD, "cr16b_coord")
    migr = Conn(MIG, "cr16b_migr")
    require(coord.ok(OBS) == "KNOWN|0|0", "fixture not zero")
    app.ok(start_insert(C))
    require(coord.ok(OBS) == "KNOWN|1|0", "insert active not counted")
    app.ok(finish(C))
    passed_case("P01 INSERT OPEN and distinct active observation (AT-001/002/049)")

    # Start wins admission: gate really waits for A shared; fresh count sees committed row.
    app.ok("BEGIN; SELECT sports_ops.enter_write();")
    app.ok(start_update(A))
    wait_lock(app, 1, "ShareLock", True)
    wait_lock(app, 2, "ShareLock", True)
    coord.ok("BEGIN;")
    coord.send(QUIESCE)
    wait_lock(coord, 2, "ExclusiveLock", False)
    app.ok("COMMIT;")
    require(coord.receive() == "1", "quiesce version")
    coord.ok("COMMIT;")
    require(coord.ok(OBS) == "KNOWN|1|0", "stale count after start commit")
    coord.reject(DRAIN, "P0001", "DRAIN_NO_GO")
    require(gate_mode() == "QUIESCE_REQUESTED", "failed drain changed mode")
    app.ok(finish(A))
    require(coord.ok(OBS) == "KNOWN|0|0", "finished session not cleared")
    require(coord.ok(DRAIN) == "2", "drain version")
    reset()
    passed_case("P02 start wins; post-wait count; active NO-GO then finish/drain (AT-004/005/031/052)")

    # Quiesce wins: verify both workers wait on A behind the same coordinator
    # in ONE observation, with their W locks already granted, then commit.
    trigger_defs = sql("""SELECT tgname::text || '|' || tgenabled::text || '|' || pg_get_triggerdef(oid)
        FROM pg_trigger WHERE tgrelid='public.sessions'::regclass
        AND NOT tgisinternal ORDER BY tgname;""")
    print("SESSION_TRIGGER_ORDER\n" + trigger_defs, flush=True)
    triggers = trigger_defs.splitlines()
    expected_triggers = (
        ("trg_00_release_write_statement", "FOR EACH STATEMENT", "guard_business_write"),
        ("trg_01_release_write_barrier", "FOR EACH ROW", "guard_business_write"),
        ("trg_02_release_session_admission", "FOR EACH ROW", "guard_session_start"),
    )
    for name, level, function in expected_triggers:
        rows = [row for row in triggers if row.startswith(name + "|O|")]
        require(len(rows) == 1 and level in rows[0] and function in rows[0]
                and "BEFORE" in rows[0], f"unexpected Session trigger {name}: {triggers}")
    coord.ok("BEGIN;")
    require(coord.ok(QUIESCE) == "1", "quiesce version")

    # Negative control inside P03: ordinary lock timeout also returns 55P03,
    # but must never satisfy the exact gate-message assertion.
    job.ok("SET lock_timeout='250ms';")
    job.reject(start_update(B), "55P03", "canceling statement due to lock timeout")
    require(sql(f"SELECT status FROM public.sessions WHERE id={B};") == "PLANNED",
            "negative control changed Session")
    job.ok(f"SET lock_timeout='{LOCK_TIMEOUT_S}s';")
    print("P03 NEGATIVE_CONTROL ordinary lock timeout distinguished from gate rejection", flush=True)

    app.send(start_insert(D))
    job.send(start_update(B))
    wait_locks((coord, 2, "ExclusiveLock", True),
               (app, 1, "ShareLock", True),
               (job, 1, "ShareLock", True),
               (app, 2, "ShareLock", False, coord),
               (job, 2, "ShareLock", False, coord))
    print("P03 BOTH_WAITING same observation; releasing coordinator A", flush=True)
    coord.ok("COMMIT;")
    app.receive("55P03", "SPORTS_SESSION_START_BLOCKED_BY_RELEASE_GATE")
    job.receive("55P03", "SPORTS_SESSION_START_BLOCKED_BY_RELEASE_GATE")
    require(coord.ok(OBS) == "KNOWN|0|0", "start escaped fence")
    require(sql(f"SELECT count(*) FROM public.sessions WHERE id={D};") == "0", "insert committed")
    require(sql(f"SELECT status FROM public.sessions WHERE id={B};") == "PLANNED", "update committed")
    passed_case("P03 quiesce wins both INSERT and UPDATE/job; fresh MVCC after wait (AT-032/050/051/053/058)")

    # Finance in flight under quiesce, including audit writes; late writer waits behind W.
    before = audit_count()
    app.ok(f"BEGIN; SELECT sports_ops.enter_write(); SELECT id FROM public.sessions WHERE id={B} FOR UPDATE;")
    app.ok(finance_save())
    wait_lock(app, 1, "ShareLock", True)
    require(finance_values() == "50000|0", "uncommitted payment visible")
    require(audit_count() == before, "uncommitted audit visible")
    coord.ok("BEGIN;")
    coord.send(DRAIN)
    wait_lock(coord, 1, "ExclusiveLock", False)
    # No A exclusive lock is held while W is pending.
    require(sql("""SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a ON a.pid=l.pid
        WHERE a.application_name='cr16b_coord' AND l.locktype='advisory'
        AND l.classid=16416::oid AND l.objid=2::oid;""") == "0", "coordinator held A during drain")
    job.send(f"UPDATE public.session_finances SET male_count=99 WHERE session_id={B};")
    wait_lock(job, 1, "ShareLock", False)
    app.ok("COMMIT;")
    require(coord.receive() == "2", "drain did not advance")
    wait_lock(coord, 1, "ExclusiveLock", True)
    coord.ok("COMMIT;")
    job.receive("55P03", "SPORTS_RELEASE_GATE_CLOSED")
    require(finance_values() == "50000|50000", "lost finance payment")
    require(audit_count() > before, "indirect V15/V16 audit missing")
    require(sql(f"SELECT male_count FROM public.session_finances WHERE session_id={B};") == "1", "late write escaped")
    passed_case("P04 Finance drain, lock order, indirect audit, late writer MVCC rejection (AT-012/034/061/062/089)")

    # A rejected write is atomic even when initiated directly by a runtime role.
    before = audit_count()
    app.ok("BEGIN;")
    app.reject(finance_save().split(";")[0] + ";", "55P03", "SPORTS_RELEASE_GATE_CLOSED")
    app.ok("ROLLBACK;")
    app.reject(f"UPDATE public.session_finances SET closed_at=now() WHERE session_id={B};",
               "55P03", "SPORTS_RELEASE_GATE_CLOSED")
    require(finance_values() == "50000|50000" and audit_count() == before, "blocked finance changed data")
    reset()
    app.ok(f"BEGIN; SELECT sports_ops.enter_write(); SELECT id FROM public.sessions WHERE id={B} FOR UPDATE;")
    app.ok(finance_save())
    app.ok("COMMIT;")
    require(finance_values() == "50000|50000", "absolute retry doubled payment")
    require(sql(f"SELECT count(*) FROM public.session_finance_participant_payments WHERE session_id={B};") == "1",
            "duplicate payment")
    require(audit_count() > before, "retry audit expectation absent")
    app.ok(f"UPDATE public.session_finances SET closed_at=COALESCE(closed_at,clock_timestamp()),updated_at=clock_timestamp() WHERE session_id={B};")
    close_time = sql(f"SELECT closed_at FROM public.session_finances WHERE session_id={B};")
    app.ok(f"UPDATE public.session_finances SET closed_at=COALESCE(closed_at,clock_timestamp()),updated_at=clock_timestamp() WHERE session_id={B};")
    require(sql(f"SELECT closed_at FROM public.session_finances WHERE session_id={B};") == close_time, "close time changed")
    passed_case("P05 SQL Finance absolute retry/close state idempotency; audit duplication allowed (AT-084/085/086/087 partial)")

    # Inject an inconsistency in a permitted fixture transaction while drain waits.
    require(coord.ok(QUIESCE) == "1", "quiesce")
    app.ok("BEGIN; SELECT sports_ops.enter_write();")
    app.ok(f"UPDATE public.session_courts SET status='PLAYING' WHERE id={CB};")
    require(coord.ok(OBS) == "KNOWN|0|0", "uncommitted anomaly visible")
    coord.send(DRAIN)
    wait_lock(coord, 1, "ExclusiveLock", False)
    app.ok("COMMIT;")
    coord.receive("P0001", "DRAIN_NO_GO")
    require(gate_mode() == "QUIESCE_REQUESTED", "anomalous drain advanced")
    require(coord.ok(OBS).startswith("UNKNOWN||"), "terminal/PLANNED parent anomaly not unknown")
    app.ok(f"UPDATE public.session_courts SET status='AVAILABLE' WHERE id={CB};")
    require(coord.ok(OBS) == "KNOWN|0|0", "repair not observed")
    passed_case("P06 final recheck after W wait sees newly committed anomaly, never stale zero (AT-015/070/075)")

    # FK cascade from Participant -> private subscription and FinancePayment plus V16 audit.
    before = audit_count()
    app.ok("BEGIN; SELECT sports_ops.enter_write();")
    app.ok(f"DELETE FROM public.session_participants WHERE id={PARTICIPANT};")
    coord.send(DRAIN)
    wait_lock(coord, 1, "ExclusiveLock", False)
    app.ok("COMMIT;")
    require(coord.receive() == "2", "cascade drain failed")
    require(sql("SELECT count(*) FROM sports_private.player_push_subscriptions;") == "0", "push cascade absent")
    require(sql("SELECT count(*) FROM public.session_finance_participant_payments;") == "0", "payment cascade absent")
    require(audit_count() > before, "cascade audit absent")
    reset()
    passed_case("P07 FK cascades across public/private and V16 audit drain (AT-063/064)")

    # An individually valid FK can still point to another Session.
    match = ident(61)
    app.ok(f"""INSERT INTO public.matches(id,session_id,session_court_id,status,source,result_version,created_at,updated_at,version)
        VALUES({match},{B},{CA},'CREATED','MANUAL',0,now(),now(),0);""")
    require(coord.ok(OBS).startswith("UNKNOWN||"), "cross-session mismatch not unknown")
    app.ok(f"DELETE FROM public.matches WHERE id={match};")
    require(coord.ok(OBS) == "KNOWN|0|0", "cross-session cleanup failed")
    # Privileged corruption injection in this disposable DB only; restore normal triggers.
    orphan = ident(62)
    sql(f"""BEGIN; SET LOCAL session_replication_role=replica;
        INSERT INTO public.matches(id,session_id,session_court_id,status,source,result_version,created_at,updated_at,version)
        VALUES({orphan},{ident(999)},{CA},'CREATED','MANUAL',0,now(),now(),0);
        COMMIT;""")
    require(coord.ok(OBS).startswith("UNKNOWN||"), "missing parent not unknown")
    sql(f"DELETE FROM public.matches WHERE id={orphan};")
    require(coord.ok(OBS) == "KNOWN|0|0", "orphan cleanup failed")
    passed_case("P08 cross-session and missing parent references UNKNOWN (AT-071/072)")

    coord.reject(QUIESCE.replace(f"{REL},0", f"{REL},NULL"), "P0001", "INVALID_QUIESCE")
    require(gate_mode() == "OPEN", "invalid expected version changed gate")
    # Reject stale transaction isolation even if gate is OPEN.
    app.ok("BEGIN ISOLATION LEVEL REPEATABLE READ;")
    app.reject(start_update(B), "25000", "SPORTS_RELEASE_GATE_ISOLATION_REQUIRED")
    app.ok("ROLLBACK;")
    coord.ok("BEGIN ISOLATION LEVEL REPEATABLE READ;")
    coord.reject(QUIESCE, "25000", "SPORTS_RELEASE_GATE_ISOLATION_REQUIRED")
    coord.ok("ROLLBACK;")
    passed_case("P09 reject REPEATABLE READ writer/coordinator (AT-083 expanded)")

    for conn in (app, job):
        for statement in (
            "TRUNCATE public.shuttle_catalog_presets;",
            "ALTER TABLE public.sessions DISABLE TRIGGER ALL;",
            "DROP TABLE public.sessions;",
            "CREATE TABLE public.cr16b_illegal(id integer);",
            "SET ROLE sports_schema_owner;",
            "SET ROLE sports_migrator;",
            "SET ROLE sports_gate_owner;",
            "CREATE SCHEMA cr16b_illegal;",
            "SELECT setval('public.players_player_code_seq',100);",
            "SET session_replication_role=replica;",
            "UPDATE public.flyway_schema_history SET marker='tamper';",
            "DELETE FROM public.session_audit_events;",
            "UPDATE sports_ops.release_gate_state SET mode='OPEN';",
            "SELECT sports_ops.guard_session_start();",
            QUIESCE,
        ):
            conn.reject(statement, "42501")
    # Defense in depth even if a table grant is accidentally added.
    sql("GRANT TRUNCATE ON public.shuttle_catalog_presets TO sports_app_runtime;")
    try:
        app.reject("TRUNCATE public.shuttle_catalog_presets;", "42501", "SPORTS_RELEASE_GATE_TRUNCATE_FORBIDDEN")
    finally:
        sql("REVOKE TRUNCATE ON public.shuttle_catalog_presets FROM sports_app_runtime;")
    coord.reject("UPDATE sports_ops.release_gate_state SET mode='OPEN';", "42501")
    coord.reject("DELETE FROM sports_ops.release_gate_audit;", "42501")
    sql("GRANT UPDATE, DELETE, TRUNCATE ON sports_ops.release_gate_audit TO sports_release_coordinator;")
    try:
        coord.reject("UPDATE sports_ops.release_gate_audit SET actor_ref='tamper';", "42501", "SPORTS_RELEASE_AUDIT_IS_APPEND_ONLY")
        coord.reject("DELETE FROM sports_ops.release_gate_audit;", "42501", "SPORTS_RELEASE_AUDIT_IS_APPEND_ONLY")
        coord.reject("TRUNCATE sports_ops.release_gate_audit;", "42501", "SPORTS_RELEASE_AUDIT_IS_APPEND_ONLY")
    finally:
        sql("REVOKE UPDATE, DELETE, TRUNCATE ON sports_ops.release_gate_audit FROM sports_release_coordinator;")
    require(sql("""SELECT count(*) FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
        WHERE NOT t.tgisinternal AND p.proname='guard_business_write' AND t.tgenabled='O';""") == "42",
        "expected two guard triggers per approved table")
    require(sql("""SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE n.nspname='sports_ops' AND p.proname IN ('enter_write','guard_business_write','guard_session_start','observe','quiesce','drain')
        AND p.prosecdef AND p.provolatile='v' AND 'search_path=pg_catalog, pg_temp'=ANY(p.proconfig);""") == "6",
        "SECURITY DEFINER configuration mismatch")
    require(sql("""SELECT count(*) FROM pg_roles WHERE rolname IN ('sports_gate_owner','sports_audit_owner','sports_schema_owner')
        AND NOT rolcanlogin AND NOT rolsuper;""") == "3", "owner identity incorrect")
    migr.ok("SET ROLE sports_schema_owner;")
    migr.ok("CREATE TABLE public.cr16b_migration_probe(id integer);")
    migr.ok("DROP TABLE public.cr16b_migration_probe;")
    migr.ok("RESET ROLE;")
    passed_case("P10 privilege separation, trigger/DDL/TRUNCATE, fixed search_path, NOLOGIN owners (AT-055/056/057/059/060/066/067/098 partial)")

def main():
    global DB_ID
    root = Path(run(["git", "rev-parse", "--show-toplevel"], cwd=HERE))
    head = run(["git", "rev-parse", "HEAD"], cwd=root)
    require(not run(["git", "status", "--porcelain"], cwd=root), "Use a clean disposable worktree; do not overwrite WIP")
    migrations = root / "backend/src/main/resources/db/migration"
    run(["git", "diff", "--exit-code", BASE, "--", str(migrations.relative_to(root))], cwd=root)
    files = sorted(migrations.glob("V*__*.sql"),
                   key=lambda p: tuple(int(x) for x in re.split(r"[._]", p.name.split("__")[0][1:])))
    require(len(files) == 20 and files[-1].name.startswith("V18__"), "unexpected migration baseline")
    print(f"HEAD={head} BASE={BASE}", flush=True)
    for p in [HERE / "gate.sql", HERE / "fixture.sql", HERE / "run.py"]:
        print(f"SHA256 {p.name} {hashlib.sha256(p.read_bytes()).hexdigest()}", flush=True)
    image_id = run(["docker", "image", "inspect", IMAGE, "--format", "{{.Id}}"])
    print(f"IMAGE={image_id}", flush=True)
    print("DOCKER=" + run(["docker", "version", "--format", "{{.Server.Version}}"]), flush=True)
    # Unique fresh container, no host port, no external network, no bind mounts or real credentials.
    DB_ID = run(["docker", "run", "-d", "--rm", "--pull", "never", "--name", NAME,
                 "--network", "none", "--tmpfs", "/var/lib/postgresql:rw",
                 "-e", f"POSTGRES_DB={DB}", "-e", "POSTGRES_PASSWORD=disposable-only",
                 "-e", "POSTGRES_INITDB_ARGS=--auth-local=trust", image_id,
                 "-c", "log_lock_waits=on", "-c", "log_error_verbosity=verbose",
                 "-c", "log_line_prefix=%m [%p] %a ", "-c", "lc_messages=C"], timeout=60)
    for _ in range(90):
        p = subprocess.run(["docker", "exec", DB_ID, "pg_isready", "-U", ADMIN, "-d", DB],
                           capture_output=True, text=True, timeout=5)
        final_server = subprocess.run(["docker", "exec", DB_ID, "sh", "-c",
                                       'test "$(cat /proc/1/comm)" = postgres'],
                                      capture_output=True, text=True, timeout=5)
        if p.returncode == 0 and final_server.returncode == 0:
            # Reject the temporary init server; PID 1 must be final postgres.
            try:
                if sql("SELECT current_database();") == DB:
                    break
            except RuntimeError:
                pass
        time.sleep(1)
    else:
        raise RuntimeError("Disposable PostgreSQL not ready")
    print("SERVER=" + sql("SHOW server_version;"), flush=True)
    print("SERVER_DIAGNOSTICS " + sql("SHOW log_lock_waits; SHOW deadlock_timeout; SHOW lc_messages;"), flush=True)
    for p in files:
        print(f"BASE_SQL {p.name}", flush=True)
        sql(p.read_text())
    sql("CREATE TABLE public.cr16b_disposable_marker(id int); CREATE TABLE public.flyway_schema_history(marker text);")
    sql((HERE / "gate.sql").read_text())
    sql((HERE / "fixture.sql").read_text(), APP)
    test()
    require(passed == 10, "incomplete suite")
    print(f"RESULT {passed}/10 POC groups PASS; no application/runtime HTTP/UI or provider tests", flush=True)

if __name__ == "__main__":
    try:
        main()
    except Exception:
        print(f"PARTIAL {passed}/10 POC groups PASS before failure", flush=True)
        failure_diagnostics()
        raise
    finally:
        for conn in sessions:
            conn.close()
        if DB_ID:
            cleanup = subprocess.run(["docker", "rm", "-f", DB_ID], capture_output=True, text=True, timeout=20)
            if cleanup.returncode:
                raise RuntimeError(f"Disposable container cleanup failed: {NAME} {DB_ID}: {cleanup.stderr}")
            print(f"CLEANUP {NAME} removed", flush=True)
