# CR16B PostgreSQL disposable proof-of-concept

**STATUS: PREPARED / NOT EXECUTED.** No production DB, provider, Flyway, app source or Team C changes.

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
