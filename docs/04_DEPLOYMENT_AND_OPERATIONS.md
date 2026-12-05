# Sports Session Platform — Deployment and Operations

## 2026-12-05 - Final isolated HTTPS UAT checkpoint

Feature commit: `c35955484b3f1553ba3bbdf1b1d79e159f212daf`.
Feature tree: `2b2aecf248947d74bf8bc4097e6977d6fe1a8807`.
Local branch: `integration/sports-online-uat`.
Remote/main baseline: `d52adf6eafb76027a32e5c1238024e48305f452f`.
Flyway V18; 39 cumulative feature paths; zero migration changes.
[PM authorization](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434470132); [Final feature build](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434524167).

**PRODUCTION_FREEZE / RELEASE_NO_GO.**

The feature assembly and scoped build passed on the local
candidate. Isolated HTTPS UAT has conditional authorization,
not deployment or production acceptance. All five original
Notification/Player View FAIL observations remain unresolved.
P0 diagnostic was interrupted before producing a trace.
Real Web Push NOT_TESTED; physical iPhone UNVERIFIED_DEVICE.
R04 Finance concurrency, D04 actual recovery, A0 external
equivalence/fence/drain and exact-head production CI remain open.
No production retention DELETE. EOP/IAM, PR #107 and V19
remain DEFERRED. CR-06 remains PAUSED_BY_OWNER.

Team A release matrix:
[R01-R17 gap closure](https://github.com/vonghiazzz/sports-session-platform/issues/103#issuecomment-7433865189),
[A0 preflight](https://github.com/vonghiazzz/sports-session-platform/issues/103#issuecomment-7433986851),
[D04](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434006587),
[R04](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7433993719).

| Gate | Current disposition |
|---|---|
| R01 scope | DONE feature assembly/manifest; deployment identity pending |
| R02 regression | PASS scoped evidence; final release closeout pending |
| R03 UAT | BLOCKED, original five failures unresolved |
| R04 Finance | BLOCKED, server CAS/late commit/concurrency unproven |
| R05 notification scope | DONE decision; PR #107/V19 DEFERRED |
| R06 docs/security/CI | Documentation checkpoint; exact-head CI pending |
| R07 deploy authority | Production trigger and bypass controls BLOCKED |
| R08 DB roles | Actual production ownership/grants BLOCKED |
| R09 active sessions | Authoritative known-zero and admission fence BLOCKED |
| R10 writer barrier | All writers and scheduler drain BLOCKED |
| R11 shutdown/SSE | Actual Phase5 readiness and reconciliation BLOCKED |
| R12 orchestration | Actual Phase6/external equivalent BLOCKED |
| R13 rollout | Exact production topology/Phase7 BLOCKED |
| R14 recovery | D04 actual full restore and RPO/RTO BLOCKED |
| R15 FE-only | Conditional, not applicable to coordinated candidate |
| R16 release record | PENDING immutable prior/next IDs and approval |
| R17 emergency | DEFERRED, not authorized |

### Isolated HTTPS UAT conditional authorization

Use separate Vercel project, Render test backend and disposable
PostgreSQL database with Flyway V18/20 valid entries. Never use
production credentials, database, domains or real recipients.
Restrict both frontend and direct backend access to authorized
Owner/test devices. CORS and an obscure URL alone are not access
controls.

Verify exact final commit and provider identities, all deployment
triggers, effective API endpoint, access isolation, test-only VAPID
configuration, quota and zero unapproved new charges before
provisioning/deployment. Prefer direct source deployment without a
Git push; if necessary, only one dedicated nonproduction branch push
after proving no production trigger can activate. No merge to main.

One isolated deployment per current candidate. Record immutable
deployment IDs, URLs, health/API/SSE evidence and cleanup scope.
Unknown isolation, permissions, pricing or trigger state means STOP.

Synthetic data only; single Finance writer during Owner UAT is
a test restriction, not a server concurrency guarantee.

Actual production release remains separate. Do not infer
production recovery from a dump listing or disposable restore.
No automatic data rewind, live restore or down migration.


## CR-15F/G — Draft UI and recovery hardening — 2026-12-03

Status: **IMPLEMENTED / CI_PENDING / PRODUCTION_PENDING**. CR-15F: consistent primary/secondary/danger/header actions, labels that distinguish local staging from database writes, one save-and-exit control, truthful status and last successful save time, visible summaries on collapsed setup sections, 10-draft pagination and normalized-title search, responsive cards and local resource deletion including dependent draft courts. CR-15G: prevent publishing on storage error, warn before leaving with unapplied text (browser beforeunload best effort), stop bulk selection on persistence failure, no-op revision check, stale deletion revision guard, validate stored resource requests, global browser Web Lock for publication when supported, release empty journal only after definitive rejection with no confirmed writes; preserve partial confirmed IDs and ambiguous lock. Tests cover storage quota, invalid draft, stale revision and deletion, bulk selection failure, collapsed summary, exit guard, search and pagination, no-write and reload across desktop/mobile Chromium/WebKit. Existing selected-only, duplicate validation, known-session retry, ambiguous result and planned/start regressions retained.

Limitations: local browser only; raw inline/bulk text not persisted until applied, browser navigation warning not guaranteed on mobile; Web Locks absent clients retain revision/checkpoint safeguards but cannot guarantee cross-tab atomicity; cross-device concurrency and server transaction/idempotency not solved. Unknown mutation still requires manual reconciliation. CR-15E deferred; no database/API/EOP/hosting changes. No production load. Exact-head CI and real UAT required.

CR-15A/B/C/D production verified via PR #92: main `5ffbed26ead5c78c54d89c6b527c7890a94cd278`, exact tested head `e2066c2e5a2639a928e9f9e311b8ee4953f1ef98`, Compatibility 47060860783 PASS (771 backend + 577 frontend), DR 47060860781 PASS, Vercel `dpl_CbqfBaE5EU44ojAWv2mNa6pR52vk` READY, HTTP 3/3. Physical/device UAT pending.

## CR-16 — Release management, maintenance notices and active-session protection

Status: **PLANNED / DEFERRED_UNTIL_CR15FG**. Owner requested retain this plan; implement in small PRs after CR-15F/G. No CI/CD/provider changes in CR-15F/G.

| ID | Priority | Deliverable / acceptance gate |
|---|---|---|
| CR-16A | P0 | Audit current GitHub/Vercel/Render triggers, deployment isolation, health/rollback and current monitoring; document gaps. |
| CR-16B | P0 | Release gate on active sessions, separate merge and risky production release; fail closed if active-state check unavailable; explicit emergency override and audit. |
| CR-16C | P0 | Build/version detection and non-blocking Host/Player update notices; no forced reload during a live session. |
| CR-16D | P0 | SSE reconnect, authoritative snapshot, bounded polling fallback, mutation reconciliation and duplicate prevention. |
| CR-16E | P0 | Independent maintenance status/notice available even when primary API is unavailable; planned window, read-only/blocked writes only when needed, truthful reconnect banner. |
| CR-16F | P0 | Backward-compatible frontend/API/schema; expand/contract migrations; migration risk review and isolated regression. |
| CR-16G | P0 | Separate frontend/backend rollback and database backup/restore/recovery; verify health and evidence. |
| CR-16I | P0 | Simulate update/restart/network failure during active games, finance entry and player notifications. |
| CR-16H | P1 | Authenticated release-management dashboard after tenant/admin security gate. |
| CR-16J | P1 | Feature flags and controlled pilot rollout, safe default off. |
| CR-16K | P2 | Blue-green/multiple backend instances only if justified by measured needs and explicit cost approval. |

Release policy: docs-only no deploy; compatible frontend changes may release with appropriate CI; risky backend/data migration releases avoid live sessions or use planned maintenance. Protect unsaved work; no duplicate deploy; no paid infrastructure change, no EOP/IAM integration, no 2K/5K/10K load escalation (CR-06 PAUSED_BY_OWNER). CI does not interrupt production. Maintenance banner and release gate are planned, not active guarantees. Use existing CI exact-head gates, isolated test data, one production deployment per tested release and post-deploy verification.


## 2026-12-03 — Owner-directed capacity pause and consolidated frontend release

**CR-06: PAUSED_BY_OWNER / 2K_DEFERRED / 5K_10K_DEFERRED.** Stop further load escalation, CPU profiling and capacity experiments for now; prioritize actual user acceptance. Earlier 100/500 isolated PASS and 1,000 hard-gate PASS with CPU headroom warning (run 47044112345, 2 CPU/Hikari20) remain historical evidence only. No 2,000 run, no production capacity claim, no provider configuration or upgrade, no production load. Supersedes older next-step instructions below; resume only on explicit owner request.

**CR-14F/G/H consolidated release:** integrate PR #81 Host check-in/shared controls and responsive finance drawer (initial Compatibility 47036576430, DR 47036576327 PASS) with PR #85 duplicate advisory, masked phone suffix search and Setup roster pagination (initial combined Compatibility 47050637683, DR 47050637744 PASS). Both source histories retained; merge via one integrated PR #85 after fresh exact-head CI. No backend/schema/EOP change; Render remains unchanged. One Vercel production release for the batch, not separate production releases for each feature. Browser geometry tests in Chromium/WebKit; physical/user acceptance and production verification pending. Pagination is client-side; full roster API unchanged. Phone match is advisory four-digit suffix only. Status: **INTEGRATED / CI_PENDING / PRODUCTION_PENDING**.


## CR-06D capacity escalation stop — 2026-12-03

The isolated 1k Hikari20+CPU2 test passes latency/error/pool thresholds but reaches the 2-CPU container ceiling. Therefore 2k/5k/10k remain blocked.

Do not translate the isolated values into production settings. Production Render plan/config remains unchanged. The next capacity operation is profiling the same 1k workload, not raising CPU/pool again.

Vercel quota note:
- docs-only merge `031f840bc20c771fd556ebca1057b01cf783625a` incorrectly produced READY deployment `dpl_2xLGwXZaG12wuj1rj9S2EdXVbiuX` because the first revised Ignored Build pathspec was relative to the frontend project root;
- the project Ignored Build Step was corrected afterward to fetch `VERCEL_GIT_PREVIOUS_SHA` and compare `:(top)frontend/`;
- do not create a synthetic deployment solely to test this rule; verify it on this next natural docs-only merge.


## CR-06 next isolated diagnostic boundary — 2026-12-03

The post-O1 Hikari20 1k run still fails p95. Therefore:
- production remains untouched;
- Hikari20 is not a production recommendation;
- 2k/5k/10k remain blocked;
- if one more diagnostic is run, keep 1,000 Players, 20 Sessions, Hikari20, DB 1 CPU/1 GiB, loadgen 1 CPU/768 MiB, 30 s duration and fresh PostgreSQL fixed;
- change only backend CPU from 1.5 to 2.0;
- compare p50/p95/p99, Hikari pending, process/container CPU, DB, GC and loadgen evidence.

No auto-advance is permitted.


## CR-06 current-release local capacity commands — 2026-12-03

Default current-release environment:

```bash
bash scripts/load/local-up.sh
bash scripts/load/local-verify.sh
```

Fail-closed reset:

```bash
LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY \
  bash scripts/load/local-reset.sh
```

Evidence-backed next diagnostic only:

```bash
LOAD_HIKARI_MAX_POOL_SIZE=20 \
LOAD_BACKEND_CPUS=1.5 \
LOAD_BACKEND_MEMORY=1536m \
LOAD_DB_CPUS=1.0 \
LOAD_DB_MEMORY=1024m \
LOAD_GENERATOR_CPUS=1.0 \
LOAD_GENERATOR_MEMORY=768m \
bash scripts/load/local-up.sh

LOAD_HIKARI_MAX_POOL_SIZE=20 \
LOAD_BACKEND_CPUS=1.5 \
LOAD_BACKEND_MEMORY=1536m \
LOAD_DB_CPUS=1.0 \
LOAD_DB_MEMORY=1024m \
LOAD_GENERATOR_CPUS=1.0 \
LOAD_GENERATOR_MEMORY=768m \
LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY \
bash scripts/load/run-local-stage.sh 1000 sse 30
```

Do not run 2k automatically. Production is never a load target.


## CR-06D production release evidence — 2026-12-03

- Application release: `32af4d0729c53e6c445e59f175931419bb6d8124` (PR #80).
- Automatic Render deploy: `dep-dc8f83hsrm7s73cid0og` LIVE; no manual redeploy.
- Vercel record: `dpl_GCd6Tczaeg95Doaqii15N36WAGf1` CANCELED; frontend unchanged.
- Startup: 20 Flyway migrations validated, current schema V18, no migration necessary, Spring Boot started.
- Post-LIVE checked error logs: 0.
- A later interval raised `HTTP_P95_LATENCY`: 28 requests, p95 6710.9 ms, 0 5xx, DB pending 0. This is a separate monitoring observation, not a TurnCall or migration failure.
- New-instance aggregate observability: `turn_call_overdue=0`, `db_pending=0`, `push_failures=0`, `sse_rejected=0`.
- No production load test was performed. Capacity remains an isolated-environment result.
- 1,000-player capacity remains FAIL; do not run/claim 2,000+ until new evidence clears the current gate.



## CR-06D capacity release boundary — 2026-12-03

- The O(1) SSE-admission change is a backend runtime optimization with no API/schema contract change.
- 1,000-player local capacity remains FAIL; production must not be described as supporting 1,000 concurrent reconnects from this evidence.
- If merged, use normal backend release discipline: exact-head full regression, automatic single Render production deploy, Flyway remains V18, non-destructive health/log smoke.
- Frontend is unchanged; no Vercel Preview is required and no manual Vercel deployment should be created.
- 2,000/5,000/10,000 capacity stages remain blocked.


## CR-06B local capacity operations — 2026-12-03

Primary commands:

```bash
bash scripts/load/local-up.sh
bash scripts/load/local-verify.sh

LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY \
  bash scripts/load/local-reset.sh

LOAD_RESET_ACK=RESET_SPORTS_LOAD_TEST_ONLY \
  bash scripts/load/run-local-stage.sh 100 sse 20
```

Reset safety:
- fixed Compose project `sports-capacity`;
- DB container must carry `capacity-test` + `sports_load_test` labels;
- live `current_database()` must equal `sports_load_test`;
- backend JDBC must equal `jdbc:postgresql://db:5432/sports_load_test`;
- named volume must carry matching labels;
- explicit destructive reset ACK is mandatory;
- any mismatch fails closed before `docker compose down -v`.

No CR-06 load command targets production. No Vercel/Render deployment or provider upgrade is required for local capacity work.



## CR-06A isolated load operations — 2026-12-03

Before a real remote load run:
1. confirm the target is non-production;
2. confirm the target runs the intended release SHA;
3. confirm DB/storage is isolated and disposable/resettable, or explicitly accept retained synthetic fixtures;
4. dry-run the exact footprint;
5. begin at 100 players, not 10k;
6. record HTTP/SSE latency, errors, CPU, JVM memory, Hikari active/pending and recovery;
7. increase to 500→1k→2k→5k→10k only when the prior stage is healthy;
8. stop on capacity instability rather than forcing the next stage.

Existing Render staging services are Free/isolated but currently track older feature branches; they are not current-release capacity evidence. CR-06A does not change provider configuration or trigger a load.



## CR-13A commercial operations boundary — 2026-12-03

- Do not create plans, subscriptions, credits or payment records in production from this design.
- Do not purchase a payment provider or paid infrastructure.
- Do not advertise 99k/199k/299k as final offers until cost + pilot evidence is accepted.
- Do not publish an included-Session quota until real usage percentiles are reviewed.
- Before any paid launch, record actual provider costs, support assumptions, chosen pricing model, tenancy/security gate and rollback/support plan.
- Detailed framework: `docs/07_BUSINESS_MODEL_AND_PRICING.md`.
- CR-13A itself is docs-only: no Preview is required, Vercel should skip/cancel, and `[skip render]` must prevent backend redeploy.



## CR-12A controlled pilot operations — 2026-12-03

Operational source: `docs/06_PILOT_READINESS.md`.

Rules:
- this change prepares a future controlled evaluation but launches none;
- real multi-Host remains NO-GO until EOP/IAM + tenant isolation/security evidence;
- P0 security/data-integrity incidents stop expansion; P1 core-session incidents pause the affected evaluation;
- no response-time SLA is claimed until a support owner/window is assigned;
- no production mutation is performed merely to make monitoring warnings disappear;
- no destructive fixture is created on production for pilot acceptance;
- no paid provider/resource is purchased by this slice;
- backup/restore drills stay isolated; provider-managed backup evidence remains a separate gap;
- physical iPhone remains `UNVERIFIED_DEVICE`;
- a future pilot record must capture exact application SHA, Vercel/Render deployment IDs and Flyway version.

Deployment behavior for CR-12A itself:
- docs-only;
- no Vercel Preview needed;
- commit/PR title uses `[skip render]`;
- Vercel affected-project build should cancel/skip;
- Render should emit `commit_ignored`, not a new deploy.




## CR-11A infrastructure cost baseline — 2026-12-02

Status: **MERGED / VERIFIED** — main `1d0c0b424a6be8afb97f9eadc5f0ad0f63366f78`. Vercel `dpl_DQi8BJiXLFX33eKD4NoMxnwaWEVC` was CANCELED before runtime build; Render remained on `dep-dc8465psrm7s73b0jbl0`.

Verified account facts:
- Vercel workspace plan: **Hobby**; current base plan price is 0/month. Public Vercel pricing lists Pro at USD 20/month; this is upgrade context only, not current Sports spend.
- Render service `sports-session-platform-api`: **Free**, one instance; current base service price is 0/month. Render explicitly documents Free as non-production/preview-oriented and subject to free-instance limitations.
- Current Sports Supabase account plan/charge: **UNVERIFIED_ACCOUNT_FACT**. Public Supabase pricing lists Free at 0/month and Pro from USD 25/month, but neither value is assumed to be the Sports account charge.
- Domain renewal, paid monitoring and backup-storage spend: **UNVERIFIED_ACCOUNT_FACT**.

Repeatable model:
```bash
node scripts/cost/infrastructure-cost.mjs \
  --supabase-vnd=<monthly VND> \
  --domain-vnd=<monthly VND> \
  --monitoring-vnd=<monthly VND> \
  --backup-vnd=<monthly VND>
```

Optional:
- `--other-vnd`
- `--sessions-per-host` (default projection: 20)
- `--players-per-session` (default projection: 16)
- `--hosts=5,10,50,100,500,1000`
- `--packages=99000,199000,299000`

Policy:
- missing required provider/account costs make the report incomplete and suppress break-even scenarios;
- assumptions are projections, not actual pilot measurements;
- do not convert public USD prices to VND without an explicit exchange-rate assumption;
- do not upgrade Vercel/Render/Supabase or buy monitoring/backup services as part of CR-11A;
- no frontend Preview or production redeploy is required for this offline scripts/docs/workflow batch.

## CR-14 production release evidence — 2026-12-03

- PR #72 merge/application release: `136eaa60ccdf2acfeba2009f57f6c4b3b269a03c`.
- Final exact-head CI: Compatibility #191 `47019976692` PASS; DR #68 `47019976778` PASS.
- Single Preview: `dpl_2RCTpbHfjsfUAa2cqFi5KDfB9vaP` READY. No second Preview was created.
- Automatic Vercel Production: `dpl_BpnKovPZrYCnCjMXQcNXc1xajTvG` READY on the exact merge SHA; no manual redeploy.
- Automatic Render Production: `dep-dc8d8um7bikc73aomev0` LIVE on the exact merge SHA; no manual redeploy.
- Production frontend smoke: Host root, Player app, Player manifest and Host deep link HTTP 200; Player manifest remains `/player-app` + standalone; security headers retained.
- Production Vercel runtime-error scan: 0.
- Render startup: build SUCCESS; Spring Boot started; 20 migrations validated; schema V18; no migration necessary; error logs 0.
- Render warning: one actionable `TURN_CALL_OVERDUE=2` observability alert; do not clear it merely for release cosmetics.
- Direct external `/api/health` body was not independently captured from this executor; Render LIVE and successful startup are the recorded backend availability gate.
- No destructive production Finance, shuttle-preset or Match mutation smoke was executed.
- The release used the existing Hobby/Free resources and created no manual paid resource. Workspace deployment history showed 71 Vercel records in the inspected ~24-hour window after release; this is an observed record count, not an authoritative remaining-quota counter.
- For documentation-only follow-up commits, include Render's supported `[skip render]` phrase and rely on Vercel affected-project skipping so release evidence does not cause another runtime deployment.

## CR-14 release policy — 2026-12-03

- Batch changes both frontend and backend; Flyway remains V18 and no production database mutation is required.
- Do not deploy while local full regression or exact-head CI is incomplete.
- After exact-head CI passes, use at most one useful Vercel Preview for the complete CR-14 batch. Reuse an automatic exact-SHA Preview when available; do not create duplicates.
- After merge, observe one automatic Vercel Production deployment and one automatic Render deployment. Do not manually redeploy the same SHA.
- Production smoke must cover Host root/Live Session lazy asset, Player app/manifest, health, Render startup, PostgreSQL/Flyway V18, absence of runtime errors, and the non-destructive visible CR-14 labels.
- Do not execute destructive payment/preset/Match fixtures against production. Mutation behavior is accepted through isolated PostgreSQL and Preview/local tests.
- No hosting upgrade, multi-host pilot, cloud expansion, EOP/IAM or Sports authentication work is authorized by CR-14.
- Release gate is complete: dependency audits clean, frontend 550/550, backend 770/770, build/JAR PASS, PostgreSQL/Flyway V18 PASS, final exact-head CI PASS, one Preview PASS, Vercel READY and Render LIVE.
- Code-head hosted gates are complete. Preview `dpl_2RCTpbHfjsfUAa2cqFi5KDfB9vaP` is the single useful CR-14 Preview; do not create or redeploy another Preview for this batch.
- Preview URL: `sports-session-platform-mamn3sliy-nghias-projects-6f5417e1.vercel.app`; exact Git SHA `8309ec16b02c0b8546f211b8e6d32b3b52c0d075`; status READY.
- Preview smoke: Host root, Player app, Player manifest, Host deep link and referenced lazy assets HTTP 200; security headers and PWA contract retained. No mutation smoke was run.
- PR #72 synchronized CR-11A from `main@1d0c0b424a6be8afb97f9eadc5f0ad0f63366f78`; no CR-14 runtime file changed after code head `8309ec16`. Final head `9c0d067d` passed exact-head CI before merge.

## CR-10A production release evidence — 2026-12-02

- Final corrected code head: `2de2e7c73059e89d2ef1dade83253b527c65df22`.
- Exact-head compatibility `46922775381` PASS; isolated DR `46922775529` PASS.
- Replacement PR #69 merged as `f4587fa911f5d0ee8f888e61bcc3d7d9cf175f91`; PR #68 is superseded/closed unmerged due exact-head CI-trigger recovery only.
- Vercel: no frontend deployment for final head or merge SHA; no Preview/manual redeploy used.
- Render: exactly one production deploy `dep-dc8465psrm7s73b0jbl0`, status LIVE.
- Render build SUCCESS; startup validated 20 migrations and confirmed Flyway V18 with no migration necessary; no deployment error logs.
- Actuator still exposes only one endpoint under the production default, preserving health-only management exposure.
- CR-10A did **not** enable metrics/Prometheus production exposure; do not widen exposure merely to inspect pilot gauges.
- No new secret, paid provider, schema migration, public analytics endpoint, EOP/IAM work or multi-host pilot change.

## CR-10A pilot analytics operations policy — 2026-12-02

- CR-10A introduces no public analytics route and no new secret.
- Pilot gauges live behind the existing Actuator metrics surface. Production defaults remain `management.endpoints.web.exposure.include=health` unless operators explicitly opt in through `APP_OBSERVABILITY_ENDPOINTS`.
- Do not enable broader metrics exposure merely to test CR-10A in production; exact-head PostgreSQL integration tests are the correctness gate.
- When pilot monitoring is intentionally enabled later, scrape only aggregate `sports.pilot.*` plus the existing reliability metrics; do not add Player/session identifiers as tags.
- Backend-only release expectation: Vercel frontend build should be skipped/canceled by the Ignored Build Step; Render should deploy the merged backend exactly once.
- No provider upgrade, paid monitoring service, EOP/IAM or multi-host pilot is authorized by this slice.

## CR-05B2 production release evidence — 2026-12-02

- Main/application merge: `80a3b569b4f481a43edba95bddff093b242889a6` (PR #66).
- Exact-head CI `46919119000`: dependency audits, frontend lint/full tests/build, Chromium+WebKit and backend full regression PASS; DR `46919119145` PASS.
- Exactly one Preview: `dpl_FB2Uf4Afxsr38RcJhKsxzG5TpQDe` READY.
- Exactly one automatic production deployment: `dpl_BdEWm1sPV6t343eZiJR4X3TSGj8i` READY.
- Canonical `/`, `/players`, `/player-app` and Player manifest returned HTTP 200; Player manifest remains `id=/player-app`, `start_url=/player-app`; production runtime-error scan returned 0.
- Render correctly did not redeploy; backend remains LIVE on `dep-dc82r4sipgvc73e890bg`; Flyway remains V18.
- Vercel quota discipline was preserved: no duplicate Preview and no manual production redeploy.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## CR-05B1 production release evidence — 2026-12-02

- Main/merge: `2abc6549a71251374ae8e0956ee0019b1bc168ac`.
- Vercel production: `dpl_Ej3acx4N7LY9ryQ8zCH2UWvAFvRv` READY; no manual production redeploy.
- Canonical Host root, Player management, Player app and manifest: HTTP 200.
- Player Detail lazy asset `PlayerDetailPage-HOSNqPqt.js`: HTTP 200.
- Runtime-error scan: clean.
- Render unchanged/LIVE on `dep-dc82r4sipgvc73e890bg`; Flyway V18.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## CR-05B1 frontend release policy — 2026-12-02

- Frontend-only Player Detail state-management cleanup; no backend, Flyway, DB or EOP/IAM change.
- Exact code head `5397b86664455130756f0522dee095dfebb15015`; shared compatibility `46914925107` PASS.
- One Preview only: `dpl_96jaEi336fZs8CGqy1U6xGebsNho` READY; route/manifest/lazy Player Detail asset smoke PASS.
- Do not create another Preview for this batch.
- After final docs CI, merge once; observe automatic Vercel production deployment and do not manually redeploy Render.
- Production acceptance: `/`, `/players`, `/player-app`, Player manifest and Player Detail lazy asset HTTP 200; checked runtime errors 0; Render unchanged/LIVE.

## CR-09A production release evidence — 2026-12-02

- Main/merge: `a3785f2525d1d93c44d55f085fd58491c69aff46`.
- Vercel production: `dpl_58DU5cuczFcwhEdnwXfxG4k6Tg66` READY; no manual production redeploy.
- Canonical Host root, Player app, Session Setup route and Player manifest: HTTP 200.
- Session Setup lazy asset `SessionSetupPage-DncAHLN-.js`: HTTP 200 and exact retry/pending markers present.
- Runtime-error scan: clean.
- Render: unchanged/LIVE on `dep-dc82r4sipgvc73e890bg`; this was a frontend/docs-only release.
- Flyway: V18.
- EOP/IAM: `DEFERRED_EOP_INTEGRATION`.

## CR-09A frontend release policy — 2026-12-02

- Frontend-only Host UX slice; no backend, Flyway, production DB or EOP/IAM change.
- Exact code head `8e9db7bbe543e2e2a72bc9a7f4500414ba8f20da` passed shared compatibility run `46911982643`.
- Exactly one manual Preview was required because Git integration had no Preview record for the exact code SHA: `dpl_Ep3xfLW5JJgzEPreXuuZ3Fk297Xj` READY.
- Preview route/manifest/security-header/lazy-chunk smoke PASS.
- Do not create another CR-09A Preview.
- After final docs CI, merge once and observe the automatic Vercel production deployment.
- Render must not be manually redeployed for this frontend-only batch.
- Production acceptance: canonical `/`, `/player-app`, `/sessions/new`, Player manifest and Session Setup lazy chunk HTTP 200; runtime-error scan clean.
- Vercel rolling 24-hour audit before release: 65 records = 52 READY + 13 CANCELED, with 0 QUEUED/BUILDING/ERROR; this is not an authoritative remaining-quota counter.

## CR-08B production verification — 2026-12-02

- PR #61 merged as `d9afdd75822362816be58bcb3d834ba5ebac2a4f`.
- Render `dep-dc82r4sipgvc73e890bg` reached LIVE after the automatic test-only rebuild; no manual redeploy.
- Vercel production record for the test/docs-only merge was canceled by the frontend ignored-build rule.
- Flyway remains V18; no runtime/API/schema/frontend behavior change was introduced by CR-08B.

## CR-08B test-only release policy — 2026-12-02

- CR-08B modifies finance regression tests and canonical documentation only.
- No Vercel Preview is required; branch frontend deployment count is 0.
- No production database mutation, Flyway change or business/runtime API change is allowed.
- Merge may still cause Render to rebuild because the service watches `backend/`; if so, treat it as deployment noise, verify normal startup/health and do not manually redeploy.
- Code gate `46902763911`: backend 769 PASS, frontend/browser PASS.
- Final docs commit triggers compatibility + DR; both must pass before merge.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## CR-08A test-only release policy — 2026-12-02

- CR-08A changes backend integration tests and canonical documentation only.
- No Vercel Preview is required because `frontend/` is unchanged; observed branch deployment count remains 0.
- No production database mutation is allowed.
- No Flyway/runtime API change exists, so a production backend release is not required by product behavior; if Render auto-deploy reacts to the backend test-path merge, treat it as deployment noise and verify health without triggering another redeploy.
- Final CR-08A rebased CI `46900882600` and DR `46900882800` passed; PR #58 merged as `b8e9b0dc9521485d1e28db05350ae4278a130848`. Render `dep-dc82ig0u01pc73b2hdqg` auto-deployed the test-only merge and reached LIVE; no manual redeploy was used.
- EOP/IAM remains deferred.

## CR-05A production release evidence — 2026-12-02

Production evidence:
- PR #57 merged as `be58adb109e7233c2fe68fd1d17107e9fafe64d4`;
- exact-code compatibility `46895875702` PASS: backend **763 tests**, frontend **537/537 tests across 68 files**, lint/build, Chromium and WebKit;
- isolated DR `46895875809` PASS through Flyway V18;
- same-code Preview concurrency race created two READY records for `f6e739ac0aa7766478470d7fa68c0be9e336fce2`: `dpl_8dSKoDKZLdq8sD5BaQzrBXNbuEe2` and `dpl_HrY16UMprhjMXx4EHhXGhif9LnN7`; both passed route/asset smoke and **no further Preview is permitted** for CR-05A;
- Vercel production `dpl_4pLiNHmyCL9nwNTfUYHLLaaeYvML` is READY on the exact merge SHA;
- canonical `/`, `/player-app` and Player manifest return HTTP 200; manifest keeps `start_url=/player-app` and standalone display;
- production main `main-DVPhvgD1.js` is about **273.5 kB** and references lazy route assets; Live Session, Player Session, Player PWA and Session Setup chunks each return HTTP 200 JavaScript;
- checked Vercel runtime errors: **0**;
- Render correctly did **not** redeploy this frontend/docs-only release and remains LIVE on CR-04A `dep-dc81t967bikc73dcfcsg`;
- Flyway remains **V18**.

Release discipline note:
- two same-code Preview records exist because parallel evidence work overlapped; this is recorded as a race, not repeated intentionally;
- production was automatic from Git merge;
- no manual Render deployment was triggered for the frontend-only batch.

## CR-05A frontend performance release policy — 2026-12-02

- Baseline monolithic JS: 656.08 kB minified / 195.86 kB gzip.
- Measure output from the actual Vite production build; do not raise `chunkSizeWarningLimit`.
- Create at most one exact-code Preview after CI passes.
- Production release is frontend-only unless source diff proves otherwise; Render must not be manually redeployed for frontend-only CR-05A.
- Smoke root, Player PWA route/manifest and lazy route asset availability on Preview/production.
- Slow-network behavior must show the shared accessible loading fallback rather than a blank route.

CR-05A release gate:
- exact code CI `46895875702` PASS;
- exactly one Preview `dpl_8dSKoDKZLdq8sD5BaQzrBXNbuEe2` READY;
- Preview routes `/`, `/player-app`, `/sessions/new` HTTP 200;
- Player PWA manifest remains `/player-manifest.webmanifest`;
- generated main + Live Session + Player Session JS assets return HTTP 200 JavaScript;
- Preview chunk sizes independently confirm no JS chunk >500 kB.


## CR-04A production release evidence — 2026-12-02

Production evidence:
- PR #55 merged as `0caaa987e982ed74e5a77a0cd8b69cee9b958383`;
- final-head Player PWA Compatibility `46892663242`: backend full regression, frontend lint/full tests/build and Chromium+WebKit PASS;
- final-head CR DR Restore Drill `46892663236`: PASS;
- Vercel production `dpl_6e5iXPdWXJc1R3KU8HkasjvWPsFM`: READY on exact merge SHA; canonical `/` and `/player-app` HTTP 200; runtime-error query found no Vercel runtime errors;
- production bundle `main-BUJ9tS6B.js` contains the telemetry endpoint and bounded error/route markers; Player manifest remains `start_url=/player-app`, standalone;
- Render `dep-dc81t967bikc73dcfcsg`: LIVE on exact merge SHA; startup has no error-level logs in checked window;
- production startup validated 20 Flyway migrations and confirmed current schema version **V18**, no migration required.

No manual redeploy was used. The release used the one exact-code Preview and automatic production deployments only.

## CR-04A Preview release evidence — 2026-12-02

Exact-code evidence:
- code head `429de486538047540e6fb68d3f21dcfc03f4ac65`;
- Player PWA Compatibility `46891967602`: backend full regression PASS, frontend lint/full tests/build PASS, Chromium+WebKit PASS;
- CR DR Restore Drill `46891967445`: PASS through Flyway V18;
- one Preview only: `dpl_GqYndMCNgEX5Lho9R5TwZPEUYRXg` READY;
- Preview `/` and `/player-app`: HTTP 200; Player manifest keeps `start_url=/player-app`, standalone display and expected icons;
- Preview document headers retain CSP, no-referrer, DENY frame policy, nosniff and `Permissions-Policy: camera=(self)`;
- bundle `main-DsL-oN6A.js` contains the telemetry endpoint and bounded `WINDOW_ERROR`, `UNHANDLED_REJECTION`, `PLAYER_CAPABILITY` markers.

No second Preview or manual redeploy was created. Backend telemetry is not claimed live until the merge SHA reaches Render.

## CR-04A thresholds and incident triage — 2026-12-02

Defaults:
- frontend telemetry intake: 30 reports/client/minute, 10,000 tracked client keys;
- alert threshold: 5 frontend runtime errors per 60-second observability interval;
- payload: enum kind + enum route group only.

When `FRONTEND_RUNTIME_ERROR_SPIKE` appears: correlate the release SHA with HTTP 5xx/p95, Hikari pending, SSE rejection, Push and TurnCall signals; inspect only aggregate route-group metrics; reproduce in Preview/staging; avoid repeated production deploys. External alert delivery is not claimed in CR-04A.

## CR-03E production deployment — 2026-12-02

- Main: `fd26439108de99b5db01aa1d36c9d04650a9d2bd`.
- Render: `dep-dc81asajnfac73b0a0kg` LIVE; build SUCCESS; PostgreSQL/Supabase connection PASS; 20 migrations validated; schema V18 up to date; Tomcat started on port 10000.
- Vercel: `dpl_4K9o8bpvvMYutNMzexf96joAohF2` CANCELED before frontend build.
- Production startup log window contains no `springdoc`, `swagger`, or `api-docs` lines. The prior default-enabled documentation warnings are absent.
- Keep `APP_SPRINGDOC_API_DOCS_ENABLED` and `APP_SPRINGDOC_SWAGGER_UI_ENABLED` unset/false in deployed runtime unless documentation exposure is intentionally approved.

## CR-03E SpringDoc deployment policy — 2026-12-02

Default deployed-runtime policy:

```text
APP_SPRINGDOC_API_DOCS_ENABLED=false
APP_SPRINGDOC_SWAGGER_UI_ENABLED=false
```

These are application defaults; the variables need to be set only when intentionally overriding the default. Local/dev can explicitly set either value to `true` when API documentation is required.

Release rules:
- backend-only slice: do not create a manual Vercel Preview;
- exact-head/final-head compatibility CI must pass before merge;
- observe the single automatic Render deployment after merge;
- verify PostgreSQL/Flyway V18 and application startup;
- verify Render startup no longer emits SpringDoc warnings that `/v3/api-docs` or `/swagger-ui.html` are enabled by default;
- do not change EOP/IAM, business routes or database schema in this slice.

## CR-03D production deployment — 2026-12-02

- Main: `63fea91044a0250cbc425315cb307cbfb5739b73`.
- Render: `dep-dc813t3rjlhs73c2p4u0` LIVE; build SUCCESS; app started on port 10000; production PostgreSQL connection succeeded; 20 migrations validated; public schema V18 is up to date.
- Vercel: backend-only merge record `dpl_1GzoeCVszU5d1HfofVkVya5vJWiU` CANCELED by the Ignored Build Step before frontend build.
- First observability sample after startup: HTTP sample empty, DB pending 0, push failures 0, TurnCall overdue 0, Player/Host SSE rejected 0.
- Do not generate abusive production requests merely to observe 429. Functional rejection semantics are covered by exact-head CI.
- Current Render service is one instance. Before horizontal scale, replace/coordinate local limiter counters with a shared store.

### CR-03E operational finding
Render startup emitted explicit SpringDoc warnings that `/v3/api-docs` and `/swagger-ui.html` are enabled by default. Deployed runtime should disable both by default, with explicit opt-in only where API documentation is intentionally required.

## CR-03D Player capability rate-limit operations — 2026-12-02

Current production topology:
- Render service `sports-session-platform-api`: Free plan, **1 instance**;
- therefore the in-memory limiter provides exact service-wide counts only for the current tier.

Configuration:
- `APP_PLAYER_CAPABILITY_RATE_LIMIT_ENABLED=true`
- `APP_PLAYER_CAPABILITY_TRUST_FORWARDED_FOR=true` on Render
- `APP_PLAYER_CAPABILITY_CLIENT_PER_MINUTE=6000`
- `APP_PLAYER_CAPABILITY_READ_PER_MINUTE=240`
- `APP_PLAYER_CAPABILITY_MUTATION_PER_MINUTE=60`
- `APP_PLAYER_CAPABILITY_SSE_PER_MINUTE=30`
- `APP_PLAYER_CAPABILITY_RATE_LIMIT_MAX_KEYS=20000`

Operational rules:
- use the first `X-Forwarded-For` address only behind the trusted Render ingress; disable forwarded-header trust in a deployment topology where callers can reach the app directly without a trusted proxy;
- 429 responses carry `Retry-After` and a sanitized Player capability path;
- monitor `sports.security.rate_limit.rejected{bucket=read|mutation|sse|client|capacity}`;
- frequent `capacity` rejections indicate key-space pressure and require investigation, not an automatic increase;
- restarts/deploys reset in-memory windows;
- **before increasing Render to more than one instance**, replace/coordinate the limiter with a shared counter store; otherwise every instance enforces its own independent allowance;
- do not purchase Redis/Key Value or upgrade infrastructure solely for this slice without explicit need/cost review.

Deployment:
- CR-03D is backend-only: do not manually create a Vercel Preview;
- exact-head CI must pass before merge;
- after merge, observe the single automatic Render deployment and verify startup/Flyway/health/rejection metrics without generating abusive production traffic.

Pre-merge release gate:
- exact head `202bf3be190cb6696fb8429ee159a50b524dd851`;
- compatibility Actions `46881976457` PASS across backend 756, frontend 525, build and Chromium/WebKit;
- DR Actions `46881976552` PASS through V18;
- Vercel head has 0 deployments; keep it that way because this is backend-only.

## CR-03C production deployment — 2026-12-02

- Application release SHA: `21fe60ef59e13f4e6b5e50b004d13e6da2a53f86` (PR #48).
- Vercel production: `dpl_CcjSdpvaydnr8EzFcScYEDfRdWdB` READY; canonical Host/Player/manifests HTTP 200; CSP, X-Frame-Options, Referrer-Policy, nosniff and `camera=(self)` policy observed; runtime errors 0 in checked window.
- Render production: `dep-dc80lttg1s2s738lscug` LIVE; Docker build SUCCESS; production PostgreSQL connection succeeded; Flyway validated 20 migrations and reported public schema V18 up to date.
- Render service currently exposes no configured Render health-check path in connected service metadata; do not infer a configured `/api/health` platform check from historical setup notes.
- No database migration was introduced by CR-03C.
- Vercel rolling workspace record count is operational telemetry only, not an authoritative remaining-quota counter. Keep one-Preview/one-production discipline for frontend-changing batches.

## CR-03C Vercel document-header policy — 2026-12-02

`frontend/vercel.json` must keep all existing rewrites:
- `/player-app -> /player.html`;
- `/player-session/:token -> /player.html`;
- fallback Host SPA `/(.*) -> /index.html`.

Document headers are additive:
- `X-Content-Type-Options: nosniff`;
- `Referrer-Policy: no-referrer`;
- `X-Frame-Options: DENY`;
- `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=()`;
- `Content-Security-Policy: frame-ancestors 'none'; object-src 'none'; base-uri 'self'`.

Do not set `camera=()`: physical iPhone/Android QR scanning remains an explicit product requirement. Preview routing/PWA smoke is mandatory before merge because this batch changes Vercel response configuration.

## CR-03B production deployment — 2026-12-02

- Main: `8a60dba686377bd1fe4619048de51da367fba27a`.
- Render deploy: `dep-dc80dhk0916s739r0j7g` — LIVE / deploy succeeded.
- Render image build: SUCCESS; application started successfully.
- Production PostgreSQL connection: PASS; Flyway validated 20 migrations and reported current schema V18 / no migration necessary.
- Vercel merge record `dpl_CVfP6p3CJjC7vXG2RKw9upU3Nu72` was CANCELED by Ignored Build Step because the batch contained no frontend changes.
- Production raw response-header inspection is not available through the current connector path. Do not label the exact header values runtime-smoked until an HTTP-capable probe observes them.
- No manual Render redeploy and no manual Vercel deployment were triggered.

## CR-03B operational security headers — 2026-12-02

The backend adds headers at the application layer for `/api/**`, so behavior is consistent behind Render and does not depend on proxy defaults.

Expected headers:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: no-referrer`
- `X-XSS-Protection: 0`
- `Permissions-Policy: geolocation=(), microphone=(), payment=(), usb=()`

Player capability routes additionally return `Cache-Control: no-store`; Player SSE includes `no-cache, no-transform`. Do not add CDN caching for token-bearing Player responses.

No new secret, environment variable, database migration or paid service is required. Backend release evidence is required after merge because this slice changes API response headers. Vercel should remain skipped/canceled because no frontend file changes.

## CR-02 Backup / Restore / Disaster Recovery runbook — 2026-12-02

### Provider status

The Supabase connector available in this session exposes WordSky data, not the Sports production database. Sports managed backup/PITR status is `UNVERIFIED_PROVIDER_ACCESS`. No unrelated project is used as a substitute.

Current Supabase guidance distinguishes provider backups from independent logical backups: paid projects receive scheduled provider backups, while Free-tier projects should regularly export their data and retain copies off-site. This CR slice does not purchase or enable PITR.

Sports currently does not depend on Supabase Auth/Storage. Its independent logical DR artifact is deliberately scoped to PostgreSQL `public`, the Flyway-owned application schema.

### Pilot DR objectives

- RPO: **24 hours**.
- RTO: **4 hours**.
- Intended independent-backup cadence once Sports provider access/storage are configured: at least daily.
- Initial retention target: 7 verified daily logical copies outside the production database account where practical.
- Reassess from real pilot volume, outage tolerance and CR-11 cost evidence.

### Logical backup

Run only on a trusted workstation/runner with PostgreSQL client tools compatible with the server. Provide credentials through environment variables and never commit them.

```bash
export PGHOST='<sports database host>'
export PGPORT='5432'
export PGDATABASE='postgres'
export PGUSER='<database user>'
export PGPASSWORD='<secret>'
export PGSSLMODE='require'

bash scripts/dr/backup-logical.sh /secure/offsite/path
```

Each private backup directory contains `sports-public.dump`, source row counts, a schema signature, metadata and `manifest.sha256`.

### Isolated restore drill

The restore script rejects non-local/non-`sports-dr-*` hosts and requires a database name containing `drill`, `restore`, `sandbox` or `test`.

```bash
export DRILL_ACK='RESTORE_TO_ISOLATED_DATABASE_ONLY'
export DRILL_PGHOST='127.0.0.1'
export DRILL_PGPORT='5432'
export DRILL_PGDATABASE='sports_restore_drill'
export DRILL_PGUSER='postgres'
export DRILL_PGPASSWORD='<local password>'
export DRILL_PGSSLMODE='disable'

bash scripts/dr/restore-isolated.sh /secure/offsite/path/sports-<timestamp>
EXPECTED_FLYWAY_VERSION=18 \
  bash scripts/dr/verify-restore.sh /secure/offsite/path/sports-<timestamp>
```

### Recovery sequence

1. Stop writes and preserve incident evidence.
2. Determine incident time and acceptable RPO loss.
3. Choose the latest checksum-verified backup before corruption/loss.
4. Restore to isolated replacement infrastructure first.
5. Validate checksum, schema signature, row counts, Flyway and application smoke.
6. Review the replacement before any traffic cutover. Never overwrite production as a drill.
7. Record observed RPO/RTO and update the runbook.

### Automation status

The backup command is automation-ready, but no production schedule or storage credential is committed. Scheduling remains `BLOCKED_PROVIDER_ACCESS` until the Sports database and approved off-site destination are available. The GitHub Actions DR workflow uses disposable PostgreSQL only and publishes no backup artifact.

## Sports Independent Readiness operational audit — 2026-12-02

- Baseline main: `b2775cbcc7c4731fe3310d6ccfcf74ec7a1c25ba`.
- Vercel Sports frontend: Hobby. Rolling 24-hour history at audit: 62 = 57 READY + 2 ERROR + 3 CANCELED; 0 QUEUED/BUILDING. This is not an authoritative remaining-quota counter.
- Checked 1-hour Vercel runtime-error window: clean.
- Render production backend: `dep-dc7ugp9srm7s73an27u0` LIVE, Free plan, one instance.
- Flyway head: V18.
- Ignored Build Step remains active: non-frontend changes cancel before build; frontend-changing CR batches still build normally.
- No repository backup/restore script or verified DR drill exists yet; CR-02 must restore only to an isolated target.
- Load harness production deny-list remains mandatory; CR-06 does not load-test production.

## Vercel docs/backend-only deployment suppression — 2026-12-02

Observed after PR #40:
- `enableAffectedProjectsDeployments=true` successfully avoided a docs-only Preview on the PR branch, but the docs-only merge to `main` still created production deployment `dpl_71X6jvfbtBJYhTDRETWnKivoc7FF`.
- That production deployment completed READY before cancellation could stop it. No frontend application files changed, so this was avoidable deployment noise.
- Render did not redeploy for the same docs-only merge.

Root-cause mitigation:
- Keep affected-project deployments enabled.
- Add a Vercel **Ignored Build Step** that compares only `frontend/` between the previous successful deployment SHA and the current SHA.
- On a branch's first deployment, where `VERCEL_GIT_PREVIOUS_SHA` is empty, compare the current SHA with its parent instead.
- Exit semantics follow Vercel: quiet/no frontend diff -> exit 0 -> skip; frontend diff -> exit 1 -> build.
- Command configured on project `sports-session-platform-web`:

```sh
BASE="${VERCEL_GIT_PREVIOUS_SHA:-${VERCEL_GIT_COMMIT_SHA}^}"; git -C "$(git rev-parse --show-toplevel)" diff --quiet "$BASE" "$VERCEL_GIT_COMMIT_SHA" -- frontend/
```

Acceptance:
- this docs-only branch must not create a Vercel Preview;
- after merge, the docs-only merge SHA must not create a Vercel production build;
- any future change under `frontend/` must still build normally.

### Ignored Build Step safety correction during CR-03A

The earlier first-branch fallback compared only the current commit with its parent. That is unsafe for a branch whose frontend change is followed by a docs-only commit before the first Preview, because the frontend delta can be missed.

The configured command now:
- uses `VERCEL_GIT_PREVIOUS_SHA` after a successful branch deployment;
- otherwise fetches `origin/main` and compares the full branch from `merge-base(current, origin/main)`;
- scopes the pathspec explicitly to repository-root `frontend/`;
- fails safe to **build** if the base cannot be resolved.

This preserves docs/backend-only skipping without allowing multi-commit frontend changes to be skipped accidentally.

## Current release, deployment-noise and quota checkpoint — 2026-12-02

- Current main: `4f257a835d64eeb55e0f565ddde39dbf3c9f85c4` (P2.4 / PR #39).
- Frontend production: Vercel `dpl_HsNCqFZVyasSt9X3Kp6777V9Cr3q` READY for exact merge SHA.
- Backend production: Render `dep-dc7ugp9srm7s73an27u0` LIVE; P2.4 had no backend/schema/API delta.
- Current verified Flyway head: **V18**.
- Vercel workspace observed through connector: **Hobby**.
- Project deployment records in the checked rolling 24-hour window: **80 total** = 70 READY + 2 ERROR + 8 CANCELED; 22 production-targeted; 0 QUEUED and 0 BUILDING.
- Deployment-record count is **not** Vercel's authoritative enforcement counter; do not infer an exact remaining quota from 80.
- This repository has independent `frontend/`, `backend/` and `docs/` areas while the Vercel project serves only the frontend. Non-frontend Git changes have previously created avoidable deployment records.
- Vercel setting `enableAffectedProjectsDeployments=true` was accepted after dependency review. It should skip Git deployments when the frontend root/dependency graph is unaffected.
- Do not create a synthetic push to test the setting. Evidence the skip on the next natural docs/backend-only change; if a build still appears, inspect project root/dependency detection before adding a custom Ignored Build Step.
- Do not manual-redeploy when Git integration already owns the release.

## P0.6 full-regression CI/release policy — 2026-12-02

- Workflow: `.github/workflows/pwa-player-compat.yml`.
- Backend trigger scope: `backend/**`; backend gate: Java 25 + `mvn -B -ntp clean verify`.
- Frontend install/lint/full tests/build and Chromium+WebKit Player PWA simulation remain required.
- Migration test head is **V18**; P0.6 adds no production migration.
- Release discipline: exact-head CI -> exactly one hosted Preview -> merge -> observe automatic production deploy -> smoke.
- No redundant manual Vercel/Render redeploy loops.

Source baseline: [main 4f257a8](https://github.com/vonghiazzz/sports-session-platform/tree/4f257a835d64eeb55e0f565ddde39dbf3c9f85c4), P2.4 production verified. Historical records below are dated snapshots; current task status belongs in [Master Plan](./01_MASTER_PLAN.md).

---

## Deployment runbook and current operational checkpoint

# Deployment — Render + Vercel + Supabase

## Operational checkpoint — 2026-12-02

- Last audited main release: `4f257a835d64eeb55e0f565ddde39dbf3c9f85c4` (PR #39). Vercel `dpl_HsNCqFZVyasSt9X3Kp6777V9Cr3q` is READY for the exact merge SHA; Render `dep-dc7ugp9srm7s73an27u0` remains LIVE because P2.4 is frontend-only; Flyway remains V18.
- Production canonical frontend: https://sports-session-platform-web.vercel.app
- Metrics and Prometheus export opt-in; public health only by default. Monitor HTTP errors/latency, Hikari saturation, SSE connections/rejections, Push outcomes and actionable TurnCall overdue.
- SSE: Player cap 1,000/process and 3/participant; Host cap 200/process and 5/session; default heartbeat 20s, emitter timeout 30m. These are configured ceilings, not measured production capacity. Retain polling fallback and account for long-lived proxy connections.
- Load testing must target isolated staging, never production by default. See [P0.5 evidence](./03_TESTING_AND_QUALITY.md).
- Release discipline: test in sandbox, final commit, CI, one hosted Preview where needed, merge only after gates pass, one automatic production release and smoke. Affected-project deployment skipping is enabled for the frontend project; verify its behavior from natural docs/backend-only changes rather than synthetic deployments.
- PR #30 merged into main at `a56e3bd89dbc7d1f4bf5a4364efc270ff2aa369a`. Exact-head CI [46834272434](https://github.com/vonghiazzz/sports-session-platform/actions/runs/46834272434) PASS; Vercel Preview `dpl_G2gxTzANXPYzm2is8JgbmTyJFY8p` READY, `/` and `/player-app` returned HTTP 200. Vercel production `dpl_EpnsKrb7NCjBaFaGzhcjvnFwJGVV` READY for merge SHA; canonical `/` and `/player-app` returned HTTP 200. Render deployment and production functional matchmaking acceptance remain UNVERIFIED; Render connector requires workspace confirmation. No production data was changed by these smoke checks. See [Master Plan](./01_MASTER_PLAN.md).
- Backup/restore and horizontal scaling require separate verified runbooks and drills before commercial readiness; do not infer that they have passed from this deployment guide.


## 1. Architecture

```text
Browser
  -> Vercel (React + Vite SPA)
  -> Render Web Service (Spring Boot REST API)
  -> Supabase PostgreSQL (Session Pooler, SSL)
```

The browser never receives database credentials and never connects directly to
PostgreSQL. Only the Render backend connects to Supabase. The Vercel build gets
only public configuration such as the Render origin and the Web Push public key.

Production deploys use `main`. Development remains on feature branches until
verification, commit/push, and PR merge are complete:

```text
feature branch -> verification -> commit/push -> merge PR into main
               -> Render and Vercel auto-deploy main
```

## 2. Prerequisites

- GitHub access to `vonghiazzz/sports-session-platform`.
- Supabase, Render, and Vercel accounts.
- A reviewed merge into `main`; do not point production services at an
  unfinished feature branch.
- The Render and Vercel production URLs do not belong in source control.

## 3. Supabase Setup

1. Create a Supabase project and retain the database password in a password
   manager.
2. In the project **Connect** dialog, select **Session pooler**.
3. Copy the exact host, port, database, and username shown by Supabase. Shared
   Session Pooler normally uses port `5432`, database `postgres`, and username
   `postgres.<project-ref>`.
4. Convert the connection details to this JDBC form:

   ```text
   jdbc:postgresql://<SESSION_POOLER_HOST>:5432/postgres?sslmode=require
   ```

5. Do not create application tables manually. On the first backend startup,
   Flyway validates and applies immutable migrations; the current verified production schema head is V18. Hibernate
   then validates the resulting schema.

V8 calls PostgreSQL core function `gen_random_uuid()`. Current PostgreSQL
provides it without requiring `uuid-ossp`; the project migrations require no
manual Supabase extension enablement. The migrations also use supported CHECK
constraints, partial indexes, and a sequence.

Do not use a Supabase anon key, service-role key, or Supabase HTTP API URL as a
JDBC credential.

## 4. Render Backend Setup

Create a **Web Service** from the GitHub repository with these exact settings:

| Field | Value |
|---|---|
| Name | `sports-session-platform-api` (suggested) |
| Branch | `main` |
| Root Directory | `backend` |
| Runtime | `Docker` |
| Dockerfile | `Dockerfile` relative to the backend root |
| Compute | Free is acceptable for MVP testing |
| Health Check Path | `/api/health` |

Do not select Node, Yarn, or `yarn start`. The Dockerfile builds the Maven
project using Java 25 and starts the executable Spring Boot JAR. Render injects
`PORT`; Spring listens on `${PORT}` and otherwise defaults locally to `8080`.
No explicit `server.address` is set, so embedded Tomcat binds externally rather
than only to `127.0.0.1`.

## 5. Render Environment Variables

Add these keys in Render. Values below are placeholders only:

```text
SPRING_DATASOURCE_URL=jdbc:postgresql://<SESSION_POOLER_HOST>:5432/postgres?sslmode=require
SPRING_DATASOURCE_USERNAME=postgres.<PROJECT_REF>
SPRING_DATASOURCE_PASSWORD=<SUPABASE_DATABASE_PASSWORD>
APP_CORS_ALLOWED_ORIGINS=https://<VERCEL_PRODUCTION_DOMAIN>
```

`APP_CORS_ALLOWED_ORIGINS` accepts a comma-separated allow-list when more than
one exact trusted origin is required. Never use `*`. Render supplies `PORT`
automatically; it does not need a dashboard value.

Player turn delivery defaults to disabled. To enable it after the reviewed
release, set these backend values in Render:

```text
APP_WEB_PUSH_ENABLED=true
APP_WEB_PUSH_PUBLIC_KEY=<BASE64URL_UNCOMPRESSED_P256_PUBLIC_KEY>
APP_WEB_PUSH_PRIVATE_KEY=<BASE64URL_32_BYTE_P256_PRIVATE_KEY>
APP_WEB_PUSH_SUBJECT=<MAILTO_OR_HTTPS_CONTACT_URI>
```

The backend validates the key pair and subject at startup when delivery is
enabled. Store the private key only in the backend environment. Keep the same
public key in the frontend build and backend. Leave delivery disabled when a
matching pair is unavailable. The gateway uses outbound HTTPS to Google FCM,
Mozilla Autopush, and Apple Push, with redirects disabled. Keep HTTP wire
logging disabled because provider requests carry subscription URLs and credentials.

## 6. Vercel Frontend Setup

Import the same GitHub repository into Vercel:

| Field | Value |
|---|---|
| Production Branch | `main` |
| Root Directory | `frontend` |
| Framework Preset | `Vite` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

Add this public build-time variable:

```text
VITE_API_BASE_URL=https://<RENDER_SERVICE_NAME>.onrender.com
VITE_WEB_PUSH_PUBLIC_KEY=<SAME_PUBLIC_VAPID_KEY_AS_RENDER>
```

Do not append `/api`; API clients already supply `/api/...`. Do not put a
database URL, password, service-role key, or private token in any `VITE_`
variable because Vite embeds those values in the browser bundle.

`frontend/vercel.json` rewrites browser routes to `index.html`, so direct loads
and refreshes of `/sessions/...`, `/player-session/...`, and `/players/...`
remain handled by React Router. Static files retain filesystem precedence.

## 7. CORS Finalization

After Vercel assigns the stable production URL:

1. Set Render `APP_CORS_ALLOWED_ORIGINS` to that exact origin, without a path
   or trailing slash, for example `https://<project>.vercel.app`.
2. Redeploy/restart the Render service so the environment value is loaded.
3. Verify a browser API request succeeds without a CORS error.

The backend allows only configured origins on `/api/**`, methods `GET`, `POST`,
`PUT`, `DELETE`, and preflight `OPTIONS`. It does not enable credential mode or
wildcard/reflected origins. Local development defaults to
`http://localhost:5173`.

## 8. Deployment Order

1. Create and collect the Supabase Session Pooler connection details.
2. Configure and deploy the Render backend from `main`.
3. Configure and deploy the Vercel frontend from `main` using the Render URL.
4. Put the final Vercel origin in Render CORS configuration and redeploy.
5. Run the production smoke test below.

## 9. Flyway Startup

An empty Supabase database is expected. Startup is:

```text
connect with SSL -> Flyway validate -> migrate V1..V10
                 -> Hibernate ddl-auto=validate -> application ready
```

Flyway is the only schema owner. Do not enable Hibernate `create` or `update`,
do not edit an applied migration, and do not create tables in the dashboard.
If a migration fails, fix the environment/permissions or ship a reviewed new
migration. Never rewrite V1–V10.

## 10. Smoke Test

1. Open Render logs and confirm Flyway applies/validates V1–V10.
2. Confirm Spring Boot reports the application started.
3. Request `GET https://<render-host>/api/health` and expect `{"status":"UP"}`.
4. Inspect Supabase Table Editor and confirm the application schema exists.
5. Open the Vercel frontend and confirm no browser CORS errors.
6. Create a Player and confirm `P000001` or the next Player code.
7. Create a Venue and Court.
8. Create and start a Session.
9. Directly open and refresh `/sessions/{sessionId}`; it must not return a
   Vercel 404.
10. Directly open and refresh `/player-session/{token}`.
11. Confirm created data persists in Supabase.
12. Restart/redeploy Render and confirm the same data remains available.

## 11. Redeploy / Rollback Basics

- Normal release: merge a reviewed PR into `main`; Render and Vercel
  auto-deploy that commit.
- Redeploy: use the provider dashboard for the same known-good commit.
- Application rollback: redeploy a previous compatible commit from the
  provider dashboard.
- Database migrations are forward-only. Do not roll back by editing V1–V10.
  Confirm schema compatibility before rolling application code backward.

## 12. Secret Handling

- Store database values only as Render secrets/environment variables.
- Store only public values in Vercel, including `VITE_API_BASE_URL` and
  `VITE_WEB_PUSH_PUBLIC_KEY`.
- Never commit `.env`, `.env.local`, `.env.production`, or `.env.*.local`.
- `frontend/.env.example` contains safe placeholders only.
- Do not paste passwords into tickets, pull requests, logs, screenshots, or
  chat.

## 13. Free-Tier Caveats

- A free Render service can cold-start after inactivity, so the first browser
  request may be noticeably slower and frontend polling can temporarily show a
  recoverable network error.
- Supabase and Vercel free-tier quotas and inactivity policies can change;
  monitor provider dashboards before a pilot.
- Free compute is suitable for MVP verification, not a production availability
  guarantee.


---

## Historical Push release boundaries and environment notes

## 9. Suggested Commit Boundaries

```text
docs(push): add player turn notification execution plan
feat(pwa): add player web app foundation
feat(push): add player notification subscription
feat(push): persist participant push subscriptions
feat(push): notify players when match starts
feat(push): open player view from notification
feat(push): add foreground turn alert
feat(push): notify players when next in queue
```

## 10. Production/Deployment Notes

Before PUSH-08:

- Re-verify Render backend service URL and `/api/health`.
- Re-verify Vercel production deployment.
- Re-verify `VITE_API_BASE_URL`.
- Re-verify `APP_CORS_ALLOWED_ORIGINS` includes the exact stable Vercel origin.
- Re-verify Sports Supabase database is active and Flyway schema is current.
- Add Web Push/VAPID secrets only to backend deployment environment.
- Only public VAPID material may be exposed to frontend.
- HTTPS is required for production service-worker/push behavior.

## Operational readiness gaps

Backup/restore drill, production-like 5,000-player capacity and horizontal scaling are not established by existing evidence. Preserve one final tested commit/Preview where needed; one production release after merge; no deliberate docs-only deployment. Automatic Git integration can still build. Do not modify credentials or production data for smoke tests without authorization.


## P2.2A deployment and migration notes (TESTING)

- V16 is additive: `session_finances.closed_at`, one participant-payment table, supporting uniqueness/FK/index, and an audit trigger/function.
- V1–V15 must remain checksum-stable. Do not edit historical migrations.
- Render applies V16 through normal Flyway startup after merge. Verify exact merge SHA, migration success, application startup, and health before treating backend release as verified.
- Vercel and Render deploy independently. The frontend therefore capability-gates P2.2A on the finance response containing `participantPayments`; this preserves Finance V1 if the frontend becomes visible before the V16 backend.
- Do not manually redeploy while an automatic deployment for the same merge is queued/building.
- Rollback is application-first; Flyway V16 is not automatically reversed. The prior application ignores the additive `closed_at` column/table. If rollback is needed after new settlement data exists, preserve the V16 schema/data and verify old-app compatibility before alias rollback.
- Do not use production participant/session records for destructive closeout testing. Production verification should use deployment SHA, migration/startup logs, read-only health, and normal operator smoke on existing non-destructive UI paths.


## P2.2B1 V17 deployment note

- V17 is additive and creates only the global `shuttle_catalog_presets` table plus case-insensitive unique-name index.
- No existing Finance row is rewritten or backfilled.
- No default catalog rows are seeded automatically; Host-created presets remain explicit product data.
- Historical Session Finance is snapshot-based, so application rollback can ignore V17 without changing existing finance semantics.


## P2.2B2A V18 deployment note

- V18 is additive: two nullable integer columns plus a consistency CHECK constraint on `session_finance_shuttle_items`.
- Historical rows require no backfill and remain valid with both inventory columns null.
- New application writes derived `used_pieces` when inventory is enabled, preserving the existing cost formula and rollback readability.
- The frontend inventory UI is capability-gated, so a Vercel-before-Render rollout does not send V18 fields to an older backend.
- Do not reverse V18 automatically during rollback; the prior application ignores the additive columns.


## P2.2B2A/B2B release checkpoint — 2026-12-02

- B2A production merge e668590140e33ef5e37ae2b506b6786a8cd6e7b9 is verified on both providers.
- Render deploy dep-dc7tu72jnfac73ar7so0 applied Flyway V18 and became LIVE; production health returned HTTP 200/UP.
- Vercel production deploy dpl_3vK3GkUCn92sYnG34KbnPPKPYVg7 is READY and the stable production alias serves the B2A inventory bundle.
- B2B is frontend-only and introduces no migration, environment variable, secret, hosting configuration, or backend runtime dependency.
- B2B release should therefore follow the normal quota-conscious path: one final tested push, exact-head CI, exactly one hosted Preview, merge, then observe automatic production deploys. Do not manually redeploy Render or Vercel for the same SHA.
- The CSV export is generated locally in the browser; no export file is persisted server-side and no production database write is triggered by export.


### P2.2B2B release candidate evidence
- PR #36 code head 05cacbae109fb6b3c6337e2248f2e78ffe37ba33 passed exact-head CI run 46849966642.
- Exactly one hosted Preview was created: dpl_43vYEYawp6kpo25Q2QYeLs4Xw6qJ, READY.
- Preview smoke returned HTTP 200 and verified the B2B frontend bundle markers.
- Next operation is merge, then observation of automatic provider deploys; no manual redeploy is authorized for the same SHA.


## P0.6 production / P2.3 operations checkpoint — 2026-12-02

- P0.6 merge 6aad85ac529973db44558818400464e8d31fd9ab is production verified on Vercel and Render.
- Vercel deployment dpl_5TkPDcpTmsLmRKNNWPJGrZtn7yiA is READY; Render deploy dep-dc7ugp9srm7s73an27u0 is LIVE.
- Backend /api/health returned HTTP 200/UP after cutover. Stable frontend returned HTTP 200. Vercel runtime errors and Render error logs were both 0 in the smoke window.
- P2.3 is frontend-only. Rebase it onto the P0.6 main and preserve one final feature commit; no Render/Vercel configuration, secret or deployment-protection change is required.
- After exact-head CI, allow only one hosted Preview for the rebased P2.3 head. Do not reuse an old-base Preview as final evidence.
- Torch, camera enumeration, haptics and photo-library behavior are progressive enhancements. Unsupported browser/device capabilities must fall back to camera scan, photo scan or manual link without blocking Player View.


## P2.3 release / P2.4 rollout checkpoint — 2026-12-02

P2.3:
- Vercel production `dpl_29QissAsT2Ggju2L15RZUfPFVpUn` is READY for `75f8b1f25bdf3fe98853d81422660322e3ba68b5`; runtime smoke and error scan passed.
- Backend was unchanged; Render remained LIVE and was not manually redeployed.

P2.4:
- frontend-only read/report feature; no secret, environment variable, hosting setting, database or migration change is required.
- rating-history reads occur only while the report panel is mounted, limiting extra API traffic to explicit Host use.
- CSV is local/browser-generated; print output is browser-native. No file storage or server-side PDF worker is required.
- release discipline remains exact-head CI -> exactly one Preview -> merge -> observe automatic production deploys -> smoke. Do not redeploy Render solely for a frontend-only main commit if Render does not auto-trigger.

P2.4 Preview quota incident:
- A manual Preview request and the Git-linked automatic Preview fired nearly simultaneously for code SHA `189c822791fa823dece2c8d4aebd10877ebecf53`, producing `dpl_AKV2HNZa4jvtV1dHRwkFwA5eNURd` and `dpl_5TLsKexRAZTUhbuK8jpxgfFjrfs6`.
- Both artifacts are READY and reference the same code SHA. Do not create another Preview for this batch.
- Future Git-linked branches should first observe whether the branch push already produced a Vercel Preview before invoking a manual deployment.

## CR-14 release/quota checkpoint (2026-12-03)

- Working branch: `feature/cr-14-host-operational-ux`.
- Base main: `f0a353d1af8e9ba0974066abc3e9a28e99cb6383`.
- GitHub Actions: no hosted run observed for the CR-14 exact head; do not bypass required CI.
- Vercel project: `sports-session-platform-web`.
- Vercel Git integration created 0 automatic branch Previews; one manual exact-code Preview was created only after CI and is READY.
- CR-14 has not created or promoted a Production deployment.
- Recent Production history demonstrates that documentation-only main commits can still create/cancel deployment attempts; therefore CR-14 stays batched and must avoid repeated main pushes/redeploys.

Release gate:
1. finalize one exact CR-14 head;
2. execute targeted and full regression;
3. verify required CI on that exact head;
4. inspect quota/deployment history;
5. create at most one useful Preview if needed for browser/mobile verification;
6. merge only after checks;
7. allow/perform one Production deployment for the merged exact release SHA;
8. run production smoke and runtime-error scan.

Never manually redeploy an SHA that already has a suitable automatic deployment.

