# Sports Session Platform — Testing and Quality

## 2026-12-05 - Final isolated HTTPS UAT checkpoint

Feature commit: `c35955484b3f1553ba3bbdf1b1d79e159f212daf`.
Feature tree: `2b2aecf248947d74bf8bc4097e6977d6fe1a8807`.
Local branch: `integration/sports-online-uat`.
Remote/main baseline: `d52adf6eafb76027a32e5c1238024e48305f452f`.
Flyway V18; 39 cumulative feature paths; zero migration changes.
[PM authorization](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434470132); [Final feature build](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434524167).

Runtime evidence is Owner-reported local evidence reviewed
through the published handovers. It is not a new exact-head
full regression or remote CI result. Do not sum overlapping
suites or rerun accepted unaffected tests.

| Gate and exact scope | Status | Evidence |
|---|---|---|
| Corrected C/E/F backend | 773/773 PASS | [Backend](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7431728707) |
| F02 separate primary | 4/4 PASS | [F02](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7432119441) |
| Corrected C/E/F frontend | 616/616 PASS, owner summary | [Frontend](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7432382254) |
| Integrated browser | PASS, owner summary | [Browser](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7432438163) |
| Finance Early-click V2 | 1/1 and integrity 11/11 PASS | [Corrected run](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7432691301) |
| Player History targeted | Backend 6/6, frontend 70/70 PASS | [H QA](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7433281054) |
| Court Visibility targeted | 41/41 PASS; browser two profiles | [C QA](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7433362573) |
| Original combined H/C | 42/42 targeted PASS; Java25 package/build PASS | [Combined QA](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7433492015) |
| Original Owner UAT | 10/15, NOT PASS overall | [Original Owner UAT](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7433751684) |
| Finance UX V1 | 31/31, Early-click 1/1, browser 8/8 PASS | [Finance UX](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7433884376) |
| H/C/E build | PASS, backend artifact reused | [HCE build](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434041074) |
| P0 diagnostic | INTERRUPTED_NO_TRACE, not PASS | [Interruption](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434378629) |
| Host Match Result | 7/7, integrity 3/3, lint/build PASS | [Host Result QA](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434451556) |
| Final feature assembly/build | Exact tree, export 218/218, static HTTP PASS | [Final feature build](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434524167) |

Final feature build: Vite 749ms, index.html/player.html
HTTP 200 and 2 referenced assets PASS; all five worktree
fingerprints unchanged after build. Static smoke does not
prove API, SSE, Web Push or browser/device interactions.

Backend Java25 JAR SHA256:
`81d283b2a3126ca1a184c4391e13958a9170bc20e7253471675693cda7d07c46`.
Final feature evidence manifest SHA256:
`9aa4f667d473faca514db7c645b6de1132f66d3e880b822313a28de766a8d9fc`.

Preserve the original F02 compile failure, frontend environment
failure, Early-click selector failure, C packaging failure,
and all five manual Notification FAILs. Corrected runs do not
erase original evidence. H Java26 targeted test exception
does not replace the verified Java25 release artifact.

Historical raw frontend/browser archive limitations remain.
No new full suite, production CI or device claim.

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


## CR-15F/G — PR #94 reconciliation — 2026-12-03

Production baseline PR #93: **RELEASED / HTTP_SMOKE_PASS / REAL_UAT_PENDING**. Application main `bf9f39143d15cd19749115558421c4d2c9b6bde8`; exact PR head `8b8a3fd2eb95da4c70bcac74bc9f596650a11377`; Compatibility [47065431418](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47065431418) PASS (588/588 frontend, 771/771 backend, audit 0, Chromium/WebKit layout/reload/no-write at 320/390/768/1024/1440px), DR [47065431355](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47065431355) PASS. Preview `dpl_HKatEwPBM7NtBMYnuYzjGE6E14sE` READY/HTTP 200; production `dpl_GNNPx3eNL52R2GU9ASa86pqsS75Q` READY; public root, player.html, manifest and entry JS/CSS returned HTTP 200. Manual screenshot review, functional production UAT and physical iPhone remain pending.

PR #94 reconciliation: **MERGED / PRODUCTION_READY / HTTP_SMOKE_PASS / REAL_UAT_PENDING**. Two independently developed CR-15F/G branches overlap. Preserve PR #93's 10-item pagination, always-visible search, responsive compact controls, storage event refresh, stale delete revision guard, global browser publish lock, checkpoint validation, failed-save no-op protection and exit warning. Adopt PR #94's broader date and staged-player-name search using existing Vietnamese normalization (including đ), and preserve existing-player/Ratings and same-draft Web Locks regression cases. Existing server player names are not indexed in local drafts. No second parallel button style system; no false asynchronous saving state for synchronous localStorage. No backend/schema/provider/EOP changes. CR-16 roadmap retained; CR-06 remains PAUSED_BY_OWNER. Release gate satisfied by exact reconciled head CI and one production release; see final evidence below.

Final release evidence (2026-12-03): PR #94 merged; tested exact head `36206c04d2b46736244bd89b8dbd8f91c93130c3`, application release `e1f34a26ebba6701a147ab29f94a77ee8c0076fa`. Compatibility [47069412672](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47069412672) and DR [47069412554](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47069412554) PASS. Frontend 591/591 (75 files), backend 771/771 (zero failures/errors/skips), lint/build PASS, npm audit 0, Chromium/WebKit responsive draft layout/reload/no-write at 320/390/768/1024/1440px PASS. Vercel production `dpl_HZt9DGNcM4BPzK5nPgdVnDfJFYjN` READY, public alias `sports-session-platform-web.vercel.app` verified. Read-only production HTTP smoke 8/8: `/`, `/sessions/new`, generated `/sessions/drafts/:id`, `/player-app`, `/player.html`, `/manifest.webmanifest`, `/assets/main-B_aV2JEB.js`, `/assets/main-CRvengJf.css`. New search placeholder present in live JavaScript. One production release for PR #94; no manual duplicate or new Preview for this small reconciliation (exact-head isolated browser CI used). No production writes. Manual screenshot review, functional UAT, physical iPhone and runtime-log review remain pending. CR-16A is next planned item; CR-06 paused and EOP/IAM deferred.

Additional reconciliation regression: cross-page date/name search (Vietnamese diacritics and đ, empty result, no draft mutation); existing-resource immediate start without profile recreation; concurrent same-draft publish rejection under Web Locks. Exact reconciled head CI passed; see final evidence above.

## CR-15F/G — Draft UI and recovery hardening — 2026-12-03

Status: **SUPERSEDED_BY_PR94_RELEASE / REAL_UAT_PENDING**. CR-15F: consistent primary/secondary/danger/header actions, labels that distinguish local staging from database writes, one save-and-exit control, truthful status and last successful save time, visible summaries on collapsed setup sections, 10-draft pagination and normalized-title search, responsive cards and local resource deletion including dependent draft courts. CR-15G: prevent publishing on storage error, warn before leaving with unapplied text (browser beforeunload best effort), stop bulk selection on persistence failure, no-op revision check, stale deletion revision guard, validate stored resource requests, global browser Web Lock for publication when supported, release empty journal only after definitive rejection with no confirmed writes; preserve partial confirmed IDs and ambiguous lock. Tests cover storage quota, invalid draft, stale revision and deletion, bulk selection failure, collapsed summary, exit guard, search and pagination, no-write and reload across desktop/mobile Chromium/WebKit. Existing selected-only, duplicate validation, known-session retry, ambiguous result and planned/start regressions retained.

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


## CR-06D Hikari20 + CPU2 result — 2026-12-03

Run `47044112345`: PASS hard request/SSE/pool thresholds but **resource-headroom warning**.

- 1,000 Player rows; 1,020 concurrent SSE streams;
- 0% errors;
- p50/p95/p99 = 627/1428/1465 ms;
- Hikari pending=0;
- event p95=46 ms;
- backend process CPU peak ~90%; cgroup CPU peak 201.5% / 2 CPU;
- DB avg/max CPU 8.47%/41.36%, connections max21, temp/deadlocks0;
- loadgen avg/max CPU 12.97%/58.01%;
- GC max pause125 ms.

Acceptance interpretation:
- latency/error/SSE/pool gate: PASS;
- capacity escalation/headroom gate: **NO-GO** because backend CPU reaches its cap;
- 2k is NOT RUN.


## CR-06D post-O1 Hikari20 result — 2026-12-03

Run `47042947724` / PR #87, isolated Docker only:

- created Players: 1,000;
- actual concurrent SSE: 1,020/1,020;
- error rate: 0%;
- HTTP/SSE handshake p50/p95/p99: 1168/1628/1660 ms;
- p95 **FAIL** vs <=1500; p99 PASS;
- Hikari pending peak: 0 PASS;
- backend process CPU peak: ~91.5%; cgroup CPU peak ~152.3% under a 1.5 CPU cap;
- DB CPU avg/max 8.71%/26.92%; max connections 21; temp files/deadlocks 0;
- loadgen CPU avg/max 8.64%/29.46%;
- JVM used peak ~355.5 MB; GC max pause 154 ms.

Interpretation: increasing the isolated pool removes queueing and materially improves handshake latency, but the 1k hard gate still fails. Do not call 1k PASS and do not run 2k. The next controlled diagnostic may change only backend CPU from 1.5 to 2.0 while retaining Hikari20.


## CR-06 current-release harness verification — 2026-12-03

- Local capacity defaults must resolve to application release `32af4d0729c53e6c445e59f175931419bb6d8124` and backend tree `747c4d5cf483ef24c90768a442134afee824e019`.
- `local-verify.sh` must fail if DB/JDBC/Push identity or isolated Hikari max-pool value does not match the requested test configuration.
- Default isolated Hikari remains 10.
- No new capacity result is claimed by this harness correction.
- The next allowed capacity measurement is the same 1k SSE workload with only test Hikari max pool changed to 20; 2k remains blocked.


## CR-06D production verification — 2026-12-03

- final PR head `a57eec1f5236c105d71e34b45b287315614ed8de`;
- Compatibility #215 / `47037252088`: PASS full frontend, backend and Chromium/WebKit;
- DR #88 / `47037252104`: PASS;
- targeted `PlayerSessionRealtimeBrokerTest`: PASS;
- measured 1,000 after-run `47036654082`: improvement verified but p95/pending hard gates remain FAIL;
- merge/application SHA `32af4d0729c53e6c445e59f175931419bb6d8124`;
- Render `dep-dc8f83hsrm7s73cid0og`: LIVE; Flyway V18/no migration; checked post-LIVE error logs 0; a later `HTTP_P95_LATENCY` warning (28 requests, p95 6710.9 ms, 0 5xx, DB pending 0) is tracked separately;
- Vercel frontend deployment correctly CANCELED;
- 2,000 capacity stage remains blocked.



## CR-06D O(1) SSE admission regression — 2026-12-03

Evidence: targeted `PlayerSessionRealtimeBrokerTest` PASS; after-run `47036654082` produced measurable p50/p95/p99/Hikari improvement but still failed the p95 and Hikari hard gates. Full exact-head Compatibility/DR remain required before merge. 2,000 is blocked.



## CR-06B / CR-06C validation gate — 2026-12-03

CR-06B exact-head validation includes:
- shell syntax checks for local up/verify/reset/down/run scripts;
- load-core/session/evaluator Node checks;
- Docker build of the current application-release backend;
- PostgreSQL 18 isolated startup and Flyway V18 verification;
- Actuator CPU/Hikari metric availability;
- exactly one 100-player SSE environment smoke on hosted CI;
- artifact capture for report/evaluation/container/DB samples;
- no automatic 500-player stage.

100-player initial hard gate:
- HTTP error rate <= 1%;
- p95 <= 1,500 ms, with preferred <=500 ms baseline target;
- p99 <= 2,500 ms;
- all Player SSE plus one Host SSE per Session connected;
- Hikari pending peak <= 5 for SSE;
- no OOM/restart/deadlock.

CPU >85%, generator saturation or weak memory headroom is an advisory stop before a larger stage even when request thresholds pass.

The complete CR-06C matrix (reconnect, polling fallback, concurrent writes, Match lifecycle, notification test sink, spike/recovery) remains separate evidence. A 100 SSE PASS does not close CR-06C.



## CR-06A harness safety acceptance — 2026-12-03

Required harness tests:
- production target remains blocked without the explicit production override;
- localhost fixture creation remains allowed;
- remote non-production fixture creation is blocked without `LOAD_ALLOW_PERSISTENT_FIXTURES=true`;
- exact overrides produce a deterministic 10,000-player footprint;
- invalid zero/negative exact counts fail;
- remote dry-run exits successfully, reports 10,000 planned players and sends no network request;
- `session-load.mjs` syntax check PASS.

Shared CI now executes:
```bash
node --test scripts/load/load-core.test.mjs
node --check scripts/load/session-load.mjs
```

CR-06A does not claim load-capacity PASS. It verifies harness safety/planning only; hosted load evidence remains pending suitable isolated infrastructure.



## CR-13A design acceptance — 2026-12-03

Policy assertions:
- 99k/199k/299k are hypotheses, not approved offers;
- no fixed Session entitlement is invented from absent pilot data;
- unknown provider/account costs remain unknown;
- CR-11A is reused for unit economics;
- trial/pay-per-Session/credits/monthly/hybrid options are compared;
- billing/payment gateway/credit ledger/enforcement remain unimplemented;
- paid/multi-Host launch remains blocked by pilot/security/economic gates;
- exact-head Compatibility and DR must PASS before merge.

No runtime test is added because CR-13A changes documentation only; the unchanged repository regression gate still protects integration.



## CR-12A readiness acceptance — 2026-12-03

CR-12A changes documentation only. Its acceptance test is policy completeness plus the unchanged shared repository regression gate.

Required policy assertions:
- multi-Host launch is explicitly NO-GO before EOP/IAM tenant isolation verification;
- no physical iPhone PASS is inferred from WebKit;
- no 10k production load test is authorized;
- unknown provider costs are not converted to zero;
- no retention period or support SLA is fabricated;
- TurnCall ACK is not labeled OS push-delivery proof;
- no billing or destructive production fixture is introduced;
- `docs/06_PILOT_READINESS.md` contains entry, onboarding, support, incident, privacy/retention, metrics, feedback and GO/NO-GO sections.

Release gate:
- exact-head Player PWA Compatibility must PASS;
- exact-head CR DR Restore Drill must PASS;
- no Preview or runtime deployment is needed for this docs-only slice;
- merge commit must preserve `[skip render]` so Render does not redeploy.




## CR-11A infrastructure cost-model gate — 2026-12-02

Status: **PASS / MERGED** — exact head `62b527a3909959bb9984356841e3a926ca448990`; Compatibility `46930275858` PASS; DR `46930275589` PASS.

Planned targeted verification:
- `node --test scripts/cost/infrastructure-cost.test.mjs`;
- verified Vercel/Render zero-base facts remain fixed while Supabase/domain/monitoring/backup stay explicit unknowns;
- complete fixture produces 18 Host/package scenarios for 5/10/50/100/500/1000 Hosts × 99k/199k/299k;
- cost/Host, cost/Session, cost/player-entry, margin and break-even arithmetic are pinned by deterministic assertions;
- zero-session inputs produce null denominator-derived costs;
- negative monetary inputs fail validation.

Shared release gate remains unchanged:
- backend `mvn -B -ntp clean verify`;
- frontend `npm ci`, both `npm audit` commands, lint, full tests, production build;
- Chromium + WebKit PWA compatibility;
- isolated CR DR Restore Drill through V18.

No production DB, billing provider, EOP/IAM or real-payment path is exercised by CR-11A.

## CR-14 production verification — 2026-12-03

- Final synchronized PR head `9c0d067d295d2abb59ae9a805871e352ac9c0aab`: Player PWA Compatibility #191 / `47019976692` PASS; CR DR Restore Drill #68 / `47019976778` PASS.
- Exact-head backend: **770/770 PASS**; frontend audits/lint/full tests/build/CR-11 cost tests PASS; Chromium + WebKit PASS.
- Code-head regression remains **1,320 tests PASS** total: frontend 550 + backend 770; targeted PostgreSQL Start Match 23/23 PASS.
- One Preview only: `dpl_2RCTpbHfjsfUAa2cqFi5KDfB9vaP` READY, read-only Host/Player/PWA smoke PASS.
- PR #72 merged as `136eaa60ccdf2acfeba2009f57f6c4b3b269a03c`.
- Vercel Production `dpl_BpnKovPZrYCnCjMXQcNXc1xajTvG` READY; production routes/manifest returned HTTP 200 and runtime-error scan returned 0.
- Render `dep-dc8d8um7bikc73aomev0` LIVE; build/startup succeeded; Flyway validated 20 migrations and confirmed schema V18 with no migration necessary; deployment-window error logs: 0.
- One operational warning remained: `TURN_CALL_OVERDUE=2`; it was not treated as a release failure because CR-14 intentionally preserves overdue calls that are still actionable and only excludes PLAYING Matches.
- No destructive production Finance/preset/Match fixture was created. Direct external `/api/health` HTTP body was not independently captured from this executor; Render LIVE + successful Spring startup/no errors is the backend availability evidence.
- Physical iPhone UAT remains `UNVERIFIED_DEVICE`.

## CR-14 local release gate — 2026-12-03

Frontend targeted gate:

- **14 test files, 136 tests PASS**;
- covers collect-full persistence/failure, preset soft deactivation, playing-state precedence, stale Control Center alert suppression, Player CTA removal during play, Vietnamese Host/Player labels, audit scrolling and reduced motion;
- the existing Live Session realism test now scopes Player-name assertions to the Player region and History dialog, preserving its intent after replacement controls legitimately render additional names.

Backend PostgreSQL 18.4 gate:

- `StartMatchApiIntegrationTest`: **23 PASS, 0 failures, 0 errors, 0 skipped**;
- fresh Testcontainers database validated and applied all 20 migrations through Flyway V18; Hibernate startup validation passed;
- the first run exposed a real PostgreSQL type error in the new TurnCall retry CASE expression (`timestamptz` versus inferred `text`); the query now explicitly casts the next-reminder parameter and the rerun passed;
- verifies concurrent claim behavior and that a PLAYING Match receives no subsequent reminder schedule.

Full local regression:

- `npm audit`: **0 vulnerabilities**; `npm audit --omit=dev`: **0 vulnerabilities**;
- frontend lint PASS with two unchanged warnings (`react-refresh/only-export-components` and `react-hooks/set-state-in-effect`); no suppression was added;
- frontend full suite: **69 files, 550 tests PASS**; production build PASS and no emitted JavaScript chunk exceeds 500 kB;
- backend `mvn clean verify`: **770 tests PASS**, 0 failures, 0 errors, 0 skipped; JAR packaging PASS;
- fresh PostgreSQL 18.4 Testcontainers databases repeatedly validate/apply all 20 Flyway migrations through V18 and complete Hibernate startup;
- total local automated regression: **1,320 tests PASS**.

The first full backend run found one stale metrics assertion expecting overdue alerts for `PLAYING` Matches. The assertion now pins the intended CR-14C contract (`CREATED` included, `PLAYING` excluded) and its focused rerun passed 2/2 before the 770-test clean verify. Tests were not removed or weakened to obtain PASS.

Chromium/WebKit and hosted exact-head CI are complete; CR-14 is merged and production verified.

Hosted code-head evidence:

- Player PWA Compatibility `47018476602`: PASS on `8309ec16`; frontend-unit, backend-push and Player PWA Chromium/WebKit jobs all succeeded;
- CR DR Restore Drill `47018476457`: PASS;
- Preview `dpl_2RCTpbHfjsfUAa2cqFi5KDfB9vaP`: READY; `/`, `/player-app`, Player manifest and a Host Live Session deep link return HTTP 200;
- Player manifest retains Vietnamese metadata, `start_url=/player-app` and `display=standalone`; CSP, HSTS, no-sniff, DENY framing and permissions policy remain present;
- Host lazy bundle contains the CR-14 operational markers; Player lazy bundles contain the playing-state and Vietnamese Player-page markers.

After CR-11A merged, PR #72 synchronized with `main@1d0c0b424a6be8afb97f9eadc5f0ad0f63366f78`; runtime files remained identical to code head `8309ec16`. Final docs head `9c0d067d` then passed Compatibility #191 and DR #68 before merge.

## CR-10A production verification — 2026-12-02

- Final corrected code head: `2de2e7c73059e89d2ef1dade83253b527c65df22`.
- Canonical exact-head Player PWA Compatibility `46922775381`: backend full regression PASS; frontend `npm audit`, `npm audit --omit=dev`, lint/full tests/build PASS; Chromium+WebKit PASS.
- Canonical CR DR Restore Drill `46922775529`: PASS through Flyway V18.
- Duplicate same-SHA recovery set `46922753089` / `46922753058` also PASS; it is recorded only as CI-trigger recovery noise.
- PostgreSQL integration fixture verifies: 2 Sessions total, 1 completed Session, 1 participant entry, 1 completed Match, average players/Session = 0.5 with the empty Session retained in the denominator, completed-Session duration = 3600s, 1 acknowledged TurnCall, 1 closed Finance ledger and 0 outstanding amount.
- PR #68 was closed unmerged because its corrected head did not initially receive exact-head Actions; replacement PR #69 used the identical final SHA and merged as `f4587fa911f5d0ee8f888e61bcc3d7d9cf175f91`.
- No Vercel frontend deployment was created for the backend/docs-only final head or merge.
- Render production `dep-dc8465psrm7s73b0jbl0`: LIVE; build SUCCESS; no deployment error logs.
- Production startup: PostgreSQL connection established; 20 migrations validated; Flyway current schema version 18; no migration necessary; application started; Actuator exposed one endpoint under the unchanged health-only default.
- No new HTTP analytics endpoint, migration, metrics exposure, PII/high-cardinality labels, EOP or IAM implementation.

Interpretation exclusions remain binding:
- no QR-source success percentage;
- no OS notification delivery rate inferred from TurnCall ACK;
- no finance “accuracy percentage” inferred from settlement state;
- no Host satisfaction, feature-request count or time-saved value synthesized.

## CR-05B2 production verification — 2026-12-02

- Final code head: `c72a6836ad3fa2db8f1f178a9c2f2c2650b92980`.
- Player PWA Compatibility `46919119000`: backend full regression PASS; frontend `npm audit` PASS; `npm audit --omit=dev` PASS; lint/full tests/production build PASS; Chromium+WebKit PASS.
- CR DR Restore Drill `46919119145`: PASS through Flyway V18.
- Cache regressions: fresh Check-In Player cache => 0 Player-list reads while Session/Participant reads remain; fresh Session Setup Venue/Player/Court caches => 0 corresponding reference reads; empty-cache path reads required sources.
- Exactly one Preview `dpl_FB2Uf4Afxsr38RcJhKsxzG5TpQDe`: READY; Host root, `/players`, `/player-app` and Player manifest HTTP 200; security headers retained.
- PR #66 merged as `80a3b569b4f481a43edba95bddff093b242889a6`.
- Production `dpl_BdEWm1sPV6t343eZiJR4X3TSGj8i`: READY; canonical routes/manifest 200; runtime-error scan returned 0.
- Render unchanged/LIVE on `dep-dc82r4sipgvc73e890bg`; Flyway V18.
- No production DB mutation, backend/API/schema/business-rule/EOP/IAM change.

## CR-05B1 production verification — 2026-12-02

- PR #64 merged as `2abc6549a71251374ae8e0956ee0019b1bc168ac`.
- Final docs head `bcdf49974aa82a1823a4e3b1673def92e26f911c`: compatibility `46915913267` PASS; isolated DR `46915913254` PASS.
- Vercel production `dpl_Ej3acx4N7LY9ryQ8zCH2UWvAFvRv`: READY on exact merge SHA.
- Canonical `/`, `/players`, `/player-app`, Player manifest: HTTP 200.
- Production lazy `PlayerDetailPage-HOSNqPqt.js`: HTTP 200; Player identity edit controls present.
- Security headers and Player PWA manifest remained correct; runtime-error scan returned 0.
- Render unchanged/LIVE on `dep-dc82r4sipgvc73e890bg`; Flyway V18.
- No backend/API/schema/business/EOP/IAM change.

## CR-05B1 Player Detail render-state verification — 2026-12-02

- Replacement PR #64 replays the original PR #60 two-file scope on canonical main; PR #60 is closed unmerged.
- Exact code head `5397b86664455130756f0522dee095dfebb15015`.
- Player PWA Compatibility `46914925107`: backend full regression PASS, frontend lint/full tests/build PASS, Chromium + WebKit PASS.
- Regression verifies identity mutation payload and reset from the authoritative mutation response.
- Exactly one Preview `dpl_96jaEi336fZs8CGqy1U6xGebsNho`: READY.
- Preview `/`, `/players`, `/player-app`, Player manifest: HTTP 200.
- Lazy `PlayerDetailPage-ROLb25E4.js`: HTTP 200; Player identity edit controls retained.
- No backend/API/schema/business/EOP/IAM change and no production database use.
- No latency percentage is claimed; evidence is code-path simplification plus full regression/Preview compatibility.

## CR-09A production verification — 2026-12-02

- PR #62 merged as `a3785f2525d1d93c44d55f085fd58491c69aff46`.
- Final docs head `8efe24cb009aedb2272a5ea7a301075700bd45d2`: compatibility `46913009963` PASS; isolated DR `46913010196` PASS.
- Vercel production `dpl_58DU5cuczFcwhEdnwXfxG4k6Tg66`: READY for exact merge SHA.
- Canonical `/`, `/player-app`, `/sessions/new`, Player manifest: HTTP 200.
- Production lazy `SessionSetupPage-DncAHLN-.js`: HTTP 200; all Venue/Court/Player retry and pending labels present.
- Production security headers remained intact; Player manifest kept `start_url=/player-app`, standalone.
- Vercel runtime-error scan in the release window: 0.
- Render stayed LIVE on `dep-dc82r4sipgvc73e890bg`; Flyway remains V18.
- No backend/API/schema/business-rule/EOP/IAM change.

## CR-09A Session Setup recovery verification — 2026-12-02

- Exact code head: `8e9db7bbe543e2e2a72bc9a7f4500414ba8f20da`.
- Player PWA Compatibility `46911982643`: frontend-unit/lint/build PASS, Chromium + WebKit PASS, backend full regression PASS.
- Added regression coverage for direct Venue/Player retry, direct Court retry after Venue selection, and disabled pending states for all three retry actions.
- One Preview only: `dpl_Ep3xfLW5JJgzEPreXuuZ3Fk297Xj` READY.
- Preview `/`, `/player-app`, `/sessions/new`, Player manifest: HTTP 200.
- Preview security headers remain present; Player manifest remains `start_url=/player-app`, standalone.
- Lazy Session Setup chunk returns HTTP 200 and contains all six retry/pending labels.
- No backend/API/schema/business/EOP/IAM change; no production database used.
- Final documentation head still requires the shared compatibility gate before merge.

## CR-08B finance determinism verification — 2026-12-02

Code gate:
- head `e3d2339cc53d183ec39144528da629edddbc7028`;
- compatibility `46902763911`: backend **769 tests, 0 failures/errors/skips**, frontend-unit PASS, Chromium + WebKit PASS;
- Settlement integration 4/4 PASS, including the real blocked-row-lock concurrent close/save regression;
- Inventory integration 4/4 PASS, including historical shuttle snapshot preservation after preset mutation;
- Finance domain 4/4 PASS, including HALF_UP rounding edges.
- No production database was used.

This documentation commit triggers the final shared compatibility and isolated DR gates before merge.

## CR-08A finance integrity verification — 2026-12-02

Scope: tests + documentation only.

Verified assertions:
- legacy save with omitted `participantPayments` preserves prior participant settlement rows while allowing other finance aggregates to update;
- direct SQL overpayment (`amount_paid > amount_owed`) is rejected by the V16 PostgreSQL CHECK.

Final CR-08A evidence:
- rebased compatibility `46900882600`: backend **765/765 PASS**, frontend-unit/lint/build PASS, Chromium + WebKit PASS;
- `SessionFinanceSettlementIntegrationTest`: 3/3 PASS;
- DR restore `46900882800`: PASS through V18;
- PR #58 merged as `b8e9b0dc9521485d1e28db05350ae4278a130848`;
- Render `dep-dc82ig0u01pc73b2hdqg` reached LIVE; startup normal; Vercel frontend build was canceled by the ignored-build rule.

## CR-05A production verification — 2026-12-02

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

Measured CI output:
- main: **273.84 / 87.50 kB gzip**;
- Player Session: **161.02 / 58.09 kB gzip**;
- Live Session: **144.92 / 33.50 kB gzip**;
- no emitted JS chunk exceeds 500 kB and the Vite large-chunk warning is absent.

The two same-code Preview records were a concurrency race between parallel evidence work. Both were READY; no replacement Preview is allowed or required.

## CR-05A performance verification plan — 2026-12-02

Baseline: `main-BOwwt453.js` 656.08 kB minified / 195.86 kB gzip with Vite >500 kB warning.

Verification result: **PASS for code + Preview**.

- exact code head `f6e739ac0aa7766478470d7fa68c0be9e336fce2`;
- Actions `46895875702`: backend 763 PASS, frontend lint/full tests/build PASS, Chromium + WebKit PASS;
- DR workflow `46895875809`: PASS;
- CI build: main 273.84 kB / 87.50 gzip; largest route chunk Player Session 161.02 / 58.09 gzip; Live Session 144.92 / 33.50 gzip;
- 58.26% main-chunk reduction from 656.08 kB; no JS chunk exceeds 500 kB;
- exactly one Preview `dpl_8dSKoDKZLdq8sD5BaQzrBXNbuEe2`: READY; root, Player PWA and Session Setup routes HTTP 200; lazy assets HTTP 200 JavaScript;
- no CR-05B is required from current measurements.

Required evidence:
- `App.test.tsx` routing remains correct under lazy imports;
- full frontend Vitest + lint + production build;
- record every emitted JS chunk and before/after main/largest-chunk size;
- Chromium + WebKit Player PWA compatibility;
- backend full regression through shared release gate;
- no change to chunk warning threshold;
- one exact-code Preview only after CI is green.

## CR-04A production verification — 2026-12-02

Production evidence:
- PR #55 merged as `0caaa987e982ed74e5a77a0cd8b69cee9b958383`;
- final-head Player PWA Compatibility `46892663242`: backend full regression, frontend lint/full tests/build and Chromium+WebKit PASS;
- final-head CR DR Restore Drill `46892663236`: PASS;
- Vercel production `dpl_6e5iXPdWXJc1R3KU8HkasjvWPsFM`: READY on exact merge SHA; canonical `/` and `/player-app` HTTP 200; runtime-error query found no Vercel runtime errors;
- production bundle `main-BUJ9tS6B.js` contains the telemetry endpoint and bounded error/route markers; Player manifest remains `start_url=/player-app`, standalone;
- Render `dep-dc81t967bikc73dcfcsg`: LIVE on exact merge SHA; startup has no error-level logs in checked window;
- production startup validated 20 Flyway migrations and confirmed current schema version **V18**, no migration required.

No production error was intentionally generated. Telemetry behavior is proven by unit/controller/rate-limit/evaluator tests, production bundle evidence and clean backend startup.

## CR-04A exact-code evidence — 2026-12-02

Exact-code evidence:
- code head `429de486538047540e6fb68d3f21dcfc03f4ac65`;
- Player PWA Compatibility `46891967602`: backend full regression PASS, frontend lint/full tests/build PASS, Chromium+WebKit PASS;
- CR DR Restore Drill `46891967445`: PASS through Flyway V18;
- one Preview only: `dpl_GqYndMCNgEX5Lho9R5TwZPEUYRXg` READY;
- Preview `/` and `/player-app`: HTTP 200; Player manifest keeps `start_url=/player-app`, standalone display and expected icons;
- Preview document headers retain CSP, no-referrer, DENY frame policy, nosniff and `Permissions-Policy: camera=(self)`;
- bundle `main-DsL-oN6A.js` contains the telemetry endpoint and bounded `WINDOW_ERROR`, `UNHANDLED_REJECTION`, `PLAYER_CAPABILITY` markers.

The first code head exposed a TypeScript-only test-mock inference error during production build; the fetch mock signature was typed without weakening assertions. The replacement exact code head above passed all required gates.

## CR-04A verification plan — 2026-12-02

Targeted coverage:
- frontend route sanitization + telemetry payload privacy;
- backend controller enum validation, Micrometer tags, rate limiter and alert evaluator;
- malformed payload must not record a metric;
- over-limit telemetry returns 429 without exposing client identity.

Release gate remains full backend `clean verify`, frontend `npm ci` + lint + full Vitest + production build, Chromium/WebKit compatibility, and existing DR regression where triggered. Flyway stays V18.

## CR-03E production verification — 2026-12-02

- Final docs head `d3dc1c55a0602882a9f1b7a81d6e72ab4c73b45c`:
  - Player PWA Compatibility `46885725724`: backend, frontend and Chromium+WebKit all SUCCESS;
  - CR DR Restore Drill `46885725839`: SUCCESS.
- PR #53 merge: `fd26439108de99b5db01aa1d36c9d04650a9d2bd`.
- Vercel merge record canceled before frontend build.
- Render `dep-dc81asajnfac73b0a0kg`: LIVE; Hikari/Supabase PASS; 20 Flyway migrations validated; schema V18 current; application startup PASS.
- Render deployment-window search for `springdoc`, `swagger`, `api-docs`: **0 matches**.

## CR-03E exact-head candidate evidence — 2026-12-02

- Head: `57fc5d8127a75bf0a651b705506db13309b26846`.
- Player PWA Compatibility `46884967771`:
  - backend **758/758 PASS**;
  - `SpringDocDeploymentPolicyTest` **2/2 PASS**;
  - existing deployment/security/rate-limit regressions PASS;
  - frontend **525/525 PASS across 67 files**;
  - lint + production build PASS;
  - Chromium + WebKit Player PWA simulation PASS.
- Vercel: 0 deployments for exact head; no manual Preview.
- No migration or DR tooling changed, so the CR DR workflow did not trigger for the code head; latest CR-03D DR gate remains PASS through V18.
- Production acceptance after merge is log-based and configuration-based: Render must reach LIVE and the two SpringDoc default-enabled warnings must be absent. No fabricated public-HTTP probe is required if current tooling cannot safely capture it.

## CR-03D production verification + DR readiness-race regression — 2026-12-02

- Release head `32e6df4785efe175e3297013f3cbd0fff2ec536a`.
- Player PWA Compatibility `46883071104`: backend full regression PASS, frontend regression/build PASS, Chromium+WebKit PASS.
- CR DR Restore Drill `46883071164`: PASS after replacing bootstrap-only `pg_isready` readiness with two-phase official init-complete marker + final-postmaster readiness.
- DR evidence includes both source/target `PostgreSQL final server ready`, V1..V18 apply, logical restore, checksum, row/schema verification and Flyway head 18.
- PR #51 merge `63fea91044a0250cbc425315cb307cbfb5739b73`.
- Vercel backend-only merge record canceled before build; no frontend Preview was required.
- Render `dep-dc813t3rjlhs73c2p4u0` LIVE; exact merge SHA; build, DB connection, Flyway V18 and application startup PASS.
- No production abuse/load test was performed; limiter capacity remains a guardrail until CR-06 isolated load evidence.

## CR-03D rate-limit test plan — 2026-12-02

Targeted tests:
- read requests reject after the configured token limit and never echo the raw token;
- mutation and SSE-connect buckets are independent from reads;
- malformed-token traffic is still bounded by the client ceiling;
- trusted forwarded-client mode uses the first `X-Forwarded-For` address; socket address is used when trust is disabled;
- OPTIONS preflight does not consume quota;
- other API routes and disabled limiter remain unchanged;
- bounded-key exhaustion fails closed for new keys;
- expired capacity is released at the next minute window;
- concurrent requests cannot oversubscribe one bucket.

Full release gate remains unchanged:
- backend `mvn -f backend/pom.xml -B -ntp clean verify`;
- frontend lint/full Vitest/production build;
- Chromium + WebKit Player PWA compatibility;
- CR DR drill where workflow path filters require it.

No production load test is part of this slice. The configured defaults are guardrails, not proven capacity limits; CR-06 remains responsible for isolated load/capacity evidence.

## CR-03D exact-head candidate evidence — 2026-12-02

- Head `202bf3be190cb6696fb8429ee159a50b524dd851`.
- Player PWA Compatibility `46881976457`: backend **756/756 PASS**, `PlayerCapabilityRateLimitFilterTest` 7 PASS, `FixedWindowRateLimiterTest` 2 PASS, `DeploymentWebConfigurationTest` 4 PASS; frontend **525/525 PASS across 67 files**; lint/build PASS; Chromium+WebKit PASS.
- CR DR Restore Drill `46881976552`: PASS through Flyway V18.
- Vercel: 0 deployments for exact head; no manual Preview.
- Initial candidate failures were fixed rather than bypassed: Spring constructor selection, missing WebMvc slice MeterRegistry, CORS preflight accounting, and Render first-XFF semantics.

## CR-03C production verification — 2026-12-02

- PR #48 merge: `21fe60ef59e13f4e6b5e50b004d13e6da2a53f86`.
- Exact head `23d14b694e81ae422a4d07eb528855e21743da2d`, Actions `46877827893`: backend **747 tests PASS**, frontend **525 tests / 67 files PASS**, lint/build PASS, Chromium+WebKit Player PWA simulation PASS.
- Targeted backend coverage: `ApiSecurityHeadersFilterTest` 4 PASS; `ApiErrorPathSanitizerTest` 3 PASS; `DeploymentWebConfigurationTest` 4 PASS.
- CR DR Restore Drill `46877827993`: PASS through Flyway V18.
- Exactly one Preview `dpl_GSusJ3tGvuMHZ7BVaL7hrfy7DDRk`: READY; Host/Player/token-route/manifest smoke HTTP 200; expected Vercel security headers observed.
- Production Vercel `dpl_CcjSdpvaydnr8EzFcScYEDfRdWdB`: READY; canonical Host/Player/manifests 200; expected headers present; runtime error query returned 0.
- Production Render `dep-dc80lttg1s2s738lscug`: LIVE; exact merge SHA; build succeeded; DB startup succeeded; 20 migrations validated; schema V18 current.
- Physical iPhone camera/torch/photo/notification acceptance remains separate and is not inferred from WebKit.

## CR-03C test plan — 2026-12-02

Targeted coverage:
- UUID-only same-origin Player QR parser;
- manual-link rejection of malformed Player token;
- uploaded-photo QR uses the same parser;
- capability-token error-path redaction, including malformed segments;
- backend MockMvc security-header integration including API CSP;
- preserve existing Vercel rewrites while adding document headers.

Release gate:
- backend full `clean verify`;
- frontend lint/full Vitest/build;
- Chromium + WebKit Player PWA simulation;
- exactly one Vercel Preview because this batch changes frontend runtime/config;
- non-destructive Preview smoke for Host route, Player route, manifests and security headers.

## CR-03B release evidence — 2026-12-02

- PR #44 merge: `8a60dba686377bd1fe4619048de51da367fba27a`.
- Final head: `81e8b0256858d79358b57966a67bca8384ba446c`.
- Player PWA Compatibility `46874552099`: backend **743 tests PASS**, frontend lint/full tests/build PASS, Chromium+WebKit PASS.
- CR DR Restore Drill `46874551981`: PASS.
- Security-header targeted contract covers baseline API headers, Player `no-store`, Player SSE `no-cache, no-store, no-transform`, and non-API exclusion.
- Render `dep-dc80dhk0916s739r0j7g`: LIVE on exact merge; application startup and Flyway V18 validation PASS.
- Direct production raw-header capture is **HEADER_PROBE_PENDING** because current connected tooling does not expose those headers and the local container cannot resolve the public Render host.
- No production database mutation beyond normal application startup/migration validation; no migration was added.

## CR-03B security-header test plan — 2026-12-02

Targeted test: `ApiSecurityHeadersFilterTest`.

Cases:
- baseline headers on a normal API response;
- `no-store` on Player personal-token/capability responses;
- `no-cache, no-store, no-transform` on Player SSE;
- non-API paths remain untouched.

Release gate remains the existing P0.6 compatibility workflow: backend `clean verify`, frontend lint/full tests/build, Chromium + WebKit. No assertion is weakened and no production database is used.

## CR-03A production evidence — 2026-12-02

- Final head `8124b8546225f19b13b72db896fbb69d1de626a6`, Actions `46870521127`: backend full regression, frontend lint/full tests/build and Chromium+WebKit PASS.
- Single Preview `dpl_BUk6qRCnQm97xiTgPgMw5d2e2vwX`: READY; Host/Player/manifest smoke 200.
- PR #42 merged as `89c89a3f89395c605adbd73a994fb8ecdda5b58c`.
- Production `dpl_8Fa7w8Eja2zwTCuzd6TgYNhSG1qj`: READY; canonical Host/Player/manifest 200; checked Vercel runtime errors 0.
- Render remained LIVE on `dep-dc7ugp9srm7s73an27u0` because the batch was frontend/docs-only.
- No dependency lockfile change and no production database mutation.

## CR-02 isolated backup/restore drill candidate — 2026-12-02

The CR-02 self-test uses two disposable PostgreSQL 18 containers only. It applies repository migrations V1→V18 to the source, seeds representative Player/Venue/Session data, records a Flyway V18 history marker, creates a logical public-schema archive, restores to a separate drill database, then validates:

- `pg_restore --list` accepts the archive;
- SHA-256 manifest matches;
- every public table row count matches;
- deterministic columns/constraints/indexes/sequences/functions/triggers signature matches;
- Flyway head matches source and expected V18;
- representative Player data survives restore.

No production credentials enter the workflow and no dump is uploaded as an artifact. Sports provider-level backup status remains `UNVERIFIED_PROVIDER_ACCESS`.

## Sports Independent Readiness / CR-03A candidate — 2026-12-02

- CR-01 audit does not reopen P0–P2; EOP/IAM is `DEFERRED_EOP_INTEGRATION`.
- Frontend performance baseline: 655.25 kB minified JS / 195.47 kB gzip with >500 kB warning, tracked under CR-05.
- Load harness reaches 5,000 synthetic Players and 1,000 Player SSE + 20 Host SSE; 10k remains unverified.
- No repository backup/restore automation or verified isolated restore drill was found; tracked as CR-02 P0.

CR-03A assertions:
- `=`, `+`, `-`, `@` formula-like string prefixes, including leading whitespace, are neutralized;
- negative numeric values remain numeric;
- ordinary comma/quote/newline CSV quoting is unchanged;
- Finance and Session Report share one escaping helper.

Required gate: full frontend tests/lint/build, Chromium/WebKit, backend full `mvn -B -ntp clean verify`, one automatic Preview, no production DB mutation.

Evidence: exact head `2ddd4f697a57e9639c8afbd556fca8f995503af2` passed Actions `46869957582` across backend full regression, frontend lint/full tests/build and Chromium+WebKit. Vercel Preview remained unverified at this checkpoint; no manual deployment was created.

## P2.4 final production evidence — 2026-12-02

- PR #39 merged as `4f257a835d64eeb55e0f565ddde39dbf3c9f85c4`.
- Code head `189c822791fa823dece2c8d4aebd10877ebecf53`, Actions `46857530354`: frontend lint/full Vitest/production build PASS; Chromium+WebKit PASS; backend full `mvn -B -ntp clean verify` PASS.
- Final docs head `20cc7489de6b28185fe502f553f11543da16cc15`, Actions `46858401930`: `backend-push`, `frontend-unit`, `player-pwa-browser-simulation` all SUCCESS.
- Same-code Previews `dpl_AKV2HNZa4jvtV1dHRwkFwA5eNURd` and `dpl_5TLsKexRAZTUhbuK8jpxgfFjrfs6` are READY; the duplicate was a manual/Git auto-deploy race and was not repeated.
- Production `dpl_HsNCqFZVyasSt9X3Kp6777V9Cr3q` is READY for exact merge SHA; the checked runtime-error window contained no errors.
- P2.4 changed frontend/docs only. Render remained LIVE on `dep-dc7ugp9srm7s73an27u0`; Flyway remains V18.
- PDF remains deferred; browser print + broad CSV satisfy the first-release scope.
- Physical-device UAT statuses are unchanged; WebKit is not physical-iPhone acceptance.

## P2.3 final production evidence — 2026-12-02

- PR #38 merged as `75f8b1f25bdf3fe98853d81422660322e3ba68b5` after code head `1781477db347d1de9ad3efefe295e752fce5bc5e` passed Actions `46855183040`.
- Exactly one Preview `dpl_CCFx8ySXsnMSGUuTu5QTpZ4AJ6jt`: READY; Host/Player/bundle smoke PASS.
- Vercel production `dpl_29QissAsT2Ggju2L15RZUfPFVpUn`: READY; Host/Player 200; Player manifest correct; QR markers present; runtime errors 0.
- No backend delta; Render remained LIVE on `dep-dc7ugp9srm7s73an27u0`; no manual redeploy.
- Physical iPhone camera/torch/photo acceptance remains UNVERIFIED-DEVICE.

## P2.4 exact-head release-gate evidence — 2026-12-02

- Code head: `189c822791fa823dece2c8d4aebd10877ebecf53`.
- GitHub Actions run `46857530354`: frontend lint/full Vitest/production build PASS; Chromium+WebKit Player PWA simulation PASS; backend full `mvn clean verify` PASS.
- First CI attempt `46857270909` failed only one component-test text matcher; implementation rendered the expected venue text. The matcher was corrected and exact-head run passed.
- Preview exception: the manual Preview request overlapped Vercel Git auto-deploy, creating two READY deployments for the same exact code SHA: `dpl_AKV2HNZa4jvtV1dHRwkFwA5eNURd` and `dpl_5TLsKexRAZTUhbuK8jpxgfFjrfs6`. Smoke used `dpl_AKV2HNZa4jvtV1dHRwkFwA5eNURd`; no further Preview may be created for P2.4.
- Preview `/` and `/player-app`: HTTP 200; Player manifest retained.
- Preview bundle `main-UNVAuqMy.js`: report button/title, CSV, print, rating-change and finance markers present.
- No destructive data creation or production DB test was used.
- Production smoke remains pending merge.

## P2.4 Session report candidate test plan

Required before merge:
- model tests for attendance, Match results, rating-history filtering/deltas, Fair-play reuse, Finance/shuttle and explicit missing evidence;
- CSV test covering summary, attendance, Match results, rating, Fair-play, Finance and shuttle sections;
- component test for report rendering and print action;
- full frontend regression, lint and production build;
- full backend regression and Chromium/WebKit compatibility workflow;
- exactly one hosted Preview plus report bundle/UI smoke.

No destructive production DB test or load test is required for this frontend-only task.


## P0.6 regression recovery — 2026-12-02

Baseline: `0c9bf691d0a61c0a8409ed8565edc9af491a511e` after P2.2B2B production release.

- Stale PR #35 CI run `46845723262`: frontend/PWA PASS; backend full regression **734/736 PASS, 2 FAIL**.
- Both failures were PostgreSQL timestamp precision mismatches (Java nanoseconds vs PostgreSQL microseconds), not production behavior regressions.
- Replacement PR #37 starts from current main and keeps the valid P0.6 regression/security fixes.
- Full backend CI is now `mvn -B -ntp clean verify` for any `backend/**` change.
- Flyway lineage assertions are updated through **V18**.
- TurnCall persisted reminder invariant remains **10 seconds**.
- Production database is not used by CI regression tests; PostgreSQL coverage remains Testcontainers-based.
- Exact-head CI, one Preview, merge and production smoke remain required.

Source baseline: [main dea4306](https://github.com/vonghiazzz/sports-session-platform/tree/dea4306ac6f50659f5321b6d3dcedba78ca72721), docs sync 520578b. Historical records below are dated snapshots; current task status belongs in [Master Plan](./01_MASTER_PLAN.md).

## Test strategy and current gates

Run targeted tests, full applicable regression, lint/build, API/DB contracts and Chromium/WebKit. Real iOS/Android acceptance and production smoke are distinct; never substitute sandbox load for production capacity.

| Evidence | Result | Reference |
|---|---|---|
| P1.4 final PostgreSQL contract | PASS | [PR #29](https://github.com/vonghiazzz/sports-session-platform/pull/29), run 46829113593; browser job infrastructure-stuck, equivalent exact-SHA sandbox simulation PASS |
| P1.4 production smoke | recorded READY/LIVE, health 200 | [PR #29](https://github.com/vonghiazzz/sports-session-platform/pull/29) |
| P2.1 sandbox frontend | 504 PASS | [PR #30](https://github.com/vonghiazzz/sports-session-platform/pull/30) |
| P2.1 non-Docker matchmaking | 165 PASS | PR #30 |
| P2.1 final CI | success incl. PostgreSQL contract and Chromium/WebKit | [46834272434](https://github.com/vonghiazzz/sports-session-platform/actions/runs/46834272434) |
| P2.1 Preview HTTP smoke | / and /player-app 200 | exact head 892d4df; dpl_G2gxTzANXPYzm2is8JgbmTyJFY8p |
| P2.1 production frontend | READY, / and /player-app 200 | merge a56e3bd; dpl_EpnsKrb7NCjBaFaGzhcjvnFwJGVV |
| P2.1 Render / functional production acceptance | UNVERIFIED | Render workspace confirmation required; no production fixture mutated |

## Commands (from current package scripts and CI)

```sh
cd frontend
npm ci
npm run lint
npm run test:run
npm run build
```

Backend: Java 25, Maven; use `mvn -B -ntp test` from backend with appropriate local/Testcontainers prerequisites. Exact targeted suites are in `.github/workflows/pwa-player-compat.yml`. Run load tests only on an isolated backend; see [load harness](../scripts/load/README.md).


---

## Original test inventory (historical)

## 15. Testing / Verification

- Backend: JUnit/Spring integration tests với Testcontainers PostgreSQL 18.4; có Flyway schema/invariant coverage và pure-domain tests.
- Frontend: Vitest, Testing Library, jsdom; có API contract, model/hook và component interaction coverage; checkpoint còn kiểm tra lint, TypeScript/Vite build và `git diff --check`.
- Focused backend deployment configuration: **3 tests PASS**.
- Full backend deployment-readiness checkpoint: **644 tests PASS**, 0 failures/errors/skips, PostgreSQL 18.4; Maven BUILD SUCCESS.
- Focused frontend API-base configuration: **12 tests PASS**.
- Full frontend deployment-readiness checkpoint: **381 tests PASS**; lint và production build PASS.
- RANK-01 frontend release gate: **383 tests PASS / 42 files**, lint 0 lỗi và TypeScript/Vite production build PASS.
- RANK-01 backend pure/unit release gate trên Java 25: **270 tests PASS**, 0 failures/errors/skips; integration tests tiếp tục dùng PostgreSQL/Testcontainers hoặc hosted staging gate.
- RANK-01 hosted staging gate: PostgreSQL 17.12 trong schema cô lập `rank_v2_test`, Flyway chạy sạch V1 → V9.1 và service health LIVE. Hosted smoke xác nhận `NEWBIE → prior 7` và persisted `TB → TB+` recalibrate `28.765432109 → 31`, uncertainty `→ 8.333333333`, `ratedMatches=1` giữ nguyên và ghi đúng 1 audit adjustment. Smoke runner/config chỉ dùng staging và đã được gỡ trước release.
- Backend multi-stage Docker image build: **PASS** với Java 25 builder/runtime images.


---

## Push verification requirements and evidence format

## 6. Verification Discipline

For every implementation phase:

```text
AUDIT
→ IMPLEMENT one coherent slice
→ TARGETED TESTS
→ STATUS CHECK
→ FIX failures
→ FINAL PHASE VERIFY
→ UPDATE THIS FILE
→ COMMIT
→ only then unlock next phase
```

Use focused tests while iterating. Run the relevant complete suite once at the final checkpoint when the phase materially changes application code/schema.

Always finish with:

```bash
git diff --check
git status --short
```

Never stage unrelated local files and never use:

```bash
git add .
```

## 7. Phase Completion Record

| Phase | Status | Commit | Targeted tests | Full/final verify | P0 | P1 | Notes |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| PUSH-00 | PASS | Documentation checkpoint | Source audit only; no suites by phase rule | `git diff --check`; `git status --short` | 0 | 0 | Integration points proven; PUSH-01 unlocked, not started |
| PUSH-01 | PASS | `feat(pwa): add player web app foundation` | 42 passed across 5 files | 388 tests passed across 43 files. Lint, build, local Chrome, and Git checks passed. | 0 | 0 | Live Vercel and mobile-device acceptance pending |
| PUSH-02 | PASS | `feat(push): add player notification subscription` | 55 passed across 5 files | 407 tests passed across 44 files. Lint, build, native Chrome creation/reuse, and Git checks passed. | 0 | 0 | Browser-only. Live HTTPS and physical-device checks remain. |
| PUSH-03 | PASS | `feat(push): persist participant push subscriptions` | Backend 15 passed, frontend 62 passed | Backend 660 passed, frontend 412 passed. Lint, build, Flyway V1–V10, and Git checks passed. | 0 | 0 | Persistence only. PUSH-04 unlocked. |
| PUSH-04 | PASS | `feat(push): notify players when match starts` | Backend 20 passed, frontend 43 passed | Real Chrome push passed. Backend 677 and frontend 415 passed. Lint, build, dependency tree, and Git checks passed. | 0 | 0 | In-process delivery limitation recorded. PUSH-05 unlocked. |
| PUSH-05 | PASS | `feat(push): open player view from notification` | Backend 55 passed, frontend 39 passed | Backend 677 and frontend 438 passed. Lint, build, Git checks, and real Chrome delivery to two recipients passed. | 0 | 0 | Native OS click acceptance pending. PUSH-06 unlocked. |
| PUSH-06 | PASS | `feat(push): add foreground turn alert` | 102 passed across 7 files | 447 frontend tests passed. Lint, build, built Chrome flow, and Git checks passed. | 0 | 0 | Physical sound, vibration, and OS overlap pending. PUSH-07 unlocked. |
| PUSH-07 | PASS | `feat(push): add next match alert` | 118 passed across 7 files | 463 frontend tests passed. Lint, build, Chrome polling and reconnect, and Git checks passed. | 0 | 0 | Production and physical-device verification pending. PUSH-08 unlocked. |
| PUSH-08 | BLOCKED | `test(push): record release readiness and device UAT gate` | Frontend 120 and backend 60 passed | Frontend 463, lint, build, isolated Browser E2E, and local rollback passed. | 0 known | 0 known | `MANUAL_UAT_PENDING`. Production NO-GO. |
| PUSH-09 | PASS | `e57955ce95af2f00b4825a59ce71710a97fbc93f` | Backend TurnCall/Match start/push; frontend TurnCall/worker/UI | Backend 684 and frontend 467 passed; lint/build, staging, browser E2E and Android Chrome real-phone UAT PASS. | 0 | 0 | T0/T5, ACK suppression, six-send cutoff, OVERDUE, ARRIVED and token isolation proven. |

## 8. Required Status Update Format

After each phase, append/update a checkpoint using this shape:

```text
PHASE: PUSH-XX
STATUS: PASS | BLOCKED

Implementation:
- ...

Files changed:
- ...

Targeted tests:
- command
- result

Final verification:
- command
- result

P0:
- 0 / details

P1:
- 0 / details

P2/P3 backlog:
- ...

Deployment impact:
- ...

Git:
- branch
- commit
- push/PR status

Decision:
READY FOR PUSH-YY | BLOCKED

Next exact action:
...
```

Do not mark `PASS` from implementation alone; tests and phase gate must pass.


---

## iPhone acceptance and limitations

## Automated test matrix

| ID | Case | Automated result / release gate |
|---|---|---|
| PWA-01 | QR opens Player View | PASS |
| PWA-02 | Player View uses Player manifest | PASS |
| PWA-03 | start_url does not open Host View | PASS |
| PWA-04 | Relaunch restores correct player | PASS |
| PWA-05 | Relaunch restores correct session | PASS |
| PWA-06 | Safe restore/re-verification | PASS |
| PWA-07 | Notification permission | PASS automated; physical iPhone pending |
| PWA-08 | Push subscription registration | PASS automated |
| PWA-09 | No duplicate subscription | PASS automated |
| PWA-10 | Turn notification | PASS automated; physical device pending |
| PWA-11 | Notification click opens Player View | PASS automated; physical iPhone pending |
| PWA-12 | ACK after 30 seconds | PASS existing regression |
| PWA-13 | Host receives ACK | PASS existing regression |
| PWA-14 | Reminder stops after ACK | PASS existing regression |
| PWA-15 | Replacement player gets fresh TurnCall/ACK | PASS existing integration coverage |
| PWA-16 | Session ended | PASS |
| PWA-17 | Player PWA does not route to Host UI | PASS routing; backend Host authorization not implemented |
| PWA-18 | Android regression | Chromium CI gate |
| PWA-19 | Host View regression | Full frontend suite + Host manifest check |
| PWA-20 | Multiple players/sessions not mixed | PASS binding/mismatch tests |

## Release gates

The PR must pass all jobs in "Player PWA Compatibility":

- frontend-unit: lint, full Vitest suite, production build;
- backend-push: JDK 25 compile + push/TurnCall targeted tests;
- player-pwa-browser-simulation: Chromium + WebKit.

Vercel Preview must also be READY before merge.

## Physical iPhone test

Physical iPhone status is BLOCKED / NOT EXECUTED until a real device is used. WebKit simulation is not a substitute.

After production deploy:

1. Scan a Player QR on iPhone.
2. Confirm Player View, not Host View.
3. Add to Home Screen.
4. Cold-open "Người chơi".
5. Confirm the same Player/session is restored.
6. Enable notifications.
7. Background/lock the phone and trigger a turn.
8. Confirm native notification.
9. Tap it and confirm the correct Player View.
10. ACK after more than 30 seconds and confirm Host shows "Đã thấy".
11. Replace the player and confirm the new player receives a fresh TurnCall.
12. End the session and confirm the ended-session/new-QR message.

## iOS limits

- Web Push support depends on supported iOS and Home Screen installation state.
- Arbitrary background audio timers are not guaranteed by iOS; native push is the supported lock-screen/background path.
- Web apps cannot programmatically increase system notification volume.
- If iOS purges site storage, the safe recovery is QR re-verification.


---

## P0.5 isolated load-test evidence

# P0.5 Realistic Load Test Evidence — 2026-12-02

## Evidence interpretation / maintenance note — 2026-12-02

This is a frozen historical load-test evidence record; do not rewrite measured values to reflect later releases. HTTP polling request latency and SSE event delivery latency measure different operations. The 1,020 connected streams are an isolated scenario result, not a production concurrency guarantee or a measured 10,000-user capacity. Full 5,000-player Scenario C remains deferred to dedicated production-like staging. P1.4 introduced database audit triggers (V15) after this baseline; remeasure mutation and database load on an isolated environment before claiming equivalent capacity for newer releases. No new load test was executed during this documentation sync. Use [roadmap](./01_MASTER_PLAN.md) for current status and [deployment](./04_DEPLOYMENT_AND_OPERATIONS.md) for safe operations.


## Scope and environment

All load tests were executed against an isolated Vercel Sandbox, **not production**.

- sandbox: 2 vCPU / 4 GB RAM, Node 22
- backend: Java 25 / Spring Boot 3.5.16
- database: local PostgreSQL 18 in the same sandbox
- Actuator metrics enabled only in the sandbox
- test data: synthetic fixtures created through public APIs
- production user/session data: untouched

These numbers describe this isolated test environment. They are useful for relative comparisons and saturation behavior, but they are **not a production SLO or capacity guarantee** for Render/Supabase.

## Harness validation

- core tests: 5/5 PASS
- production-target guard: PASS
- Java/backend package before load runs: BUILD SUCCESS
- polling smoke: PASS
- SSE smoke: PASS
- TurnCall burst/ACK smoke: PASS

## Results

| Run | Effective load | Result | p50 | p95 | p99 | Peak Hikari pending | Peak system CPU |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| A full | 1 session, 50 players, 4 courts, 5s polling | 220/220 HTTP 200 | 20.8 ms | 148.4 ms | 152.9 ms | 24 | 14.1% |
| B 0.5 | 10 sessions × 25 players = 250 players | 600/600 HTTP 200 | 144.1 ms | 315.5 ms | 1072.4 ms | 2 | 39.7% |
| B 0.75 | 15 sessions × 38 players = 570 players | 1290/1290 HTTP 200 | 209.0 ms | 1147.0 ms | 1184.1 ms | 31 | 51.2% |
| B full | 20 sessions × 50 players = 1,000 players | 2200/2200 HTTP 200 | 415.3 ms | 1293.1 ms | 1369.3 ms | 186 | 99.5% |
| D full | 1,000 Player SSE + 20 Host SSE | 1020/1020 streams 200 | handshake 513.8 ms | handshake 1414.9 ms | handshake 1428.7 ms | 0 | 66.5% |

### SSE event delivery at D full

- connected streams: 1,020/1,020
- invalidation events observed: 160
- event p50: 9 ms
- event p95: 20 ms
- event p99: 25 ms
- event max: 25 ms
- Hikari pending: 0
- JVM memory peak: ~344 MB

The initial SSE handshake burst is intentionally worst-case: 1,020 connections are opened together. After connection establishment, invalidation delivery remained low-latency and did not create DB-pool queueing.

### TurnCall burst smoke

Scaled scenario C validated the mutation path before any larger run:

- 3 sessions × 5 players
- 12 TurnCalls created
- 12/12 ACK PASS
- ACK p50: 8.9 ms
- ACK p95/p99/max: 15.9 ms
- polling requests: 150/150 HTTP 200
- DB pending: 0

A full 50×100 scenario C was **not executed** on the 2-vCPU sandbox. Scenario B full had already reached clear local saturation (system CPU ~99.5%, 186 Hikari waiters). Running another 5,000-player polling storm would add cost without identifying a higher safe operating point. The full-C harness remains available for a dedicated staging environment with production-like compute/database sizing.

## Saturation finding

For the old synchronized polling behavior on this isolated 2-vCPU environment:

- ~250 players: healthy, p95 ~316 ms, Hikari pending 2.
- ~570 players: warning zone, p95 ~1.15 s, Hikari pending 31.
- 1,000 players: saturated, p95 ~1.29 s, system CPU ~99.5%, Hikari pending 186.

This confirms the P0.3 SSE migration materially changes the bottleneck profile. At the same 1,000-player scale, SSE held all streams with 0 errors, event p95 20 ms and Hikari pending 0.

## Operational interpretation

1. Keep SSE as the normal Player/Host transport; polling is fallback only.
2. Do not size production from the historical polling baseline.
3. Treat mass reconnect as a separate burst: 1,020 simultaneous handshakes reached p95 ~1.4 s even though steady-state event delivery was fast.
4. Keep the existing Player broker cap (1,000/process) and Host cap (200/process) until production observability provides enough real traffic evidence for a change.
5. Consider reconnect jitter before materially increasing the per-process SSE caps so a regional/network recovery does not reconnect every client on the same 1s boundary.
6. Run full scenario C only on a dedicated staging environment with production-like backend/DB resources, never on production by default.

## Acceptance

P0.5 is accepted for the current engineering phase because:

- a repeatable, production-guarded load harness now exists;
- polling saturation was measured rather than guessed;
- a 1,000-Player + 20-Host real SSE test passed at the current configured Player connection ceiling;
- TurnCall ACK latency was measured through the real API path;
- DB pool, CPU, JVM memory and HTTP/SSE latency evidence are captured in machine-readable JSON;
- the harness can be rerun against future staging tiers to re-establish capacity after infrastructure changes.


---

## Host production UAT checklist

# Production UAT Checklist — Badminton Doubles

## Additional acceptance gates — 2026-12-02

The original Host checklist below remains valid. For current releases add these scenarios in an authorized disposable session; do not alter existing user sessions for testing. Record device/browser, build SHA, environment, observed result and issue link. These are test requirements, **not** new PASS results.

- [ ] Player installed PWA relaunch opens Player View rather than Host; QR rescan works.
- [ ] On physical iPhone and Android, validate notification permission, receipt, tap destination and acknowledgement; note OS/browser limits.
- [ ] Host changes queue/court/match; Player snapshot updates via SSE without manual refresh; confirm Host realtime refresh too.
- [ ] Disconnect/reconnect network; offline/stale indicator appears as appropriate, state synchronizes without replaying old turn alerts; polling fallback works.
- [ ] Finish/cancel session; terminal state stops realtime/polling as designed.
- [ ] Host Control Center totals agree with underlying court/queue/finance views; fair-play metrics agree with completed matches.
- [ ] Audit log shows the expected event for a permitted test mutation and does not expose personal access tokens.
- [ ] For P2.1 functional acceptance, verify the explanation corresponds to actual selected players and engine criteria; Host remains final decision-maker.
- [ ] Record rollback/issue decision for any failing gate before release.

See [roadmap](./01_MASTER_PLAN.md) for release status and [iPhone PWA](./02_SYSTEM_ARCHITECTURE.md) for device-specific requirements.


Checklist này dành cho Host không cần kiến thức kỹ thuật và xác minh đúng một
phiên `BADMINTON` + `DOUBLES` trên production.

## Thông tin lần kiểm thử

| Mục | Giá trị |
| --- | --- |
| Ngày kiểm thử | ______________________________ |
| Host kiểm thử | ______________________________ |
| Frontend production URL | ______________________________ |
| Session ID sau khi tạo | ______________________________ |
| Thiết bị/trình duyệt | ______________________________ |

Đánh dấu đúng một ô `PASS` hoặc `FAIL` ở mỗi bước. Nếu `FAIL`, ghi ngắn gọn
điều đã thấy trong cột Notes và dừng nếu lỗi ngăn luồng tiếp tục.

## 1. Pre-UAT

| # | Host action | Expected visible result | PASS | FAIL | Notes |
| --- | --- | --- | :---: | :---: | --- |
| 1 | Mở frontend production URL bằng trình duyệt. | Trang “Vận hành phiên chơi” hiển thị, không có trang trắng hoặc lỗi Vercel. | [ ] | [ ] | __________ |
| 2 | Mở `https://sports-session-platform-api.onrender.com/api/health`. Chờ tối đa khoảng 2 phút nếu Render đang cold start. | HTTP 200 và nội dung `{"status":"UP"}`. | [ ] | [ ] | __________ |
| 3 | Tại trang chủ, kiểm tra có thể mở “Tạo phiên mới” và “Quản lý người chơi”. | Cả hai đường dẫn mở được từ UI, không cần Swagger. | [ ] | [ ] | __________ |
| 4 | Kiểm tra dữ liệu test hoặc chuẩn bị tạo mới ít nhất 1 địa điểm, 2 sân và 8 người chơi. | Có đủ dữ liệu để vận hành ít nhất hai trận cầu lông đôi. | [ ] | [ ] | __________ |

## 2. Chuẩn bị phiên

| # | Host action | Expected visible result | PASS | FAIL | Notes |
| --- | --- | --- | :---: | :---: | --- |
| 5 | Từ Home, mở một Session đang có để kiểm tra chức năng Resume, sau đó quay lại Home. | Session mở đúng trang điều hành và trạng thái hiện tại được hiển thị. | [ ] | [ ] | __________ |
| 6 | Chọn “Tạo phiên mới”. Chọn địa điểm có sẵn hoặc tạo địa điểm mới. | Địa điểm được chọn và tên/địa chỉ hiển thị trong phần xem lại. | [ ] | [ ] | __________ |
| 7 | Chọn ít nhất 2 sân có sẵn hoặc tạo sân mới tại địa điểm đó. | Các sân cầu lông được đánh dấu đã chọn. | [ ] | [ ] | __________ |
| 8 | Tìm người chơi bằng tên hoặc mã Player; tạo thêm nếu cần. Chọn ít nhất 8 người. | Mỗi người được hiển thị bằng mã/tên và danh sách đã chọn đủ cho hai trận đôi. | [ ] | [ ] | __________ |
| 9 | Nhập tiêu đề, ngày, giờ bắt đầu/kết thúc theo giờ Việt Nam và bấm “Tạo và bắt đầu phiên”. | UI lần lượt tạo Session, thêm sân/người chơi, bắt đầu Session và mở phòng điều hành. | [ ] | [ ] | __________ |
| 10 | Kiểm tra phần đầu trang và Bảng sân/Người chơi. | Session là “Đang diễn ra”; sân là “Sẵn sàng”; người chơi ban đầu là “Đã đăng ký”. | [ ] | [ ] | __________ |

## 3. Điểm danh và chuẩn bị người chơi

| # | Host action | Expected visible result | PASS | FAIL | Notes |
| --- | --- | --- | :---: | :---: | --- |
| 11 | Mở “Bàn điểm danh”; tìm người bằng mã `#participantCode` hoặc tên. | Danh sách và số lượng điểm danh hiển thị đúng; tìm kiếm lọc đúng người. | [ ] | [ ] | __________ |
| 12 | Điểm danh ít nhất 8 người chơi. | Từng người chuyển từ “Đã đăng ký” sang “Đang chờ”; số lượng tổng quan cập nhật từ backend. | [ ] | [ ] | __________ |
| 13 | Quay lại phòng điều hành. Nếu Host muốn giữ đôi, tạo một Buddy Pair. | Hai người hiển thị “Đánh cùng”; đây là bước tùy chọn. | [ ] | [ ] | __________ |

## 4. Đề xuất và hàng chờ

| # | Host action | Expected visible result | PASS | FAIL | Notes |
| --- | --- | --- | :---: | :---: | --- |
| 14 | Tại một sân, bấm “Tạo đề xuất ghép trận”. | Preview hiển thị đủ Đội A/Đội B; chưa có người hoặc sân nào chuyển sang “Đang chơi”. | [ ] | [ ] | __________ |
| 15 | Bấm “Đưa vào hàng chờ”. | Một MatchPlan xuất hiện trong “Hàng chờ trận”; người/sân vẫn chưa bị giữ để chơi. | [ ] | [ ] | __________ |
| 16 | Ở sân còn lại, bấm “Xếp vào hàng chờ”, tự chọn 4 người và phân đội. | MatchPlan thủ công được tạo; Buddy đã chọn cùng xuất hiện cùng đội nếu cả hai được chọn. | [ ] | [ ] | __________ |
| 17 | Kiểm tra hai hàng chờ. Nếu phù hợp, thử đổi sân hoặc đổi thứ tự một MatchPlan. | MatchPlan chuyển đúng sân/vị trí; danh sách mới nhất được tải lại. | [ ] | [ ] | __________ |

## 5. Vận hành trận

| # | Host action | Expected visible result | PASS | FAIL | Notes |
| --- | --- | --- | :---: | :---: | --- |
| 18 | Bấm “Bắt đầu trận” cho MatchPlan đầu hàng tại sân sẵn sàng. | Sân và đúng 4 người chuyển sang “Đang chơi”; MatchPlan không còn ở trạng thái chờ. | [ ] | [ ] | __________ |
| 19 | Chọn đội thắng, nhập cả hai tỷ số hoặc để trống cả hai, rồi bấm “Kết thúc trận”. | Trận kết thúc; sân trở lại “Sẵn sàng”; 4 người trở lại “Đang chờ”. | [ ] | [ ] | __________ |
| 20 | Bắt đầu MatchPlan tiếp theo tại sân phù hợp. | Trận kế tiếp chuyển sang “Đang chơi” với đúng sân và đúng 4 người. | [ ] | [ ] | __________ |
| 21 | Kết thúc trận thứ hai để chuẩn bị kết thúc Session. | Không còn Match “Đang chơi”; sân và người chơi được giải phóng. | [ ] | [ ] | __________ |

## 6. Player Session View

| # | Host action | Expected visible result | PASS | FAIL | Notes |
| --- | --- | --- | :---: | :---: | --- |
| 22 | Tại một người chơi, bấm “Sao chép liên kết người chơi” và mở liên kết trên tab/thiết bị khác. | Trang cá nhân mở bằng opaque token và hiển thị đúng mã, tên, Session và trạng thái. | [ ] | [ ] | __________ |
| 23 | Mở QR người chơi và quét bằng điện thoại. | QR mở đúng cùng Player Session View. QR không tự điểm danh hoặc tạo mutation. | [ ] | [ ] | __________ |
| 24 | Quan sát Player Session View khi người đó `WAITING`, `QUEUED` hoặc `PLAYING`; dùng “Làm mới” nếu cần. | Trạng thái, sân, đồng đội/đối thủ được phản ánh; trang chỉ xem và không có nút tự đổi trạng thái. | [ ] | [ ] | __________ |

## 7. Kết thúc phiên

| # | Host action | Expected visible result | PASS | FAIL | Notes |
| --- | --- | --- | :---: | :---: | --- |
| 25 | Xác nhận không còn Match đang chơi, sau đó bấm “Kết thúc phiên” và xác nhận. | Session chuyển thành “Đã kết thúc”; các thao tác vận hành thông thường không còn hiển thị. | [ ] | [ ] | __________ |
| 26 | Về Home và mở lại Session vừa kết thúc. | Session xuất hiện trong danh sách và mở ở trạng thái read-only phù hợp. | [ ] | [ ] | __________ |

## 8. Tổng kết vấn đề

Chỉ ghi vấn đề quan sát được trong lần UAT này.

| Mức | Định nghĩa | Có vấn đề? | Mô tả ngắn |
| --- | --- | :---: | --- |
| P0 | Không thể hoàn thành Session/UAT. | [ ] | ______________________________ |
| P1 | Hoàn thành được nhưng UX bị hỏng hoặc gây nhầm lẫn nghiêm trọng. | [ ] | ______________________________ |
| P2 | Lỗi nhỏ về UX/chất lượng, không chặn Host. | [ ] | ______________________________ |
| P3 | Ý tưởng/tính năng tương lai, không phải lỗi của luồng hiện tại. | [ ] | ______________________________ |

Kết luận lần UAT: **[ ] PASS  [ ] FAIL**

Ghi chú cuối: ________________________________________________________________


## P2.2A Finance settlement — test record (2026-12-02)

Status: **TESTING**

Candidate backend SHA `d2ae6b3729208d0f2ef0ef3641d4f89315605526`:
- GitHub Actions run `46839776683`: **PASS**.
- `backend-push`: PASS, including `SessionFinanceSettlementIntegrationTest,SessionFinanceTest`.
- Existing `SessionAuditIntegrationTest`: PASS.
- Explainable matchmaking integration/regression gate: PASS.
- `frontend-unit`: PASS on the candidate branch state existing at that SHA.
- Chromium/WebKit Player PWA simulation: PASS.

Important evidence boundary:
- Run `46839776683` is a backend candidate probe and predates the final Host settlement UI + V16 hardening tree.
- The final PR head must run the full workflow again. Do not mark P2.2A `CI_PASSED` until that exact-head run succeeds.
- Hosted Preview is pending and must be created at most once for the final PR head.
- Production smoke is pending; no production finance data is to be created merely for testing.


### P2.2A failed final gate and correction

Run `46840520010`, SHA `0349bfd65d20be2bc118e5955d822b91c5fc80f4`: **FAIL**.
- Lint: PASS.
- Vitest: 505 PASS / 1 FAIL; the sole failure was an ambiguous assertion matching the same correct 180,000 VND value twice.
- Browser simulation did not execute because TypeScript build correctly rejected older typed finance fixtures after new response fields were marked required.
- Fix: assertion now expects both matching totals; settlement response fields are optional/capability-gated to model old-backend rollout compatibility.
- Additional review fix: Session Finance save and close now take a PostgreSQL row lock on the parent Session inside the existing transaction to serialize concurrent closeout/save.
- Required next evidence: a completely new workflow run on the corrected exact head. No failed/skipped result is waived.


## P2.2B1 Shuttle catalog presets — planned gate

Status: **IN_PROGRESS**

Required exact-head gate:
- PostgreSQL `ShuttleCatalogPresetIntegrationTest`;
- existing Finance settlement/domain regressions;
- frontend preset lazy-load/apply component test;
- full frontend lint/unit/build;
- Chromium/WebKit Player PWA regression;
- one hosted Preview only after CI PASS.


### P2.2B1 failed CI evidence — run 46842376504

- SHA: `1ac2f568124b6b4d098cb48abadf411f0cd82513`.
- Frontend lint: PASS.
- Frontend unit/component: 506 PASS / 1 FAIL.
- Failure classification: test synchronization error, not runtime/build failure. The test queried `Mẫu cầu` while the component still rendered `Đang tải dữ liệu tài chính…`.
- Player PWA browser production build + Chromium/WebKit simulation: PASS.
- Fix: wait for the `Mẫu cầu` button after Finance data resolves, then verify the second lazy catalog GET.
- Failed run is not waived; corrected exact-head CI is mandatory before Preview.


### P2.2B1 API contract coverage added after run 46842680915

The corrected final candidate also adds standalone MockMvc coverage for:
- preset list/create success payloads;
- duplicate name -> HTTP 409;
- missing preset update -> HTTP 404;
- invalid pieces-per-tube -> HTTP 400 validation.

This is included in the Finance settlement PostgreSQL workflow command so the final exact-head gate covers both persistence and API mapping.


## P2.2B2A Shuttle inventory — required gate

Status: **IN_PROGRESS**

Required exact-head evidence:
- PostgreSQL V18 migration on a fresh Testcontainers database;
- `SessionFinanceInventoryIntegrationTest` for inventory persistence/cost/invariants;
- existing Finance settlement/domain + preset regressions;
- frontend inventory derive/save and invalid-closing component tests;
- full frontend lint/unit/build;
- Chromium/WebKit Player PWA regression;
- one hosted Preview only after CI PASS.


## P2.2B2A final production evidence — 2026-12-02

Status: **PRODUCTION_VERIFIED**
- PR #34 code candidate 6735525ae491342978ad4281ebe079f06e83c172.
- GitHub Actions run 46845259036: PASS, including PostgreSQL/Testcontainers V18 inventory coverage and frontend/PWA regression.
- Final PR head 98e09e38827fcf1b14ab3875d1dded5640e832f3 changed only docs/01_MASTER_PLAN.md relative to the tested code candidate; the path-filtered workflow therefore did not create a redundant docs-only run.
- Exactly one Preview: dpl_2rYhe7WXEJqP6yRFrwWVso81uDy1, READY; root HTTP 200 and production bundle contained the inventory capability flag, toggle, invalid-inventory message, and legacy manual used-piece path.
- Merge SHA: e668590140e33ef5e37ae2b506b6786a8cd6e7b9.
- Vercel production: dpl_3vK3GkUCn92sYnG34KbnPPKPYVg7, READY.
- Render production: dep-dc7tu72jnfac73ar7so0, LIVE.
- Flyway V18 applied successfully from V17. Production backend /api/health: HTTP 200 / UP.
- Production frontend root/bundle smoke: PASS. Vercel runtime errors: 0. Render error-level logs: 0.

## P2.2B2B finance analytics/export — sandbox test record — 2026-12-02

Status: **TESTING**
- Base main: e668590140e33ef5e37ae2b506b6786a8cd6e7b9.
- Targeted SessionFinancePanel.test.tsx + sessionFinanceExport.test.ts: **2 files / 10 tests PASS**.
- Full frontend Vitest: **63 files / 513 tests PASS**.
- npm run build: PASS; existing Vite chunk-size warning remains informational.
- npm run lint: PASS with pre-existing warnings only, including the existing Finance set-state-in-effect warning.
- git diff --check: PASS.
- No backend unit/Testcontainers run is required for B2B because this slice changes no backend source, database schema, or API contract.
- Release candidate: PR #36, code head 05cacbae109fb6b3c6337e2248f2e78ffe37ba33.
- Exact-head GitHub Actions run 46849966642: PASS; frontend, backend compatibility/PostgreSQL and Chromium+WebKit jobs all succeeded.
- Exactly one hosted Preview dpl_43vYEYawp6kpo25Q2QYeLs4Xw6qJ: READY; root HTTP 200 and bundle smoke contains B2B analytics/export markers.
- Pending release evidence: merge SHA and production smoke.


## P0.6 final production evidence — 2026-12-02

Status: **PRODUCTION_VERIFIED**
- Replacement PR #37 head f5cd6bcccd3e088a441ee0caf57975e7efcf7cf7.
- Platform Regression Gate run 46853252047: PASS.
- Exactly one Preview dpl_eKWgsP4VU4XZqT8s2uCJZbsVDVj9: READY; root HTTP 200 and smoke preserved Finance export, inventory, QR rescan and Player View.
- Merge SHA: 6aad85ac529973db44558818400464e8d31fd9ab.
- Vercel production dpl_5TkPDcpTmsLmRKNNWPJGrZtn7yiA: READY.
- Render production dep-dc7ugp9srm7s73an27u0: LIVE.
- Post-deploy backend /api/health: HTTP 200 with status UP.
- Stable Vercel root: HTTP 200. Vercel runtime errors: 0. Render error-level logs: 0.

## P2.2B2B final production evidence — 2026-12-02

Status: **PRODUCTION_VERIFIED for the changed frontend surface**
- PR #36 merged as 0c9bf691d0a61c0a8409ed8565edc9af491a511e.
- Code candidate 05cacbae109fb6b3c6337e2248f2e78ffe37ba33; exact-head GitHub Actions 46849966642: PASS across frontend, backend compatibility/PostgreSQL and Chromium+WebKit.
- Exactly one Preview dpl_43vYEYawp6kpo25Q2QYeLs4Xw6qJ: READY; root/bundle smoke PASS.
- Vercel production dpl_HTMxqVKAtxbfrtbaoNgn3ejfQCFX: READY; stable bundle smoke PASS; runtime errors 0.
- The subsequent P0.6 full-regression release revalidated platform compatibility through V18 and restored a clean backend health probe.

## P2.3 QR scanner improvements — sandbox test record — 2026-12-02

Status: **TESTING**
- Original implementation base: 0c9bf691d0a61c0a8409ed8565edc9af491a511e; release branch is being rebuilt on P0.6 main 6aad85ac529973db44558818400464e8d31fd9ab without changing the four QR code/test blobs.
- Targeted QR scanner tests: **7/7 PASS**.
- Covered: same-origin Player View parsing; 100 ms throttle; 1.5 s duplicate debounce; permission recovery; manual link + vibration; camera enumeration/selection + torch; uploaded-image QR decode.
- Full frontend regression: **63 files / 518 tests PASS**.
- Production build: PASS.
- Lint: PASS with pre-existing warnings only; no new P2.3 Fast Refresh warning after pure helpers moved to playerQrScannerModel.ts.
- git diff --check: PASS.
- No backend, database migration, API contract, service worker or notification code changed.
- Physical iPhone camera selection/torch/photo-library acceptance remains **UNVERIFIED-DEVICE**; Chromium/WebKit CI must not be described as a real-device PASS.

## CR-14 validation matrix (2026-12-03)

Status: **LOCAL FULL REGRESSION PASS / HOSTED EXACT-HEAD CI PENDING**

Targeted regression source now covers:
- CR-14A: partial payment → exact full collection through existing finance API; response updates summary/state; API failure does not show false success.
- CR-14B: preset soft-deactivation through existing PUT contract and removal from active/default choices.
- CR-14C: active PLAYING Match TurnCalls do not appear as actionable Control Center overdue items; Host shows playing state rather than stale ACK badges; Player foreground wording follows playing state; backend first claim leaves no retry scheduled.
- CR-14E: audit panel opens then scrolls, re-click scrolls, and reduced-motion uses non-smooth behavior.

Existing finance invariants remain relevant for zero fees, closed settlement, overpayment prevention, historical shuttle snapshots and serialized concurrent updates.

Completed locally before release: targeted frontend/backend tests, full frontend regression/lint/build/audits, full backend Maven clean verify, and the existing TurnCall/SSE/polling/reconnect, finance/report, QR/PWA and audit suites.

The exact code head completed Chromium/WebKit and GitHub Actions successfully. Only the final documentation-only head must repeat required PR workflows before merge.

