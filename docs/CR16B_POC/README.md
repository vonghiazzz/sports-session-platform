# CR16B PostgreSQL disposable proof-of-concept

**STATUS: ROUND 5 DIAGNOSTIC CAST FIX / FULL RERUN REQUIRED.** No production DB, provider, Flyway, app source or Team C changes.

This package is intentionally under docs, not backend resources. `gate.sql` is the sole SQL proposal; `fixture.sql` seeds synthetic V18 rows; `run.py` uses Python 3 standard library and an isolated PostgreSQL 18 Docker container. Existing 20 baseline SQL files are applied directly in Flyway version order (including 9.1 and 10.1), outside Flyway. The fixture history table is only a privilege probe; this is not a Flyway integration test. The harness never reads DATABASE_URL, .env, secrets, a live database, host mounts or provider API.

## Prerequisites and exact run

Git with access to PR #101 and baseline history; Python 3.9+ (standard library only); Docker CLI and running daemon (Codex reported 27.4.1, not independently executed here); official postgres:18 image. The exact resolved immutable local image ID and actual server version are emitted for reproducibility. Reuse the recorded image ID/tag mapping for reruns; no automatic image pull. Set `POC_SHA` to the exact handover commit in Issue #103, not a moving branch.

## Run from a clean separate Git worktree on Codex/local Mac

```bash
git fetch origin docs/sports-cr16b-design-01-active-session-release-gate
POC_SHA="REPLACE_WITH_EXACT_HANDOVER_SHA"
git cat-file -e "${POC_SHA}^{commit}"
git worktree add --detach /tmp/sports-cr16b-poc "$POC_SHA"
cd /tmp/sports-cr16b-poc
git rev-parse HEAD
test "$(git rev-parse HEAD)" = "$POC_SHA" || exit 1
git diff --check d52adf6eafb76027a32e5c1238024e48305f452f HEAD
docker info
docker pull postgres:18
set -o pipefail
python3 -m py_compile docs/CR16B_POC/run.py
# py_compile creates __pycache__; remove only that generated directory before clean-worktree check.
rm -rf docs/CR16B_POC/__pycache__
python3 -u docs/CR16B_POC/run.py 2>&1 | tee /tmp/cr16b-poc.log
```

No credentials required. Docker image ID, exact HEAD, baseline, file SHA256 hashes, PostgreSQL version, actual lock waiter evidence and per-group results are emitted. Only an existing local image is accepted by the runner; the explicit pull above requires network. Unique container, no published ports, network none, tmpfs storage, cleanup in finally. Never run gate.sql manually against another database. If a run fails, preserve the log and first failure; do not claim partial groups as total PASS. If cleanup fails, identify only the exact cr16b-poc container from the run; do not prune other containers.

## Coverage and limitations

| Group | Evidence expected | Existing acceptance mapping |
|---|---|---|
| P01 | INSERT active in OPEN + count | 001/002/049 |
| P02 | start wins, actual A lock wait, fresh count, finish | 004/005/031/052 |
| P03 | quiesce wins INSERT + UPDATE/job, actual A wait, rejection after commit | 032/050/051/053/058 |
| P04 | Finance write + indirect audit drains; W-only coordinator and late writer sees DRAINING | 012/034/061/062/089 |
| P05 | SQL-level absolute payment retry / close timestamp; rejection; repeated audit possible | 084–087 (partial) |
| P06 | final observation after W wait detects committed anomaly | 015/070/075 |
| P07 | participant→payment/private subscription cascade and audit | 063/064 |
| P08 | cross-session FK inconsistency and injected missing parent return UNKNOWN | 071/072 |
| P09 | reject non-READ-COMMITTED writer/coordinator | 083 expanded |
| P10 | runtime/job DDL, TRUNCATE, privilege/trigger protections; separated migration role | 055–060/066/067/098 (partial) |

This is a focused POC, not execution of all 98 scenarios. The Java Finance transaction and HTTP 503/UI behavior, actual Flyway role split, real primary identity, provider controls, failover, emergency transitions, active-session stress, other isolation/cascade cases, complete privilege review and Team C accepted schema are NOT proven by this suite. Do not weaken assertions to make a run pass. PM must review results and approve the next step.

## Expected SQLSTATE and evidence contract

| Operation | Expected SQLSTATE / result |
|---|---|
| Permitted DML, quiesce, drain, observation | 00000; versions 1/2, KNOWN\|0\|0 or KNOWN\|1\|0 as asserted |
| INSERT/UPDATE start after fence | 55P03 / SPORTS_SESSION_START_BLOCKED_BY_RELEASE_GATE; no committed start |
| Late write / Finance mutation after drain | 55P03 / SPORTS_RELEASE_GATE_CLOSED; data and audit unchanged |
| Drain with active Session or newly committed anomaly | P0001 / DRAIN_NO_GO; mode stays QUIESCE_REQUESTED |
| Invalid expected version | P0001 / INVALID_QUIESCE; mode unchanged |
| Repeatable-read writer/coordinator | 25000 / SPORTS_RELEASE_GATE_ISOLATION_REQUIRED |
| Runtime/job role escalation, direct audit/gate writes, TRUNCATE, DDL, restricted function/sequence | 42501; no change |
| TRUNCATE defense with temporary fixture grant | 42501 / SPORTS_RELEASE_GATE_TRUNCATE_FORBIDDEN |
| Gate audit mutation with temporary fixture grant | 42501 / SPORTS_RELEASE_AUDIT_IS_APPEND_ONLY |
| Orphan or cross-Session reference | 00000 observation; UNKNOWN, NULL count, positive anomalies; no GO |

Expected SQLSTATE is not an executed result. Collect complete /tmp/cr16b-poc.log, exit code, exact HEAD, image ID, server version, SHA256 files, LOCK lines and CLEANUP line. Only an actual zero exit and all ten PASS lines support 10/10 POC groups PASS. Report first failing statement, SQLSTATE and log if setup or any test fails; do not change the branch or assertions without PM coordination. No application or production validation is implied.


## Round 4 evidence and focused correction

Historical Codex execution (not the corrected head): [Issue #103 evidence](https://github.com/vonghiazzz/sports-session-platform/issues/103#issuecomment-7398277546), SHA `49231591af2cb1692d855cd80ca3b120e0e000b6`, PostgreSQL 18.6, image `sha256:a1be1c8380f5c8ca80b4ad72f6be191f8a283e0ecb2e9496b1ee67dc0022d0f1`. P01/P02 PASS, P03 FAIL (job UPDATE SQLSTATE 55P03, missing admission token), P04–P10 NOT EXECUTED, cleanup PASS. Codex's summary lacks raw ERROR/CONTEXT; raw log requested at [7398403167](https://github.com/vonghiazzz/sports-session-platform/issues/103#issuecomment-7398403167). Ordinary lock timeout is a hypothesis, not a verified historical root cause.

Source review: old P03 polled app then job for up to 5s each with 8s lock_timeout and 15s statement_timeout, plus Docker/observer overhead. Both workers can be waiting on A before coordinator commits; a worker can time out before release. Gate SQL already uses a statement W guard, row W guard, then row A admission guard (alphabetical names) and a fresh VOLATILE read after A lock; SQL contract and fixture remain unchanged.

Correction (harness only):
- 60s lock_timeout, 90s statement_timeout, 15s common observation deadline, 110s client deadline from command submission. These are disposable-test budgets, NOT production policy changes. Observer subprocesses are separately bounded.
- P03 observes coordinator's granted A-exclusive lock, both workers' granted W-shared locks and both waiting A-shared locks with coordinator PID in pg_blocking_pids, in one poll sample. Only then COMMIT. No sequential wait budget or sleep-based pass.
- Before the main P03 race, a 250ms deliberate lock timeout on job UPDATE is a negative control (55P03 and exact primary ERROR "canceling statement due to lock timeout"; Session stays PLANNED). Restore 60s before main race. Both main INSERT/UPDATE must independently return 55P03 AND exact primary ERROR SPORTS_SESSION_START_BLOCKED_BY_RELEASE_GATE. A timeout, context-only token, unexpected success, or missing blocker fails. Final zero/row-state assertions remain. No new acceptance IDs.
- Logs now include SQL_SEND/SQL_RESULT timing, backend PIDs and timeouts, primary ERROR and raw psql CONTEXT, trigger definitions/order, simultaneous lock snapshots, server log_lock_waits/deadlock_timeout and pre-cleanup failure snapshot/server logs. Failure dumps may be after a lock has been released; the earlier LOCK_SNAPSHOT is the contemporaneous evidence.
- P01–P10 still required in one fresh container. No corrected-head PostgreSQL result yet. Do not treat negative control alone as P03 PASS. Do not change gate SQL or weaken assertions for a passing run.

Use a NEW detached worktree for the corrected exact SHA (e.g. /tmp/sports-cr16b-poc-r4) and preserve old log. For exact engine reproduction, verify the existing local image ID matches the historical ID before running; do not pull over that tag if the known image is present. Report actual image/server, complete log including P03 BOTH_WAITING, both gate-token errors, negative control, all group results and cleanup. If a failure recurs, report SQLSTATE, exact primary ERROR, CONTEXT, elapsed time, blocker snapshot and server log; no production changes.


## Round 5 — targeted diagnostic cast correction

[PM directive](https://github.com/vonghiazzz/sports-session-platform/issues/103#issuecomment-7398985780) and [Codex evidence](https://github.com/vonghiazzz/sports-session-platform/issues/103#issuecomment-7398772220), tested SHA `67537a2abe9dc4775f257ea81a84ed42eea408d7`: PostgreSQL 18.6 / Docker 27.4.1; P01/P02 PASS, P03–P10 NOT RUN, process exit 1, cleanup PASS. Codex reported SQLSTATE 42725, primary error `operator is not unique: text || "char"`, at the diagnostic query before P03. Raw log `CR16B_POC_67537_RAW.log` (220 lines; SHA-256 `f4fd30b1cf5098ab828a67201030751c0b82733c7ec28d68fbded991bc788896`) is reported preserved on Codex; not independently retrieved in this chat. The original P03 admission race failure at 49231591 remains unconfirmed.

Only executable change: explicitly cast both pg_trigger.tgname and pg_trigger.tgenabled to text in run.py:300:
```sql
SELECT tgname::text || '|' || tgenabled::text || '|' || pg_get_triggerdef(oid)
```
Static review: this is the only SQL concatenation using || in run.py; remaining occurrences are Python assertions of UNKNOWN output. The pg_locks/pg_stat_activity diagnostic uses typed JSONB aggregation (OID identifiers already explicitly converted), and pg_trigger/pg_proc/pg_roles count assertions use direct comparisons, not mixed-type concatenation. No other equivalent ambiguity identified. Preserve all assertions, timeout values, P01–P10, gate.sql, fixture.sql and 98 acceptance IDs. No application, Flyway or provider changes.

QA: use the exact new handover SHA from Issue #103 in a fresh detached worktree (e.g. /tmp/sports-cr16b-poc-r5), retain the previous PostgreSQL 18.6 image ID and run the full suite with output in /tmp/cr16b-poc-r5.log. Return exit code, actual image/version, P03 negative control and both main race SQLSTATE + primary ERROR, blocker evidence, all ten outcomes and cleanup. The corrected head has not been executed in PostgreSQL; 10/10 PASS is a target, not evidence. Stop after handover pending QA results.
