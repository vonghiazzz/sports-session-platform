# Sports Session Platform — Changelog and Decisions

## 2026-12-05 - Final isolated HTTPS UAT checkpoint

Feature commit: `c35955484b3f1553ba3bbdf1b1d79e159f212daf`.
Feature tree: `2b2aecf248947d74bf8bc4097e6977d6fe1a8807`.
Local branch: `integration/sports-online-uat`.
Remote/main baseline: `d52adf6eafb76027a32e5c1238024e48305f452f`.
Flyway V18; 39 cumulative feature paths; zero migration changes.
[PM authorization](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434470132); [Final feature build](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434524167).

- PM accepted corrected C/E/F regression and retained original
  failures; no old suite reruns.
- PM accepted separate H Player History and C Court Visibility
  QA and combined H/C assembly. Owner observed H5/5 and C5/5,
  but Notification0/5; overall 10/15 NOT PASS. [Original Owner UAT](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7433751684).
- Finance unified ledger accepted and integrated. H/C/E feature
  parent `c2867f1b673bad37daef5410d75295e696f6cc1e`;
  tree `4d64bb1e77f6449f9e0548b37fe5dc1f396dc1a4`.
  Mock early-click/receipt results do not close R04.
- P0 diagnostic interruption accepted as interruption only.
  Original marker, evidence and synthetic DB preserved.
  No automatic restart or fabricated trace.
- Host Match Result accepted 7/7 and integrated as exactly
  three files, 111 insertions/10 deletions. Winner and loser
  use authoritative outcome; paired scores optional,
  no fabricated 0-0 or inferred unresolved winner. [Host Result QA](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434451556).
- Final shipping tree independently matched; 39 cumulative
  paths, no migration and no QA-only overlay. [Final feature build](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434524167).
- PM granted conditional isolated HTTPS UAT deployment for
  synthetic data/test devices, subject to isolation, access,
  quota and cost gates. No production cutover. [PM authorization](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434470132).
- One documentation-only checkpoint after feature build.
  Historical release evidence remains unchanged.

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


## CR-15F/G — Draft UI and recovery hardening — 2026-12-03

Status: **IMPLEMENTED / CI_PENDING / PRODUCTION_PENDING**. CR-15F: consistent primary/secondary/danger/header actions, labels that distinguish local staging from database writes, one save-and-exit control, truthful status and last successful save time, visible summaries on collapsed setup sections, 10-draft pagination and normalized-title search, responsive cards and local resource deletion including dependent draft courts. CR-15G: prevent publishing on storage error, warn before leaving with unapplied text (browser beforeunload best effort), stop bulk selection on persistence failure, no-op revision check, stale deletion revision guard, validate stored resource requests, global browser Web Lock for publication when supported, release empty journal only after definitive rejection with no confirmed writes; preserve partial confirmed IDs and ambiguous lock. Tests cover storage quota, invalid draft, stale revision and deletion, bulk selection failure, collapsed summary, exit guard, search and pagination, no-write and reload across desktop/mobile Chromium/WebKit. Existing selected-only, duplicate validation, known-session retry, ambiguous result and planned/start regressions retained.

Limitations: local browser only; raw inline/bulk text not persisted until applied, browser navigation warning not guaranteed on mobile; Web Locks absent clients retain revision/checkpoint safeguards but cannot guarantee cross-tab atomicity; cross-device concurrency and server transaction/idempotency not solved. Unknown mutation still requires manual reconciliation. CR-15E deferred; no database/API/EOP/hosting changes. No production load. Exact-head CI and real UAT required.

CR-15A/B/C/D production verified via PR #92: main `5ffbed26ead5c78c54d89c6b527c7890a94cd278`, exact tested head `e2066c2e5a2639a928e9f9e311b8ee4953f1ef98`, Compatibility 47060860783 PASS (771 backend + 577 frontend), DR 47060860781 PASS, Vercel `dpl_CbqfBaE5EU44ojAWv2mNa6pR52vk` READY, HTTP 3/3. Physical/device UAT pending.


## CR-15A/B/C/D — Local session draft workspace — 2026-12-03

Status: **PRODUCTION_VERIFIED / REAL_UAT_PENDING** (PR #92; see latest evidence). Stable draft URLs; per-draft localStorage with revision, automatic persistence on input and selection, multiple drafts listed at Home, explicit discard only before publishing. New venue/court/player (single and bulk) staged locally using temporary IDs; no database write until confirmation. Selected resources only resolved to real IDs at publish, fresh validation and normalized-name collision check, preserve existing profiles/Rating. Create planned session or create-and-start; journal before non-idempotent resource/session creation, resume known IDs and reconcile allocations; unknown outcome locks blind retry across reload. Web Locks where supported; same-device storage only; no backend/schema changes, no cross-device sync or atomic server transaction. Local form inputs not yet applied and bulk text not committed to draft are not persisted. CR-15E deferred pending authenticated tenant boundary. Exact-head CI required; CR-06 paused. Previous CR-14J/K/L release da6d78f verified, 771 backend/570 frontend PASS, Vercel READY dpl_5VxhuJVFguQv3Sco4jSPp4ueVakr, real UAT pending.


## CR-14L — Shared section disclosures and simplified settlement — 2026-12-03

Status: **IMPLEMENTED / INTEGRATED_CI_PENDING**. Shared accessible disclosure retains mounted drafts and section labels; applied to Setup, Live Session court/player/status groups, Host control center, fair play, report sections, Player profile/list sections, Check-in roster, recent sessions and Player activity/install guidance. Default expanded; keep turn-call and notification alerts, QR, session lifecycle and dialog close controls visible; single-purpose pages do not require extra disclosure. Report print retains all content. Finance uses same control outside disabled fieldsets. Player/participant records have no gender field: Host explicitly assigns existing male/female rates or free in Nam/Nữ (paged, optional apply rate to unassigned); no guessing. Settlement shows read-only due plus editable paid and collect-full, retains 10-player pagination. Assigned rates update draft dues within this drawer; existing saved due is preserved unless explicitly reassigned. Fee group is not persisted independently; reopen retains actual saved dues, zero-due rows may need review again. No migration or API change. Block save on overpayment and close when nonzero fees have unresolved assignments. Tests include rate update, no owed input, paid preservation, closed ledger and independent disclosure. CR-14J/K/L together in PR #91; CR-06 remains paused; exact-head CI required. Earlier CR-14K test exposed disabled fieldset disclosure; fixed by moving disclosure controls outside fieldsets.


## CR-14K — Compact finance settlement and disclosure — 2026-12-03

Status: **IMPLEMENTED / INTEGRATED_CI_PENDING**. Finance settlement displays 10 participants per page in a bounded internal scroll area, with range/total and previous/next. All payment drafts, totals, save, close and CSV continue using the full roster. Six independent native disclosures (male/female fees, settlement, courts, shuttles, financial summary, shuttle analytics), initially expanded, collapse to title and chevron without losing drafts. Ledger navigation/disclosure remains usable read-only; save/close/export remain outside collapsed sections. Added 23-person pagination/draft/payload and read-only component regression, plus Chromium/WebKit disclosure and scroll assertions. Combined with CR-14J in PR #91 for one release; prior CR-14J head 8f8b085f CI PASS, new exact-head CI required. No backend/schema/EOP or capacity changes.


## CR-14J — Paste roster into new session — 2026-12-03

Status: **IMPLEMENTED / CI_PENDING**. Host pastes up to 100 numbered or unnumbered lines, previews name and supported badminton skill aliases, chooses existing UUID or creates missing profiles, assigns missing skill individually or explicitly in bulk, and reviews unsupported aliases (Y++ is not a current enum). Preserve existing skill/Rating; exact normalized name suggestions only, ambiguous/repeated names require review, reject repeated UUID/new normalized name. Refresh roster before mutations; sequential existing create API, no blind retry after failure, preserve confirmed selections, block concurrent session creation while importing. No schema/backend/EOP changes, no production data mutation by engineering; CR-06 remains paused. Tests parser, review, matching, missing skills, stale roster and partial failure. Prior CR-14F/G/H/I release verified: main 0079e988, Compatibility 47051563744 PASS (771 backend/559 frontend), DR 47051563767 PASS, Vercel dpl_AQuzTGk4yxZCdYUAA17fT3iSgzjr READY, HTTP 3/3, UAT pending. New exact-head CI required.


## CR-14I — Player management pagination — 2026-12-03

Status: **IMPLEMENTED / INTEGRATED_CI_PENDING**. Add default 20, selectable 10/20/50, range and previous/next controls to Player Management, matching Setup. Keep existing explicit backend name/code search, slice complete query result, reset page on search/page size, clamp on reduced results and retain UUID detail navigation. No extra API requests on page navigation; client-side pagination only. Added component regression for 45 players, boundaries, search reset and detail links. One combined CR-14F/G/H/I release via PR #85, capacity paused by owner. No backend/schema/EOP change.


## 2026-12-03 — Owner-directed capacity pause and consolidated frontend release

**CR-06: PAUSED_BY_OWNER / 2K_DEFERRED / 5K_10K_DEFERRED.** Stop further load escalation, CPU profiling and capacity experiments for now; prioritize actual user acceptance. Earlier 100/500 isolated PASS and 1,000 hard-gate PASS with CPU headroom warning (run 47044112345, 2 CPU/Hikari20) remain historical evidence only. No 2,000 run, no production capacity claim, no provider configuration or upgrade, no production load. Supersedes older next-step instructions below; resume only on explicit owner request.

**CR-14F/G/H consolidated release:** integrate PR #81 Host check-in/shared controls and responsive finance drawer (initial Compatibility 47036576430, DR 47036576327 PASS) with PR #85 duplicate advisory, masked phone suffix search and Setup roster pagination (initial combined Compatibility 47050637683, DR 47050637744 PASS). Both source histories retained; merge via one integrated PR #85 after fresh exact-head CI. No backend/schema/EOP change; Render remains unchanged. One Vercel production release for the batch, not separate production releases for each feature. Browser geometry tests in Chromium/WebKit; physical/user acceptance and production verification pending. Pagination is client-side; full roster API unchanged. Phone match is advisory four-digit suffix only. Status: **INTEGRATED / CI_PENDING / PRODUCTION_PENDING**.


## CR-14H — Setup roster pagination — 2026-12-03

Status: **IMPLEMENTED / CI_PENDING**. Default 20 rows; selectable 10/20/50; search filters the whole loaded eligible roster before slicing, resets to first page, and clamps page when data shrinks. Selection and execution use all selected UUIDs, not current page. Duplicate advisory remains whole-roster. Responsive controls, range/total, previous/next, no nested list scroll. Component regression covers multiple pages, search, page size, shrink and submitted UUIDs. Client-side pagination only: existing cached full-player GET unchanged; server pagination is separate if payload metrics justify it. No backend/schema/EOP changes. Combined with CR-14G in PR #85; exact-head CI required.

## CR-14G — Player identity duplicate advisory — 2026-12-03

Status: **INITIAL EXACT-HEAD CI PASS / UPDATED HEAD CI_PENDING** (d4545cb7ba4d51f16eaf5baa8774a5d78552b78d, Compatibility 47042140302, DR 47042140227). Keep duplicate names allowed; normalized name suggestions at Setup/live creation, existing UUID selection or explicit new-person confirmation. Show player code and masked phone suffix; search by suffix on local lists. Host identity edit warns on matching four-digit suffix, not an exact phone match; no raw phone lookup, no automatic merge. Exact phone matching and cross-tenant identity deferred to authenticated scope. Frontend-only; no backend/schema/EOP changes.


## 2026-12-03 — CR-06D 1k CPU2 hard gate PASS, escalation stopped

- Diagnostic PR #89 / run `47044112345` tested only backend CPU 1.5→2.0 while retaining post-O1 Hikari20 and all other isolated limits.
- 1,020/1,020 SSE, 0% errors, p95 1428 ms, p99 1465 ms, Hikari pending0.
- Backend container reached ~201.5% CPU under a 2-CPU cap; DB and load generator retained headroom.
- Result is `1K_HARD_GATE_PASS_WITH_CPU_WARNING`, not 2k approval and not a production capacity claim.
- PR #89 was closed unmerged; no production config changed.
- Next CR-06D step is profiling/root-cause evidence, not more resource brute-force tuning.
- Vercel docs-only skip rule was corrected again after merge `031f840b` unexpectedly built the unchanged frontend.


## 2026-12-03 — CR-06D post-O1 Hikari20 diagnostic

- PR #87 ran exactly one isolated 1k SSE experiment and was closed unmerged after the capacity gate failed.
- Hikari10→20 reduced p50 1429→1168 ms, p95 2268→1628 ms, p99 2355→1660 ms and pending 55→0.
- All 1,020 SSE streams connected with 0 request errors.
- p95 remains above the 1500 ms hard gate, so 1k remains FAIL and 2k remains blocked.
- Backend process CPU peak ~91.5% while DB and load generator retained headroom.
- Decision: do not change production pool. If further diagnosis is justified, test the same 1k/Hikari20 workload with only backend CPU 1.5→2.0.


## 2026-12-03 — CR-06 current-release capacity harness aligned

- Found local capacity defaults still pinned to the pre-CR-06D application/backend tree after runtime release `32af4d07`.
- Found current Compose did not wire `LOAD_HIKARI_MAX_POOL_SIZE` into Spring, so that diagnostic input could be ineffective locally.
- Updated only isolated load tooling: current runtime/tree defaults + explicit Hikari wiring + verification.
- Historical 100/500 evidence workflows remain pinned and unchanged.
- Production config/runtime is unchanged; no new load stage is run by this slice.
- Next allowed measurement remains the same failing 1k workload with only isolated Hikari10→20; 2k remains blocked.


## 2026-12-03 — CR-06D optimization production verified

- PR #80 final head `a57eec1f5236c105d71e34b45b287315614ed8de` passed Compatibility #215 (`47037252088`) and DR #88 (`47037252104`).
- Merged as `32af4d0729c53e6c445e59f175931419bb6d8124`.
- Render automatic deploy `dep-dc8f83hsrm7s73cid0og` reached LIVE; Flyway stayed V18 with no migration.
- Vercel correctly canceled frontend deployment `dpl_GCd6Tczaeg95Doaqii15N36WAGf1`.
- Post-LIVE error scan was clean. A later interval raised `HTTP_P95_LATENCY` (28 requests, p95 6710.9 ms) with 0 5xx and 0 DB pending; monitor separately until reproduced.
- Production observability later reports `turn_call_overdue=0`; earlier `TURN_CALL_OVERDUE=2` remains historical evidence and is not retroactively classified or mutated.
- CR-06D is a verified runtime optimization, **not** a 1,000-player capacity PASS. 2,000 remains blocked.



## 2026-12-03 — CR-06D O(1) SSE admission root cause

- 1,000 SSE baseline failed p95/p99 and Hikari pending gates while all 1,020 streams connected and steady-state event latency stayed low.
- Hikari20, CPU2 and staggered connection experiments did not meet the p95 gate.
- Source inspection identified O(N²) per-participant counting inside synchronized Player SSE admission.
- Implemented O(1) per-participant connection accounting with idempotent cleanup and regression coverage.
- Same-workload after run `47036654082` improved p50 4.6%, p95 8.9%, p99 27.7% and Hikari pending 32.1%, but 1,000 still failed p95/pending hard gates. The O(N²) fix is measurable and retained; 2,000 remains blocked.



## 2026-12-03 — CR-06B local capacity environment + validation checklists

- Selected Docker local/sandbox rather than creating another Render staging service.
- Added isolated PostgreSQL 18 + current-release backend + separated load-generator topology.
- Added fail-closed reset/verification scripts and per-stage evidence capture.
- Added an isolated hosted 100-player SSE smoke; it validates environment/initial baseline only and cannot auto-advance.
- Web Push remains disabled in CR-06B; notification workload with a non-production sink stays a CR-06C requirement.
- Added physical iPhone/Android CR-07 checklist and real-user CR-14 production UAT checklist.
- Recorded CR-02 live-backup inputs, CR-11 missing cost inputs and residual `TURN_CALL_OVERDUE=2` evidence policy.
- No production load, Vercel deployment, Render upgrade, EOP/IAM or billing work is part of this slice.



## 2026-12-03 — CR-06A load-harness safety hardening

- Audited the existing P0.5 harness before attempting the requested Commercial Readiness ramp.
- Found that production was already blocked correctly, but remote staging could create persistent synthetic fixtures with no cleanup.
- Found current Render staging services run older feature branches, so they cannot prove CR-14/current-release capacity.
- Added explicit remote fixture-retention approval, dry-run footprint, exact Session/player/Court overrides and 100→10k ramp planning.
- Added load harness tests to shared CI.
- **No load was executed** and no 10k result is claimed.
- Next CR-06 evidence requires a current-release isolated resettable environment; production remains forbidden.



## 2026-12-03 — CR-13A business model/pricing design prepared

- Audited CR-13 and found no dedicated pricing spec or billing implementation.
- Added `docs/07_BUSINESS_MODEL_AND_PRICING.md`.
- Compared controlled free evaluation, pay-per-Session, prepaid credits, monthly tiers and a future hybrid.
- Kept 99k/199k/299k as validation hypotheses only; no 20/50/etc. Session quota is approved without pilot usage evidence.
- Reused CR-11A as the unit-economics source and preserved unknown provider costs as unknown.
- Preliminary validation order favors simple monthly hypotheses after pilot evidence, with pay-per-Session as an alternative; credit-ledger complexity is deferred.
- No billing, gateway, entitlement, migration, EOP/IAM or paid-pilot implementation is authorized.
- Exact-head CI/DR remains required before merge; docs-only deployment skipping remains required.



## 2026-12-03 — CR-12A controlled pilot readiness prepared

- Roadmap audit selected CR-12 preparation because CR-06 requires isolated capacity, CR-07 requires a physical iPhone, and CR-11 remaining actual costs require provider/account facts.
- Added `docs/06_PILOT_READINESS.md` as the controlled-pilot operational runbook.
- Added explicit Host/Player onboarding, severity/incident handling, evidence template, retention/privacy decision boundary, success-metric dictionary, Host feedback template and expansion GO/NO-GO rules.
- Multi-Host remains **NO-GO** until EOP/IAM tenant isolation is integrated and verified.
- No pilot is launched, no billing is implemented, no new PII is collected, no retention period/SLA is invented and no paid infrastructure is authorized.
- Physical iPhone remains `UNVERIFIED_DEVICE`; 10k capacity remains unproven; unknown provider costs remain unknown.
- CR-12A is documentation-only and must pass shared CI/DR before merge without creating a runtime deployment.




## 2026-12-02 — CR-11A infrastructure cost model started

- Selected CR-11A after CR-10A production verification because CR-07 requires physical-device evidence and CR-06 requires isolated load capacity; neither should block independent Sports work.
- Verified connected account facts: Vercel Hobby and Render Free; current Sports Supabase/domain/monitoring/backup charges remain unknown in this workstream.
- Decision: unknown provider/account spend must remain unknown rather than defaulting to zero.
- Decision: package prices 99k/199k/299k and 5/10/50/100/500/1000 Host counts are scenario inputs only; no subscription enforcement or payment gateway is implemented.
- Public provider pricing is upgrade context only: Vercel Pro USD 20/month; Supabase Pro from USD 25/month.
- Added a dependency-free Node cost model and deterministic tests; shared CI will execute the model tests while retaining all existing full regression gates.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`; no paid service upgrade is authorized.


## 2026-12-03 — CR-11A merged and verified

- PR #71 exact head `62b527a3909959bb9984356841e3a926ca448990` passed Player PWA Compatibility #181 (`46930275858`) and CR DR Restore Drill #58 (`46930275589`).
- Squash merge: `1d0c0b424a6be8afb97f9eadc5f0ad0f63366f78`.
- Vercel created only canceled record `dpl_DQi8BJiXLFX33eKD4NoMxnwaWEVC`; no frontend runtime release.
- Render production remained `dep-dc8465psrm7s73b0jbl0`; no backend deploy.
- CR-11A is now MERGED / VERIFIED within its cost-model scope; unknown Supabase/domain/monitoring/backup costs remain unknown, not zero.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## 2026-12-03 — CR-14 production verified

- Final synchronized head `9c0d067d295d2abb59ae9a805871e352ac9c0aab` passed Player PWA Compatibility #191 (`47019976692`) and CR DR Restore Drill #68 (`47019976778`).
- PR #72 merged as application release `136eaa60ccdf2acfeba2009f57f6c4b3b269a03c`.
- One CR-14 Preview only: `dpl_2RCTpbHfjsfUAa2cqFi5KDfB9vaP` READY; no duplicate Preview.
- Vercel Production `dpl_BpnKovPZrYCnCjMXQcNXc1xajTvG` READY; canonical Host/Player/PWA routes returned 200; runtime-error scan found 0.
- Render Production `dep-dc8d8um7bikc73aomev0` LIVE; build/startup clean; 20 Flyway migrations validated; schema remained V18; error logs 0.
- A `TURN_CALL_OVERDUE=2` warning remains as operational state, not a release blocker or a reason to mutate production data.
- CR-14A/B/C/D/E are `PRODUCTION_VERIFIED` within the non-destructive release boundary. Finance/preset/Match mutations were accepted via isolated tests rather than production fixtures.
- Physical iPhone acceptance remains `UNVERIFIED_DEVICE`; CSV machine headers remain unchanged; pre-start TurnCall lifecycle redesign remains outside CR-14.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.
- Next action: audit remaining Commercial Readiness items and continue only the highest evidence-backed independent task.

## 2026-12-03 — CR-14 local full regression verified

- Continued the existing `feature/cr-14-host-operational-ux` branch rather than duplicating CR-14A/B/C/E work.
- CR-14A persists “Thu đủ” through the authoritative Finance save before updating the visible settled state.
- CR-14B deactivates shuttle presets while preserving historical Finance snapshots.
- CR-14C makes Match `PLAYING` authoritative in Host/Player presentation and stops scheduling reminder retries after the initial claim.
- CR-14D completes visible Vietnamese Host/Player terminology without changing machine contracts.
- CR-14E scrolls to the audit log on first and repeated activation with reduced-motion support.
- Targeted frontend: 136/136 PASS. PostgreSQL 18.4 Start Match integration: 23/23 PASS after fixing an explicit `timestamptz` cast found by the first real database run.
- Full frontend gate: both dependency audits clean, lint PASS with two unchanged warnings, 550/550 tests and production build PASS.
- Full backend gate: 770/770 PASS, fresh PostgreSQL 18.4 through all 20 Flyway migrations, Hibernate startup and JAR packaging PASS.
- Full regression found and corrected one stale observability test contract: overdue TurnCall telemetry now explicitly asserts `CREATED` and rejects `PLAYING`, matching CR-14C rather than weakening the assertion.
- No migration, seed, production data, EOP or IAM change. `DEFERRED_EOP_INTEGRATION` remains unchanged.
- Decision: hold Preview/Production until full regression and exact-head CI; one Preview and one Production per completed batch.
- Code head `8309ec16` passed compatibility `47018476602` and DR `47018476457`, including Chromium/WebKit.
- Exactly one Preview `dpl_2RCTpbHfjsfUAa2cqFi5KDfB9vaP` reached READY and passed read-only Host/Player/PWA/lazy-asset smoke; no second Preview is permitted.
- CR-11A then merged to main as `1d0c0b424a6be8afb97f9eadc5f0ad0f63366f78`; PR #72 synchronized that main state through merge commit `ae271f367dbd11637160a8c0d61a1c568559a4fb` while preserving the already-tested CR-14 runtime code and single Preview.
- Decision: correct canonical documentation once, require exact-head CI on that final head, then merge. Do not create a second Preview. Production remains untouched until that gate passes.

## 2026-12-02 — CR-10A production verified

- Final corrected code head `2de2e7c73059e89d2ef1dade83253b527c65df22` passed compatibility `46922775381` and DR `46922775529`; duplicate same-SHA recovery runs also passed.
- PR #68 was superseded only because GitHub did not initially attach exact-head Actions after the denominator correction; PR #69 used the identical final SHA and merged as `f4587fa911f5d0ee8f888e61bcc3d7d9cf175f91`.
- Decision correction: average players/Session includes zero-participant Sessions through a left join from Sessions; integration evidence pins the 1-player + 0-player fixture average at 0.5.
- Render `dep-dc8465psrm7s73b0jbl0` is LIVE; build/startup clean; Flyway remains V18; Vercel frontend skipped the backend-only release.
- Production Actuator remains health-only by default; no analytics endpoint or broader metrics exposure was enabled.
- CR-10A closes only quantitative aggregate telemetry. QR-source attribution and qualitative Host feedback/time-saved remain intentionally NOT_MEASURED.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## 2026-12-02 — CR-10A pilot aggregate metrics started

- Fresh audit confirmed CR-10 remains a real gap: no dedicated feedback/product-analytics module exists, while CR-04 observability already supplies runtime error, HTTP, push, TurnCall and SSE signals.
- Decision: first CR-10 slice is aggregate-only and DB-backed; no public analytics endpoint and no new analytics table.
- Decision: derive only metrics the current authoritative schema can support honestly: Session volume/completion, participant entries, completed Match volume, average players/Session, average completed-Session duration, TurnCall total/ACK, closed Finance ledgers and outstanding settlement.
- Decision: do not claim QR success, OS notification delivery, finance “accuracy”, Host satisfaction, feature requests or time saved from unrelated proxies.
- Decision: keep management metrics opt-in and health-only by default; no production exposure expansion is part of this slice.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## 2026-12-02 — CR-05B2 production verified

- PR #66 merged as `80a3b569b4f481a43edba95bddff093b242889a6`.
- Exact final head `c72a6836ad3fa2db8f1f178a9c2f2c2650b92980`: compatibility `46919119000` PASS and isolated DR `46919119145` PASS.
- New shared query policy keeps Player references fresh for 60 seconds and Venue/Court references for 5 minutes across Live Session, Check-In and Session Setup.
- Verified fresh-cache route mounts suppress duplicate reference reads while cache misses still fetch authoritative data.
- Check-In runtime polling now stops for terminal Sessions through the existing terminal-session helper; explicit manual Refresh remains unchanged.
- `npm audit` and `npm audit --omit=dev` are now enforced in the shared frontend CI gate and both passed.
- Exactly one Preview `dpl_FB2Uf4Afxsr38RcJhKsxzG5TpQDe` and one production deployment `dpl_BdEWm1sPV6t343eZiJR4X3TSGj8i` were used; production smoke/runtime-error checks passed.
- Render unchanged/LIVE; Flyway V18; EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## 2026-12-02 — CR-05B2 reference-query cache alignment started

- Fresh CR-05 audit found a concrete cross-route inefficiency: identical Player/Court query keys have stale windows in Live Session but default-stale behavior in Check-In/Session Setup.
- Decision: centralize existing 60s Player and 5m Venue/Court reference freshness rather than increasing global QueryClient stale time.
- Decision: stop Check-In runtime polling only when the authoritative Session is terminal, reusing the already-tested terminal-session helper.
- Decision: preserve explicit manual Refresh invalidation.
- Decision: add required `npm audit` and `npm audit --omit=dev` to shared frontend CI without weakening exit semantics.
- No API/backend/schema/business/billing/Host-account/EOP/IAM implementation is included.

## 2026-12-02 — CR-05B1 production verified

- PR #64 merged as `2abc6549a71251374ae8e0956ee0019b1bc168ac`.
- Vercel production `dpl_Ej3acx4N7LY9ryQ8zCH2UWvAFvRv` READY; canonical routes, manifest and Player Detail lazy asset passed smoke.
- Runtime-error scan found 0 errors; Render did not redeploy; Flyway remains V18.
- Decision: CR-05B1 is PRODUCTION_VERIFIED. No unsupported performance percentage is claimed; the verified benefit is removal of the effect-driven mirrored state path plus preserved behavior.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## 2026-12-02 — CR-05B1 rebased release candidate

- Existing PR #60 was closed unmerged after it drifted behind CR-08B/CR-09A; replacement PR #64 replays only the same two Player Detail files on canonical main.
- Removed effect-driven authoritative-to-local identity draft hydration and replaced it with revision-keyed render state.
- Preserves unsaved edits for the current authoritative revision and resets from the authoritative mutation response.
- Exact code head `5397b86664455130756f0522dee095dfebb15015`, Actions `46914925107`: backend/frontend/browser gates PASS.
- One Preview `dpl_96jaEi336fZs8CGqy1U6xGebsNho` READY; Host/Player/Player Detail asset smoke PASS.
- No backend/API/schema/business/EOP/IAM change. Final docs CI and merge remain.

## 2026-12-02 — CR-09A production verified

- PR #62 merged as `a3785f2525d1d93c44d55f085fd58491c69aff46`.
- Vercel production `dpl_58DU5cuczFcwhEdnwXfxG4k6Tg66` is READY on the exact merge SHA.
- Canonical Host/Player/Session Setup routes, Player manifest, security headers and the lazy Session Setup asset passed production smoke.
- Production lazy asset contains all six Venue/Court/Player retry + pending labels; runtime-error scan found 0 errors.
- Render correctly did not redeploy; Flyway remains V18.
- Decision: CR-09A is PRODUCTION_VERIFIED. Next, reconcile existing CR-05B1 PR #60 before opening another independent readiness slice.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## 2026-12-02 — CR-09A Session Setup direct recovery candidate

- Re-audit after CR-08B found Live Session and Player routes already have direct error retry, while Session Setup only displayed failed Venue/Court/Player reference loads.
- Added direct retry actions that reuse the existing React Query refetch functions and preserve the Host draft/selection state.
- Retry actions expose disabled pending labels; errors are announced with `role=alert`.
- Review added regression tests for pending Venue/Player and Court states before release.
- Exact code head `8e9db7bbe543e2e2a72bc9a7f4500414ba8f20da`, Actions `46911982643`: full backend/frontend/browser gate PASS.
- Exactly one Preview `dpl_Ep3xfLW5JJgzEPreXuuZ3Fk297Xj` READY; Host/Player/Session Setup/manifest smoke and lazy-chunk marker verification PASS.
- No API/backend/schema/business/EOP/IAM change. Final docs CI and merge remain.

## 2026-12-02 — CR-08B merged and runtime unchanged

- PR #61 merged as `d9afdd75822362816be58bcb3d834ba5ebac2a4f`.
- Render `dep-dc82r4sipgvc73e890bg` is LIVE after the automatic test-only rebuild.
- Vercel frontend build was canceled by the ignored-build rule; Flyway remains V18.
- CR-08B closes the current evidence-backed finance determinism gaps without runtime/business-rule changes.

## 2026-12-02 — CR-08B deterministic finance coverage

- Added explicit HALF_UP edge tests for court and partial-shuttle whole-VND costs.
- Added a two-transaction PostgreSQL regression proving finance save blocks on the Session row lock and rejects state after a competing transaction closes the ledger.
- Added regression proving later shuttle preset edits do not rewrite historical Session Finance values.
- Code gate `46902763911`: backend 769/769 PASS, frontend-unit PASS, Chromium/WebKit PASS.
- No runtime/API/schema/Flyway/frontend/EOP/IAM change; no Vercel Preview.
- Final canonical-doc + DR gate runs before merge.

## 2026-12-02 — CR-08A finance integrity gate

- Added regression proof for legacy settlement preservation when `participantPayments` is omitted.
- Added direct PostgreSQL proof that V16 rejects `amount_paid > amount_owed`.
- Final rebased compatibility `46900882600`: backend 765/765 PASS, frontend-unit PASS, Chromium/WebKit PASS; DR `46900882800` PASS.
- PR #58 merged as `b8e9b0dc9521485d1e28db05350ae4278a130848`; Render `dep-dc82ig0u01pc73b2hdqg` reached LIVE after an automatic test-only rebuild; Vercel frontend build was canceled.
- No runtime, API, schema, Flyway, frontend, EOP or IAM changes.

## 2026-12-02 — CR-05A production verified

- PR #57 merged as `be58adb109e7233c2fe68fd1d17107e9fafe64d4`.
- Main JS dropped from 656.08 to 273.84 kB in CI; gzip 195.86 to 87.50 kB; no JS chunk exceeds 500 kB.
- Vercel production `dpl_4pLiNHmyCL9nwNTfUYHLLaaeYvML` is READY; canonical Host/Player/manifest/lazy-chunk smoke PASS; runtime errors 0.
- Render correctly did not redeploy because CR-05A is frontend/docs-only; Flyway remains V18.
- Two READY same-code Previews (`dpl_8dSK...`, `dpl_HrY...`) were created by concurrent evidence work. No further CR-05A Preview may be created.
- Decision: current measurements do not justify deeper Finance/Report/QR chunk splitting.
- Next performance work is an audit of render-state warnings, duplicate requests, React Query caching and backend query/index behavior.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## 2026-12-02 — CR-05A route splitting code/Preview gate passed

- Exact code head `f6e739ac0aa7766478470d7fa68c0be9e336fce2` passed Actions `46895875702`; backend 763 tests, frontend lint/full tests/build and Chromium/WebKit all PASS.
- DR restore workflow `46895875809` PASS.
- Initial JS reduced from 656.08 kB to 273.84 kB in CI (**58.26%**); Vercel Preview measured 273.89 kB. Largest route chunk is Player Session 161.02 kB; Live Session 144.92 kB.
- Preview `dpl_8dSKoDKZLdq8sD5BaQzrBXNbuEe2` is READY and smoke PASS; a second same-code Preview `dpl_HrY16UMprhjMXx4EHhXGhif9LnN7` was created by concurrent evidence work and is recorded as a deployment race.
- Decision: route-level boundaries solve the >500 kB issue without warning-limit changes. Do not create CR-05B unless future measurements regress or a concrete subfeature-loading problem appears.
- No EOP/IAM work occurred; those dependencies remain `DEFERRED_EOP_INTEGRATION`.

## 2026-12-02 — CR-04 residual audit closed; CR-05A started

- CR-04A production evidence is merged on main `057a5fcb3788348cd50e2a98aef751e3241b95fe`.
- Residual CR-04 audit found Render already exposes CPU/memory/limit time series and the application already carries Actuator/Micrometer, JVM/Hikari metrics, application alert thresholds and incident triage.
- Decision: do not create a duplicate CR-04B monitoring subsystem. External alert transport remains provider/operations configuration until a concrete destination/SLA exists.
- Latest measured frontend build is 656.08 kB minified / 195.86 kB gzip in one main JS chunk.
- CR-05A starts with route-based lazy loading; Finance/Report/QR subfeature splitting is conditional on the measured post-split largest chunk.

## 2026-12-02 — CR-04A production verified

- PR #55 merged as `0caaa987e982ed74e5a77a0cd8b69cee9b958383`.
- Vercel production `dpl_6e5iXPdWXJc1R3KU8HkasjvWPsFM` is READY and Render `dep-dc81t967bikc73dcfcsg` is LIVE on the same merge SHA.
- Flyway remains V18; no schema migration was introduced.
- Production Host/Player routes, Player manifest, telemetry bundle markers and startup logs passed.
- Decision: CR-04A is PRODUCTION_VERIFIED. EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.
- Next: audit residual CR-04 alert-delivery/incident gaps before opening another slice.

## 2026-12-02 — CR-04A exact code + Preview passed

- Code head `429de486538047540e6fb68d3f21dcfc03f4ac65` passed full backend/frontend/browser gates and isolated DR.
- Exactly one Preview `dpl_GqYndMCNgEX5Lho9R5TwZPEUYRXg` is READY; Host/Player routes, Player manifest, security headers and telemetry bundle markers passed.
- Decision: do not generate fake production telemetry during Preview; backend endpoint becomes live only after Render deploys the merge SHA.
- Next gate: final-head CI, then merge PR #55.

## 2026-12-02 — CR-04A frontend runtime-error telemetry started

- CR-03A..E are production verified; remaining Host auth/RBAC/tenant concerns stay `DEFERRED_EOP_INTEGRATION`.
- Re-audit found no remaining independent P0 security blocker, so execution advances to CR-04.
- Decision: telemetry excludes raw error text/stacks and dynamic identifiers; only sanitized kind + route group are accepted.
- Public telemetry intake gets its own bounded rate limiter and feeds existing Micrometer/log alerting instead of adding a second monitoring stack.

## 2026-12-02 — CR-03E production verified

- PR #53 merged as `fd26439108de99b5db01aa1d36c9d04650a9d2bd` after final-head compatibility + DR gates passed.
- Vercel backend-only merge was canceled before frontend build.
- Render `dep-dc81asajnfac73b0a0kg` reached LIVE with PostgreSQL/Flyway V18/application startup PASS.
- Deployment-window search returned 0 `springdoc` / `swagger` / `api-docs` log matches, confirming public documentation is no longer enabled by default.
- Decision: re-audit residual CR-03 independent security items, then advance to CR-04 if no new P0 gap remains. EOP/IAM stays `DEFERRED_EOP_INTEGRATION`.

## 2026-12-02 — CR-03E SpringDoc default-off release candidate

- Production CR-03D startup exposed that SpringDoc API docs and Swagger UI were enabled by default.
- Decision: keep SpringDoc dependency but make deployed/default runtime documentation opt-in.
- Added environment-backed defaults: `APP_SPRINGDOC_API_DOCS_ENABLED=false` and `APP_SPRINGDOC_SWAGGER_UI_ENABLED=false`.
- Added policy tests proving default-off and explicit opt-in-on behavior.
- Exact head `57fc5d8127a75bf0a651b705506db13309b26846`, Actions `46884967771`: backend 758/758, SpringDoc policy 2/2, frontend 525/525, build + Chromium/WebKit PASS; Vercel exact head 0 deployments.
- No business route, Flyway, frontend behavior, EOP or IAM change.
- Production acceptance requires Render LIVE plus absence of the prior SpringDoc default-enabled startup warnings.

## 2026-12-02 — CR-03D production verified; CR-03E selected

- PR #51 merged as `63fea91044a0250cbc425315cb307cbfb5739b73`.
- Final release head `32e6df4785efe175e3297013f3cbd0fff2ec536a`: compatibility `46883071104` PASS and DR `46883071164` PASS.
- Repeated DR failures were traced to the official Postgres temporary bootstrap server satisfying `pg_isready` before shutdown; the drill now waits for the init-complete marker and then the final postmaster.
- Vercel backend-only merge was canceled before frontend build.
- Render `dep-dc813t3rjlhs73c2p4u0` reached LIVE on exact merge SHA; build/DB/Flyway V18/app startup PASS.
- Decision: do not abuse-test production merely to force 429; use CI for semantics and CR-06 isolated infrastructure for capacity.
- New P0 finding from production startup: SpringDoc API docs and Swagger UI are public by default. CR-03E will disable deployed-runtime docs/UI by default while keeping explicit opt-in for intended development use.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## 2026-12-02 — CR-03D bounded Player capability abuse controls

- CR-03C is production verified; EOP/IAM remains a separate `DEFERRED_EOP_INTEGRATION` workstream.
- Current Render production service is one Free-plan instance, so CR-03D uses bounded in-memory fixed-window counters for the current tier instead of adding a paid distributed dependency.
- Decision: rate-limit only `/api/player-session-access/**`; Host/operator APIs are not given substitute authentication semantics.
- Decision: combine a coarse client ceiling with per-capability READ, MUTATION and SSE-connect buckets.
- Decision: when running behind trusted Render ingress, use the first `X-Forwarded-For` value; otherwise fall back to the socket remote address.
- Decision: limiter keys are SHA-256 fingerprints; raw capability tokens and client IPs are not retained in limiter state or 429 responses.
- Decision: bound state at 20,000 keys, fail closed for new keys at capacity, and clean stale keys once per minute window.
- Review correction: the first candidate repeatedly scanned the entire key map on every request while at capacity; cleanup is now once per window to avoid turning the abuse guard into a synchronized CPU hotspot.
- Added concurrency coverage so one bucket cannot exceed its configured allowance under parallel requests.
- Horizontal scaling requires a shared counter store before cluster-wide enforcement can be claimed; no paid Redis/Key Value is introduced now.
- Default guardrails are configurable and are not advertised as measured capacity. CR-06 remains the source of load/capacity evidence.
- Exact-head release candidate `202bf3be190cb6696fb8429ee159a50b524dd851` passed Actions `46881976457`: backend 756/756, frontend 525/525, build and Chromium/WebKit; DR `46881976552` PASS through V18; Vercel created 0 deployments for the backend-only head.

## 2026-12-02 — CR-03C production verified; CR-03D next

- PR #48 merged as `21fe60ef59e13f4e6b5e50b004d13e6da2a53f86` after exact-head Actions `46877827893` PASS: backend 747, frontend 525/67, lint/build, Chromium+WebKit.
- Exactly one useful Preview `dpl_GSusJ3tGvuMHZ7BVaL7hrfy7DDRk` passed Host/Player/manifests/security-header smoke.
- Vercel production `dpl_CcjSdpvaydnr8EzFcScYEDfRdWdB` READY; canonical smoke PASS; runtime errors 0.
- Render `dep-dc80lttg1s2s738lscug` LIVE on exact merge SHA; build/DB/Flyway startup PASS and schema remains V18.
- Decision: CR-03D now owns rate limiting/abuse control, including trusted-proxy/client identity and multi-instance semantics.
- Decision: do not create replacement Host authentication/RBAC/tenant enforcement; those stay `DEFERRED_EOP_INTEGRATION`.

## 2026-12-02 — CR-03C capability/QR hardening started

- CR-03B production evidence is recorded separately; exact raw-header production capture remains pending tooling support.
- Closed PR #45 was audited rather than reused blindly. Its Vercel config would have replaced existing rewrites, so it remains closed/unmerged.
- CR-03C reuses only safe ideas: UUID QR validation, API capability-token error-path redaction, backend API CSP and additive Vercel document headers.
- Decision: preserve all Player/Host rewrites and explicitly allow same-origin camera.
- Decision: token expiration/rotation semantics are unchanged without a product requirement.
- Decision: rate limiting becomes CR-03D so trusted proxy/client-IP and future multi-instance behavior can be designed explicitly.

## 2026-12-02 — CR-03B merged and deployed; raw-header probe remains explicit

- PR #44 merged as `8a60dba686377bd1fe4619048de51da367fba27a`.
- Final head `81e8b0256858d79358b57966a67bca8384ba446c`: Actions `46874552099` PASS with backend 743 tests, frontend gate and Chromium/WebKit; DR run `46874551981` PASS.
- Render `dep-dc80dhk0916s739r0j7g` reached LIVE and validated production Flyway V18.
- Vercel correctly avoided a frontend build; the main merge record was canceled by the Ignored Build Step.
- Decision: release status is `PRODUCTION_DEPLOYED / HEADER_PROBE_PENDING`, not a fabricated runtime-header PASS. Exact header behavior is proven by deployed code + CI but not directly observed over public HTTP by current tooling.
- Decision: continue with CR-03C abuse/rate controls rather than stopping independent Sports work. EOP/IAM remains deferred.

## 2026-12-02 — CR-03B public-capability hardening started

- CR-02 PR #43 merged as `64a3ac8fd3198762241bcc1f9daf4d05662ec2f2`; isolated DR foundation is verified while live Sports provider backup remains `BLOCKED_PROVIDER_ACCESS`.
- Next P0 independent slice is CR-03B.
- Decision: do not mislabel current Host APIs as authenticated. Inventory them as temporarily unauthenticated until EOP integration.
- Decision: add low-risk response security headers and no-store protection for opaque Player capability responses now.
- Decision: keep rate/abuse thresholds as a separate CR-03C slice so capacity and false-positive behavior can be measured independently.
- No EOP/IAM code, Host account management, Flyway migration or frontend behavior is included.

## 2026-12-02 — CR-03A production verified; CR-02 DR foundation started

- CR-03A PR #42 merged as `89c89a3f89395c605adbd73a994fb8ecdda5b58c`.
- Final-head Actions `46870521127` PASS; single Preview `dpl_BUk6qRCnQm97xiTgPgMw5d2e2vwX` READY and smoke PASS.
- Production `dpl_8Fa7w8Eja2zwTCuzd6TgYNhSG1qj` READY; canonical Host/Player/manifest 200; checked runtime errors 0; Render unchanged.
- CR-02 is the next P0 independent-readiness task.
- Supabase connector audit exposes WordSky, not Sports; Sports provider-managed backup status is `UNVERIFIED_PROVIDER_ACCESS` and the unrelated project is not touched.
- Decision: first DR slice proves public-schema logical backup/restore mechanics on disposable PostgreSQL 18 using checksums, schema/data comparison and Flyway V18 verification.
- Decision: initial pilot objectives are RPO 24h / RTO 4h; revise from real pilot and cost evidence.
- No production restore, paid Supabase branch, PITR purchase or database dump in Git is permitted.

## 2026-12-02 — CR-03A exact-head CI passed

- Implementation commit `af480c1849a2751001d5fee8239fd9636dd211fb` centralizes CSV safety for Finance and Session Report.
- Exact head `2ddd4f697a57e9639c8afbd556fca8f995503af2` passed Actions `46869957582`: backend full regression, frontend lint/full tests/build and Chromium+WebKit all SUCCESS.
- Automatic Vercel Preview was still not observed for that head; no manual duplicate deployment was created.
- Master Plan IAM status is normalized to `DEFERRED_EOP_INTEGRATION`, matching the independent-development decision.

## 2026-12-02 — Vercel first-Preview multi-commit safety correction

- CR-03A exposed an edge case in the previous Ignored Build Step: first branch deployment fallback to `HEAD^` could miss an earlier frontend commit when the latest commit was docs-only.
- Decision: first branch deployment now compares the full branch against the merge-base with `origin/main`; later deployments use `VERCEL_GIT_PREVIOUS_SHA`.
- The pathspec is explicitly repository-root `frontend/`; base-resolution failure causes a build rather than an unsafe skip.
- No manual Preview is created. The next natural CR-03A branch update is used to verify the corrected behavior.

## 2026-12-02 — Sports Independent Readiness roadmap; EOP deferred

- EOP/IAM is handled in a separate workstream. Sports does not inspect/change EOP, create replacement Authentication/User/Role/Permission, or stop independent development.
- Existing IAM architecture is retained as `DEFERRED_EOP_INTEGRATION`.
- CR-01 audited GitHub, source/config, Flyway V18, Vercel, Render, independent security, observability, performance, load, mobile, finance, UX/product and operational debt.
- CR-03 and CR-02 are P0. CR-03A is first because both production CSV exporters accepted user-controlled formula prefixes.
- CR-05 evidence: Vite bundle 655.25 kB minified / 195.47 kB gzip with >500 kB warning; do not hide the warning.
- CR-06 evidence: isolated harness reaches 5,000 Players and 1,000 Player SSE + 20 Host SSE; 10k remains unverified.
- Pilot preparation may continue; real multi-host pilot remains gated by future EOP/tenant-isolation verification.
- CR-13 remains design-only; no billing gateway/subscription enforcement before pilot and cost evidence.

## 2026-12-02 — Vercel docs-only main build noise root-cause mitigation

- PR #40 proved affected-project skipping alone was insufficient for production `main`: docs-only merge `37b963d5d3d68f8ef6db03fc47aed99115527449` still created READY Vercel production deployment `dpl_71X6jvfbtBJYhTDRETWnKivoc7FF`.
- Decision: keep affected-project skipping but add an explicit Ignored Build Step scoped only to `frontend/`.
- First branch deployment falls back to current commit parent; later deployments use `VERCEL_GIT_PREVIOUS_SHA`.
- No application behavior, backend, database schema or Render deployment changes are part of this mitigation.
- Acceptance is evidence-based: docs-only branch + merge must create no Vercel build, while a future frontend-changing batch must still deploy normally.

## 2026-12-02 — P2.4 production verified; commercial-readiness gate activated

- PR #39 merged at `4f257a835d64eeb55e0f565ddde39dbf3c9f85c4`.
- Code gate `189c822791fa823dece2c8d4aebd10877ebecf53`, Actions `46857530354`: PASS frontend lint/full tests/build, Chromium+WebKit and backend full regression.
- Final-head `20cc7489de6b28185fe502f553f11543da16cc15`, Actions `46858401930`: all three jobs SUCCESS.
- Production: Vercel `dpl_HsNCqFZVyasSt9X3Kp6777V9Cr3q` READY; Render unchanged/LIVE on `dep-dc7ugp9srm7s73an27u0`; Flyway V18.
- Decision: P0–P2 is closed at the recorded release gates; do not invent P2.5.
- Decision: commercial-readiness blockers are Host authentication/authorization, persisted ownership and tenant isolation.
- Decision: retain existing IAM dependency order; do not implement JWKS-only Sports auth or a local Sports user/role system. EOP runtime context and `SPORTS_WEB`/Sports authorization catalog are prerequisites.
- Operational finding: 80 Vercel project deployment records were visible in the checked rolling 24-hour window; this is not an authoritative quota counter.
- Vercel affected-project deployment skipping was enabled after confirming the frontend is an independent package/root. The setting change itself created no deployment; verify skip behavior on the next natural non-frontend change.

## 2026-12-02 — P0.6 regression stabilization rebased through V18

- PR #35 closed without merge because it diverged from current main and failed two timestamp-precision assertions.
- Replacement PR #37 is based on main `0c9bf691d0a61c0a8409ed8565edc9af491a511e`.
- Decision: compare persisted timestamps at PostgreSQL-supported microsecond precision in integration assertions; do not alter production timestamp semantics for tests.
- Decision: widen backend CI to `backend/**` and full `clean verify`.
- Migration verification is reconciled through V18 while preserving historical upgrade coverage.
- Existing TurnCall 10-second rule and frontend dependency remediation are preserved.
- P0.6 is a regression/security quality gate; it intentionally adds no runtime domain behavior or database migration.

Source baseline: [main 4f257a8](https://github.com/vonghiazzz/sports-session-platform/tree/4f257a835d64eeb55e0f565ddde39dbf3c9f85c4), P2.4 production verified. Historical records below are dated snapshots; current task status belongs in [Master Plan](./01_MASTER_PLAN.md).

## Source provenance and migration map

All eight source documents were read at the docs-sync commit. The original versions remain accessible in Git history at [520578b](https://github.com/vonghiazzz/sports-session-platform/tree/520578ba440ff54ce0c6c30c1d984bc5ba7a6da9/docs). Do not use historic next actions or test counts as current status.

| Original document | Destination sections |
|---|---|
| PROJECT_STATE.md | Master Plan (coverage/backlog), Architecture (domain/API/invariants), QA (tests), Changelog (snapshot/history) |
| SPORTS_PLATFORM_OPTIMIZATION_PLAN.md | Master Plan (requirements/status), Changelog (execution log) |
| PLAYER_TURN_PUSH_STATUS.md | Master Plan (requirements), Architecture (source audit), QA (verification), Operations (release policy), Changelog (checkpoints) |
| IAM_INTEGRATION_ARCHITECTURE.md | Architecture (complete TO-BE design) |
| DEPLOYMENT.md | Operations |
| PWA_IPHONE_PLAYER_FIX.md | Architecture, QA, Changelog |
| P0_5_LOAD_TEST_EVIDENCE_20261202.md | QA |
| UAT_CHECKLIST.md | QA |

## Current release checkpoint (recorded)

P2.4 PR #39 is the current release checkpoint: merge `4f257a835d64eeb55e0f565ddde39dbf3c9f85c4`, code CI `46857530354` PASS, final-head CI `46858401930` PASS, Vercel production `dpl_HsNCqFZVyasSt9X3Kp6777V9Cr3q` READY, Render unchanged/LIVE on `dep-dc7ugp9srm7s73an27u0`, Flyway V18. Earlier P1/P2 evidence remains historical below. The next gate is commercial readiness, not another P2.x feature.


---

## Original project audit snapshot

## 1. Snapshot

| Thuộc tính | Giá trị |
| --- | --- |
| Branch | `feature/host-live-session-ui-v1` |
| HEAD tại checkpoint audit | `67f1f698d0506e9e7c3567efe70813cbe1028c8b` (PUSH-09 base) |
| Ngày audit | 2026-11-30 |
| Backend | Java 25, Spring Boot 3.5.16, Maven, JPA, Bean Validation, Flyway 12.8.1 |
| Frontend | React 19, TypeScript 6, Vite 8, React Router 7, TanStack Query 5 |
| Database | PostgreSQL 18.4; Hibernate `ddl-auto=validate` |
| Migration head in source | V10.1 — Turn Call Runtime (live on staging; production untouched) |
| Deployment target | Backend: Render; Frontend: Vercel; Database: Supabase PostgreSQL |
| Deployment state | `PARTIALLY VERIFIED` — Render backend health 200; frontend production URL và Supabase chưa được xác minh độc lập |

Đây là living document canonical về trạng thái sản phẩm. Khi tài liệu và source khác nhau, ưu tiên `CODE → TEST → CONFIG → MIGRATION → CURRENT UI → docs/comments/assumptions` và cập nhật lại tài liệu.


---

## Optimization execution log (historical)

# Execution log

## 2026-12-01 — Roadmap initialized

- Created this roadmap after production release of in-app Player QR camera rescan.
- First implementation batch selected: **P0.1 Adaptive polling and cache policy**.
- Branch: `chore/platform-optimization-roadmap-p0-1`.
- Initial P0.1 test attempt failed at TypeScript build because the new unit test used non-contract status `ACTIVE`.
- Fixed test to use `IN_PROGRESS`.
- Final P0.1 evidence: frontend 474/474 PASS, lint PASS, production build PASS, backend regression PASS, Chromium/WebKit simulation PASS.
- P0.1 status moved to **DONE**.
- Next selected implementation batch: **P0.2 Player Session Snapshot API**.


## 2026-12-01 — P0.2 Phase A started

- Created branch `feature/p0-2-player-session-snapshot` from main `a0cda77e68f526a592f1b08aa6c25506a075be7d`.
- Added snapshot backend contract and token-scoped composition service.
- Added isolation-oriented unit test.
- Next gate: backend compile/test + full compatibility CI before frontend migration.


## 2026-12-01 — P0.2 Phase A completed

- First snapshot test run failed because its phone fixture used non-normalized `0912345678`; production domain validation correctly rejected it.
- Fixture corrected to normalized E.164 `+84912345678`.
- Final snapshot contract test: 1/1 PASS.
- Full frontend compatibility: 474/474 PASS + production build PASS.
- Existing backend push/TurnCall and replacement regression PASS.
- Chromium/WebKit simulation PASS on rerun of the same SHA after an existing flaky timeout.
- Phase A marked DONE.
- P0.2 remains IN_PROGRESS.
- Next: Phase B targeted DB lookups to remove collection/N+1 behavior, then frontend snapshot hydration/fallback migration.


## 2026-12-01 — P0.2 Phase B1 started

- Created branch `feature/p0-2-snapshot-targeted-lookups` from main after Phase A merge.
- Replaced snapshot full-session match/plan scans with participant-scoped repository queries.
- Existing Spring integration job will validate JPQL repository startup in addition to the snapshot unit contract.
- Next gate: full compatibility CI, then update this file with exact evidence before merge.


## 2026-12-01 — PWA CI flake addressed during P0.2 B1

- Two consecutive first-attempt browser simulations timed out at the same downstream runtime-text wait while backend/frontend gates were green.
- Root issue: routing test depended on unrelated Player runtime hydration/error timing.
- Replaced that wait with deterministic verification of the token access response + Player route/manifest.
- This change is part of P0 reliability because flaky CI was causing unnecessary reruns and deployment noise.


## 2026-12-01 — P0.2 Phase B1 completed

- Targeted participant lookup implementation removed snapshot full-session match/plan scans.
- Final CI HEAD `630fdd853460a653d902f89334ea57af6b0a2b53` passed all gates.
- Browser simulation stabilization worked: Chromium/WebKit passed without rerun.
- P0.2 remains IN_PROGRESS; next phase is frontend snapshot migration with existing endpoints retained as fallback.


## 2026-12-01 — P0.2 Phase B2a started

Goal: make the snapshot self-sufficient for Player View rendering before frontend migration.

Implemented on branch `feature/p0-2-snapshot-display-contract`:
- snapshot assignments now include participant code + display name;
- active match and queued plan now include resolved court name;
- own participant identity/phone is resolved from the same batched display lookup;
- snapshot no longer needs a separate `PlayerService.getPlayer` read;
- participant/player display data is loaded in two batch queries, not per assignment;
- selected session-court/court names are loaded in two batch queries;
- added `PlayerSessionSnapshotDisplayLookupAdapterTest`;
- snapshot CI gate now runs both service isolation and display batch tests.

Expected outcome:
- frontend can render participant, teammate, opponents and court from one snapshot payload;
- no need to fetch the global player list or venue court list merely to render Player View.

Phase B2a/B2b implementation and sandbox evidence — 2026-12-02:
- snapshot contract schema advanced to **v2** only after display-ready fields were available;
- token/PWA Player View now prefers one `GET /api/player-session-access/{token}/snapshot`;
- snapshot mapper renders own identity, state, court, teammate, opponents, queue position, active Match and TurnCall without global player/venue/court lists;
- schema `< 2` or a transient snapshot failure activates the existing legacy API flow as a rollout fallback;
- invalid-token `404` remains terminal and does **not** bypass through legacy fallback;
- internal UUID Player View remains on the legacy flow because it has no personal access token;
- legacy `useLiveSessionData` queries are disabled while a v2 snapshot is healthy;
- snapshot TurnCall data disables the separate 5-second TurnCall GET poll; ACK still POSTs normally and invalidates the snapshot query;
- terminal snapshots stop polling;
- Chromium/WebKit browser simulation now requires a v2 snapshot response and verifies the restored Player heading.

Sandbox validation before any final branch push:
- `npm ci`: PASS;
- frontend lint: PASS with only pre-existing warnings outside this migration;
- targeted snapshot/model/API/TurnCall/live-data tests: **33/33 PASS**;
- legacy Player access + notification compatibility tests after harness migration: **32/32 PASS**;
- full frontend Vitest: **54 files / 483 tests PASS**;
- frontend production build (`tsc -b && vite build`): PASS;
- backend Java 25 compile + testCompile + package (`-DskipTests`): PASS;
- backend snapshot + Web Push + TurnCall regression: **21/21 PASS**;
- local Player PWA browser simulation: **Chromium + WebKit PASS**;
- `StartMatchApiIntegrationTest#hostCanReplaceMissingPlayerInPlayingMatchAndRotateTurnCall` could not run in the sandbox because Docker is not installed; this remains a required GitHub Actions gate on the final pushed commit.

Deployment discipline for this batch:
- B2a is intentionally **not** merged separately;
- B2a + B2b will be pushed to PR #20 as one final branch update;
- create/test exactly one hosted Vercel Preview from that final commit;
- merge only after CI + Preview pass;
- allow one Production deployment from the merge commit, then smoke production once.

Phase B2a implementation: **DONE locally**.
Phase B2b implementation: **DONE locally; hosted Preview/CI pending**.


## 2026-12-02 — P0.2 Phase B2b frontend snapshot migration implemented in sandbox

- Continued PR #20 instead of merging B2a separately to avoid an unnecessary Production deployment.
- Added schema-v2 snapshot frontend contracts, API client, React Query hook and snapshot-to-Player-View mapper.
- Token/PWA Player View now uses snapshot as primary source and keeps schema/error fallback to the previous API composition.
- Removed normal snapshot-mode TurnCall GET polling; ACK invalidates the snapshot.
- Added regression coverage proving legacy reads remain disabled while snapshot mode is active.
- Full sandbox gate: frontend **483/483 PASS**, production build PASS, backend package PASS, backend targeted regression **21/21 PASS**, Chromium/WebKit PASS.
- Hosted Preview: pending one final GitHub branch update.
- Production: not attempted.


## 2026-12-02 — P0.3 Player SSE A-C implemented in sandbox

- Added token-scoped Player SSE invalidation stream without moving authoritative state out of snapshot v2.
- Added after-commit routing for Session, Participant, MatchPlan, Match lifecycle, replacement and TurnCall lifecycle.
- Added heartbeat, connection limits, cleanup, reconnect/backoff and polling fallback.
- Fixed two issues before push: SSE initially opened before the first snapshot validated terminal/schema state; React ref/setState lint warnings were removed.
- Added Chromium/WebKit EventSource browser coverage and 500-connection broker fan-out coverage.
- Final hosted Preview and Production remain intentionally untouched until final GitHub CI is green.


## 2026-12-02 — P0.3D Host LiveSession SSE implemented in sandbox

Scope:
- add `GET /api/sessions/{sessionId}/events` for Host LiveSession;
- keep existing REST queries as source of truth; Host SSE only invalidates React Query keys;
- use a separate Host broker so Player connection caps/behavior remain unchanged;
- Host broker cap: **200 connections/process**, maximum **5 connections/session**;
- 20-second heartbeat and 30-minute emitter timeout;
- exact-session fan-out only;
- `Cache-Control: no-cache, no-transform` + `X-Accel-Buffering: no`;
- frontend `EventSource` connects through `apiUrl(...)` directly to Render;
- event reason maps to the smallest relevant Host query groups;
- duplicate event IDs are ignored;
- reconnect backoff: 1s -> 30s;
- if SSE is unsupported/disconnected, existing 5s/10s polling automatically remains active;
- while SSE is healthy, participants/courts/matches/match-plans polling stops; lightweight session metadata polling remains at 10s as an additional terminal-state safety check.

Sandbox evidence before final branch push:
- Host realtime frontend + existing live-session targeted tests: **16/16 PASS**;
- full frontend Vitest: **55 files / 490 tests PASS**;
- frontend production build: PASS;
- backend Java 25 package/testCompile: PASS;
- snapshot + Web Push + TurnCall + Player/Host realtime targeted regression: **28/28 PASS**;
- Player + Host broker capacity/fan-out tests: **6/6 PASS**;
- Host broker capacity test opens **200 connections across 40 sessions** and enforces the sixth-connection/session rejection;
- Player broker's existing 500-subscription test remains PASS;
- `git diff --check`: PASS.

P0.3E status:
- in-process connection/fan-out capacity gates now cover Player and Host brokers;
- a real network load test with hundreds of concurrent SSE sockets remains required before declaring the full P0.3 load phase DONE;
- do not run that load against production user traffic. Use a disposable/staging fixture or isolated local backend.

Release discipline:
- one final branch commit;
- one hosted Preview smoke;
- merge once;
- one Vercel + one Render production release;
- production smoke only, no synthetic high-load test on production.


## 2026-12-02 — P0.3E isolated real-network SSE load test completed

Environment:
- disposable sandbox from production main `76705f8a289e068de06905792b301e848c8e52be`;
- local PostgreSQL 18, fresh `sports_session_load` database, Flyway through v14;
- real Spring Boot backend on localhost:8080;
- no production DB/users or production traffic used.

Results:
- **200/200** Host SSE HTTP connections opened across 40 sessions (5/session);
- all 200 received `connected`; aggregate connect completion **521 ms**;
- handshake p50 **426.1 ms**, p95 **521.9 ms**, p99 **528.4 ms**, max **529.3 ms**;
- sixth connection for one session returned **503**, confirming cap enforcement;
- JVM RSS ~380 MB -> ~411 MB (about +30 MB); thread count 38 -> 228 under servlet/SSE load;
- with all 200 streams open, one real sandbox session mutation reached **5/5** target Host streams in ~**160.7 ms**.

Interpretation:
- current single-instance Host design is stable at the explicit 200-process cap in this isolated test;
- thread growth is the primary scaling concern before raising that cap;
- horizontal scaling still requires shared pub/sub because brokers are process-local.

P0.3 result: **DONE**.


## 2026-12-02 — P0.4 production observability completed

Implementation:
- Actuator health with liveness/readiness probes;
- production default exposes only `health`; `/actuator/metrics` and `/actuator/prometheus` remain **404** unless `APP_OBSERVABILITY_ENDPOINTS` explicitly enables them;
- controlled Prometheus registry for intentional/private scraping;
- HTTP request/route timing, p50/p95/p99 and 4xx/5xx metrics;
- Hikari active/idle/pending/acquire/usage/timeout metrics;
- domain gauges: active sessions/participants/matches, queued match plans, push subscriptions, overdue TurnCalls;
- counters/timer: Push success/failure, TurnCall created/acknowledged, TurnCall ack latency;
- SSE current/accepted/rejected metrics by `scope=player|host`;
- scheduled `OBSERVABILITY` summary logs and threshold-based `OBSERVABILITY_ALERT` warnings.

Default alert candidates:
- at least 20 requests/window and 5xx rate >= 5%;
- HTTP p95 >= 1500 ms;
- any Hikari pending connection;
- Push failures >= 3/window;
- any rejected SSE connection;
- any overdue TurnCall.
Thresholds are environment-overridable through `APP_OBSERVABILITY_*`.

Sandbox validation:
- default health: **200 / UP**;
- default metrics/prometheus: **404 / 404**;
- opt-in metrics mode exposes native HTTP/Hikari plus domain metrics;
- domain gauges numeric with no `NaN`;
- healthy `OBSERVABILITY` reporter lines observed with no unexpected alert;
- clean rebuild observability + Push/TurnCall + SSE suite: **22/22 PASS**;
- broad backend package + snapshot/Web Push/TurnCall/SSE/observability suite: **32/32 PASS**;
- frontend regression from the same P0.4 batch: **55 files / 490 tests PASS**, production build PASS.

Production baseline before release:
- Render steady memory ~293 MB against ~537 MB limit;
- steady CPU roughly 0.004–0.007 CPU; startup can reach 0.15 CPU limit;
- Render HTTP request-count/latency series were empty in the queried window, so app-level HTTP metrics cover that gap.

Privacy:
- no Player identifiers, phone numbers, QR tokens, Push endpoints or notification permission state are metric labels;
- no privacy-sensitive frontend telemetry added;
- Prometheus is not public by default.

P0.4 result: **DONE**. Next: **P0.5 Realistic load testing**.


## 2026-12-02 — P0.4.1 actionable TurnCall overdue metric

Production observability initially reported 3 overdue TurnCalls immediately after P0.4 release.
Read-only production verification showed all 5 `IN_PROGRESS` sessions had 0 TurnCalls, so the 3 rows were historical/non-actionable records from sessions that were no longer active.

Fix:
- `sports.turn_call.overdue` now counts only unacknowledged/unarrived/uncancelled expired TurnCalls whose session is `IN_PROGRESS` and whose match is `PLAYING`;
- no production TurnCall rows are deleted or mutated;
- this preserves historical TurnCall records while preventing a permanent false-positive alert.


## 2026-12-02 — P0.5 realistic load testing completed

- Added a reusable Node 22 load harness with an explicit production safety guard.
- Ran isolated real HTTP/SSE tests against Java 25 + PostgreSQL 18.
- Identified synchronized polling saturation between ~570 and 1,000 players on the 2-vCPU sandbox.
- Verified 1,000 Player SSE + 20 Host SSE connections with 0 errors and event p95 20 ms.
- Verified TurnCall burst ACK path (12/12 PASS, p95 15.9 ms).
- P0.5 moved to DONE.
- Next: P1.1 Host Control Center.


## 2026-12-02 — P1.1 Host Control Center completed in sandbox

- Added one-screen Host operational summary from existing session/finance/TurnCall data.
- Prioritizes exceptions before raw operational tables.
- Added quick navigation to existing controls rather than new mutation paths.
- Added realtime invalidation for Host TurnCall query.
- Full frontend regression: 493/493 PASS; production build PASS.
- Hosted Preview/Production evidence will be attached to the release PR to avoid a follow-up docs-only deployment.
- Next: P1.2 Fair-play and workload analytics.


## 2026-12-02 — P1.2 Fair-play analytics completed in sandbox

- Added transparent within-session workload/fairness analytics without a new backend endpoint.
- Added explicit estimated-time methodology because historical wait intervals are not persisted independently yet.
- Added per-player teammate/opponent diversity and repetition metrics.
- Full frontend regression: 496/496 PASS; production build PASS.
- Hosted Preview/Production evidence will be attached to the release PR to avoid a follow-up docs-only deployment.
- Next: P1.3 Reconnect and offline UX.


## 2026-12-02 — P1.3 reconnect/offline UX implemented in sandbox

- Reused the P0.3 SSE reconnect/polling fallback foundation rather than adding a second reconnect mechanism.
- Added one shared Host/Player connectivity state surface with last-update timestamp, offline/reconnected/stale/realtime states and manual retry.
- Full frontend regression: **501/501 PASS**; build/lint/diff-check PASS.
- Hosted Preview: pending final branch push.
- Production: not attempted.


## 2026-12-02 — P1.4 audit log implemented in sandbox

- Selected transaction-local PostgreSQL triggers rather than scattered application-layer writes.
- Added sanitized append-only storage, host read API and allow-listed Host audit UI.
- V1→V15 local PostgreSQL apply + direct trigger smoke PASS.
- Frontend **504/504 PASS**; build/lint/diff-check PASS.
- First GitHub audit gate on run `46828712434` reached Flyway V15 successfully but failed one **test fixture**: a replacement participant was inserted as `WAITING` without required `checked_in_at` / `waiting_since`; fixture corrected to respect the existing domain constraint.
- GitHub Testcontainers audit integration: rerun pending on corrected fixture.
- Hosted Preview / Production: not attempted.


---

## Push phase matrix (historical)

## 4. Current Overall Status

| Item | Status |
| --- | --- |
| Current phase | `PUSH-09` |
| Current gate | `PASS — local, staging, browser and real-phone acceptance complete` |
| Implementation started | YES |
| Production code changed for push | YES — browser opt-in, persistence, post-commit delivery, Player View click destination, and foreground alerts |
| Database changed for push | Additive V10.1 is live on staging after a verified V10 → V10.1 migration. |
| IAM touched | NO |
| SINGLES touched | NO |
| Web Push enabled | Verified locally with real delivery. Disabled by default. |
| Player foreground sound enabled | YES on supported browsers after explicit opt-in in the current page |
| "Next in queue" notification enabled | YES in visible Player View on an observed promotion to position 1 |

### Current platform facts relevant to this work

- Backend: Java 25 / Spring Boot 3.5.16 / Flyway.
- Frontend: React 19 / TypeScript / Vite / TanStack Query.
- Current migration head on this branch and Render staging: `V10.1 — Turn Call Runtime`; V1–V10 remain immutable and V11 does not exist.
- Player Session View route: `/player-session/:token` resolves an opaque personal token and remains read-only.
- Internal Player Session View route: `/sessions/:sessionId/player/:sessionParticipantId`.
- Current runtime state is polling-based; WebSocket/SSE is not required for background notification MVP.
- Vercel production project is currently deployed from `main`.
- Known stable frontend alias: `https://sports-session-platform-web.vercel.app`.
- Sports Supabase project was resumed on 2026-11-28 and shown Healthy in the provider dashboard.
- Render backend availability is a separate deployment concern and must be re-verified before production UAT of this feature.

## 5. Phase Matrix

| Phase | Purpose | Status | Gate to enter | Required outcome |
| --- | --- | --- | --- | --- |
| PUSH-00 | Architecture + source audit | `PASS` | none | Exact integration points identified; no code change |
| PUSH-01 | PWA + Service Worker foundation | `PASS` | PUSH-00 PASS | SW registered, production build works, no notification backend yet |
| PUSH-02 | Browser permission + PushSubscription | `PASS` | PUSH-01 PASS | Player can explicitly opt in and browser subscription is created |
| PUSH-03 | Backend subscription persistence | `PASS` | PUSH-02 PASS | Subscription safely persisted against SessionParticipant/device |
| PUSH-04 | "Tới lượt" push on Start Match | `PASS` | PUSH-03 PASS | Correct participants receive push after authoritative Match start |
| PUSH-05 | Notification click → Player View | `PASS` | PUSH-04 PASS | Worker focus/open tests and real recipient routes verified locally. Native OS click acceptance pending. |
| PUSH-06 | Foreground sound/vibration | `PASS` | PUSH-05 PASS | Visible Player View alerts once per observed turn. Physical audio and vibration pending. |
| PUSH-07 | "Sắp tới lượt" notification | `PASS` | PUSH-06 PASS | Observed queue promotion produces one in-page alert per plan and participant |
| PUSH-08 | Production device/UAT verification | `BLOCKED` | PUSH-07 PASS | Local automated QA passed. Real-device UAT and production acceptance remain pending. |
| PUSH-09 | Turn Call + ACK + Arrival | `PASS` | Explicit PUSH-09 authorization | Local QA, staging V10 → V10.1, hosted browser E2E and real-phone T0/T5/ACK/OVERDUE/ARRIVED acceptance passed. |


---

## PUSH-00–09 completion, release and reconciliation history

## 11. Current Next Action

**NEXT: Complete PUSH-08 real-device UAT and obtain release approval. Production remains NO-GO.**

## 12. PUSH-00 Completion Checkpoint

```text
PHASE: PUSH-00
STATUS: PASS

Implementation:
- Architecture/source audit only.
- No production code changed.
- No database migration created.

Files changed:
- docs/05_CHANGELOG_AND_DECISIONS.md

Targeted tests:
- Not run; PUSH-00 requires source audit and explicitly excludes full Maven/npm suites.

Final verification:
- git diff --check — PASS (no whitespace errors)
- git status --short — PASS (only this document plus preserved unrelated `.DS_Store` and root `README.md` entries)

P0:
- 0

P1:
- 0

P2/P3 backlog:
- Implementation remains gated into PUSH-01 through PUSH-08.

Deployment impact:
- None; documentation only.

Git:
- branch: feature/host-live-session-ui-v1
- commit: documentation checkpoint commit; exact hash reported after commit
- push/PR status: reported after push attempt

Decision:
READY FOR PUSH-01, BUT PUSH-01 NOT STARTED

Next exact action:
Start PUSH-01 only when explicitly instructed, using the proven bootstrap and Vercel constraints above.
```

## 13. PUSH-01 Completion Checkpoint — 2026-11-28

```text
PHASE: PUSH-01
STATUS: PASS

Implementation:
- Vite copies the Vietnamese standalone manifest, application icons, and /sw.js from public/ to dist/.
- The manifest uses / for its start URL and scope. The existing Vietnamese HTML title is retained.
- Registration runs once per document outside React StrictMode on secure production pages with service-worker support. Registration failures are contained.
- The worker uses the browser's default lifecycle. It has no fetch or cache logic and no push or notification handlers. The Player Session View continues to read authoritative API data.

Files changed:
- frontend/index.html
- frontend/public/icons/sports-192.png
- frontend/public/icons/sports-512.png
- frontend/public/manifest.webmanifest
- frontend/public/sw.js
- frontend/src/lib/registerServiceWorker.test.ts
- frontend/src/lib/registerServiceWorker.ts
- frontend/src/main.tsx
- docs/05_CHANGELOG_AND_DECISIONS.md

Targeted tests:
- npm test -- --run src/lib/registerServiceWorker.test.ts src/App.test.tsx src/features/player-session/PlayerSessionAccessPage.test.tsx src/features/player-session/PlayerSessionPage.test.tsx src/features/live-session/useLiveSessionData.test.tsx
- PASS: 42 tests across 5 files, including registration success, repeated calls, failures, unsupported and insecure browsers, development mode, and PWA asset paths.

Final verification:
- npm test -- --run — PASS: 388 tests across 43 files.
- npm run lint — PASS. The updated test file also passed a focused lint check.
- npm run build — PASS after adding Node type declarations to the asset test. The full test and lint commands ran once.
- Built asset audit — PASS. The HTML links the manifest, and dist/ contains byte-identical copies of the manifest, worker, and declared PNG icons. No VAPID, push subscription, or private key material was added.
- Local headless Chrome against a fixture API and the repository's Vercel rewrite rule — PASS. Chrome parsed the manifest and activated /sw.js with root scope. Home and Host loaded directly. The token route rendered read-only and survived a reload while controlled by the worker. Five-second polling reached the test server, which observed only GET requests. Chrome reported zero API responses served by the worker.
- git diff --check and staged whitespace check — PASS.
- git status --short — the phase files are isolated from the pre-existing .DS_Store modification and untracked root README.md.

P0:
- 0

P1:
- 0

P2/P3 backlog:
- No defects found. Live Vercel HTTPS delivery and physical-device Home Screen installation remain manual acceptance checks.

Deployment impact:
- The branch build adds static PWA assets. Vercel's existing SPA rewrite remains in place. No production deployment, backend, or database change was made.

Git:
- branch: feature/host-live-session-ui-v1
- commit: feat(pwa): add player web app foundation
- push target: origin feature/host-live-session-ui-v1

Decision:
READY FOR PUSH-02

Next exact action:
Stop at this checkpoint. Begin PUSH-02 when requested.
```

## 14. PUSH-02 Completion Checkpoint — 2026-11-28

```text
PHASE: PUSH-02
STATUS: PASS

Implementation:
- The read-only Player Session View shows a Vietnamese notification action on supported browsers with usable configuration. It explains unsupported, unconfigured, denied, and failed states, and announces pending and enabled states.
- The component starts notification permission from the user's click. Dismissing the prompt restores the action. A denial removes the action and points to browser settings.
- The browser helper waits up to five seconds for the existing worker to activate, then checks getSubscription(). It reuses an unexpired, user-visible subscription with the configured key and replaces an expired or incompatible subscription only on explicit opt-in.
- A single in-flight attempt covers repeated clicks and React StrictMode remounts. The action checks again on a subsequent visit.
- VITE_WEB_PUSH_PUBLIC_KEY is the base64url-encoded public VAPID key. The example is empty. The frontend disables opt-in when the value is absent or fails format checks. The browser validates the curve point during subscription.
- PushSubscription remains browser-only. Its data is never posted, logged, or copied to app storage. The Player View continues using its existing read and polling path.

Files changed:
- frontend/.env.example
- frontend/src/features/player-session/PlayerNotificationOptIn.test.tsx
- frontend/src/features/player-session/PlayerNotificationOptIn.tsx
- frontend/src/features/player-session/PlayerSessionPage.css
- frontend/src/features/player-session/PlayerSessionPage.tsx
- frontend/src/features/player-session/playerWebPush.ts
- docs/05_CHANGELOG_AND_DECISIONS.md

Targeted tests:
- npm test -- --run src/features/player-session/PlayerNotificationOptIn.test.tsx src/features/player-session/PlayerSessionPage.test.tsx src/features/player-session/PlayerSessionAccessPage.test.tsx src/features/live-session/useLiveSessionData.test.tsx src/lib/registerServiceWorker.test.ts
- PASS: 55 tests across 5 files, including 19 opt-in tests.

Final verification:
- npm test -- --run — PASS: 407 tests across 44 files.
- npm run lint — PASS.
- npm run build — PASS. The local acceptance build used a temporary public key. The unprefixed test canary and private-key markers were absent from the bundle.
- Local headless Chrome with built assets and existing Sports read-only fixtures — PASS. Player View loaded and the worker activated. A trusted click called native requestPermission with user activation. Before the click Chrome made no permission or subscription calls. Browser-level denial and simulated missing PushManager each showed an explanation.
- Chrome with permission granted via DevTools invoked native getSubscription and subscribe. Native subscription creation finished on the longer run. After reloading and clicking, Chrome reused it without a prompt or another subscribe call.
- The fixture server observed continued Player View polling and only GET requests. No subscription persistence request or real notification was sent. The built worker matched the source and still has no push or notificationclick handler.
- git diff --check and staged whitespace check — PASS. git status --short preserved unrelated .DS_Store and README.md entries.

P0:
- 0

P1:
- 0

P2/P3 backlog:
- No defects identified. Live HTTPS and physical-device acceptance remain, including opt-in from the installed Home Screen app on iOS.

Deployment impact:
- The opt-in requires a public VITE_WEB_PUSH_PUBLIC_KEY at frontend build time. No hosted environment values, service worker handlers, database, Flyway migrations, or backend code were changed.

Git:
- branch: feature/host-live-session-ui-v1
- commit: feat(push): add player notification subscription
- push target: origin feature/host-live-session-ui-v1

Decision:
READY FOR PUSH-03

Next exact action:
Begin PUSH-03 when requested.
```

## 15. PUSH-03 Completion Checkpoint — 2026-11-28

```text
PHASE: PUSH-03
STATUS: PASS

Implementation:
- V10__create_player_push_subscriptions.sql creates sports_private.player_push_subscriptions. The dedicated schema has no PUBLIC access and keeps subscription credentials out of public. No Supabase client or RLS was added.
- The table has id UUID PRIMARY KEY, session_participant_id UUID NOT NULL, endpoint/p256dh/auth TEXT NOT NULL, and created_at/updated_at TIMESTAMPTZ NOT NULL. The endpoint is globally unique and bounded to 2048 bytes. Check constraints require nonblank endpoints and keys.
- fk_player_push_subscriptions_participant references session_participants.id with ON DELETE CASCADE. PostgreSQL creates the primary-key and unique-endpoint indexes. idx_player_push_subscriptions_participant supports participant lookup and cleanup.
- POST /api/player-session-access/{token}/push-subscriptions accepts only endpoint and keys: { "endpoint": "https://...", "keys": { "p256dh": "...", "auth": "..." } }. The existing SessionService resolver loads the participant from the token, then the service stores the participant UUID. The request cannot choose an identity.
- Valid create and refresh return 204 with an empty body. Invalid input returns 400, unknown token returns 404, and a different participant claiming an owned endpoint receives 409. Request representations and validation messages omit credentials.
- An atomic, ownership-checked upsert keeps the original id and created_at for repeated submissions by the same participant and refreshes the keys and updated_at. Different endpoints let a participant register multiple devices. Endpoint uniqueness and the ownership predicate leave exactly one owner under concurrent claims, with no reassignment.
- The personal-link route passes its current token to the opt-in. The browser creates or reuses a subscription, then the API client sends only its endpoint and two required keys. Enabled means persistence succeeded. Save errors allow an explicit retry with retry:false and reuse of the browser subscription. Player polling stays read-only for Sports business state.
- Public VAPID configuration is unchanged. No notification was sent and no delivery gateway, listener, service-worker notification handler, or foreground alert was implemented.

Files changed:
- backend/src/main/java/com/sportssession/platform/session/api/InvalidPlayerPushSubscriptionRequestException.java
- backend/src/main/java/com/sportssession/platform/session/api/PlayerSessionAccessController.java
- backend/src/main/java/com/sportssession/platform/session/api/RegisterPlayerPushSubscriptionRequest.java
- backend/src/main/java/com/sportssession/platform/session/application/PlayerPushSubscriptionService.java
- backend/src/main/java/com/sportssession/platform/session/infrastructure/PlayerPushSubscriptionEntity.java
- backend/src/main/java/com/sportssession/platform/session/infrastructure/PlayerPushSubscriptionRepository.java
- backend/src/main/java/com/sportssession/platform/shared/api/GlobalExceptionHandler.java
- backend/src/main/resources/db/migration/V10__create_player_push_subscriptions.sql
- backend/src/test/java/com/sportssession/platform/session/api/SessionRuntimeApiIntegrationTest.java
- backend/src/test/java/com/sportssession/platform/support/FlywaySchemaIntegrationTest.java
- frontend/src/api/contracts.ts
- frontend/src/api/http.ts
- frontend/src/api/playerSessionAccessApi.test.ts
- frontend/src/api/playerSessionAccessApi.ts
- frontend/src/features/player-session/PlayerNotificationOptIn.test.tsx
- frontend/src/features/player-session/PlayerNotificationOptIn.tsx
- frontend/src/features/player-session/PlayerSessionAccessPage.tsx
- frontend/src/features/player-session/PlayerSessionPage.tsx
- frontend/src/features/player-session/playerWebPush.ts
- docs/05_CHANGELOG_AND_DECISIONS.md
- docs/02_SYSTEM_ARCHITECTURE.md

Targeted tests:
- Backend: mvn -Dtest='SessionRuntimeApiIntegrationTest#*PushSubscription*,FlywaySchemaIntegrationTest#flywayInstallsPrivatePushSubscriptionsThroughV10' test — 15 passed with zero failures, errors, or skips.
- Frontend: npm test -- --run src/api/playerSessionAccessApi.test.ts src/api/http.test.ts src/features/player-session/PlayerNotificationOptIn.test.tsx src/features/player-session/PlayerSessionPage.test.tsx src/features/player-session/PlayerSessionAccessPage.test.tsx src/features/live-session/useLiveSessionData.test.tsx — 62 passed across 6 files.

Final verification:
- mvn test — 660 tests, zero failures, errors, or skips. BUILD SUCCESS. The checkout has no Maven wrapper.
- npm test -- --run — 412 passed across 44 files. npm run lint and npm run build passed.
- PostgreSQL 18.4 Testcontainers applied V1–V10 to clean databases with Hibernate schema validation. Tests verified the private table, lookup index, foreign key rejection and cascade, and unique endpoint ownership. V1–V9 were byte-for-byte unchanged from 9b9efe3.
- git diff --check and staged whitespace check passed. The staged set contained only the intended Sports files. Unrelated .DS_Store and README.md entries were preserved.

P0:
- 0

P1:
- 0

P2/P3 backlog:
- No defects identified. A browser endpoint already associated with another participant requires a separate browser profile or device under this phase's conflict rule.

Deployment impact:
- Verified locally only. The hosted database was not changed. Flyway will apply V10 during normal backend startup after a reviewed merge and deployment.

Git:
- branch: feature/host-live-session-ui-v1
- commit: feat(push): persist participant push subscriptions
- push target: origin feature/host-live-session-ui-v1

Decision:
READY FOR PUSH-04

Next exact action:
Begin PUSH-04 when requested.
```

## 16. PUSH-04 Completion Checkpoint — 2026-11-28

```text
PHASE: PUSH-04
STATUS: PASS

Implementation:
- MatchService.publishStarted publishes immutable MatchStarted after the final flush in createAndStartNewMatch and startMatch. The former is shared by MatchPlan and recommendation acceptance. The event carries Match, Session, physical Court, and exactly four distinct SessionParticipant UUIDs, plus the Match start time. No subscription data is carried.
- PlayerTurnPushListener uses AFTER_COMMIT. The outer transaction must commit before it submits work. Rollback and rejected or replayed starts produce no delivery.
- Delivery uses two application workers and a queue capped at 32. The Host request does not wait for network I/O. Reads and any deletion have their own short repository transactions. Outbound requests use a three-second connection timeout, a five-second request timeout, and no redirects. One failed device does not prevent sends to the others.
- WebPushGateway uses nl.martijndwars:web-push:5.1.2 for AES128GCM and VAPID. The dependency tree and Java 25 executable JAR verified bcprov-jdk18on:1.87 and jose4j:0.9.7. The gateway uses JDK HTTP and excludes the library's unused HTTP clients.
- Enabled configuration validates a matching P-256 key pair and the VAPID mailto or HTTPS contact at startup. APP_WEB_PUSH_ENABLED defaults to false. APP_WEB_PUSH_PUBLIC_KEY, APP_WEB_PUSH_PRIVATE_KEY, and APP_WEB_PUSH_SUBJECT are backend runtime settings. VITE_WEB_PUSH_PUBLIC_KEY may hold the same public key.
- The UTF-8 JSON payload contains type PLAYER_TURN, matchId, title "Tới lượt bạn!", body "Vui lòng vào Sân 2." for a court named Sân 2, and courtName when available. It carries no URL or personal token.
- The 90-second TTL is capped by time remaining from Match start. Stale queued work is skipped. Delivery loads all subscriptions for the four participant UUIDs and skips participants with no device.
- HTTP 404 and 410 remove the matching subscription only if its persisted update timestamp is unchanged. Temporary responses and exceptions retain the row. Only identifiers, status, and error categories are logged.
- The existing worker validates PLAYER_TURN JSON and displays a native notification using the Sports icon and player-turn:<matchId> tag. The worker leaves app requests and Player polling unchanged.

Files changed:
- backend/.env.example
- backend/pom.xml
- backend/src/main/java/com/sportssession/platform/match/application/MatchService.java
- backend/src/main/java/com/sportssession/platform/match/application/MatchStarted.java
- backend/src/main/java/com/sportssession/platform/notification/push/JavaWebPushGateway.java
- backend/src/main/java/com/sportssession/platform/notification/push/PlayerTurnMessage.java
- backend/src/main/java/com/sportssession/platform/notification/push/PlayerTurnPushDeliveryService.java
- backend/src/main/java/com/sportssession/platform/notification/push/PlayerTurnPushListener.java
- backend/src/main/java/com/sportssession/platform/notification/push/WebPushConfiguration.java
- backend/src/main/java/com/sportssession/platform/notification/push/WebPushGateway.java
- backend/src/main/java/com/sportssession/platform/session/infrastructure/PlayerPushSubscriptionRepository.java
- backend/src/main/resources/application.yml
- backend/src/test/java/com/sportssession/platform/match/api/StartMatchApiIntegrationTest.java
- backend/src/test/java/com/sportssession/platform/matchmaking/api/MatchmakingRecommendationAcceptanceControllerTest.java
- backend/src/test/java/com/sportssession/platform/matchmaking/api/MatchmakingRecommendationAcceptanceIntegrationTest.java
- backend/src/test/java/com/sportssession/platform/matchmaking/application/MatchmakingRecommendationAcceptanceServiceTest.java
- backend/src/test/java/com/sportssession/platform/matchplan/api/MatchPlanApiIntegrationTest.java
- backend/src/test/java/com/sportssession/platform/notification/push/JavaWebPushGatewayTest.java
- backend/src/test/java/com/sportssession/platform/notification/push/PlayerTurnPushDeliveryServiceTest.java
- docs/04_DEPLOYMENT_AND_OPERATIONS.md
- docs/05_CHANGELOG_AND_DECISIONS.md
- docs/02_SYSTEM_ARCHITECTURE.md
- frontend/public/sw.js
- frontend/src/lib/playerTurnServiceWorker.test.ts

Targeted tests:
- Backend: 20 passed, zero failures, errors, or skips. Tests covered direct start, outer rollback, MatchPlan, recommendation acceptance, exact recipient selection, duplicate prevention, provider outcomes, VAPID validation, and encrypted Java 25 requests.
- Frontend: 43 passed across 4 files. Tests covered worker display and rejection, malformed payloads, worker registration, read-only polling, and Player opt-in.

Real browser acceptance:
- The repackaged Java 25 Spring Boot JAR started with an ephemeral VAPID pair and clean local PostgreSQL 18.4. No hosted settings were changed.
- Two fresh Chrome origins used the built SPA, real Player Session routes, trusted opt-in clicks, and native PushSubscription. The real backend returned 204 twice and PostgreSQL held two subscriptions. One belonged to a Match participant and one to a waiting participant outside the Match.
- The Host MatchPlan start returned PLAYING. The live provider accepted exactly one send. Chrome's native service-worker registration returned the notification with the correct Match tag, title "Tới lượt bạn!", and body "Vui lòng vào Sân 2.". The subscribed waitlisted control returned zero notifications.

Final verification:
- mvn test — 677 tests, zero failures, errors, or skips. BUILD SUCCESS.
- mvn dependency:tree and executable-JAR packaging — BUILD SUCCESS.
- npm test -- --run — 415 tests passed across 45 files. npm run lint and npm run build passed.
- Git whitespace checks passed. V1–V10 were byte-for-byte unchanged from 20f41d1 and no V11 exists. The built worker matched source. No private key material was committed or emitted in the frontend bundle.

P0/P1:
- 0 confirmed.

P2/P3:
- P2: An in-process queue may lose a notification if the process exits after commit and before sending, or if its bounded queue fills. The committed Match is preserved. This phase adds no durable delivery queue.
- P3: 0 identified.

Deployment impact:
- Verified locally. Delivery defaults to disabled. Render, Vercel, and the hosted database were not modified.

Git:
- branch: feature/host-live-session-ui-v1
- commit: feat(push): notify players when match starts
- push target: origin feature/host-live-session-ui-v1

Decision:
READY FOR PUSH-05

Next exact action:
Begin PUSH-05 when requested.
```

## 17. PUSH-05 Completion Checkpoint

```text
PHASE: PUSH-05
STATUS: PASS

Implementation:
- The PUSH-04 AFTER_COMMIT listener hands the existing MatchStarted event to the delivery worker. The event carries participant UUIDs. Delivery makes one read-only lookup scoped to the Match Session and participant UUIDs to read their stored personalAccessToken values.
- Each subscription is matched to its own SessionParticipant UUID. Its encrypted PLAYER_TURN payload gains url: "/player-session/<UUID>", using that participant's stored token. Multiple devices for the same participant receive the same URL. An unresolved binding is skipped.
- The notification title, body, icon, and player-turn:<matchId> tag are preserved. A valid path is stored as notification.data = { url }. Logs retain safe IDs and error categories, and the message string representation omits the route. Tokens stay out of MatchStarted, subscription rows, and visible notification text.
- At display and click, the worker requires a literal /player-session/<UUID> path on its own origin. Absolute and protocol-relative URLs, credentials, query strings, fragments, malformed tokens, and paths requiring normalization are rejected. Older payloads without a route still display and have no click destination.
- Clicking a recognized notification closes it. The worker compares normalized origin and exact pathname against window clients, including uncontrolled clients, and focuses the exact Player View if present. With no match it opens the relative route once. Browser focus/open failures are contained, and a focus failure does not open a duplicate. Host tabs and other players' tabs are left alone.
- The existing /player-session/:token route resolves through GET /api/player-session-access/{token}. An unknown token shows the existing "Không tìm thấy liên kết" screen. The click performs no Sports business mutation.

Files changed:
- backend/src/main/java/com/sportssession/platform/notification/push/PlayerTurnMessage.java
- backend/src/main/java/com/sportssession/platform/notification/push/PlayerTurnPushDeliveryService.java
- backend/src/main/java/com/sportssession/platform/session/infrastructure/SessionParticipantRepository.java
- backend/src/test/java/com/sportssession/platform/match/api/StartMatchApiIntegrationTest.java
- backend/src/test/java/com/sportssession/platform/notification/push/JavaWebPushGatewayTest.java
- backend/src/test/java/com/sportssession/platform/notification/push/PlayerTurnPushDeliveryServiceTest.java
- frontend/public/sw.js
- frontend/src/lib/playerTurnServiceWorker.test.ts
- docs/05_CHANGELOG_AND_DECISIONS.md
- docs/02_SYSTEM_ARCHITECTURE.md

Targeted tests:
- Maven: 55 passed across PlayerTurnPushDeliveryServiceTest, JavaWebPushGatewayTest, StartMatchApiIntegrationTest, and MatchPlanApiIntegrationTest. Verified isolation across players and devices, scoped lookup, log redaction, token-free events, commit and rollback, 90-second TTL, and 404/410 cleanup.
- Vitest: 39 passed across playerTurnServiceWorker.test.ts, registerServiceWorker.test.ts, and PlayerSessionAccessPage.test.tsx. Verified URL validation at both stages, safe handling of old payloads, exact-tab focus, new-tab opening, unrelated tabs, and browser promise rejections.

Browser acceptance:
- A production-built SPA and packaged backend ran against disposable PostgreSQL with two separate loopback browser origins. Both players opted in through Chrome, and each subscription persisted with HTTP 204.
- MatchPlan start returned PLAYING. Chrome received two actual provider-delivered notifications with the expected Vietnamese title/court body and distinct recipient URLs. The built route resolved each intended identity and displayed the read-only PLAYING view. An unknown token showed the existing safe error. Route verification generated only GET requests.
- The harness navigated using each delivered URL. The native OS click could not be driven from headless Chrome, and local native desktop Accessibility automation was unavailable. Manual native click verification remains pending for an open exact tab, a closed Player View, and a second recipient.

Final verification:
- Full backend: 677 tests passed, with zero failures, errors, or skips.
- Full frontend: 438 tests passed across 45 files. Lint and production build passed.
- Git whitespace and migration checks passed. V1–V10 are byte-for-byte unchanged, and V11 does not exist. No private VAPID key is committed.

P0 / P1:
- 0 / 0.

P2 / P3:
- No new defects. The existing in-process delivery-loss risk remains. The existing opt-in confirmation still says sending is unavailable, and the PUSH-02 UI is outside this phase.

Deployment impact:
- Verification was local with real push delivery. Hosted deployment and database were untouched. PUSH-05 adds no fetch/cache handler, permission change, sound/vibration, NEXT_MATCH, SINGLES, or IAM/EOP changes.

Git:
- branch: feature/host-live-session-ui-v1
- commit: feat(push): open player view from notification
- push target: origin feature/host-live-session-ui-v1

Decision:
READY FOR PUSH-06

Next exact action:
Begin PUSH-06 only when requested.
```

## 18. PUSH-06 Completion Checkpoint — 2026-11-28

```text
PHASE: PUSH-06
STATUS: PASS

Implementation:
- PlayerSessionScreen uses authoritative data from useLiveSessionData. The existing model gives LEFT and PAUSED precedence and otherwise derives PLAYING from an assigned PLAYING Match. The model now exposes its UUID when exactly one such Match is known. The Match assignments supply teammate and opponents; the Session Court joins to the venue court for its name. A queued MatchPlan carries no playing Match identity.
- Polling remains five seconds. Cached participant and Match rows can render, but they cannot establish a transition until both queries complete fresh successful reads after mount. The first authoritative snapshot establishes a silent baseline, including initial PLAYING. An unresolved PLAYING snapshot does not consume an observed transition.
- A visible transition from observed non-PLAYING to PLAYING with a known Match UUID alerts once per Match in the Player View. The detector also records Matches first observed on load or while hidden, so a return to the tab does not replay them. Polls, metadata updates, and rerenders of an already observed Match do not alert. If polling misses the intervening non-PLAYING state, the detector has no new transition to announce.
- The alert uses the document's visibility state, with no extra focus requirement. The accessible banner shows "Tới lượt bạn!" and the court while the alerted Match is displayed.
- The existing "Bật thông báo tới lượt" gesture silently creates or resumes one local AudioContext per view and enables haptics for that view. Priming is independent of permission and subscription persistence. The chime synthesizes two notes over 650 ms. Supported vibration uses [150, 75, 150] ms. Audio and haptic failures leave the visual alert available. Reload requires new user activation for local sound and vibration. The internal UUID View has the visual alert and no opt-in action.
- The enabled message now reads "Đã bật thông báo tới lượt trên thiết bị này." It appears after subscription persistence succeeds. No Sports business state is written by the foreground alert.
- Service-worker notification display, payload route, click handling, and background delivery are unchanged. The operating system may also play its own notification sound according to browser/device settings. Native and local sound overlap requires physical-device verification.

Files changed:
- frontend/src/features/live-session/useLiveSessionData.ts
- frontend/src/features/live-session/useLiveSessionData.test.tsx
- frontend/src/features/player-session/PlayerNotificationOptIn.tsx
- frontend/src/features/player-session/PlayerNotificationOptIn.test.tsx
- frontend/src/features/player-session/PlayerSessionPage.css
- frontend/src/features/player-session/PlayerSessionPage.tsx
- frontend/src/features/player-session/PlayerSessionPage.test.tsx
- frontend/src/features/player-session/playerSessionModel.ts
- frontend/src/features/player-session/usePlayerTurnAlert.ts
- docs/05_CHANGELOG_AND_DECISIONS.md
- docs/02_SYSTEM_ARCHITECTURE.md

Targeted tests:
- 102 passed across PlayerSessionPage, PlayerSessionAccessPage, PlayerNotificationOptIn, playerSessionModel, useLiveSessionData, playerTurnServiceWorker, and registerServiceWorker.
- Covered cached and staggered data, first load and reload, Match UUID dedupe, visibility, visual alert, StrictMode, priming and unsupported APIs, rejected playback or vibration, permission denial, subscription persistence, read-only traffic, unchanged polling, and unchanged worker behavior.

Final verification:
- npm test -- --run: 447 passed across 45 files. Lint and production build passed.
- Built Chrome run used a loopback API fixture, a trusted opt-in click, and real Web Audio calls. One visible WAITING-to-PLAYING transition started one tone. Two further five-second polls stayed quiet, a reload during PLAYING stayed quiet, and a new Match after WAITING produced a second alert.
- A genuinely hidden tab read the transition through the existing refresh action. No chime, vibration, banner, or replay occurred. Chrome displayed the native notification with its Player route through the unchanged worker after a DevTools-injected push. A visible transition before opt-in displayed only the banner. Only the explicit opt-in posted to the subscription fixture.
- Physical audible output, haptic output, OS sound overlap, and the earlier native notification click check remain manual. The Chrome fixture used a mocked push subscription and did not perform a new provider delivery.
- Git whitespace checks passed. Backend and worker source are unchanged. The database was untouched. Flyway V1–V10 are byte-for-byte unchanged, and V11 does not exist.

P0 / P1:
- 0 / 0.

P2 / P3:
- No new defects. Fixed the prior opt-in wording. The existing in-process Web Push delivery caveat remains.

Deployment impact:
- Frontend-only feature, verified locally. No remote audio dependency, autoplay loop, new backend push event, NEXT_MATCH, SINGLES, or IAM/EOP changes.

Git:
- branch: feature/host-live-session-ui-v1
- commit: feat(push): add foreground turn alert
- push target: origin feature/host-live-session-ui-v1

Decision:
READY FOR PUSH-07

Next exact action:
Begin PUSH-07 only when requested.
```

Browser behavior references for audio activation, vibration, and native notification sound. [Chrome autoplay policy](https://developer.chrome.com/blog/autoplay), [W3C Vibration API](https://www.w3.org/TR/vibration/), [Notifications Standard](https://notifications.spec.whatwg.org/).

## 19. PUSH-07 Completion Checkpoint — 2026-11-28

```text
PHASE: PUSH-07
STATUS: PASS

Authoritative source:
- GET /api/sessions/{sessionId}/match-plans returns persisted MatchPlan identity, QUEUED/terminal status, queuePosition, Session Court ID, and SessionParticipant assignments. MatchPlanService.reorder updates the per-court rank and start requires position 1. MatchPlan UUID exists before start; startedMatchId refers to the Match created at start.
- Player View resolves the court name through the Session Court and venue court data. An in-progress Session, WAITING participant, one assigned QUEUED MatchPlan, known plan identity, positive integer rank, and resolved court are required. Ambiguous, missing, cancelled, and started plans cannot create queue notifications.

Implementation:
- The first valid polling snapshot is a baseline. Only an observed promotion of the same MatchPlan from a known position greater than 1 to position 1 yields NEXT_MATCH. A new plan first seen at position 1 is also a baseline. Unknown data, a failed queue read, and disconnect reset observation. After reconnect the queue read must advance before observation resumes.
- The browser records one shown alert per NEXT_MATCH, Session UUID, SessionParticipant UUID, and MatchPlan UUID. Reload, repeated polls, and demotion then re-promotion of an already announced plan do not repeat it. If browser storage is unavailable, dedupe is limited to the mounted view. A different MatchPlan can qualify on its own observed promotion.
- In the visible Player View the alert reads "Sắp tới lượt" and "Bạn là trận kế tiếp ở <court>." It is visual, announced via the existing live region, and independent of OS notification permission. Hidden promotions do not replay, and the old message clears if the plan leaves first, becomes unavailable, moves courts while remaining first, or gives way to PLAYING.
- PLAYER_TURN retains its existing visual, audio, vibration, Web Push subscription, and click behavior. NEXT_MATCH uses no sound, system notification, or new Web Push event. Polling remains five seconds and the Player View remains read-only for Sports state.

Files changed:
- frontend/src/features/live-session/useLiveSessionData.ts
- frontend/src/features/live-session/useLiveSessionData.test.tsx
- frontend/src/features/player-session/PlayerSessionPage.tsx
- frontend/src/features/player-session/PlayerSessionPage.test.tsx
- frontend/src/features/player-session/playerSessionModel.ts
- frontend/src/features/player-session/useNextMatchAlert.ts
- docs/05_CHANGELOG_AND_DECISIONS.md
- docs/02_SYSTEM_ARCHITECTURE.md

Verification:
- 118 focused tests passed across seven files, including PUSH-05 and PUSH-06 regression tests.
- 463 full frontend tests passed across 45 files. Lint, production build, and Git whitespace checks passed.
- The built SPA ran in headless Chrome against a loopback API fixture. It observed promotion through real polls, kept one banner through two further polls, suppressed repeated alerts across reload, and allowed a distinct plan. Browser offline/online emulation, a failed queue read, genuinely hidden tab, denied notification permission, and PLAYER_TURN priority all passed. Browser fixture traffic was GET-only.
- Phone and assistive technology acceptance with real Host reordering and match start remain manual. Prior phase native notification clicks, physical chime/vibration, and OS sound overlap remain manual.

P0–P3:
- No new defects identified. Production was not deployed. Backend, service worker, and database are unchanged. Flyway V1–V10 are byte-for-byte unchanged and no V11 exists. No SINGLES or IAM/EOP changes.

Git:
- branch: feature/host-live-session-ui-v1
- commit: feat(push): add next match alert
- push target: origin feature/host-live-session-ui-v1

Decision:
READY FOR PUSH-08

Next exact action:
Begin PUSH-08 only when requested.
```

## 20. PUSH-08 Release Readiness — 2026-11-28

**Phase BLOCKED · Automated QA PASS · MANUAL_UAT_PENDING · Production NO-GO**

### Scope and evidence

- Audited the Sports feature baseline `cefb4db7f9f91f80100b1b71fbda258b21c1f512` against remote `main` at `233b0f450b7881ccee1f71c6afa583a98a171b58`. The earlier push series adds the service worker and immutable V10 to the release diff. PUSH-08 changes neither.
- The P1 audit found the Player activity card omitted the authoritative numeric queue rank. The card now shows it when the existing queue snapshot is usable. Tests cover position 2, position 1, and omission for missing or ambiguous data. No queue, alert, subscription, or worker behavior was added or changed.
- Focused frontend: 120 tests across 8 files. Full frontend: 463 across 45. Lint, production build, and Git whitespace checks passed. Focused backend regression: 60 tests with local PostgreSQL, including after-commit delivery, recipient isolation, 404/410 cleanup, Match start, and Flyway.
- Built frontend, packaged backend, a fresh PostgreSQL 18.4 container, eight checked-in test players, and two courts. Host opened the seeded test session and used the real UI to start and finish two matches and reorder a subsequent plan. Player P5 saw the same plan move from rank 2 to 1, the correct "Sắp tới lượt" message, then the official "Tới lượt bạn!" with one Web Audio invocation. Repeated polls, reload, reconnect, and a new plan behaved as expected. P6 retained the read-only screen with notifications denied. The hidden tab showed the updated rank without replaying its banner.
- Two browser subscriptions, one in each group, persisted through the real backend. FCM delivered one real notification to each subscribed recipient when its own group started. The other subscribed group received none for that match. Notification data carried only the intended Player route. The backend tests also exercised the four-recipient targeting and expired-endpoint logic. Player traffic was GET-only apart from explicit opt-in subscription POSTs.
- Local rollback rehearsal passed. The current main backend was built from its pinned SHA, booted on a separate Docker database already migrated through V10, and returned health UP. No hosted database action was taken.
- GitHub had no workflow definitions, Actions runs, or open PR for the initial feature head. The Vercel deployment and preview-comments checks were green. Those vendor checks establish build status. Automated app tests are the separately recorded local checks. The release PR is to remain draft while the gate is blocked.
- Vercel reported the feature baseline preview as READY. The authenticated preview returned the real notification service worker. Public production served the current main frontend over HTTPS. The Render health endpoint returned 200 UP after an initial timeout and echoed the exact production frontend CORS origin. Current main is the baseline, and its /sw.js request still falls through to SPA HTML. Hosted Supabase identity/schema status and production Web Push configuration were not independently verified.
- Backend source, Web Push subscription, token click handling, foreground and next-match detectors, polling cadence, and worker are unchanged from PUSH-07. Flyway V1–V10 are byte-for-byte unchanged, and V11 does not exist. No SINGLES or IAM/EOP work was performed.

### Real-device acceptance

| Surface | Evidence | Gate |
| --- | --- | --- |
| Android Chrome | No physical Android device was connected. | MANUAL_UAT_PENDING |
| iPhone Safari / Home Screen PWA | No physical iPhone or iPad was connected. | MANUAL_UAT_PENDING |
| Desktop Chrome | Supported in local headless UAT, including live FCM receipt and Web Audio scheduling. Physical audio and native notification click need a tester. | MANUAL_UAT_PENDING |
| Screen reader | HTML live-region regression checks passed. Actual spoken output, ordering, and duplicate announcement checks need a tester. | MANUAL_UAT_PENDING |

For manual UAT use a separate Sports sandbox session with eight test players and two courts. On each supported device, opt in with a test Player link, verify the two-note chime and supported vibration, then check foreground, hidden or locked receipt, exact-tab focus and closed-tab opening from native notifications, and isolation between groups. Listen for duplicate system and local sound. On a separate denied-permission profile verify that the view stays usable. With a screen reader, confirm "Sắp tới lượt" and then "Tới lượt bạn!" are each announced once with the correct court and remain quiet on poll and reload.

### Production gate and smoke checklist

- [ ] Complete physical UAT and obtain explicit release approval for the reviewed PR head.
- [ ] Confirm the exact preview build, deployed asset types, rendered deep links, and candidate backend health and CORS in an approved isolated environment. Keep preview test traffic away from real user data.
- [ ] Confirm the hosted Sports project is healthy and capture the current Flyway head, Render live deploy ID, and recoverable deployment. Record the Vercel known-good baseline `dpl_SwwNZ6rbYcdHQuBaJBqWHQvd5A1P` at `233b0f4`.
- [ ] Before enabling delivery, confirm backend and frontend public VAPID keys match, private material stays server-side, and the production and approved preview origins are configured explicitly.
- [ ] After an approved rollout, verify the exact production SHA on both providers, Render health, Flyway V10 startup, CORS, JavaScript content type at /sw.js, manifest content type and root worker scope, and the SPA deep link. Exercise Host/Player with an approved test session, including recipient isolation and Player GET-only business traffic.
- [ ] If smoke fails, stop rollout and have the release owner select the previous compatible Render deploy and the known-good Vercel production deployment. Recheck health, CORS, and core Player/Host routes. Preserve database data and migration history. Keep V10 applied. Re-enable provider auto-deployment only after the incident is resolved and the owner approves.

No production merge, deployment, rollback, environment change, or data write occurred during this checkpoint.

[Vercel Instant Rollback](https://vercel.com/docs/instant-rollback) · [Render Rollbacks](https://render.com/docs/rollbacks)

### PUSH-08A — Hosted Readiness Audit — 2026-11-30

**Decision: `BLOCKED_CONFIG` · `HOSTED_READY_FOR_DEVICE_UAT = NO`**

#### GitHub baseline

- Feature head was `f3a1bf0462730cd68731051ecacde75b57b3404b` when the hosted audit began. PR #3 remained open and draft against `main`, and GitHub reported a clean merge state.
- The only pre-existing worktree entries were the preserved modified `.DS_Store` and untracked `README.md`.

#### Supabase and hosted Flyway

- The connected Supabase account did not expose an identifiable Sports project. Its only `ACTIVE_HEALTHY` project contained Wordsky `ws_*` tables and no Sports or Flyway tables, so it was rejected as evidence after one read-only schema discovery query. The correct Sports project ref and Management API health status remain unverified.
- The live Sports backend connected through a Supabase pooler to PostgreSQL 17.6. Render startup logs at `2026-11-30T04:13Z` reported `Current version of schema "public": 9` followed by `No migration necessary`.
- `HOSTED_FLYWAY_HEAD=9`. V10 was not applied manually. The intended release sequence remains hosted V9 → approved Render deployment from merged `main` → Flyway applies V10 once → Hibernate validates.
- `HEAD /api/venues` returned HTTP 200 through the live backend. This DB-backed controller read, together with successful Flyway startup, proves Render-to-PostgreSQL connectivity without reading or changing Sports rows.

#### Render

- Service: `sports-session-platform-api` (`srv-dal4upm7bikc73eda3dg`), `https://sports-session-platform-api.onrender.com`.
- Configuration: branch `main`, root `backend/`, Docker runtime, active and not suspended, auto-deploy on commit.
- Live deploy: `dep-dal5o1e7bikc73efr150`, commit `4387879f2cd4030bb5f223f351fd2121723d7801`, status `live`.
- `GET /api/health` returned HTTP 200 with `{"status":"UP"}`. Render's configured HTTP health-check path is empty, not the expected `/api/health`; the platform is using its default TCP probe.
- The available Render MCP connection does not expose environment-variable reads, and no authenticated Render CLI/API credential was available. Datasource connectivity is proven, but the exact configured variable names and presence of `APP_WEB_PUSH_ENABLED`, public key, private key, and subject cannot be attested from hosted configuration.

#### Vercel

- Project: `sports-session-platform-web` (`prj_en9a85rHS4kNjqlLo2FTU7w1UPJm`). The production deployment `dpl_SwwNZ6rbYcdHQuBaJBqWHQvd5A1P` is READY at `233b0f450b7881ccee1f71c6afa583a98a171b58` from `main`.
- PR #3 preview `dpl_B7MQgLWLytTwxHM3bi2A3Tg76hWX` is READY at `f3a1bf0462730cd68731051ecacde75b57b3404b` and carries the PUSH feature branch. No promotion occurred.
- Both deployed bundles target `https://sports-session-platform-api.onrender.com`. Vercel lists `VITE_API_BASE_URL` for production and preview. The preview therefore calls the production Sports backend.
- Vercel does not list `VITE_WEB_PUSH_PUBLIC_KEY`, and no P-256 VAPID public-key candidate is embedded in the preview bundle. Frontend public-key presence is FAIL.

#### VAPID, CORS, and security

- Backend `APP_WEB_PUSH_ENABLED`, public key, private key, and subject: **UNVERIFIED** because hosted Render environment variables cannot be read through the available access path. The current live backend commit predates the Web Push implementation.
- Frontend `VITE_WEB_PUSH_PUBLIC_KEY`: **ABSENT**. Public-key alignment: **FAIL / cannot compare**, because the frontend side is missing. No raw key or private material was printed or recorded.
- CORS: production origin `https://sports-session-platform-web.vercel.app` returned a successful preflight with that exact `Access-Control-Allow-Origin` and no wildcard. The exact PR preview origin returned HTTP 403 `Invalid CORS request`. Preview-to-backend CORS is `BLOCKED_CONFIG`.
- Git contains no private VAPID value. The preview browser bundle contains no private-key marker, private VAPID environment name, JDBC URL, datasource-password name, or database credential. Source reads only the Vite public-key variable.
- `sports_private.player_push_subscriptions` remains defined only by V10. Flyway V1–V10 are unchanged from PUSH-07 and no V11 exists. The hosted V9 database does not have that V10 table yet by design.

#### Required release-time environment

- Render must have `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, an explicit non-wildcard `APP_CORS_ALLOWED_ORIGINS`, `APP_WEB_PUSH_ENABLED=true`, `APP_WEB_PUSH_PUBLIC_KEY`, `APP_WEB_PUSH_PRIVATE_KEY`, and a valid `APP_WEB_PUSH_SUBJECT`.
- Vercel production and the approved test target must have `VITE_API_BASE_URL=https://sports-session-platform-api.onrender.com` and `VITE_WEB_PUSH_PUBLIC_KEY` equal to the Render public key. Private VAPID material must remain backend-only.
- Before device UAT begins, grant read-only access to the actual Sports Supabase project, add and fingerprint-match the public VAPID key, prove the Render private key and subject are present without exposing them, allow the exact approved preview origin without a wildcard, and configure Render's health-check path as `/api/health`.

No merge, ready-for-review transition, production deployment, preview promotion, production database write, migration execution, V11, SINGLES, IAM/EOP access, or IAM/EOP change occurred during PUSH-08A.

### PUSH-08A.1 — Hosted Staging Readiness — 2026-11-30

**Decision: `BLOCKED_CONFIG` · Chrome GCM channel failed after provider 201 · PUSH-08B locked**

#### Staging Render

- Service `sports-session-platform-api-staging` (`srv-dc6h5ddg1s2s73ci0dk0`) is on the feature branch at `ca077162a5c28ae3b23dd1788b680fcdd42325ea`, uses Docker from `backend`, and exposes `https://sports-session-platform-api-staging.onrender.com` with health path `/api/health`.
- Web Push activation deploy `dep-dc6himnf3r2c73a4j570` reached `live`. Spring accepted the enabled P-256 key pair and `mailto:` subject, Flyway reported schema version 10, Hibernate/JPA initialized, and no VAPID startup exception or secret value appeared in logs.
- `GET /api/health` returned HTTP 200 with `{"status":"UP"}`. DB-backed `GET /api/venues` returned HTTP 200 before test-data creation.
- The four Web Push values were merged into this staging service only. `render.staging.yaml` now declares `APP_WEB_PUSH_ENABLED`, public key, private key, and subject as manual `sync: false` variables, so a future Blueprint sync cannot restore `false` or commit/overwrite secret material.
- The temporary diagnostic logger was returned to INFO after provider testing. Latest cleanup deploy `dep-dc6leh97lnhs73fhb1ug` reached `live`; no production service environment was mutated.

#### Staging database

- Render PostgreSQL `sports-session-platform-staging-db` (`dpg-dc6g62m1egvs73f1ardg-a`) remained private-only. Runtime logs identify PostgreSQL 17.12.
- Application startup from the empty database validated and applied V1 through V10, then later startups reported `Current version of schema "public": 10` and no migration necessary. Hibernate continued to validate the schema.
- Eight disposable staging Players, two Courts, one Session, Participants, and MatchPlans were created through normal Sports APIs only. No direct SQL, production copy, public DB allow-list, schema drop, or production row access was used.

#### VAPID and Vercel Preview

- Staging Web Push is enabled. Backend public key, backend private key, and subject are present; only the public key was sent to Vercel Preview. The public-key SHA-256 fingerprint on both sides is `52ab290ed1fce50a752b275ddc4127d5381e4ffcf84a4855294de0d6e8f0eb5f` (`MATCH = YES`). No raw key is recorded here.
- Branch-specific Preview variables point `VITE_API_BASE_URL` to the staging API and set the matching public VAPID key. The existing production-target environment entry was not edited, and no production public-key entry was added.
- Preview deployment `dpl_HesHiUBS3du6ubT3yx6eRJcosUuv` rebuilt commit `ca077162a5c28ae3b23dd1788b680fcdd42325ea` and reached `READY`. Its stable alias is `https://sports-session-platform-web-git-9f2d91-nghias-projects-6f5417e1.vercel.app`; it was not promoted.
- Bundle inspection found the staging API origin and matching public-key fingerprint, not the production API origin. It found no private VAPID key, JDBC URL, datasource password, or private-key environment marker. Chrome network observation independently showed only the staging API origin.
- Staging CORS returned HTTP 200 for both `OPTIONS /api/venues` and safe `GET /api/venues`, with the exact stable alias in `Access-Control-Allow-Origin` and no wildcard.

#### Hosted subscription and notification smoke

- Two fresh Chrome 158 profiles opened the actual protected branch Preview. Both had notification permission granted, an activated root-scope worker, a native FCM `PushSubscription`, and a successful staging `POST /api/player-session-access/{token}/push-subscriptions` response with HTTP 204. Player business traffic remained GET-only apart from this explicit opt-in POST.
- Authoritative queue movement from position 2 to position 1 displayed one `Sắp tới lượt` alert. Remaining at position 1 across polls did not create another transition. Starting that MatchPlan replaced it with the valid foreground `Tới lượt bạn!` state. The control profile did not show the target Player's foreground alert.
- The first hosted attempt did not pass: one delivery failed before provider response with `HttpConnectTimeoutException`; a bounded retry reached the provider but returned HTTP 410, after which the backend correctly deleted that obsolete endpoint.
- A later clean retry used two new visible Chrome 158 profiles. The obsolete profile had no remaining PushManager subscription. Player A and control Player B created different fresh FCM subscriptions with endpoint SHA-256 fingerprints `557678f379d49dc44fd6f1f18acf9fe59adf094cc14ec6eb13ffa398b936caa3` and `8056ce031686acbb93420b2f8965927f80d0ac081e1325fb4a3f8c0b857faf47`; raw endpoints and subscription keys were not recorded. Both normal UI opt-ins posted to staging and returned HTTP 204, and reopening each tab proved the current activated root-scope worker controlled the page.
- Player A was backgrounded before MatchPlan start. The Match committed as `PLAYING`, AFTER_COMMIT selected the new Player A subscription, and the real FCM provider returned HTTP 201 for match `76841c73-d34d-419d-905f-d7b52ad0b2a1`. The provider leg therefore passed.
- Native delivery still failed at the browser boundary. Chrome logged `PHONE_REGISTRATION_ERROR`, then GCM/MCS HTTP 401 `Authentication Failed: wrong_secret` and reset its connection. Player A's PushManager subscription disappeared, no service-worker notification was present, and no macOS notification appeared. Notification click could not be tested. Player B showed no notification, but native recipient isolation cannot be claimed because Player A did not receive the expected notification.
- Result matrix: subscription persistence **PASS**; NEXT_MATCH hosted smoke **PASS**; foreground PLAYER_TURN **PASS**; AFTER_COMMIT worker selection **PASS**; provider accepted **PASS (201)**; browser/OS received **FAIL**; notification click **BLOCKED**; native notification recipient isolation **FAIL / not proven**; Player read-only safety **PASS**.

#### Security and gate

- No private VAPID value or database credential was printed, committed, placed in docs, sent to Vercel, or embedded in the browser bundle. Flyway V1–V10 are unchanged on this feature branch and V11 does not exist. No SINGLES or IAM/EOP work occurred.
- PR #3 remained open and draft. The final read-only audit found that `main` and the production providers had advanced independently to commit `68b52c02195db8910c41c6b226d694a1925586de` while this staging audit was in progress; PUSH-08A.1 did not initiate or alter that external production rollout. PR #3 consequently reported a dirty merge state. Production was not rolled back or otherwise changed by this task.
- Required continuation: repeat on a supported browser/device whose Google Push Messaging channel authenticates successfully, receive and click the native notification to the exact safe Player route, and directly prove recipient isolation. Provider 201 is already proven. Reconcile the draft PR with the independently advanced `main` only under a separately approved scope; do not merge/rebase or copy production V9.1 into this V10 staging line as part of PUSH-08A.1.

`READY_FOR_REAL_DEVICE_UAT = NO`. Full PUSH-08 remains blocked and PUSH-08B is not unlocked.

### PUSH-08B evidence received before PUSH-09 — 2026-11-30

- The user independently confirmed that a real phone received the hosted `PLAYER_TURN` notification through Vercel Preview → Render staging → FCM after the provider returned HTTP 201.
- This closes native receipt for that path only. Notification-click routing and native recipient isolation still lack separate hosted evidence, so PUSH-08 is not represented as fully accepted or production-ready.

## 21. PUSH-09 — Turn Call + ACK + Arrival — 2026-11-30

**Phase `PASS` · local, staging, browser and real-phone gates PASS**

### Architecture and state

- Authoritative `MatchStarted` remains emitted inside the Match start transaction after the Match and participant runtime are flushed. `TurnCallLifecycleListener` handles it at `AFTER_COMMIT` and starts a new transaction that inserts one row per `SessionParticipant`. The unique `(match_id, session_participant_id)` constraint makes event replay idempotent; rollback creates no calls.
- `sports_private.turn_calls` stores Match, Session, SessionParticipant, Player and Court identity plus `created_at`, `acknowledged_at`, `arrived_at`, `expires_at`, `next_reminder_at`, `reminder_count`, `last_reminder_at`, `cancelled_at`, and `updated_at`. Timestamps retain audit evidence. Display status is derived as `CANCELLED`, then `ARRIVED`, then `OVERDUE` at expiry, then `ACKNOWLEDGED`, otherwise `NOT_ACKNOWLEDGED`. An acknowledged but unarrived player therefore becomes overdue after 30 seconds.
- Flyway migration is exactly `V10.1__create_turn_call_runtime.sql`. V1–V10 remain unmodified and V11 does not exist. The branch migration test applies V1 → V10 → V10.1 on fresh PostgreSQL 18.4. Render staging startup explicitly reported current schema 10, applied one `10.1 - create turn call runtime` migration, and finished at v10.1 on PostgreSQL 17.12.

### Reminder policy and worker

- A DB-backed scheduled worker polls every 500 ms by default. It claims due rows transactionally with `FOR UPDATE OF tc SKIP LOCKED`, advances the persisted counter/schedule before bounded asynchronous delivery, and is safe for concurrent application instances. A concurrent integration test proved two workers claim the four recipient rows once without duplicate IDs.
- Send opportunities are T=0, approximately T=5/10/15/20/25 seconds, at most six claims per player. There is no claim or send at/after T=30. Scheduler, database, provider and device latency may shift receipt slightly later; no in-memory sleep loop or browser timer controls delivery.
- Immediately before queued delivery and before each device send, the worker rechecks authoritative persisted state. ACK, ARRIVED, cancellation or expiry suppresses a queued reminder. Dead 404/410 endpoints retain existing cleanup; temporary/provider failures do not create an unbounded retry loop.
- The service worker keeps the stable `player-turn:<matchId>` tag and exact click routing. `renotify: true` makes each legitimate reminder alert again while replacing the prior notification instead of accumulating multiple cards.

### APIs and UI

- Player read: `GET /api/player-session-access/{token}/turn-calls`; Player ACK: `POST /api/player-session-access/{token}/turn-calls/{turnCallId}/ack`. The persisted personal token must resolve the owning SessionParticipant. A different token receives 404. ACK is idempotent, writes `acknowledged_at` once, clears `next_reminder_at`, and never marks physical arrival.
- Host read: `GET /api/sessions/{sessionId}/turn-calls`; Host arrival: `POST /api/sessions/{sessionId}/turn-calls/{turnCallId}/arrive`. The call must belong to that Session. Arrival is idempotent, writes `arrived_at` once, and clears reminders. No Player endpoint can set ARRIVED.
- Player View shows the active court call, authoritative status and `TÔI ĐÃ THẤY`. Success is reconciled from the server response; an unknown HTTP outcome is not shown as success. A late unacknowledged player can still record ACK while Host status remains OVERDUE until ARRIVED.
- Host Live Session shows compact per-player badges for unacknowledged, acknowledged, arrived and overdue states, with `Đã tới sân` for non-arrived players. Both views use the existing five-second TanStack Query polling convention. The only Player mutation is notification acknowledgement metadata; Sports business state remains Host-authoritative and read-only from Player View.
- Match cancellation publishes `MatchCancelled` and, after commit, marks its calls cancelled and clears reminders. No auto-substitution, auto-removal, score tracking, SINGLES or WebSocket was added.

### Local verification

- Focused backend tests cover after-commit creation, rollback, duplicate start/replay protection, persistent due pickup, concurrent worker claims, deterministic T0/5/10/15/20/25 and T30 cutoff, scoped/idempotent ACK and ARRIVED, overdue priority, cancellation, recipient isolation, endpoint cleanup and bounded provider failure.
- Full backend: **684 tests passed**, 0 failures/errors/skips, including fresh Flyway V1–V10.1 on PostgreSQL 18.4.
- Focused frontend: **30 tests passed** across Player Turn Call, Host Turn Call and service-worker suites. Full frontend: **467 tests passed across 47 files**. Lint and production build passed.
- `git diff --check` passed before staging.

### Hosted staging and browser evidence

- Commit `e57955ce95af2f00b4825a59ce71710a97fbc93f` auto-deployed only to Render staging service `srv-dc6h5ddg1s2s73ci0dk0`. Deploy `dep-dc6pqgoae00c73bh4gfg` reached `live`; `/api/health` and the DB-backed `/api/venues` both returned HTTP 200. Hibernate initialized successfully after the V10 → V10.1 migration.
- Vercel Preview deployment `dpl_HwJxFy7GZU4e6T5uv54fZSmLpCmb` reached `READY` with the stable feature alias. Bundle inspection found the staging API origin, Turn Call route and ACK UI, and did not contain the production API origin. No promotion occurred.
- Headless Chrome opened the protected Preview against disposable staging data. P1 saw the authoritative active call and ACKed through the UI; the card reconciled to `Đã xác nhận`. Its persisted reminder count stopped at 4 because ACK occurred after the T15 claim. P2–P4 did not ACK, reached exactly 6 claims, and displayed OVERDUE after T30. The acknowledged but unarrived P1 also displayed OVERDUE as designed.
- Host Preview showed `Quá 30 giây — chưa tới sân`, sent the Session-scoped ARRIVED action for P2, and reconciled to `Đã tới sân`. A P1 token attempting to ACK P3 received HTTP 404. Repeating P1's own ACK returned HTTP 200 with the original `acknowledgedAt`, proving hosted idempotency.
- The automated browser Match was cancelled after verification. The later physical-phone Matches were also cancelled after their evidence was captured, leaving the disposable staging court and participants released.

### Real-phone acceptance — 2026-12-01

- Device/browser family: Samsung Android phone. Android Chrome was the acceptance browser; Samsung Internet was retained as supplemental compatibility evidence. The Preview used the stable feature alias against Render staging. Production was not accessed or changed.
- Test A started at `01:54:14.313Z`. The user confirmed the T=0 and T≈5 native alerts as exactly two Chrome notification sounds. Player ACK reached staging at `01:54:22.817Z`, about 8.5 seconds after start. Before expiry the authoritative status was `ACKNOWLEDGED`; `reminder_count` was 2 at ACK and remained 2 through the T=30 boundary. No T≈10/15/20/25 alert occurred after ACK.
- Test B started at `02:09:05.333Z` with a different disposable player and excluded Player A from the Match. The user confirmed one OS notification card, replaced in place by the stable tag, and six Chrome alert sounds for T≈0/5/10/15/20/25. Staging recorded `reminder_count=6`, changed the Host-visible state to `OVERDUE` at `02:09:35.333Z`, and produced no seventh claim or alert at/after T=30. Timing tolerance was the documented scheduler/provider/device latency around each five-second opportunity.
- Host ARRIVED returned HTTP 200 twice for the same Player B TurnCall. Both responses remained `ARRIVED` with the identical `arrivedAt` value `02:11:26.006Z` and `reminder_count=6`, proving idempotency and no future reminder scheduling.
- Recipient isolation was proven authoritatively in both directions: Player A's token returned no TurnCall for Test B, Player B's token returned no TurnCall for Test A, and each token received HTTP 404 when attempting to ACK the other player's TurnCall. Player A's browser subscription had been cleared before the final Test B device run, so native A-side silence is not represented as independent device evidence; the scoped staging API and cross-token 404 checks are the isolation gate evidence.
- Render emitted no warning/error log during the accepted Test A or Test B send windows. The final staging health check returned HTTP 200 with `{"status":"UP"}`. The matching Vercel Preview remained `READY`; neither service was promoted to production.
- Samsung Internet supplemental run reached the same authoritative six-claim cutoff and OVERDUE state but surfaced one card and one audible alert because that browser/OS combination suppressed later re-alerts. This did not replace the passing Android Chrome acceptance evidence and did not trigger a code change.

### Rollback

- V10.1 is additive. If the application deploy must be rolled back, the previous V10 application ignores `sports_private.turn_calls`; migration history and table data remain intact. A rollback does not reverse Flyway. Before any later re-deploy, verify compatibility and staging health. Production is outside PUSH-09 and must not be mutated.

## RECONCILE-01 — RANK-01 + PUSH-09 staging reconciliation — 2026-12-01

**Decision: `PASS` for reconciliation/hosted staging verification. Production remains unchanged.**

### Reconciliation and migration

- Feature application reconciliation commit: `e7495222adddd521b6d5d9810909ce07be26c72d`, a normal merge of `main` RANK-01 into the PUSH feature line.
- Canonical migration order is `V1…V9 → V9.1 → V10 → V10.1`. No V11 was introduced and existing migration checksums were not rewritten.
- Clean Render staging PostgreSQL: `dpg-dc73eb2fngtc738fis7g-a` (PostgreSQL 17, Oregon, free staging only).
- Reconciled Render staging deploy: `dep-dc73fhbl550s73ee0md0`, status `live`, running application commit `e7495222adddd521b6d5d9810909ce07be26c72d`.
- Fresh staging startup applied exactly 12 Flyway migrations and finished at `v10.1`, including `V9.1 - expand badminton skill levels and rating recalibration`, `V10 - create player push subscriptions`, and `V10.1 - create turn call runtime`.
- Hibernate/JPA initialized successfully and the Render service reached `server_available`.

### Automated reconciliation evidence

- Backend: **705/705 PASS** after combining RANK-01 and PUSH.
- Frontend: **469/469 PASS** across 47 files.
- Frontend lint: **PASS**.
- Frontend production build: **PASS**.
- Combined browser E2E: **PASS**.
- Disposable production-upgrade simulation: `V9.1 → V10 → V10.1` **PASS**.
- Earlier Android Chrome real-phone PUSH-09 UAT remains authoritative for native notification sound/reminder behavior.

### Hosted external smoke

A repository QA workflow was added at `.github/workflows/reconcile-staging-smoke.yml`. The bounded run:

- workflow run: `46569681354`
- run commit: `27ed2c24d0f467055c292ec05d0e315d199c71f1`
- result: **SUCCESS**
- staging API: `https://sports-session-platform-api-staging.onrender.com`

The smoke verified through the public staging API with disposable data:

- `GET /api/health` → `UP`;
- DB-backed `GET /api/venues` → successful array response;
- explicit `NEWBIE` creation persisted correctly with Rating prior **7** and `ratedMatches=0`;
- Manager recalibration to `GOOD_MINUS` persisted skill, reset Rating prior to **34**, reset uncertainty to `25/3`, and preserved `ratedMatches`;
- four disposable participants reached authoritative `WAITING`;
- matchmaking returned algorithm `fairness-anchor-buddy-level-session-count-diversity-rating-sum-v6` with four eligible players;
- accepting the recommendation created a `PLAYING` Match;
- Match start created exactly four TurnCalls;
- Player A saw only its own TurnCall and ACK changed it to `ACKNOWLEDGED`;
- Host ARRIVED changed Player B to `ARRIVED`; repeating ARRIVED preserved the same `arrivedAt`, proving idempotency;
- Player A token attempting to ACK Player B TurnCall returned HTTP **404**;
- Host authoritative read showed Player A `ACKNOWLEDGED` and Player B `ARRIVED`;
- the disposable Match and Session were cancelled after evidence capture.

The first health request experienced a free-tier cold-start timeout, then bounded retry succeeded; this did not invalidate the smoke.

### Preview and release boundary

- Vercel Preview `dpl_7Tueh7Cn5649QHT5n7X8BBj3GXsB` is `READY` for QA commit `27ed2c24d0f467055c292ec05d0e315d199c71f1`.
- The QA commits after `e749522...` change only release verification workflow/evidence; the Render application deploy remains `e749522...`.
- PR #3 remains draft during release-gate review.
- No PR merge, production deployment, production database mutation, V11, IAM/EOP work, or SINGLES work occurred during RECONCILE-01.

## PUSH-08 WebKit compatibility automation — 2026-12-01

**Automated compatibility result: PASS. Manual physical-device acceptance remains open.**

- Workflow: `.github/workflows/push08-webkit-compat.yml`.
- Passing run: `46571002140`.
- Run commit: `12f00bd35e0d1db00f6fc3820239e6345a265dbd`.
- Engine: Playwright WebKit on Ubuntu GitHub Actions, used as a Safari-like rendering/interaction compatibility check. This is not represented as physical iPhone Safari/Home Screen Web Push evidence.
- Frontend production build completed successfully before browser execution.
- The workflow created a disposable staging BADMINTON DOUBLES Session and real TurnCall through the hosted staging API, then proxied the local production bundle's API requests to that staging service.
- WebKit rendered the personal Player View and active `TỚI LƯỢT BẠN` TurnCall successfully.
- Player View remained read-only; no Host check-in control was exposed.
- `Làm mới` had an accessible button name and remained operable.
- Player turn alert retained `aria-live="polite"` and `aria-atomic="true"`.
- TurnCall section retained `aria-live="polite"` and `aria-labelledby="player-turn-call-heading"`.
- `TÔI ĐÃ THẤY` had an accessible button name, ACK succeeded against staging, the UI reconciled to `Đã xác nhận`, and the ACK button disappeared afterward.
- Disposable Match and Session cleanup completed successfully.
- An earlier run `46570844589` failed before app execution because npm hit an internal dependency-tree error while installing Playwright into the frontend tree. The runner was isolated into `/tmp/pw`; the passing run then completed without changing application dependencies.

This reduces Safari-like DOM/rendering/interaction risk and reinforces the existing live-region regression evidence. It does **not** close the physical-device requirements in PUSH-08. Remaining manual acceptance still includes native notification click behavior, iPhone Safari/Home Screen PWA Web Push where supported, and actual screen-reader spoken output/ordering/deduplication.

## PUSH-08 release decision — Android-first production — 2026-12-01

**Release policy: APPROVED_ANDROID_FIRST.**

The first production release of the PUSH series is approved based on the completed Android Chrome native UAT plus reconciled hosted staging evidence and WebKit/Safari-like compatibility automation.

This decision does **not** remove, disable, or de-scope iPhone support. The existing PWA/Web Push implementation remains unchanged. iPhone Safari/Home Screen PWA notification delivery/click behavior and actual VoiceOver spoken-output verification move to **post-release compatibility validation** rather than blocking the initial production rollout.

Release evidence accepted for the initial production rollout:

- Android Chrome native notification receipt and sound: PASS.
- T≈0/5/10/15/20/25 reminder cadence for non-ACK player: PASS.
- ACK suppression of later reminders: PASS.
- 30-second cutoff and Host-visible OVERDUE: PASS.
- ARRIVED and idempotency: PASS.
- Recipient/token isolation: PASS.
- RECONCILE-01 clean staging migration and hosted RANK/PUSH smoke: PASS.
- Playwright WebKit Player View/rendering/ACK/ARIA compatibility gate: PASS.
- PR mergeability and latest Preview readiness: PASS.

Post-release compatibility backlog, not initial-release blockers:

- physical iPhone Safari/Home Screen PWA Web Push receipt;
- native notification click routing on iPhone;
- actual VoiceOver spoken output, ordering, and deduplication;
- broader iOS device/browser-version matrix.

The production rollout must still be followed by production health, database-backed endpoint, UI, and push smoke checks. If production verification exposes a release regression, stop further rollout work and triage/rollback as appropriate.


---

# PWA-IPHONE-PLAYER — Installed Player View relaunch fix — 2026-12-01

Status before release: IMPLEMENTED / RELEASE GATES RUNNING.

Production root cause was confirmed from the live manifest: the only installed app identity had id=/, start_url=/, and scope=/; route "/" is the Host/Home operations view. Player QR routes were "/player-session/:token", so Add to Home Screen relaunched the global Host app rather than a Player-specific installed experience.

The fix adds a dedicated Player HTML entry and manifest with id=/player-app and start_url=/player-app, a stable /player-app restore route, verified Player binding persistence/revalidation, safe QR re-verification when storage is unavailable, iPhone install/settings guidance, and credential-free notification click routing. It keeps one /sw.js and the existing PushSubscription reuse/deduplication behavior.

Physical iPhone Home Screen/Web Push acceptance is explicitly NOT EXECUTED and must not be inferred from WebKit simulation.

Detailed evidence and PWA-01..PWA-20 mapping: docs/02_SYSTEM_ARCHITECTURE.md.


---

## Additional project-state release records (only non-identical records)




---

## iPhone PWA release evidence

## Release evidence — 2026-12-01

- Source release commit on `main`: `e41c5f44275ed75ddfbb6cba207faddc09065ec0`.
- Render production deploy `dep-dc7bkshsrm7s73cq4ns0`: `live` for that exact commit.
- Vercel automatic production build was blocked by the Hobby-plan daily API deployment quota, not by a source/build error.
- Runtime frontend files on READY deployment `dpl_4Syj9SHFQsXmnnenKyCpMwxAnKQ4` were verified byte-for-byte against `main` for the Player PWA runtime files, then the production aliases were reassigned to that READY deployment without rebuilding.
- Production smoke confirmed Host `/` still serves the Host manifest, `/player-app` serves the Player HTML entry, the Player manifest has `id=/player-app` and `start_url=/player-app`, and the single service worker routes notification clicks only to Player View.
- Physical iPhone Home Screen / native Web Push acceptance remains `BLOCKED-DEVICE` until tested on an actual iPhone; WebKit simulation must not be reported as a physical-device PASS.

This documentation-only follow-up PR intentionally triggers the Player PWA compatibility workflow so Java 25 backend tests, player-replacement regression, frontend regression, and Chromium/WebKit simulation can be attached as hosted CI evidence after the production routing fix is already live.


## 2026-12-02 — P2.2A participant settlement architecture

Status: **TESTING on PR #32**

Decision:
- Extend the existing Session Finance aggregate instead of creating a parallel finance subsystem.
- Split P2.2 into Phase A settlement/closeout and Phase B inventory/presets/export to reduce migration and rollback risk.
- Store participant settlement by SessionParticipant identity, not Player identity, so historical Session membership remains authoritative.
- Derive payment status from owed/paid amounts rather than persisting redundant status.
- Enforce same-session ownership in PostgreSQL with a composite FK and again in the service boundary.
- Make closeout irreversible through the current API; editing a closed ledger is rejected.
- Keep old save callers compatible by treating omitted `participantPayments` as “do not replace settlement rows”.
- Add capability-gated frontend behavior to tolerate independent Vercel/Render deployment timing.
- Preserve P1.4 audit guarantees by adding audit events for participant-payment mutations.

Evidence so far:
- Candidate backend commit `d2ae6b3729208d0f2ef0ef3641d4f89315605526`.
- Candidate CI run `46839776683` PASS.
- Final code+UI exact-head CI, Preview, merge and production verification are pending.


### P2.2A CI correction decision

- CI run `46840520010` failed before release; no merge or deployment occurred.
- The failure exposed a useful compatibility issue: new finance response fields must remain optional to the frontend while Vercel and Render can roll independently.
- The implementation therefore uses response-shape capability detection rather than changing hosting configuration.
- Code review also identified a save/close race; Finance mutations are serialized with a parent Session row lock before close-state evaluation.


## 2026-12-02 — P2.2B1 shuttle preset design

- P2.2A verified in production on merge `8bdcc47bfbdebfc345ea353cd07e68c4139e239f`, Vercel `dpl_9vKAXvVDenJRgfNf8ZWPSoMHMpyH`, Render `dep-dc7tc8rbc2fs738ca2gg`, Flyway V16.
- Decision: catalog presets supply defaults only. Session Finance stores copied values, never a catalog FK, so historical settlement is immutable with respect to later catalog edits.
- B1 is separated from B2 inventory/cost allocation/export to keep V17 additive and independently reversible at the application layer.


### P2.2B1 CI synchronization correction

- Run `46842376504` exposed a race in the newly added component test: the Finance dialog heading is visible in both loading and ready states.
- Test synchronization now waits for the ready-state `Mẫu cầu` control instead of the persistent dialog heading.
- No product behavior or API contract was relaxed to make the test pass.


### P2.2B1 repository/service exception boundary

- CI run `46842680915` showed that converting a DB integrity exception to `IllegalArgumentException` inside an `@Repository` is unstable under Spring persistence exception translation.
- Decision: repositories expose data-access failure semantics; application service translates known uniqueness conflicts into `DuplicateShuttleCatalogPresetException`; missing IDs use `ShuttleCatalogPresetNotFoundException`.
- HTTP contract: duplicate preset name = 409, missing preset = 404.


## 2026-12-02 — P2.2B2A shuttle inventory decision

- B1 production verified on merge `f6c013c40b53cccd479495aa729e692c0f31392e`, Vercel `dpl_3cdyxjxPxfoLkzTxAkfEg5ecTCuS`, Render `dep-dc7tjvou01pc73aqr7n0`, Flyway V17.
- Decision: inventory belongs to the immutable per-session shuttle expense snapshot, not the mutable global preset.
- Inventory is represented in pieces so partial tubes remain exact; Host UI derives usage from opening minus closing.
- Existing `usedPieces` remains the costing input for backward compatibility, but when inventory is tracked its value is derived and DB-constrained to the inventory delta.
- B2B cost allocation/export is intentionally deferred until B2A inventory evidence is stable.


## 2026-12-02 — P2.2B2A production verified; B2B derived analytics/export

### P2.2B2A released
- PR #34 merged as e668590140e33ef5e37ae2b506b6786a8cd6e7b9.
- Code CI 46845259036 PASS; exactly one hosted Preview READY.
- Vercel production READY; Render LIVE; Flyway V18 applied; backend health HTTP 200/UP; post-release error scans clean.

### Decision — B2B unit economics are derived, not persisted
Shuttle cost per match and per player are presentation analytics over authoritative runtime data. Completed matches come from raw Match status and real participants come from the SessionParticipant set. Persisting these ratios would create stale duplicate state, so B2B computes them in the Host Finance UI and handles zero denominators explicitly.

### Decision — finance CSV stays narrower than P2.4
B2B adds a finance-specific client-side CSV containing settlement totals, shuttle economics, shuttle detail, and payment detail. It is not the broader P2.4 session report, and it performs no database mutation.


### P2.2B2B release candidate
- PR #36 code candidate 05cacbae109fb6b3c6337e2248f2e78ffe37ba33 passed CI run 46849966642.
- Exactly one hosted Preview dpl_43vYEYawp6kpo25Q2QYeLs4Xw6qJ is READY and passed non-destructive bundle smoke.
- Production verification remains pending until PR #36 is merged and automatic deploys complete.


## 2026-12-02 — P0.6 production verified; P2.3 QR scanner hardening

### P0.6 released
- Replacement PR #37 merged as 6aad85ac529973db44558818400464e8d31fd9ab.
- CI 46853252047 PASS and exactly one hosted Preview PASS.
- Vercel production READY; Render LIVE; backend health HTTP 200/UP; post-release Vercel/Render error scans clean.

### Decision — QR scanner remains progressive enhancement
P2.3 keeps the existing QR rescan workflow and same-origin Player View contract, but reduces continuous camera cost and adds recovery paths. Rear-camera preference remains the default; camera selector, torch and haptics are feature-detected. Photo-library and manual-link paths reuse the same validator and do not require backend changes.

### Decision — device evidence remains distinct
Unit/component tests and Chromium/WebKit simulation validate browser logic and regression, but they do not prove physical iPhone torch/camera permission behavior. Real-device acceptance remains separate and UNVERIFIED-DEVICE until observed.


## 2026-12-02 — P2.3 released; P2.4 report design

### P2.3 released
- PR #38 merged as `75f8b1f25bdf3fe98853d81422660322e3ba68b5`; exact-head CI and exactly one Preview passed; Vercel production READY with Host/Player/bundle smoke PASS and 0 runtime errors.
- No backend deployment was required because the merged diff contained no backend/schema/API change.

### P2.4 decisions
- Build one derived read-only Session report rather than a persisted reporting aggregate.
- Rating delta source of truth is existing rating-history events filtered by Session Match IDs, not subtraction from a guessed prior/current rating.
- Reuse Fair-play and Finance source models rather than recomputing incompatible metrics.
- Keep P2.2 finance CSV for finance reconciliation; add a broader P2.4 CSV covering attendance/results/rating/fairness/finance.
- Use browser print for the first report release; defer PDF generation until there is a concrete archival/share requirement.
- Missing rating-history or finance reads stay visibly partial/unavailable; the report must not synthesize evidence.

## 2026-12-03 — CR-14 Host Operational UX batch

### Decisions
- Match/Participant `PLAYING` is authoritative; notification ACK cannot keep a player in a waiting/action-needed state.
- Preserve TurnCall records for history; suppress active-match overdue/action semantics and reminder retries rather than creating fake acknowledgements.
- Preserve one initial push delivery opportunity to keep iPhone notification support.
- Reuse Session Finance save for `Thu đủ`; success is server-confirmed, not optimistic-only.
- Soft-deactivate Shuttle Catalog presets instead of hard deleting historical references.
- Use React lifecycle + ref for audit scrolling; no timeout-based scroll.
- Localize presentation text without changing domain/API enums.
- Keep existing CSV machine headers unchanged pending an explicit compatibility/versioning decision.

### Evidence status
- CR-14 branch created from exact main `f0a353d1af8e9ba0974066abc3e9a28e99cb6383`.
- Source and regression tests updated for CR-14A/B/C/E.
- Local execution: frontend 550/550 and backend 770/770 PASS; dependency audits/builds PASS. Hosted exact-head Chromium/WebKit and GitHub Actions remain pending before merge.
- Preview: **READY** — exactly one manual exact-code deployment `dpl_2RCTpbHfjsfUAa2cqFi5KDfB9vaP`; route/manifest/lazy-asset smoke PASS.
- Production: **NOT DEPLOYED**.
- EOP/IAM: **DEFERRED_EOP_INTEGRATION**.

### Limitation
TurnCall creation is still driven by the existing after-commit `MatchStarted` event. This batch fixes the post-start operational truth and stale reminder behavior but does not introduce a new pre-start TurnCall lifecycle.

