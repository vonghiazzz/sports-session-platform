# SPORTS-AWS — Technical compatibility & QA
2026-12-09 | SOURCE_REVIEW_PARTIAL | [Index](../09_AWS_MASTER_PLAN.md)

## Exact source reference
`24e8bfe17e93bd4d3028008fa8205afde3d39d7c` / tree `553ce29f988b8dd552b80fc331fbfe36255f25e1`.
| Component | Version/evidence |
|---|---|
| Java / Spring Boot | 25 / 3.5.16 |
| Maven / runtime | maven:3.9.16-eclipse-temurin-25-noble / eclipse-temurin:25-jre-noble |
| Flyway / Testcontainers / Springdoc | 12.8.1 / 1.21.3 / 2.8.17 |
| Web Push / BouncyCastle / Jose4j | 5.1.2 / 1.87 / 0.9.7 |
| Node CI | 22 (README; verify workflow/runtime) |
| React / ReactDOM / TS / Vite | 19.2.8 / 19.2.8 / 6.0.3 / 8.4.1 (lockfile) |
| React Query / Vitest | 5.102.8 / 4.1.12 (lockfile) |
| JDBC / JPA | resolved via Spring Boot BOM; capture actual Maven dependency tree |
| DB | production Owner reported 17.6; capacity Docker postgres:18; target RDS 17.x |
| Schema | 20 migration files through V18; Owner screenshot 20 rows success, 0 failures; last 5/checksums pending |
| App | port 8080, Flyway enabled clean-disabled, Hibernate validate, Actuator health |

Source links at exact SHA: [pom](https://github.com/vonghiazzz/sports-session-platform/blob/24e8bfe17e93bd4d3028008fa8205afde3d39d7c/backend/pom.xml), [Dockerfile](https://github.com/vonghiazzz/sports-session-platform/blob/24e8bfe17e93bd4d3028008fa8205afde3d39d7c/backend/Dockerfile), [lockfile](https://github.com/vonghiazzz/sports-session-platform/blob/24e8bfe17e93bd4d3028008fa8205afde3d39d7c/frontend/package-lock.json), [application.yml](https://github.com/vonghiazzz/sports-session-platform/blob/24e8bfe17e93bd4d3028008fa8205afde3d39d7c/backend/src/main/resources/application.yml), [migrations](https://github.com/vonghiazzz/sports-session-platform/tree/24e8bfe17e93bd4d3028008fa8205afde3d39d7c/backend/src/main/resources/db/migration), [capacity compose](https://github.com/vonghiazzz/sports-session-platform/blob/24e8bfe17e93bd4d3028008fa8205afde3d39d7c/scripts/load/docker-compose.capacity.yml).

## Database portability gate
Owner SQL: pg_stat_statements 1.11, pgcrypto 1.3, plpgsql 1.0, supabase_vault 0.3.1, uuid-ossp 1.1. RDS PG17 supports standard extensions subject to actual minor/permissions. supabase_vault is not listed in RDS extension matrix; installed != required. Inventory app SQL, functions/views/triggers, extension dependencies, grants, RLS, custom schemas, auth/storage/realtime references before migration. Do not dump Supabase-managed schemas, roles or vault secrets wholesale. Do not export actual data for lab. Record exact RDS minor and available extension list; compare semantics and privileges, no force install. If provider-specific dependencies found, HOLD and propose replacement with explicit review. PostgreSQL 18 test is separate upgrade gate, never combine cutover with major upgrade by default.
Read-only diagnostics (Owner may execute; no production writes):
```sql
SHOW server_version;
SELECT extname, extversion FROM pg_extension ORDER BY extname;
SELECT count(*) AS total_migrations, count(*) FILTER (WHERE success) AS successful,
count(*) FILTER (WHERE NOT success) AS failed FROM public.flyway_schema_history;
SELECT installed_rank, version, description, checksum, success
FROM public.flyway_schema_history ORDER BY installed_rank DESC LIMIT 5;
```
On isolated RDS only: confirm identity/database, role boundaries, CA TLS, pg_available_extensions, migrate exact baseline with synthetic data, validate 20 successful entries/schema V18 and checksums, compare normalized schema signatures, JPA validate, restart no pending migration. Do not run flyway clean/repair or modify accepted migrations to silence errors. Record actual Maven/Node versions and dependencies, build linux/amd64 image and frontend lockfile, image digest and Git SHA.

## Acceptance matrix
| Gate | Required evidence | Status |
|---|---|---|
| T01 | exact commit/tree, resolved deps, lockfile, image digest and OS arch | partial |
| T02 | PG17 minor, extension dependency review, restricted roles/TLS | pending |
| T03 | fresh RDS 20/20 Flyway + checksums and Hibernate validate; restart | pending |
| T04 | health + API read/write on synthetic data; access isolation | pending |
| T05 | Host create/open Session, Court create/edit, Player optional skill, participant add, publish/start and history | pending |
| T06 | match/Rating correctness, Finance totals/concurrency/CAS and reconciliation | pending |
| T07 | notification ACK/reminders/resend/no duplicate, SSE reconnect, event order/no missing authoritative state; exact implemented contract | pending |
| T08 | Chromium/WebKit, physical iPhone/Android/PWA/HTTPS (separate evidence), no real recipients | pending |
| T09 | latency/browser/SQL/CPU/RAM/DB/connection pool/credits metrics | pending |
| T10 | alert delivery and redaction, backup/restore into disposable target | pending |
| T11 | IaC reproducibility, cleanup, immutable deploy/rollback, cost | pending |
| T12 | multi-instance gate (only before ECS scale) | hold |
Acceptance not inferred from screenshots of resource creation. No production migration or production load.

## Performance plan
Inherit SPORTS-PERFORMANCE-01 #108 exact baseline and evidence; G coordinates F/H/C/B/D. Recover existing artifacts first, do not rerun accepted F02 or 1k gates. Existing Phase0 baseline remains separate and not yet accepted as runtime. For AWS comparison, after PM authorization, synthetic fixtures 4/20/50 players, warm/cold, connected/disconnected SSE, comparable release/fixture, network origin and DB region, isolate load generator, warm repetitions >=20 primary cases (prefer 30), report p50/p95 nearest-rank/n/errors, browser click->confirmed and settled, publish->live ready, HTTP request count/waves, SQL statements vs round trips vs lock/flush/commit vs AFTER_COMMIT SSE. Separate cold startup from steady state. Compare local, existing test env (not prod writes), AWS same-region only if authorized. Initial proposed user-facing warm p95: existing add <1s, new add <1.5s, open <2s, publish/start 20 <5s (not measured). Generic API p95 <500ms exploratory; endpoint-specific thresholds and sample counts dominate. Record CPU sustained/credit balance, RAM, IO, connection wait, SSE reconnect, error budget. No >100 CCU or even 100 CCU run until separate PM approval; existing CR-06 pause stays in force. 100 users registered != 100 concurrent users.
Report raw artifact hashes, environment, timestamps, exact SHA/digest, sample counts, failures, limitations, cleanup; no secrets/PII. PASS only measured gates, reuse accepted evidence only with exact binding.
