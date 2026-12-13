# Sports Session Platform — Master Plan

## 2026-12-05 - Round 2 frontend-only hotfix checkpoint

Status: **ROUND2_LOCAL_CANDIDATE_PASS / PRODUCTION_HOLD**.

This checkpoint supersedes earlier current-status descriptions
while preserving historical evidence.

Production baseline:
`f01b26b3fb973d5d54cbcb03fa5bed9276a8a9c2`.

Tested feature tree:
`ce6aa2b9272fe7ffdbd86d4034cb6f9585527401`.

PM authorization: Issue #102 comment 7436932072.
Owner UAT: 7/8 checked; commercial readiness not established.

### Completed

- IOS-FOREGROUND-AUDIO-02: explicit foreground test tone,
  audio lifecycle recovery and accurate playback diagnostics.
- HOST-HISTORY-CONTRAST-01: accessible slot-label color.
- Patch transport checksums: 3/3 PASS.
- Combined file hashes: 7/7 PASS.
- C/H overlapping paths: zero.
- Frontend-only: seven source/test/CSS paths.
- Targeted Vitest: 53/53 PASS.
- Scoped lint: zero errors and warnings.
- Typecheck and Vite production build: PASS.
- Chromium and WebKit mixed-client SSE/ACK/PWA: PASS.
- Actual built Host History at 390px and 1440px: PASS
  in both browser engines.
- Four synthetic ACK writes, zero unexpected writes.
- Host fixture unchanged.
- No broad regression rerun.

### Compatibility and remaining gates

- Backend, API contracts, SSE and ACK source unchanged.
- Service Worker and both manifests unchanged by SHA256.
- Old/new entry assets verified.
- 18 old-only assets; no-retention simulation reproduced
  missing-asset risk. Actual Vercel retention not verified.
- Physical iPhone audible verification remains NOT_TESTED.
- Actual OS Web Push remains NOT_TESTED.
- No global Web Push enablement.
- Flyway V18 retained; no migration.

### Production release HOLD

Owner confirmed real website usage. Prior no-user waiver
is superseded.

Read-only observation at 2026-12-05 11:36:10 UTC:
one IN_PROGRESS session, three PLAYING matches,
zero unacknowledged unexpired Turn Call rows.

This historical snapshot is not proof of current inactivity.
No forced session closure or production data modification.

Render root directory observed as backend/, auto-deploy
on main commits. Verify actual provider trigger scope
and rollback availability before release.

Current rollback anchors:

- Vercel: dpl_6qG19GZR39ekweXzxxX9n7M8RWyK
- Render: dep-dc9ujsc0916s73d1hdvg

Both observed at baseline f01b26b.

Require a fresh safe-window check, operational readiness,
and explicit PM/Owner release GO before one normal
fast-forward push. Prefer Vercel-only rollout and verify
Render deployment remains unchanged.

Commercial release remains NO_GO.
D04, G2, CR16B and Finance R04 remain unresolved/deferred.
EOP/IAM, PR #107, V19 and production DELETE remain excluded.

Evidence: Issue #102 comments 7437106367,
7437181016 and 7437323059.
Team C: Issue #105 comments 7437071756 and 7437078926.
Team H: Issue #102 comment 7437000216.

## 2026-12-05 - Owner UAT hotfix combined checkpoint

Status: **COMBINED_TARGETED_QA_PASS / PRODUCTION_RETEST_PENDING**.

This checkpoint supersedes earlier current-status descriptions
while preserving historical evidence.

Production baseline: `cd5eba26ee48b42e1f63897f2f308c27595829b2`.
Corrected feature tree: `60c0df38e1b726b6e6dc1267ae62a631f7069f6a`.
34 feature/test paths; zero migration changes.

PM authorization: Issue #102 comment 7435855949.
Team C handover: Issue #105 comment 7436052115.
Team H R2 handover: Issue #102 comment 7435959288.

### Completed

- NOTIFICATION-UAT-01: authoritative pending ACK presentation,
  independent foreground audio activation, bounded reminder slots,
  overdue handling, resend and realtime reconciliation.
- HOST-MATCH-HISTORY-RESULT-01: actual persisted match results
  in Host MatchPlanHistory, winner/loser and optional score.
- Combined artifact transport: 11/11 PASS.
- C/H path overlap: zero.
- Original combined file verification: 34/34 PASS.
- Backend targeted QA: 19/19 PASS.
- Frontend targeted QA: 145/145 PASS.
- Test-only TypeScript correction: two unsupported matcher
  options replaced by anchored accessible-name regex.
- Corrected H test file: 12/12 PASS, not additional unique tests.
- Scoped lint, typecheck, frontend build and backend package PASS.
- No full accepted regression rerun.

### Release and remaining gates

Owner UAT previously reported 5/7 feature groups checked.
Notification and PWA real-device retest remains pending.
Local synthetic browser interaction and physical Android/iPhone
behavior have not been certified by the automated tests.
Actual OS Web Push delivery is NOT_TESTED.

Keep outbound Web Push disabled unless recipient-safe
test scope is independently verified.
V18 retained; no new migration, no 4/4 CALLING gate.

One combined normal fast-forward main push and one existing
Render/Vercel rollout only after production safety checks.
Verify exact release SHA, required CI, Health, API and Flyway.

DEVELOPMENT / OWNER_UAT only; commercial release remains NO_GO.
D04, G2, CR16B and Finance R04 remain unresolved/deferred.
EOP/IAM, PR #107, V19 and production DELETE remain excluded.

Evidence: Issue #102 comments 7436402545, 7436434935,
7436514160 and 7436541622.


## 2026-12-05 - Final isolated HTTPS UAT checkpoint

Status: **FINAL_FEATURE_BUILD_PASS / ISOLATED_HTTPS_UAT_PENDING**.

Feature commit: `c35955484b3f1553ba3bbdf1b1d79e159f212daf`.
Feature tree: `2b2aecf248947d74bf8bc4097e6977d6fe1a8807`.
Local branch: `integration/sports-online-uat`.
Remote/main baseline: `d52adf6eafb76027a32e5c1238024e48305f452f`.
Flyway V18; 39 cumulative feature paths; zero migration changes.
[PM authorization](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434470132); [Final feature build](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434524167).

This checkpoint supersedes earlier current-status descriptions
below without removing historical production records.
DONE means scoped preparation or implementation completed;
PASS means an evidenced result for its exact scope;
PENDING means evidence or approval outstanding;
BLOCKED means an unmet mandatory prerequisite;
DEFERRED means explicitly excluded work.

| Team | Completed scope | Remaining |
|---|---|---|
| A | CR16B Phase1-4: 40/40 executions accepted; release preparation | Actual Phase0, scheduler, fence/drain, Phase5-7 BLOCKED |
| B | Disposable Retention V2 accepted; EOP handoff design | Production DELETE NO_GO; EOP DEFERRED |
| C | UI hotfix, Court Visibility and Host Match Result integrated | Notification runtime root causes UNRESOLVED |
| D | Disposable DR and V18 recovery evidence accepted | D04 actual recovery BLOCKED |
| E | Finance V2.3 and unified ledger scoped QA PASS | R04 server concurrency/CAS/late commit BLOCKED |
| F | Batch composition and corrected F02 QA PASS | Branch cleanup DEFERRED |
| G | Final feature assembly, exact tree, typecheck/build and static smoke PASS | Docs checkpoint, isolated deployment and Owner UAT |
| H | Session-scoped Player History integrated; targeted QA and feature UAT PASS | Integrated notification interaction UNRESOLVED |

Feature scope: responsive Host courts, Vietnamese player ordering,
replacement UI, court visibility, Player History, unified Finance
ledger, F02 batch reads and Host match results with optional scores.
No new durable notification worker or 4/4 ACK gate.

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

References: [Team A draft V1](https://github.com/vonghiazzz/sports-session-platform/issues/103#issuecomment-7432495488),
[draft V2](https://github.com/vonghiazzz/sports-session-platform/issues/103#issuecomment-7432714070),
[release gap closure](https://github.com/vonghiazzz/sports-session-platform/issues/103#issuecomment-7433865189).


## HOTFIX — PLAYING court responsive and player A–Z — 2026-12-04

Status: **OFFLINE_CANDIDATE / REGRESSION_PENDING / NO_PUSH**. PM authorizations #105 comments 7403880422 and 7404119531. Independent frontend-only hotfix from main d52adf6. See [hotfix implementation and evidence](HOTFIX_PLAYING_COURT_PLAYER_SORT.md). Keep PR #107 unchanged; no backend, database, notification semantics or production changes.

## CR-15E — Shared planned-session host collaboration — 2026-12-03

Status: **PRODUCTION_VERIFIED / REAL_UAT_PENDING**. PR #97 merged as `d52adf6eafb76027a32e5c1238024e48305f452f`. Exact tested PR head `589f607800b52af2d2093d2fae6b6381233d6ff7`; Player PWA Compatibility run [47079291054](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47079291054) passed all three exact-head jobs: frontend-unit, backend-push and player-pwa-browser-simulation. Vercel production deployment `dpl_mWLXL24n791pDHb7BRWQHDr4PG6G` READY on merge SHA; Render deployment `dep-dc8jm74s728c7388mal0` LIVE on the same SHA, build and deploy succeeded. Functional Host UAT and physical-device UAT remain pending.

Security boundary: shared management URL is for trusted operators only. Host IAM/tenant authorization is not implemented/verified; the URL is not a credential and must not be shared publicly. No authenticated per-Host permission, tenant ownership or audit attribution is claimed. Team B owns IAM/tenant authorization.

## CR-16A-02 — Vercel Ignored Build Step follow-up

Status: **IMPLEMENTED / EXACT_HEAD_VALIDATED / PR_OPEN / PROVIDER_SETTINGS_UNCHANGED**. Added an offline, fail-open classifier comparing `VERCEL_GIT_PREVIOUS_SHA` (last successful deployment for the project/branch) to `VERCEL_GIT_COMMIT_SHA`. Docs-only/backend-only can skip later Vite build work only after both exact commits are available and the full frontend build-input diff is empty; frontend/mixed/multi-commit frontend changes and `frontend/vite.config.ts` / `frontend/package-lock.json` changes continue the build; missing baseline, fetch failure, `git diff` failure or unavailable history fail open and continue. Offline suite: 11/11 PASS. Final implementation PR head: `e8718b2322783c071fe6a2a9d74b7a3f7d65b852`. Exact-head GitHub Actions [47131857573](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47131857573) completed SUCCESS for `pull_request` with `head_sha` equal to that PR head. The job log separately shows GitHub checked out the synthetic merge ref `refs/remotes/pull/99/merge` at `ba74731731e293d27d724cba666be7adeb4d9aab` (`Merge e8718b2322783c071fe6a2a9d74b7a3f7d65b852 into d52adf6eafb76027a32e5c1238024e48305f452f`). The PR head is the feature-branch commit; `ba747...` is GitHub's temporary PR integration checkout, not the feature branch head and not evidence that PR #99 was merged. PR #99 remained OPEN / UNMERGED. Both `node --check` commands, all 11 offline tests, and `git diff --check origin/main...HEAD` passed. The earlier run `47131661106` on `d7796b...` is superseded by this final implementation-head run. **Important Vercel limitation:** an Ignored Build Step cancellation still counts as a full deployment against deployment quota and concurrent build slots; it can avoid later full Vite build work, but it does not save deployment quota or solve the Hobby 100 deployments/24h limit. It may occupy a slot for the duration of the check. No Vercel/Render settings changed and no production deployment was created. See `docs/10_CR16A_IGNORED_BUILD_CLASSIFIER.md`.


## CR-14J follow-up — TBK bulk roster alias — 2026-12-03

Status: **PRODUCTION_VERIFIED / REAL_UAT_PENDING**. PR #96 merged as `78122e4e9f9721b6e198d74cf879676c1bb519cd`. Corrected exact-head CI run `47073905819` on `b96d8439c3c0a297292fe1c3f0095df5e449b010` PASS: frontend, backend full regression and Chromium/WebKit Player PWA simulation. Vercel production `dpl_3WXeB4yiXQNw4gD7jugv5iZdqY5u` READY on the merge SHA and public alias verified; recent runtime error/fatal scan clean. Bulk roster import recognizes `TBK` as existing `UPPER_INTERMEDIATE` / `TB-Khá`; Vietnamese roster duplicate validation preserves accents so `Hưng` and `Hùng` remain distinct, while accent-insensitive candidate lookup remains advisory and automatic binding requires an accent-preserving exact name. No backend/schema/rating change. Earlier run `47073555649` remains FAIL evidence for the stale `Test Á` vs `test a` test expectation and is not a release gate.


## CR-15F/G — PR #94 reconciliation — 2026-12-03

Production baseline PR #93: **RELEASED / HTTP_SMOKE_PASS / REAL_UAT_PENDING**. Application main `bf9f39143d15cd19749115558421c4d2c9b6bde8`; exact PR head `8b8a3fd2eb95da4c70bcac74bc9f596650a11377`; Compatibility [47065431418](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47065431418) PASS (588/588 frontend, 771/771 backend, audit 0, Chromium/WebKit layout/reload/no-write at 320/390/768/1024/1440px), DR [47065431355](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47065431355) PASS. Preview `dpl_HKatEwPBM7NtBMYnuYzjGE6E14sE` READY/HTTP 200; production `dpl_GNNPx3eNL52R2GU9ASa86pqsS75Q` READY; public root, player.html, manifest and entry JS/CSS returned HTTP 200. Manual screenshot review, functional production UAT and physical iPhone remain pending.

PR #94 reconciliation: **MERGED / PRODUCTION_READY / HTTP_SMOKE_PASS / REAL_UAT_PENDING**. Two independently developed CR-15F/G branches overlap. Preserve PR #93's 10-item pagination, always-visible search, responsive compact controls, storage event refresh, stale delete revision guard, global browser publish lock, checkpoint validation, failed-save no-op protection and exit warning. Adopt PR #94's broader date and staged-player-name search using existing Vietnamese normalization (including đ), and preserve existing-player/Ratings and same-draft Web Locks regression cases. Existing server player names are not indexed in local drafts. No second parallel button style system; no false asynchronous saving state for synchronous localStorage. No backend/schema/provider/EOP changes. CR-16 roadmap retained; CR-06 remains PAUSED_BY_OWNER. Release gate satisfied by exact reconciled head CI and one production release; see final evidence below.

Final release evidence (2026-12-03): PR #94 merged; tested exact head `36206c04d2b46736244bd89b8dbd8f91c93130c3`, application release `e1f34a26ebba6701a147ab29f94a77ee8c0076fa`. Compatibility [47069412672](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47069412672) and DR [47069412554](https://github.com/vonghiazzz/sports-session-platform/actions/runs/47069412554) PASS. Frontend 591/591 (75 files), backend 771/771 (zero failures/errors/skips), lint/build PASS, npm audit 0, Chromium/WebKit responsive draft layout/reload/no-write at 320/390/768/1024/1440px PASS. Vercel production `dpl_HZt9DGNcM4BPzK5nPgdVnDfJFYjN` READY, public alias `sports-session-platform-web.vercel.app` verified. Read-only production HTTP smoke 8/8: `/`, `/sessions/new`, generated `/sessions/drafts/:id`, `/player-app`, `/player.html`, `/manifest.webmanifest`, `/assets/main-B_aV2JEB.js`, `/assets/main-CRvengJf.css`. New search placeholder present in live JavaScript. One production release for PR #94; no manual duplicate or new Preview for this small reconciliation (exact-head isolated browser CI used). No production writes. Manual screenshot review, functional UAT, physical iPhone and runtime-log review remain pending. CR-16A is next planned item; CR-06 paused and EOP/IAM deferred.

## CR-15F/G — Draft UI and recovery hardening — 2026-12-03

Status: **SUPERSEDED_BY_PR94_RELEASE / REAL_UAT_PENDING**. CR-15F: consistent primary/secondary/danger/header actions, labels that distinguish local staging from database writes, one save-and-exit control, truthful status and last successful save time, visible summaries on collapsed setup sections, 10-draft pagination and normalized-title search, responsive cards and local resource deletion including dependent draft courts. CR-15G: prevent publishing on storage error, warn before leaving with unapplied text (browser beforeunload best effort), stop bulk selection on persistence failure, no-op revision check, stale deletion revision guard, validate stored resource requests, global browser Web Lock for publication when supported, release empty journal only after definitive rejection with no confirmed writes; preserve partial confirmed IDs and ambiguous lock. Tests cover storage quota, invalid draft, stale revision and deletion, bulk selection failure, collapsed summary, exit guard, search and pagination, no-write and reload across desktop/mobile Chromium/WebKit. Existing selected-only, duplicate validation, known-session retry, ambiguous result and planned/start regressions retained.

Limitations: local browser only; raw inline/bulk text not persisted until applied, browser navigation warning not guaranteed on mobile; Web Locks absent clients retain revision/checkpoint safeguards but cannot guarantee cross-tab atomicity; cross-device concurrency and server transaction/idempotency not solved. Unknown mutation still requires manual reconciliation. CR-15E deferred; no database/API/EOP/hosting changes. No production load. Exact-head CI and real UAT required.

CR-15A/B/C/D production verified via PR #92: main `5ffbed26ead5c78c54d89c6b527c7890a94cd278`, exact tested head `e2066c2e5a2639a928e9f9e311b8ee4953f1ef98`, Compatibility 47060860783 PASS (771 backend + 577 frontend), DR 47060860781 PASS, Vercel `dpl_CbqfBaE5EU44ojAWv2mNa6pR52vk` READY, HTTP 3/3. Physical/device UAT pending.

## CR-16 — Release management, maintenance notices and active-session protection

Status: **PLANNED / CR16A_NEXT / REAL_UAT_PENDING**. Owner requested retain this plan; implement in small PRs after CR-15F/G. No CI/CD/provider changes in CR-15F/G.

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


## CR-15A/B/C/D — Local session draft workspace — 2026-12-03

Status: **PRODUCTION_VERIFIED / REAL_UAT_PENDING** (PR #92; see latest evidence). Stable draft URLs; per-draft localStorage with revision, automatic persistence on input and selection, multiple drafts listed at Home, explicit discard only before publishing. New venue/court/player (single and bulk) staged locally using temporary IDs; no database write until confirmation. Selected resources only resolved to real IDs at publish, fresh validation and normalized-name collision check, preserve existing profiles/Rating. Create planned session or create-and-start; journal before non-idempotent resource/session creation, resume known IDs and reconcile allocations; unknown outcome locks blind retry across reload. Web Locks where supported; same-device storage only; no backend/schema changes, no cross-device sync or atomic server transaction. Local form inputs not yet applied and bulk text not committed to draft are not persisted. At the time of this CR-15A-D release CR-15E was deferred; it was subsequently implemented with a trusted-operator-only shared management URL and no Host IAM/tenant authorization (see the consolidated CR-15E entry at the top of this Master Plan). Exact-head CI required; CR-06 paused. Previous CR-14J/K/L release da6d78f verified, 771 backend/570 frontend PASS, Vercel READY dpl_5VxhuJVFguQv3Sco4jSPp4ueVakr, real UAT pending.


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


## CR-06D 1k CPU-headroom diagnostic — 2026-12-03

Status: **1K_HARD_GATE_PASS / CPU_HEADROOM_WARNING / 2K_BLOCKED**

Run `47044112345` kept the post-O1 runtime and Hikari20 experiment fixed, changing only backend CPU 1.5→2.0.

Evidence:
- 1,000 synthetic Players across 20 Sessions; 1,020/1,020 actual SSE connections;
- request errors 0%;
- p50 627.2 ms, p95 1428.5 ms, p99 1465.0 ms;
- Hikari pending peak 0; SSE event p95 46 ms;
- backend process CPU peak ~90%; backend container CPU peak 201.5% under a 2.0 CPU cap;
- backend memory max 496.5 MiB;
- DB CPU avg/max 8.47%/41.36%, max connections 21, temp files 0, deadlocks 0;
- loadgen CPU avg/max 12.97%/58.01%;
- GC 29 pauses, 0.386 s total, max 125 ms.

Sequence:
- post-O1 Hikari10/CPU1.5: p95 2268 ms, pending55 — FAIL;
- post-O1 Hikari20/CPU1.5: p95 1628 ms, pending0 — FAIL p95;
- post-O1 Hikari20/CPU2.0: p95 1428 ms, pending0 — PASS hard gate.

Decision:
- 1k hard latency/error/pool criteria can pass in the isolated Hikari20+CPU2 configuration;
- backend CPU still reaches its container ceiling, so there is insufficient headroom for automatic 2k escalation;
- do not change production Hikari/CPU based on local evidence;
- do not run 2k/5k/10k;
- next CR-06D work requires CPU profiling/root-cause evidence instead of further brute-force resource tuning.


## CR-06D post-O1 Hikari20 diagnostic — 2026-12-03

Status: **1K_SSE_FAIL / POOL_CONTENTION_REMOVED / CPU_HEADROOM_NEXT**

Diagnostic PR #87 / run `47042947724` used the current runtime backend `32af4d0729c53e6c445e59f175931419bb6d8124` and changed only isolated Hikari max pool 10→20.

Evidence:
- 1,000 synthetic Players across 20 Sessions;
- 1,020/1,020 SSE streams connected; 0% request errors;
- p50 1168.1 ms, p95 1628.3 ms, p99 1660.4 ms;
- Hikari pending peak 0, down from 55 in the post-O1 Hikari10 run;
- p95 still fails the <=1500 ms gate;
- backend process CPU peak ~91.5%; container CPU peak ~152.3% under the 1.5 CPU limit;
- DB CPU avg/max 8.71%/26.92%, max connections 21, temp files 0, deadlocks 0;
- load generator CPU avg/max 8.64%/29.46%; no load-generator saturation;
- JVM used peak ~355.5 MB; GC 30 pauses, 0.454 s total, max 154 ms.

Comparison with post-O1 Hikari10:
- p50 1429→1168 ms;
- p95 2268→1628 ms;
- p99 2355→1660 ms;
- Hikari pending 55→0.

Decision:
- pool contention was material, but Hikari20 does **not** clear the 1k p95 gate;
- do not apply Hikari20 to production from this evidence;
- do not run 2k;
- next allowed isolated diagnostic is same 1k/Hikari20 with backend CPU 1.5→2.0 as the sole additional variable, to test CPU headroom;
- no horizontal scaling or architecture change is justified yet.


## CR-06 capacity harness current-release alignment — 2026-12-03

Status: **PREPARED / NO_NEW_LOAD_RUN**

Evidence-backed harness correction:
- runtime application release is `32af4d0729c53e6c445e59f175931419bb6d8124`, but local capacity defaults still pinned the pre-CR-06D backend release;
- historical 100/500 workflows remain intentionally pinned to their historical baseline and are not rewritten;
- the isolated Compose file lacked the Hikari env wiring used by prior diagnostic branches, so `LOAD_HIKARI_MAX_POOL_SIZE` did not affect the current local backend container.

Implementation:
- default local capacity parity guard now pins runtime release `32af4d07` and backend tree `747c4d5c`;
- test-only Compose maps `LOAD_HIKARI_MAX_POOL_SIZE` to Spring Hikari max pool;
- environment verification fails closed if the running backend Hikari pool does not match the requested isolated value;
- default stays Hikari10; production configuration is unchanged.

Next diagnostic:
- do **not** run 2k;
- rerun the same 1k SSE workload only, with O(1) admission fix retained and Hikari10→20 as the sole intended variable;
- compare against post-O(1) Hikari10 evidence before any optimization/config decision.


## CR-06D — O(1) Player SSE admission optimization — 2026-12-03

Status: **PRODUCTION_VERIFIED_OPTIMIZATION / 1K_CAPACITY_STILL_FAIL / 2K_BLOCKED**

Before evidence at 1,000 Players:
- baseline run `47030668456`: 1,020/1,020 SSE, 0% errors, p50 **1,498 ms**, p95 **2,489 ms**, p99 **3,257 ms**, Hikari pending **81**;
- Hikari20 reduced p95 to **1,602 ms** and pending to **22**, but still failed;
- Hikari20 + CPU2 removed pending wait but p95 remained **2,293 ms**;
- staggered 50/100 ms reduced pending to **2**, but p95 remained **2,147 ms**;
- steady-state event latency stayed low and DB/load-generator/memory were not saturated.

Root cause:
- `PlayerSessionRealtimeBroker.subscribe()` admitted each connection inside a synchronized section;
- every new Player SSE scanned all existing subscriptions to count connections for the same participant;
- connection admission therefore had O(N²) participant-comparison work during a cold connection storm.

Implementation:
- maintain per-participant connection counts in O(1);
- preserve global 1,000 Player-SSE and 3-per-participant limits;
- decrement only when a subscription is actually removed so repeated completion/error callbacks are idempotent;
- regression test verifies a completed SSE releases its participant slot.

After evidence — same 1.5 CPU / Hikari10 / DB/memory/loadgen limits:
- run `47036654082`: targeted broker regression PASS and 1,020/1,020 SSE with 0% request errors;
- p50 **1,429 ms** (**4.6% better**);
- p95 **2,268 ms** (**8.9% better**) — still FAIL vs 1,500 ms gate;
- p99 **2,355 ms** (**27.7% better**) — now PASS vs 2,500 ms gate;
- Hikari pending peak **55** (**32.1% lower**) — still FAIL vs <=5 gate;
- event p95 **26 ms**; backend CPU avg **66.86%**, peak **152.78%** of 1.5 CPU; DB max connections **11**, temp files **0**, deadlocks **0**;
- memory/loadgen/DB did not saturate.

Decision:
- O(N²) admission removal is retained because it has a concrete root cause, regression coverage and measurable improvement;
- it does **not** establish 1,000-player readiness;
- **do not run 2,000**;
- next capacity work must investigate remaining connection-time DB/pool/thread contention with new evidence rather than increase resources blindly;
- local/sandbox evidence is not a production-capacity claim.

Production release evidence:
- PR #80 final head `a57eec1f5236c105d71e34b45b287315614ed8de`: Compatibility #215 / `47037252088` PASS; DR #88 / `47037252104` PASS; targeted realtime broker regression PASS;
- merged application release `32af4d0729c53e6c445e59f175931419bb6d8124`;
- Vercel `dpl_GCd6Tczaeg95Doaqii15N36WAGf1` CANCELED by affected-project skipping; no frontend deployment;
- automatic Render `dep-dc8f83hsrm7s73cid0og` LIVE on the exact merge SHA; no manual deploy;
- production startup validated 20 Flyway migrations, schema V18, no migration necessary; Spring Boot started successfully;
- post-LIVE error-log scan contains 0 errors;
- a later interval raised `HTTP_P95_LATENCY` (28 requests, p95 6710.9 ms) with 0 5xx and 0 DB pending; track this separately from TurnCall state and isolated capacity until reproduced;
- new-instance observability reports `turn_call_overdue=0`, `db_pending=0`, `push_failures=0`, `sse_rejected=0`; this does not retroactively classify the earlier `TURN_CALL_OVERDUE=2` rows.



## CR-13A business model and pricing decision framework — 2026-12-03

Status: **DESIGN_COMPLETE / BILLING_NOT_AUTHORIZED**

Audit:
- no dedicated CR-13 pricing spec existed;
- CR-11A already models 99k/199k/299k as scenario inputs but explicitly blocks complete break-even output while Supabase/domain/monitoring/backup costs are unknown;
- CR-12A prepares pilot operations but launches none;
- there is no billing ledger, payment gateway or subscription enforcement to preserve.

Implementation:
- add `docs/07_BUSINESS_MODEL_AND_PRICING.md`;
- compare controlled free evaluation, pay-per-Session, prepaid credits, monthly tiers and a future hybrid;
- keep 99k/199k/299k as validation hypotheses, not approved products;
- do not hard-code 20/50/etc. Session quotas until real usage distribution exists;
- reuse CR-11A economics instead of creating a second cost engine;
- define commercial/security/pilot GO/NO-GO gates.

Decision:
- validate monthly tiers first after pilot evidence because they are simpler to communicate and already fit the CR-11 scenario model;
- retain pay-per-Session as an alternative for low-frequency Hosts;
- defer credit-ledger/hybrid complexity;
- no final price, quota, billing, gateway or paid launch is authorized.

Acceptance:
- exact-head shared CI + DR PASS;
- docs-only branch/merge produces no runtime deployment;
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.



## CR-12A controlled pilot readiness package — 2026-12-03

Status: **PREPARATION_COMPLETE / REAL_MULTI_HOST_PILOT_BLOCKED**

Audit result:
- no dedicated pilot-readiness runbook existed; CR-12 appeared only as a roadmap row;
- CR-06 cannot be advanced safely without suitable isolated load infrastructure;
- CR-07 cannot close without physical iPhone evidence;
- CR-11A is merged but provider/account costs remain explicit unknowns;
- CR-12 preparation is independent of EOP as long as it does not launch a real multi-Host pilot.

Implementation:
- add `docs/06_PILOT_READINESS.md` with Host/Player onboarding, entry gates, support severity, incident evidence/triage, data/privacy/retention boundary, metric dictionary, Host feedback template and GO/NO-GO rules;
- define no invented SLA or retention period;
- distinguish authoritative telemetry from qualitative metrics that remain `NOT_MEASURED`;
- keep physical iPhone `UNVERIFIED_DEVICE`, 10k load unproven, provider unknown costs unknown;
- prohibit billing, paid infrastructure, destructive production fixtures, replacement IAM and multi-Host launch in this slice.

Acceptance:
- preparation package is actionable without runtime/schema/provider changes;
- real multi-Host pilot remains blocked until EOP/IAM tenant isolation and security verification;
- paid pilot remains blocked pending CR-13/business/security gates;
- exact-head shared CI + DR must PASS before merge;
- docs-only branch/merge must not create a Render runtime deploy; Vercel affected-project build should skip/cancel.

Next after CR-12A:
- do not launch a pilot automatically;
- next independent design candidate is CR-13 pricing/business-model analysis using CR-11A with unknown costs preserved;
- CR-07 stays device-blocked and CR-06 stays isolated-infrastructure-only.



## CR-14 operational UX batch — 2026-12-03

Status: **PRODUCTION_VERIFIED** — PR #72 merged as `136eaa60ccdf2acfeba2009f57f6c4b3b269a03c`; Vercel and Render production verified; Flyway V18.

| Slice | Status | Acceptance evidence |
|---|---|---|
| CR-14A | PRODUCTION_VERIFIED | “Thu đủ” persists the full finance request before showing the saved state; zero/already-paid rows stay disabled |
| CR-14B | PRODUCTION_VERIFIED | deleting a shuttle preset is a soft deactivation through the existing update API; historical Session Finance snapshots remain immutable |
| CR-14C | PRODUCTION_VERIFIED | PLAYING Match state supersedes stale TurnCall acknowledgement badges in Host/Player UI; Control Center ignores stale playing-match alerts; first call remains deliverable but no reminder retry is scheduled |
| CR-14D | PRODUCTION_VERIFIED | visible Host/Player operational terms are Vietnamese; protocol/domain identifiers remain unchanged |
| CR-14E | PRODUCTION_VERIFIED | opening an already-visible or newly-opened audit panel scrolls to it; reduced-motion preference uses instant scrolling |

Targeted evidence: frontend **136/136 PASS across 14 files**; PostgreSQL 18.4 `StartMatchApiIntegrationTest` **23/23 PASS** after correcting the CR-14C `timestamptz` SQL cast.

Full local gate: frontend dependency audits report **0 vulnerabilities**, lint PASS with two pre-existing warnings, **550/550 tests across 69 files**, and production build PASS; backend `mvn clean verify` reports **770/770 PASS**, fresh PostgreSQL 18.4 Flyway V1–V18 migration/validation, Hibernate startup and packaged JAR PASS. Total automated local regression: **1,320 tests**. No migration, production data, EOP or IAM change.

Code-head gate `8309ec16b02c0b8546f211b8e6d32b3b52c0d075`: Player PWA Compatibility `47018476602` PASS, including frontend audits/lint/550 tests/build, backend full regression and Chromium/WebKit; CR DR Restore Drill `47018476457` PASS. Exactly one Preview `dpl_2RCTpbHfjsfUAa2cqFi5KDfB9vaP` is READY and passed non-destructive Host/Player/manifest/lazy-asset smoke.

Production evidence:
- PR #72 merged as `136eaa60ccdf2acfeba2009f57f6c4b3b269a03c`.
- Final synchronized head `9c0d067d295d2abb59ae9a805871e352ac9c0aab`: Player PWA Compatibility #191 / `47019976692` PASS; CR DR Restore Drill #68 / `47019976778` PASS; backend **770/770** PASS; frontend full gate, audits, build and Chromium/WebKit PASS.
- CR-14 code head `8309ec16b02c0b8546f211b8e6d32b3b52c0d075`: one Preview `dpl_2RCTpbHfjsfUAa2cqFi5KDfB9vaP` READY with read-only Host/Player/PWA smoke PASS.
- Vercel Production `dpl_BpnKovPZrYCnCjMXQcNXc1xajTvG`: READY on exact merge SHA; canonical Host root, Player app, Player manifest and Host deep link return HTTP 200; Player manifest remains `id=/player-app`, `start_url=/player-app`, standalone; recent Vercel runtime-error scan returned 0.
- Render Production `dep-dc8d8um7bikc73aomev0`: LIVE on exact merge SHA; build SUCCESS; Spring Boot started; 20 Flyway migrations validated; current schema V18; no migration necessary; checked deployment window contains 0 error logs.
- Render observability emitted one `TURN_CALL_OVERDUE=2` warning with 0 interval 5xx, push failures, SSE rejection and frontend runtime errors. This is retained as operational data rather than mutated away in production.
- Production mutation smoke for Finance, preset deletion and Match lifecycle was intentionally not run against real data; those acceptance paths are covered by isolated PostgreSQL/component/full regression.
- Direct external `/api/health` response could not be independently captured from this execution environment; Render LIVE plus successful Spring startup/no error logs is the production backend availability evidence recorded here.
- Known limitations: physical iPhone UAT remains `UNVERIFIED_DEVICE`; CR-14 does not redesign TurnCall creation before Match start; CSV machine headers remain stable for compatibility.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

Source baseline: application release main `136eaa60ccdf2acfeba2009f57f6c4b3b269a03c` after CR-14 production verification. Historical records below are dated snapshots; current task status belongs in this Master Plan.


Last updated: 2026-12-03
Source of truth for optimization execution after Player PWA, TurnCall, finance, match planning, and QR rescan reached production.

## Current checkpoint — 2026-12-03 (CR-14 production verified; Sports Independent Readiness continues)

- Current application release baseline: `32af4d0729c53e6c445e59f175931419bb6d8124` (PR #80); CR-06D O(1) SSE admission optimization is production verified, while the 1,000-player isolated capacity gate remains FAIL and 2,000 stays blocked.
- P0.6 remains **PRODUCTION_VERIFIED** from PR #37 / merge `6aad85ac529973db44558818400464e8d31fd9ab`.
- P2.3 remains **PRODUCTION_VERIFIED** from PR #38 / merge `75f8b1f25bdf3fe98853d81422660322e3ba68b5`; physical iPhone camera/torch/photo-library acceptance remains **UNVERIFIED-DEVICE**.
- P2.4 PR #39 merged as `4f257a835d64eeb55e0f565ddde39dbf3c9f85c4`.
- P2.4 code head `189c822791fa823dece2c8d4aebd10877ebecf53` passed Actions `46857530354`: frontend lint/full tests/build PASS, Chromium+WebKit PASS, backend full `mvn clean verify` PASS.
- Final documentation head `20cc7489de6b28185fe502f553f11543da16cc15` passed Actions `46858401930`; `backend-push`, `frontend-unit` and `player-pwa-browser-simulation` all SUCCESS.
- Same-code Preview race produced READY `dpl_AKV2HNZa4jvtV1dHRwkFwA5eNURd` and `dpl_5TLsKexRAZTUhbuK8jpxgfFjrfs6`; no replacement Preview was created.
- Vercel production `dpl_HsNCqFZVyasSt9X3Kp6777V9Cr3q` is READY for the exact merge SHA; the checked production runtime-error window contained no errors.
- P2.4 is frontend/docs-only. Render correctly remained on LIVE `dep-dc7ugp9srm7s73an27u0`; Flyway remains **V18**.
- The P0–P2 release roadmap is complete. Do **not** invent a P2.5 item.
- Next gate: **Sports Independent Readiness**. EOP/IAM integration is explicitly deferred to a separate workstream and does not block independent Sports hardening.
- IAM architecture remains **DESIGN / UNVERIFIED** and is marked `DEFERRED_EOP_INTEGRATION`. Do not build replacement Authentication/User/Role/Permission in Sports.
- Current independent execution: **CR-06D CPU profiling/root-cause preparation**. 1k passes hard gates only with isolated Hikari20+CPU2 but CPU hits the container ceiling; 2k remains blocked. Do not tune production resources or continue brute-force scaling without profiling evidence.
- Vercel affected-project deployment skipping was enabled after P2.4 to reduce non-frontend deployment noise; verify it on the next natural docs/backend-only change rather than creating a synthetic deployment.

## Current status matrix

| ID | Work | Implementation / test | Main | Release evidence / next action |
|---|---|---|---|---|
| P0.1 | Adaptive polling | DONE | merged | PR #17 |
| P0.2 | Snapshot v2 | DONE | merged | PRs #18–20; controlled fallback |
| P0.3 | Player/Host SSE | DONE | merged | PRs #21–23; isolated network test |
| P0.4 / P0.4.1 | Observability / overdue metric | DONE | merged | PRs #23–24 |
| P0.5 | Isolated load harness | DONE | merged | PR #25; 5,000-player scenario deferred |
| P0.6 | Full regression + dependency security | PRODUCTION_VERIFIED | PR #37 merged | CI 46853252047 PASS; Preview + Vercel/Render production smoke PASS |
| P1.1 | Control Center | DONE | merged | PR #26 production release recorded |
| P1.2 | Fair-play analytics | DONE | merged | PR #27; see release evidence |
| P1.3 | Reconnect/offline | DONE | merged | PR #28 production release recorded |
| P1.4 | Audit log | DONE | merged | PR #29 production READY/LIVE, V15; physical UAT separate |
| P2.1 | Explainable matchmaking | PRODUCTION_VERIFIED — non-destructive frontend/backend smoke | merged #30 | exact merge SHA live on Vercel + Render; destructive production fixture intentionally not created |
| P2.2 | Finance settlement and inventory | PRODUCTION_VERIFIED — B2A + B2B | PR #34 + PR #36 merged | finance frontend/backend compatibility revalidated by P0.6 through V18 |
| P2.3 | QR scanner improvements | PRODUCTION_VERIFIED | merged #38 | CI 46855183040 PASS; Preview dpl_CCFx8ySXsnMSGUuTu5QTpZ4AJ6jt PASS; Vercel dpl_29QissAsT2Ggju2L15RZUfPFVpUn READY; Render unchanged/LIVE |
| P2.4 | Session report/export | PRODUCTION_VERIFIED | merged #39 | code CI 46857530354 PASS; final-head CI 46858401930 PASS; Vercel dpl_HsNCqFZVyasSt9X3Kp6777V9Cr3q READY on merge 4f257a8; Render unchanged/LIVE; Flyway V18 |
| IAM | EOP integration and tenant boundaries | DEFERRED_EOP_INTEGRATION | separate workstream | keep the approved architecture; resume only when the user declares EOP ready for integration |

## Sports Independent Readiness roadmap — 2026-12-02

EOP/IAM work is outside this execution stream. Any item whose acceptance requires EOP is marked `DEFERRED_EOP_INTEGRATION`; all other Sports work continues.

### CR-01 Commercial Readiness Audit

Status: **DONE — source/config/deployment audit completed on main `b2775cb`**

| ID | Status | Priority | Current evidence / gap | Dependency | Acceptance / execution plan |
|---|---|---:|---|---|---|
| CR-01 | DONE | P0 | P0–P2 verified; GitHub/Vercel/Render/Flyway/source audited | none | Keep this matrix current after every CR batch |
| CR-02 Backup / Restore / DR | FOUNDATION_VERIFIED / BLOCKED_PROVIDER_ACCESS | P0 | Isolated logical backup/restore drill PASS through V18; Sports Supabase managed-backup/live-backup evidence remains unavailable | Sports DB provider access for live-backup evidence, not IAM | Keep DR tooling/runbook; capture one real Sports backup + isolated restore when provider access is available; meanwhile continue independent Sports work |
| CR-03 Security hardening | PRODUCTION_VERIFIED — CR-03A/CR-03B/CR-03C/CR-03D/CR-03E verified | P0 | Independent security hardening is live: capability validation/redaction, headers/no-store, bounded rate limits, SpringDoc default-off | Host auth/RBAC/tenant isolation deferred to EOP; multi-instance limiter needs shared store before horizontal scale | Re-audit residual independent security gaps; if none P0, advance to CR-04 Monitoring & Alerting |
| CR-04 Monitoring / alerting | INDEPENDENT_BASELINE_COMPLETE | P1 | P0.4 + CR-04A cover backend/app/frontend signals, thresholds and incident triage; Render provides CPU/memory/limit time series; Prometheus/JVM/Hikari are opt-in | none | no CR-04B: external alert transport is provider/operations configuration, not a missing Sports subsystem; revisit only with a concrete alert destination/SLA |
| CR-05 Performance | CR-05A + CR-05B1 + CR-05B2 PRODUCTION_VERIFIED | P1 | route split solved >500 kB; Player Detail render state cleaned; shared Player/Venue/Court cache policy aligned; terminal Check-In polling stops | none | no further CR-05 slice without a fresh measurable render/request/query finding |
| CR-06 Load / scalability | 1K_HARD_GATE_PASS_WITH_CPU_WARNING / 2K_BLOCKED | P2 | isolated Hikari20+CPU2: 1,020/1,020 SSE, 0% errors, p95 1428 ms, p99 1465 ms, pending0; backend CPU hits 2-CPU ceiling | CPU profiling/root-cause evidence | Do not run 2k. Profile same 1k connection storm before further code/resource tuning; remaining reconnect/poll/write/match/notification/spike/recovery modes stay open |
| CR-07 Mobile / QR / PWA / notification | PHYSICAL_UAT_CHECKLIST_READY / UNVERIFIED_DEVICE | P1 | Automation + prior Android evidence retained; concise iPhone/Android checklist prepared | physical devices | Run `docs/08_VALIDATION_AND_CAPACITY_READINESS.md` checklist; do not infer device PASS from Chromium/WebKit |
| CR-08 Finance / data integrity | CR-08A + CR-08B MERGED / VERIFIED | P1 | V16–V18 integrity plus explicit regression for settlement preservation, DB overpayment, HALF_UP rounding, Session-row lock serialization and immutable shuttle snapshots | none | no further finance slice without a concrete evidence-backed gap |
| CR-09 Host / Player UX | CR-09A PRODUCTION_VERIFIED | P2 | Session Setup direct retry/pending feedback is live; Live Session and Player routes already expose retry/error states | none | run a fresh evidence-driven Host/Player journey audit before opening another UX slice; no Host account management |
| CR-10 Feedback / product analytics | CR-10A PRODUCTION_VERIFIED / QUALITATIVE_FEEDBACK_NOT_STARTED | P2 | privacy-minimized aggregate pilot usage gauges are live; QR-source attribution, Host satisfaction, feature requests and time-saved remain NOT_MEASURED | none | do not infer missing product metrics from runtime proxies; design a separate privacy-safe feedback/attribution slice only if it is the next evidence-backed priority |
| CR-11 Infrastructure cost | CR-11A MERGED / VERIFIED | P2 | Repeatable VND cost model merged; Vercel Hobby and Render Free verified; Supabase/domain/monitoring/backup remain explicit unknowns | provider/account facts | Enter verified monthly inputs when available; never treat unknown provider costs as zero |
| CR-12 Pilot readiness | CR-12A PREPARATION_COMPLETE / MULTI_HOST_BLOCKED | P2 | Controlled-pilot runbook, onboarding, support, incident, retention-decision and success-metric package prepared; no pilot launched | `DEFERRED_EOP_INTEGRATION` for real multi-host pilot | Keep multi-host NO-GO until EOP/tenant isolation passes; use `docs/06_PILOT_READINESS.md` for any later explicitly authorized controlled evaluation |
| CR-13 Subscription / business model | CR-13A DESIGN_COMPLETE / BILLING_BLOCKED | P3 | Trial/pay-per-Session/credits/monthly/hybrid decision framework prepared; 99k/199k/299k remain validation hypotheses; quotas TBD from pilot | pilot evidence + complete CR-11 inputs + security/tenant gate | Gather real usage/value/cost evidence; do not implement billing/gateway/enforcement without separate authorization |
| EOP/IAM | DEFERRED_EOP_INTEGRATION | — | Architecture retained; no implementation in this stream | separate repository/workstream | Resume only when user declares EOP ready; then verify security/tenant boundaries |

### CR-11A — Infrastructure cost baseline and break-even model

Status: **MERGED / VERIFIED — PR #71 squash-merged as `1d0c0b424a6be8afb97f9eadc5f0ad0f63366f78`; exact-head CI PASS; no runtime product deployment**

Audit findings:
- connected Vercel workspace is on **Hobby** and the Sports frontend project is linked there;
- connected Render production API service is on **Free**, one instance, with automatic main-branch deploys;
- current Sports Supabase billing plan, domain renewal cost, paid monitoring and backup-storage spend are not available from the repository/connected account evidence in this workstream;
- therefore a single “current monthly total” would be false precision until those inputs are supplied;
- public provider references are retained only as upgrade context: Vercel Pro is currently listed at USD 20/month and Supabase Pro from USD 25/month; these are not treated as current Sports account charges.

Implementation:
- add `scripts/cost/infrastructure-cost.mjs` with no runtime dependency;
- hard-code only verified account facts: Vercel Hobby base = 0 VND/month and Render Free base = 0 VND/month;
- require explicit monthly VND inputs for Supabase, domain, monitoring and backup before declaring the cost model complete;
- support optional other monthly cost, sessions/Host and players/Session assumptions;
- model 5/10/50/100/500/1000 Hosts and monthly 99k/199k/299k packages;
- report monthly revenue, margin, cost/Host, cost/Session, cost/player-entry and break-even Host count;
- when required provider inputs are missing, output known cost + unknown keys and **no break-even scenarios**, preventing fabricated precision;
- add `node:test` regression coverage and run it in the shared compatibility workflow.

Acceptance:
- incomplete account facts cannot produce a false complete monthly-cost/break-even result;
- complete non-negative inputs produce all 18 required Host/package scenarios;
- zero-session assumptions return null per-session/player costs rather than invalid division;
- negative cost inputs fail validation;
- full backend regression, frontend audits/lint/tests/build, Chromium+WebKit, cost-model tests and DR gate PASS;
- no Preview is required because frontend runtime code is unchanged;
- Vercel should create no frontend build for this scripts/docs/workflow batch; Render should not require a product redeploy;
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`; no provider upgrade or purchase is authorized.

Merge evidence:
- exact PR head `62b527a3909959bb9984356841e3a926ca448990`;
- Player PWA Compatibility #181 / run `46930275858`: PASS, including cost-model test, frontend full gate, backend full regression and Chromium/WebKit;
- CR DR Restore Drill #58 / run `46930275589`: PASS through Flyway V18;
- Vercel merge record `dpl_DQi8BJiXLFX33eKD4NoMxnwaWEVC` was CANCELED by affected-project/ignored-build policy, so no frontend runtime release occurred;
- Render production remained on `dep-dc8465psrm7s73b0jbl0`; no CR-11A backend deploy was created.

Next after CR-11A:
- enter actual Supabase/domain/monitoring/backup monthly values when verified;
- then use measured pilot usage from CR-10A to replace sessions/Host and players/Session assumptions;
- CR-13 can consume this model for pricing design, but billing/enforcement remains out of scope.

### CR-05B1 — Player Detail render-state cleanup

Status: **PRODUCTION_VERIFIED — PR #64 merged; exact merge SHA live on Vercel; Render unchanged**

Why this slice exists:
- CR-05A removed the large initial bundle problem;
- existing PR #60 identified a concrete Player Detail render-state smell: authoritative query data was copied into local state from an effect;
- PR #60 drifted behind later readiness work, so it was closed unmerged and replayed as replacement PR #64 on current main rather than creating a duplicate feature.

Implementation:
- remove effect-driven copying of Player identity data into three independent local state values;
- derive the editable identity draft from the authoritative Player revision;
- preserve unsaved edits while the same authoritative `updatedAt` revision is active;
- when the identity mutation returns a newer authoritative Player, reset phone/clear controls and use the returned display name;
- continue using the existing `usePlayerIdentityUpdate` cache update; no API/backend/schema/business-rule change;
- no lint suppression and no EOP/IAM work.

Evidence:
- exact code head `5397b86664455130756f0522dee095dfebb15015`, based directly on canonical main `88c387ee3cf6cee4b1aa97e6591e1cdd9c4b9c85`;
- Player PWA Compatibility `46914925107`: backend full regression PASS, frontend lint/full tests/build PASS, Chromium+WebKit PASS;
- regression verifies exact identity update payload and authoritative draft reset after mutation response;
- exactly one Preview `dpl_96jaEi336fZs8CGqy1U6xGebsNho`: READY;
- Preview `/`, `/players`, `/player-app`, Player manifest: HTTP 200;
- Player manifest keeps `start_url=/player-app`, standalone; security headers remain intact;
- Preview lazy `PlayerDetailPage-ROLb25E4.js`: HTTP 200 and retains identity edit controls;
- no second Preview is permitted.

Measurement boundary:
- this slice removes one effect-based synchronization path and mirrored state complexity;
- no unsupported latency/FPS percentage is claimed because no reliable runtime benchmark was required or produced.

Production evidence:
- final docs head `bcdf49974aa82a1823a4e3b1673def92e26f911c`: compatibility `46915913267` PASS; isolated DR `46915913254` PASS;
- PR #64 merged as `2abc6549a71251374ae8e0956ee0019b1bc168ac`;
- Vercel production `dpl_Ej3acx4N7LY9ryQ8zCH2UWvAFvRv` READY on exact merge SHA;
- canonical `/`, `/players`, `/player-app`, Player manifest: HTTP 200;
- production lazy `PlayerDetailPage-HOSNqPqt.js`: HTTP 200 and identity controls retained;
- security headers and Player PWA manifest contract remain intact;
- checked Vercel runtime errors: 0;
- Render correctly did not redeploy and remains LIVE on `dep-dc82r4sipgvc73e890bg`;
- Flyway remains V18; EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

Next: re-audit remaining CR-05/CR-09/CR-10 independent gaps and select the highest evidence-backed priority.

### CR-05B2 — Reference-query cache alignment

Status: **PRODUCTION_VERIFIED — PR #66 merged; exact merge SHA live on Vercel; Render unchanged; no IAM dependency**

Audit evidence:
- the global QueryClient disables window-focus refetch but defines no default `staleTime`;
- Live Session treats `['players']` as fresh for 60 seconds and `['venueCourts', venueId]` as fresh for 5 minutes;
- Host Check-In and Session Setup reuse those logical keys but currently omit stale policy, so a route mount can immediately refetch otherwise-fresh reference data;
- Host Check-In also uses unconditional 5-second polling for Session/Participants, including terminal Sessions.

Implementation plan:
- move Player/Venue reference stale times into a neutral shared query-policy module while preserving existing Live Session exports;
- apply 60-second Player freshness to Check-In and Session Setup;
- apply 5-minute Venue/Court reference freshness to Session Setup;
- reuse the existing terminal-session poll helper so Check-In polling stops after COMPLETED/CANCELLED;
- add regressions proving fresh shared caches suppress Player/Venue/Court reads while empty caches still fetch;
- strengthen shared frontend CI with required `npm audit` and `npm audit --omit=dev`;
- no API/backend/schema/business/EOP/IAM change.

Acceptance:
- cached Check-In mount performs 0 Player list reads while runtime Session/Participant reads still refresh;
- cached Session Setup mount performs 0 Venue/Player/Court reference reads;
- cache-miss behavior remains one read per required reference source;
- Check-In polling stops when authoritative Session is terminal;
- manual Refresh remains explicit and authoritative;
- targeted hook tests + full frontend lint/tests/build + Chromium/WebKit + backend full regression PASS;
- both npm audit commands PASS on exact-head CI;
- one useful Preview and one production deployment only;
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

Measurement boundary:
- claim only avoided logical API reads for fresh-cache mounts; do not invent a latency/FPS percentage.

Production evidence:
- final code head `c72a6836ad3fa2db8f1f178a9c2f2c2650b92980`;
- Player PWA Compatibility `46919119000`: backend full regression PASS; frontend `npm audit`, `npm audit --omit=dev`, lint, full tests and production build PASS; Chromium+WebKit PASS;
- CR DR Restore Drill `46919119145`: PASS through Flyway V18;
- exactly one Preview `dpl_FB2Uf4Afxsr38RcJhKsxzG5TpQDe`: READY; `/`, `/players`, `/player-app`, Player manifest HTTP 200; security headers and Player PWA contract retained;
- PR #66 merged as `80a3b569b4f481a43edba95bddff093b242889a6`;
- Vercel production `dpl_BdEWm1sPV6t343eZiJR4X3TSGj8i`: READY for the exact merge SHA; canonical Host/Player routes and Player manifest HTTP 200; checked runtime errors = 0;
- Render correctly did not redeploy and remains LIVE on `dep-dc82r4sipgvc73e890bg`; Flyway remains V18;
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

Verified request/cache effect:
- a fresh shared Player cache suppresses the Check-In Player-list read while Session/Participant runtime reads remain active;
- fresh Session Setup Venue/Player/Court caches suppress all three reference reads; empty-cache behavior still fetches the required sources;
- Check-In Session/Participant polling now delegates to the existing terminal-session policy, so terminal Sessions return no polling interval;
- explicit manual Refresh still invalidates authoritative runtime/reference queries.

Next: keep CR-07 physical iPhone acceptance `UNVERIFIED_DEVICE`; re-audit remaining executable CR-09/CR-10 work before opening another slice.

### CR-09A — Session Setup reference-data recovery

Status: **PRODUCTION_VERIFIED — PR #62 merged; exact merge SHA live on Vercel; Render unchanged**

Audit finding:
- Live Session and Player routes already expose explicit loading/error/retry recovery;
- Session Setup exposed load errors for Venue/Court/Player reference data but forced the Host to recover indirectly instead of providing direct retry actions;
- this is Sports-only UX and has no EOP/IAM dependency.

Implementation:
- Venue load failure exposes `Thử lại địa điểm`;
- Court load failure exposes `Thử lại sân` after a Venue is selected;
- Player load failure exposes `Thử lại người chơi`;
- retry calls reuse the existing React Query `refetch` functions and preserve query keys/draft selections;
- while refetching, each action is disabled and changes to an explicit `Đang thử lại…` label;
- error messages use `role=alert`;
- no API, backend, schema, business-rule or IAM change.

Regression coverage:
- direct Venue and Player retry;
- direct Court retry after Venue selection;
- disabled pending feedback for Venue, Player and Court retry actions;
- existing Session Setup end-to-end selection/execution tests remain part of the full frontend gate.

Release evidence:
- exact code head `8e9db7bbe543e2e2a72bc9a7f4500414ba8f20da`;
- Player PWA Compatibility `46911982643`: frontend-unit/build PASS, Chromium+WebKit PASS, backend full regression PASS;
- exactly one Preview `dpl_Ep3xfLW5JJgzEPreXuuZ3Fk297Xj`: READY;
- Preview `/`, `/player-app`, `/sessions/new` and `/player-manifest.webmanifest`: HTTP 200;
- Player manifest retains `start_url=/player-app` and standalone display;
- Preview document security headers retain CSP, no-referrer, DENY frame policy, nosniff and `Permissions-Policy: camera=(self)`;
- lazy `SessionSetupPage-GhLGfxNf.js` returns HTTP 200 and contains all Venue/Court/Player retry + pending labels;
- no second Preview is permitted for CR-09A.

Production evidence:
- final docs head `8efe24cb009aedb2272a5ea7a301075700bd45d2`: compatibility `46913009963` PASS; isolated DR `46913010196` PASS;
- PR #62 merged as `a3785f2525d1d93c44d55f085fd58491c69aff46`;
- Vercel production `dpl_58DU5cuczFcwhEdnwXfxG4k6Tg66` READY on the exact merge SHA;
- canonical `/`, `/player-app`, `/sessions/new` and Player manifest return HTTP 200;
- production lazy `SessionSetupPage-DncAHLN-.js` returns HTTP 200 and contains all six Venue/Court/Player retry + pending labels;
- production security headers remain intact and Player manifest remains `start_url=/player-app`, standalone;
- checked Vercel runtime errors: 0;
- Render correctly did not redeploy the frontend/docs-only batch and remains LIVE on `dep-dc82r4sipgvc73e890bg`;
- Flyway remains V18;
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

Next independent execution: reconcile existing CR-05B1 PR #60 against current main before opening any new task.

### CR-10A — Pilot aggregate metrics foundation

Status: **PRODUCTION_VERIFIED — PR #69 merged; Render LIVE; Vercel frontend skipped; no IAM dependency**

Audit findings:
- CR-04 already records HTTP errors/latency, frontend runtime errors, push success/failure, TurnCall creation/ACK latency and SSE health; CR-10 must reuse these signals rather than duplicate them;
- existing production data can safely derive aggregate Session/participant/Match/finance/TurnCall usage without reading Player names, phone numbers, personal tokens or Session titles;
- no current module exposes durable product-usage aggregates suitable for pilot decisions;
- QR success cannot be identified reliably from current backend traffic because the same Player capability route can be reached by QR, manual link, notification or installed PWA;
- Host satisfaction, feature requests and time-saved require an explicit feedback workflow and must not be inferred from operational telemetry.

Implementation plan:
- register DB-backed aggregate gauges under the `sports.pilot.*` namespace for total/completed Sessions, participant entries, completed Matches, average players per Session, average completed-Session duration, TurnCall totals/ACKs, closed Finance ledgers and aggregate outstanding settlement;
- reuse existing push/error metrics for notification/error reliability instead of adding duplicate counters;
- expose nothing new publicly: gauges remain behind the existing opt-in Spring Actuator metrics/Prometheus configuration; default production exposure remains health-only;
- add PostgreSQL integration coverage proving the aggregate gauges against authoritative migrated tables through V18;
- no migration, API, frontend behavior, persistent feedback text, account management, EOP or IAM change.

Privacy / interpretation rules:
- metric names/tags must contain no Player/Session/Venue IDs, names, phone numbers, capability tokens or free text;
- TurnCall ACK totals are an acknowledgement proxy, **not** proof of OS notification delivery;
- closed Finance/outstanding aggregates are operational settlement indicators, **not** a claimed “finance accuracy percentage”;
- QR success rate, Host satisfaction, feature requests and time saved remain **NOT_MEASURED** until a separately designed feedback/attribution slice.

Acceptance:
- aggregate gauges are registered and return correct values against PostgreSQL V18 fixtures;
- average players/Session and completed-Session duration are computed from authoritative tables;
- existing push/error metrics remain unchanged;
- management endpoint default stays health-only;
- backend full regression + frontend audit/lint/tests/build + Chromium/WebKit + DR PASS;
- Vercel creates no frontend Preview/build for this backend/docs-only branch;
- after merge, Render deploys once and production health/log smoke passes;
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

Production evidence:
- final corrected code head `2de2e7c73059e89d2ef1dade83253b527c65df22`;
- Player PWA Compatibility `46922775381`: backend full regression PASS; frontend dependency audits/lint/full tests/build PASS; Chromium+WebKit PASS;
- CR DR Restore Drill `46922775529`: PASS through Flyway V18;
- same-SHA recovery runs `46922753089` / `46922753058` also PASS; they are duplicate CI-trigger recovery evidence, not a second code revision;
- PR #68 was closed unmerged after GitHub failed to create exact-head Actions for its corrected SHA; replacement PR #69 pointed to the exact same final SHA and merged as `f4587fa911f5d0ee8f888e61bcc3d7d9cf175f91`;
- Vercel created no frontend deployment for the final backend/docs-only head or merge;
- Render created exactly one production deploy `dep-dc8465psrm7s73b0jbl0`, which is LIVE;
- Render build completed successfully; startup connected Hikari to PostgreSQL, validated 20 Flyway migrations, reported schema version 18 / no migration necessary, exposed one Actuator endpoint under default health-only policy, and emitted no deployment error logs;
- production metrics/Prometheus exposure was **not** broadened to verify this slice; exact-head PostgreSQL integration coverage remains the analytics correctness gate;
- no public analytics API, no new persistence model, no PII/high-cardinality metric labels and no EOP/IAM implementation were introduced.

Verified semantics:
- average players/Session includes zero-participant Sessions in its denominator via `sessions LEFT JOIN session_participants`;
- integration fixture with one 1-player Session plus one empty Session verifies average players/Session = 0.5;
- completed Session duration, Match/TurnCall/Finance aggregate gauges are sourced from authoritative V18 tables;
- QR-source success, OS notification delivery rate, Host satisfaction, feature requests and time saved remain **NOT_MEASURED** rather than being inferred from unrelated telemetry.

Next:
- keep CR-07 physical iPhone acceptance `UNVERIFIED_DEVICE`;
- keep real multi-host pilot blocked by `DEFERRED_EOP_INTEGRATION`;
- re-audit CR-09/CR-10 qualitative feedback, CR-11 cost analysis and CR-12 preparation before opening another independent slice.

### CR-01 audit highlights

- GitHub: no open PR at audit start; P0–P2 release PRs remain closed/merged; historical feature branches remain cleanup debt, not active work.
- Flyway source head: **V18**.
- Vercel frontend: Hobby; rolling 24-hour check observed **62 deployment records = 57 READY + 2 ERROR + 3 CANCELED**, 0 QUEUED/BUILDING. This is not an authoritative quota-remaining counter.
- Vercel runtime errors: none in the checked 1-hour window.
- Render production backend: `dep-dc7ugp9srm7s73an27u0` remains LIVE on backend-changing merge `6aad85a`.
- Independent-security positives: Bean Validation, centralized error mapping, exact-origin CORS, Flyway clean disabled, health details hidden, push validation avoids rejected secret values, audit token redaction.
- Independent-security gaps: no rate limiter/abuse layer, no dedicated response-security-header configuration, no repository backup/restore automation, public capability endpoints need explicit abuse inventory, and CSV exports require formula neutralization.
- Performance gap: one 655.25 kB minified JS chunk and static route imports; do not hide this by raising the chunk warning.
- Monitoring gap: backend metrics/log alerts exist, but frontend runtime-error monitoring and external alert delivery/runbook remain incomplete.
- Load gap: harness exists and blocks production by default; 10k capacity is not proven.
- Physical iPhone acceptance remains separate from WebKit simulation.

### CR-03A — CSV export formula-injection hardening

Status: **PRODUCTION_VERIFIED — PR #42 merged as `89c89a3f89395c605adbd73a994fb8ecdda5b58c`**

Implementation:
- centralized CSV cell/row escaping for Finance and Session Report;
- only string values are formula-neutralized, so legitimate negative numeric finance values remain numeric;
- strings beginning, optionally after whitespace, with `=`, `+`, `-`, or `@` are prefixed with an apostrophe;
- existing CSV quote/comma/newline escaping and UTF-8 BOM are preserved;
- dedicated tests cover malicious prefixes, leading whitespace and negative numeric amounts.

Acceptance:
- formula-like user-controlled strings are exported as text;
- numeric `-30000` remains numeric;
- existing Finance/Report structure remains backward-compatible;
- frontend targeted/full tests, lint, build and Chromium/WebKit PASS;
- backend full regression PASS through shared CI;
- one automatic useful Preview; no manual duplicate Preview.

Test evidence so far:
- exact head `2ddd4f697a57e9639c8afbd556fca8f995503af2`, Actions `46869957582`: backend full regression PASS, frontend lint/full tests/build PASS, Chromium+WebKit PASS;
- automatic Vercel Preview was not observed for that head after the Ignored Build Step safety correction; do not infer Preview PASS. One exact-final-head Preview remains the release gate if Git integration still does not create it.

Production evidence:
- final head `8124b8546225f19b13b72db896fbb69d1de626a6`, Actions `46870521127`: backend full regression, frontend lint/full tests/build, Chromium+WebKit PASS;
- exactly one Preview `dpl_BUk6qRCnQm97xiTgPgMw5d2e2vwX` READY; `/`, `/player-app`, Player manifest HTTP 200;
- PR #42 merge `89c89a3f89395c605adbd73a994fb8ecdda5b58c`; production `dpl_8Fa7w8Eja2zwTCuzd6TgYNhSG1qj` READY; canonical routes/manifest HTTP 200; checked runtime errors 0; Render unchanged/LIVE.

### CR-02 — Backup, Restore & Disaster Recovery

Status: **FOUNDATION_VERIFIED / BLOCKED_PROVIDER_ACCESS — isolated DR mechanics PASS; live Sports provider evidence pending**

Provider finding:
- the Supabase connector visible in this session exposes WordSky (`ws_*`) data, not the Sports production database;
- Sports provider-managed backup/PITR status is therefore `UNVERIFIED_PROVIDER_ACCESS`;
- no project creation, paid branch, PITR purchase or production restore is performed.

Pilot objectives:
- **RPO: 24 hours** for the first free-pilot baseline;
- **RTO: 4 hours** for documented restore into replacement infrastructure;
- revisit both targets from real pilot volume/cost evidence.

Implementation slice:
- application-owned `public` schema only, exported with custom-format `pg_dump`, no owner/privileges;
- SHA-256 manifest plus archive-list validation;
- deterministic public-schema signature and all-table row counts captured at backup time;
- restore hard-blocked to approved isolated hosts and drill/test/sandbox/restore database names;
- schema signature, row counts and Flyway head compared after restore;
- isolated CI drill applies Sports migrations V1→V18 to PostgreSQL 18, seeds representative data, backs up, restores and verifies;
- backup artifacts and credentials are never committed or uploaded by the drill workflow.

Verification evidence:
- exact head before this evidence-only doc commit: `35d6fda19b9b10fda3f37fb7e7005de1f0570a4c`;
- CR DR Restore Drill run `46873378502`: **PASS**; 20 migrations V1→V18 applied to isolated PostgreSQL 18 source, archive restored into separate database, schema/row counts/Flyway head 18 matched;
- Player PWA Compatibility run `46873378554`: **PASS**; backend full regression, frontend lint/full tests/build, Chromium+WebKit all SUCCESS;
- Vercel: no deployment for the non-frontend branch head; no manual Preview;
- no production database was read or restored by the drill.

Remaining provider evidence:
- provider-level backup schedule remains `UNVERIFIED_PROVIDER_ACCESS` until the actual Sports Supabase project is available;
- one real Sports logical backup checksum + isolated restore from that backup is required before provider-level DR is called fully verified.

Next independent task: **CR-03B public-capability security hardening** (public endpoint inventory, cache/security headers, personal-token/QR exposure and abuse controls). EOP/IAM remains deferred.

### CR-03B — Public-capability security headers and cache protection

Status: **PRODUCTION_DEPLOYED / HEADER_PROBE_PENDING — Sports-only, no IAM dependency**

Scope:
- inventory the current unauthenticated/public HTTP surface instead of pretending Host endpoints are authenticated;
- add defensive response headers to every `/api/**` response;
- prevent browser/proxy storage of opaque Player capability responses under `/api/player-session-access/**`;
- preserve SSE correctness with `no-transform`;
- do not add Host authentication, roles, permissions or replacement IAM;
- do not introduce request-rate policy in this slice; rate/abuse control is CR-03C because thresholds require separate acceptance and load evidence.

Acceptance:
- API responses include `X-Content-Type-Options=nosniff`, `X-Frame-Options=DENY`, `Referrer-Policy=no-referrer`, legacy XSS heuristic disabled, and a restrictive browser capability policy;
- Player capability responses use `Cache-Control: no-store`; Player SSE additionally uses `no-cache, no-transform`;
- non-API routes are not modified by the backend filter;
- targeted security tests + full backend regression PASS;
- existing frontend and Chromium/WebKit compatibility gates PASS;
- no Flyway change.


Release evidence:
- PR #44 merged as `8a60dba686377bd1fe4619048de51da367fba27a`;
- final head `81e8b0256858d79358b57966a67bca8384ba446c`, Actions `46874552099`: backend **743/743 PASS**, frontend lint/full tests/build PASS, Chromium+WebKit PASS;
- CR DR Restore Drill `46874551981`: PASS;
- Vercel branch head: 0 Preview deployments; merge record `dpl_CVfP6p3CJjC7vXG2RKw9upU3Nu72` was CANCELED by the frontend-only Ignored Build Step, so no frontend build was required;
- Render production `dep-dc80dhk0916s739r0j7g`: LIVE for exact merge SHA; image build succeeded, application started, production DB connection succeeded, 20 Flyway migrations validated and schema remained V18;
- direct raw HTTP response-header capture is unavailable through the current connected tooling and container network, so the exact production header values remain **HEADER_PROBE_PENDING** rather than being inferred from deployment state;
- no Flyway migration, EOP/IAM implementation or frontend behavior change.

Next: **CR-03C abuse/rate-control policy and bounded implementation**, still independent of EOP. CR-03B raw-header probe may be closed later when a safe HTTP-capable probe is available.

### CR-03C — Capability token, QR input and deployment-header hardening

Status: **PRODUCTION_VERIFIED — PR #48 merged as `21fe60ef59e13f4e6b5e50b004d13e6da2a53f86`; no IAM dependency**

Audit:
- backend Player capability path variables are UUIDs, but the frontend QR/manual/photo parser still accepted any non-empty same-origin segment;
- serialized `ApiError.path` could echo the raw personal capability token;
- backend API baseline lacked an explicit CSP;
- Vercel SPA responses had no explicit document security headers;
- closed PR #45 contained useful candidate ideas but also replaced `rewrites`, which would risk Player/Host routing. CR-03C reimplements only the safe parts while preserving all rewrites.

Implementation:
- accept only same-origin `/player-session/<UUID>` QR/manual/photo paths;
- redact the capability segment to `{token}` before serializing API error paths, including malformed token attempts;
- add restrictive CSP to the existing backend API security filter;
- add Vercel document anti-sniff/referrer/frame/Permissions-Policy/CSP headers **without changing rewrites**;
- explicitly keep `camera=(self)` so QR scanning remains available on iPhone/Android;
- no token lifetime/rotation business-rule change.

Acceptance:
- valid UUID Player links still work; malformed token strings are rejected before navigation/API lookup;
- raw capability tokens do not appear in API error `path`;
- backend security-header integration test PASS;
- `frontend/vercel.json` retains `/player-app`, `/player-session/:token` and Host SPA rewrites;
- Chromium/WebKit Player PWA routing remains PASS;
- exactly one useful Preview for this frontend-changing batch and one production deployment;
- CR-03D owns rate limiting/abuse policy, including trusted-proxy and multi-instance semantics.

Production evidence:
- exact head `23d14b694e81ae422a4d07eb528855e21743da2d`, Actions `46877827893`: backend **747/747 PASS**, frontend **525/525 PASS across 67 files**, lint/build PASS, Chromium+WebKit PASS;
- DR run `46877827993`: isolated backup/restore drill PASS through Flyway V18;
- exactly one Preview `dpl_GSusJ3tGvuMHZ7BVaL7hrfy7DDRk` READY; Preview Host root, Player app, Player token route and both manifests returned HTTP 200; CSP/referrer/frame/nosniff policy present and `Permissions-Policy` preserved `camera=(self)`;
- PR #48 merged as `21fe60ef59e13f4e6b5e50b004d13e6da2a53f86`;
- Vercel production `dpl_CcjSdpvaydnr8EzFcScYEDfRdWdB` READY for exact merge SHA; canonical Host/Player/manifests returned HTTP 200 with expected security headers; checked runtime errors = 0;
- Render production `dep-dc80lttg1s2s738lscug` LIVE for exact merge SHA; build SUCCESS, PostgreSQL connection succeeded, 20 Flyway migrations validated and production schema remained V18 with no migration necessary;
- no token lifetime/rotation change and no EOP/IAM implementation.

Next: **CR-03D bounded rate/abuse controls**. Host authentication/RBAC/tenant enforcement stays `DEFERRED_EOP_INTEGRATION`.

### CR-03D — Bounded Player capability rate limiting and abuse protection

Status: **PRODUCTION_VERIFIED — PR #51 merged as `63fea91044a0250cbc425315cb307cbfb5739b73`; Sports-only, no IAM dependency**

Scope and design:
- applies only to `/api/player-session-access/**`; Host/operator APIs are not given substitute auth semantics;
- fixed one-minute windows with a coarse per-client ceiling plus independent per-token `READ`, `MUTATION` and `SSE` buckets;
- current defaults: client 6000/min, read 240/min/token, mutation 60/min/token, SSE connect 30/min/token;
- client identity uses the first `X-Forwarded-For` address only when forwarded headers are explicitly trusted; otherwise it falls back to the socket remote address;
- current production Render service is verified as **1 instance**, so in-memory counts are exact for the current tier;
- horizontal scale to multiple instances requires a shared/distributed counter store before claiming cluster-wide enforcement;
- no paid Redis/Key Value service or infrastructure upgrade is introduced by this slice;
- raw Player capability tokens and client IPs are never stored as limiter keys; SHA-256 fingerprints are used;
- limiter state is bounded to 20,000 keys; new keys fail closed at capacity and expired capacity is released at the next minute window;
- cleanup runs once per time window, not on every request at capacity, preventing O(maxKeys) synchronized scans under abuse;
- CORS preflight is excluded;
- 429 responses include `Retry-After`, a sanitized capability path, and no raw token;
- rejection metrics use a bounded `sports.security.rate_limit.rejected` counter with coarse bucket tags only.

Acceptance:
- read, mutation and SSE buckets are isolated;
- malformed-token traffic remains subject to the client ceiling;
- limiter cannot oversubscribe under concurrent acquisition;
- capacity recovers after window rollover;
- non-Player APIs and disabled mode remain untouched;
- no frontend behavior, Flyway migration or EOP/IAM change;
- full backend regression, frontend regression/build and Chromium/WebKit gates PASS;
- backend-only batch must not create a useful Vercel Preview;
- after merge, verify exactly the automatic Render deployment and record production evidence.

Known boundary:
- this is an application-layer abuse guard, **not authentication or tenant authorization**;
- per-instance in-memory counters reset on process restart/deploy and are not a distributed quota;
- before scaling Render above one instance, replace or coordinate counters through a shared store.

Exact-head pre-merge evidence:
- head `202bf3be190cb6696fb8429ee159a50b524dd851`;
- Player PWA Compatibility `46881976457`: backend **756/756 PASS**, targeted limiter tests 9 PASS (7 filter + 2 fixed-window), DeploymentWebConfiguration 4 PASS, frontend **525/525 PASS across 67 files**, production build PASS, Chromium+WebKit PASS;
- CR DR Restore Drill `46881976552`: PASS through Flyway V18;
- Vercel exact head: **0 deployments** because this batch has no frontend delta;
- no production DB, load test, paid service or EOP/IAM change was used by the gate.

## 2. Product Goal

Cung cấp một luồng vận hành phiên cầu lông đôi hoàn chỉnh: Host chuẩn bị dữ liệu, mở và điều hành Session, quản lý người/court, tạo hoặc nhận gợi ý trận, vận hành hàng đợi, giải quyết trận và kết thúc Session. Player có trang cá nhân chỉ đọc để theo dõi trạng thái hiện tại.

## Working rules

- Every roadmap item must move through: `PLANNED -> IN_PROGRESS -> TESTING -> DONE`.
- No item is `DONE` without test evidence.
- After each implementation batch:
  1. run targeted tests;
  2. run relevant full regression/build gates;
  3. update this file with evidence;
  4. open PR;
  5. merge only when required gates pass;
  6. deploy production when the change is production-facing and deployment is available;
  7. record production evidence separately in this file.
- Preserve backward compatibility unless the item explicitly includes a migration strategy.
- Prefer measurable changes: request count, latency, error rate, DB load, bundle size, or operator workflow steps.

## Current production baseline

- Player-specific PWA with `/player-app`.
- iPhone/WebKit-compatible Player View routing.
- Web Push + TurnCall acknowledgement.
- Player replacement and notification reassignment.
- In-app QR camera rescan.
- Host live session controls.
- Match planning/history and planned queue.
- Player/rating management.
- Session finance with per-tube and partial-tube shuttle costing.
- React Query-based polling for live session state.
- Spring Boot backend + PostgreSQL + Flyway.

Production evidence:
- final release head `32e6df4785efe175e3297013f3cbd0fff2ec536a`; Player PWA Compatibility `46883071104`: backend full regression PASS, frontend PASS, Chromium+WebKit PASS;
- DR `46883071164`: PASS after harness correction; source and target both logged `PostgreSQL final server ready`, restore/schema/row/Flyway-head checks PASS through V18;
- PR #51 merged as `63fea91044a0250cbc425315cb307cbfb5739b73`;
- Vercel merge `dpl_1GzoeCVszU5d1HfofVkVya5vJWiU` was CANCELED by the Ignored Build Step before a frontend build, as expected for backend-only CR-03D;
- Render `dep-dc813t3rjlhs73c2p4u0` is LIVE on exact merge SHA; Docker build SUCCESS; PostgreSQL connection succeeded; 20 migrations validated; schema public V18 up to date; application started successfully;
- first post-start observability sample showed db_pending=0, push_failure=0, turn_call_overdue=0, Player/Host SSE rejected=0;
- no abusive production traffic was generated to force a 429.

DR harness correction:
- the postgres official image can expose a temporary bootstrap postmaster to `pg_isready`;
- the isolated drill now waits for the official init-complete marker and only then waits for the final postmaster before applying V1..V18;
- this removes the repeated `database system is shutting down` race without touching production data.

Next P0 independent gap: **CR-03E production API-documentation exposure**. Render startup explicitly warned that SpringDoc `/v3/api-docs` and `/swagger-ui.html` are enabled by default. Disable them by default for deployed runtime with explicit opt-in where needed. EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

### CR-03E — Disable public SpringDoc surfaces by default

Status: **PRODUCTION_VERIFIED — PR #53 merged as `fd26439108de99b5db01aa1d36c9d04650a9d2bd`; Sports-only, no IAM dependency**

Trigger:
- CR-03D production startup explicitly warned that `/v3/api-docs` and `/swagger-ui.html` were enabled by default.

Implementation:
- retain `springdoc-openapi-starter-webmvc-ui` so local/dev environments can opt in when API documentation is intentionally needed;
- default `springdoc.api-docs.enabled=false` via `APP_SPRINGDOC_API_DOCS_ENABLED`;
- default `springdoc.swagger-ui.enabled=false` via `APP_SPRINGDOC_SWAGGER_UI_ENABLED`;
- explicit environment opt-in can enable either surface;
- no business endpoint, Flyway, EOP/IAM, or frontend behavior change.

Acceptance:
- default runtime resolves both SpringDoc switches to false;
- explicit opt-in resolves both switches to true;
- full backend regression PASS;
- frontend regression/build and Chromium/WebKit PASS;
- backend-only branch creates no useful Vercel deployment;
- after merge, one automatic Render deployment reaches LIVE on exact merge SHA;
- production startup no longer logs the two SpringDoc default-enabled warnings;
- Flyway remains V18.

Exact-head candidate evidence:
- head `57fc5d8127a75bf0a651b705506db13309b26846`;
- Player PWA Compatibility `46884967771`: backend **758/758 PASS**, `SpringDocDeploymentPolicyTest` **2/2 PASS**, frontend **525/525 PASS across 67 files**, production build PASS, Chromium+WebKit PASS;
- Vercel exact head: **0 deployments** because the slice is backend-only;
- CR DR workflow was not triggered for the code head because no migration/DR path changed; the latest canonical DR gate from CR-03D remains PASS through V18.

Next gate: update these canonical docs, require final-head CI, then merge and verify the automatic Render startup. EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

Production evidence:
- final docs head `d3dc1c55a0602882a9f1b7a81d6e72ab4c73b45c`; Player PWA Compatibility `46885725724` PASS across backend/full regression, frontend, Chromium+WebKit; DR `46885725839` PASS;
- PR #53 merged as `fd26439108de99b5db01aa1d36c9d04650a9d2bd`;
- Vercel merge record `dpl_4K9o8bpvvMYutNMzexf96joAohF2` was CANCELED before frontend build as expected for backend-only CR-03E;
- Render `dep-dc81asajnfac73b0a0kg` is LIVE on exact merge SHA; Docker build SUCCESS, Hikari/Supabase connection PASS, 20 migrations validated, schema V18 up to date, application started;
- deployment-window log search for `springdoc`, `swagger`, and `api-docs` returned **0 logs**, confirming the prior default-enabled startup warnings are absent;
- first post-start observability sample remained clean: db_pending=0, push_failure=0, turn_call_overdue=0, Player/Host SSE rejected=0.

Next: re-audit the remaining CR-03 checklist. Any Host authentication/RBAC/tenant-control item remains `DEFERRED_EOP_INTEGRATION`; do not rebuild IAM.

### CR-04A — Privacy-minimized frontend runtime-error telemetry

Status: **PRODUCTION_VERIFIED — PR #55 merged; Vercel READY + Render LIVE; no IAM dependency**

Scope:
- report only `kind` + sanitized `routeGroup`; never raw message, stack, query string, UUID, phone or Player capability token;
- global browser `error` and `unhandledrejection` signals post to `/api/observability/frontend-errors`;
- public telemetry intake is bounded by a dedicated per-client fixed-window limiter;
- Micrometer records low-cardinality `sports.frontend.runtime_errors` counters;
- the existing once-per-minute evaluator raises `FRONTEND_RUNTIME_ERROR_SPIKE` at the configured interval threshold;
- no Flyway, EOP/IAM, billing or paid monitoring changes.

Acceptance:
- sanitized route classification covers Host, Session, Player and capability routes;
- payload cannot contain dynamic route identifiers or raw error data;
- malformed payload -> 400; over-limit telemetry -> 429;
- backend full regression, frontend lint/full tests/build and Chromium/WebKit PASS;
- one useful Preview because frontend changes; no duplicate Preview;
- production verification confirms Vercel READY, Render LIVE, Flyway V18 and observability startup/log health.

Exact-code evidence:
- code head `429de486538047540e6fb68d3f21dcfc03f4ac65`;
- Player PWA Compatibility `46891967602`: backend full regression PASS, frontend lint/full tests/build PASS, Chromium+WebKit PASS;
- CR DR Restore Drill `46891967445`: PASS through Flyway V18;
- one Preview only: `dpl_GqYndMCNgEX5Lho9R5TwZPEUYRXg` READY;
- Preview `/` and `/player-app`: HTTP 200; Player manifest keeps `start_url=/player-app`, standalone display and expected icons;
- Preview document headers retain CSP, no-referrer, DENY frame policy, nosniff and `Permissions-Policy: camera=(self)`;
- bundle `main-DsL-oN6A.js` contains the telemetry endpoint and bounded `WINDOW_ERROR`, `UNHANDLED_REJECTION`, `PLAYER_CAPABILITY` markers.

Production evidence:
- PR #55 merged as `0caaa987e982ed74e5a77a0cd8b69cee9b958383`;
- final-head Player PWA Compatibility `46892663242`: backend full regression, frontend lint/full tests/build and Chromium+WebKit PASS;
- final-head CR DR Restore Drill `46892663236`: PASS;
- Vercel production `dpl_6e5iXPdWXJc1R3KU8HkasjvWPsFM`: READY on exact merge SHA; canonical `/` and `/player-app` HTTP 200; runtime-error query found no Vercel runtime errors;
- production bundle `main-BUJ9tS6B.js` contains the telemetry endpoint and bounded error/route markers; Player manifest remains `start_url=/player-app`, standalone;
- Render `dep-dc81t967bikc73dcfcsg`: LIVE on exact merge SHA; startup has no error-level logs in checked window;
- production startup validated 20 Flyway migrations and confirmed current schema version **V18**, no migration required.

Next action: audit the remaining CR-04 gap (external alert delivery/operational incident path) against existing logs/metrics; only create CR-04B if a concrete Sports-independent gap remains.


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

Decision:
- route splitting alone resolves the current >500 kB bundle blocker;
- **do not open a Finance/Report/QR chunk-splitting follow-up** from this measurement;
- residual CR-05 work should target measured render/request/query inefficiency rather than more fragmentation.

Next action: audit the two existing synchronous setState/effect warnings, duplicate API requests, React Query caching and repository query patterns; implement only a proven gap.

### CR-05A — Route-based frontend code splitting

Status: **PRODUCTION_VERIFIED — PR #57 merged; Vercel production READY; frontend-only Render unchanged**

Baseline:
- latest measured production build before this slice: `main-BOwwt453.js` **656.08 kB minified / 195.86 kB gzip**;
- Vite emits the >500 kB chunk warning;
- `App.tsx` statically imports every route page, so Home/Player entry points pay for unrelated Host/management code.

Implementation:
- keep Home + Session discovery eager because they are the root route;
- load Session setup, Live Session, Host check-in, Player management and Player routes with `React.lazy` dynamic imports;
- use one accessible `Suspense` loading fallback;
- keep route URLs/contracts unchanged;
- update routing tests to await lazy route resolution rather than weakening assertions.

Acceptance:
- initial/main JS chunk must materially decrease from 656.08 kB;
- route chunks are emitted and no single chunk should exceed 500 kB if route splitting alone is sufficient;
- if Live Session still exceeds 500 kB, stop CR-05A after recording evidence and open CR-05B specifically for Finance/Report/QR or other heavy subfeatures;
- App routing tests, full frontend tests/lint/build, backend regression and Chromium/WebKit PASS;
- one exact-code Preview, then one production deployment; no warning-limit increase.

Evidence:
- exact code head `f6e739ac0aa7766478470d7fa68c0be9e336fce2`, Actions `46895875702`: backend **763 tests PASS**, frontend lint/full tests/build PASS, Chromium + WebKit PASS;
- DR restore workflow `46895875809`: PASS;
- CI build emitted main `273.84 kB / 87.50 kB gzip`, Live Session `144.92 / 33.50`, Player Session `161.02 / 58.09`; no JS chunk exceeds 500 kB;
- main chunk reduction: **656.08 -> 273.84 kB = 58.26% smaller**;
- exactly one Vercel Preview `dpl_8dSKoDKZLdq8sD5BaQzrBXNbuEe2`: READY;
- Preview Vercel build independently measured main `273.89 kB / 87.53 gzip`, Live Session `144.92 / 33.50`, Player Session `161.02 / 58.09`;
- Preview smoke: `/`, `/player-app`, `/sessions/new` HTTP 200; Player manifest boundary retained; generated main/Live Session/Player Session assets returned HTTP 200 JavaScript;
- route splitting alone satisfies the <500 kB target, so **CR-05B is not opened** at this checkpoint.



### CR-08A — Finance historical/backward-compatibility integrity

Status: **CI_PASSED / REBASE_VERIFYING — test-only slice; no runtime/schema change**

Audit finding:
- repository intentionally preserves existing `session_finance_participant_payments` when a legacy save omits `participantPayments`, but this compatibility contract had no direct regression test;
- V16 already enforces `CHECK (amount_paid <= amount_owed)`, but direct-DB rejection was not asserted explicitly;
- existing closeout, same-session FK, inventory-delta and UI/export tests are retained and not duplicated.

Implementation:
- integration regression proves a legacy finance save can update aggregate finance fields while preserving existing participant settlement rows;
- direct JDBC regression proves PostgreSQL rejects `amount_paid > amount_owed` even when application validation is bypassed;
- no API, Flyway, rounding or business-rule change.

Pre-rebase evidence:
- compatibility workflow `46897360727`: backend **765/765 PASS**, frontend-unit PASS, Chromium + WebKit PASS;
- targeted `SessionFinanceSettlementIntegrationTest`: **3/3 PASS**;
- DR restore `46897360849`: PASS through V18;
- Vercel deployments for the test/docs branch: 0.
- branch is rebased onto docs-only main `430c4156c3a18ff37b8efa1054dd924e9ae0a9f7`; exact rebased-head CI is the final merge gate.

### CR-08B — Finance determinism and historical integrity

Status: **VERIFIED — exact code + final documentation compatibility + DR gates PASS; merge next**

Scope is test-only; production finance behavior is unchanged.

Coverage added:
- whole-VND HALF_UP rounding for court cost and partial-shuttle cost;
- deterministic concurrent save/close serialization: save must block on the Session `FOR UPDATE` lock, then re-read and reject a finance ledger closed by the competing transaction;
- mutable shuttle catalog preset updates must not rewrite historical Session Finance snapshot values.

Code evidence:
- code head `e3d2339cc53d183ec39144528da629edddbc7028`;
- compatibility run `46902763911`: backend **769/769 PASS**, frontend-unit PASS, Chromium + WebKit PASS;
- targeted results: `SessionFinanceSettlementIntegrationTest` **4/4 PASS**, `SessionFinanceInventoryIntegrationTest` **4/4 PASS**, `SessionFinanceTest` **4/4 PASS**;
- branch Vercel deployment count: **0** because `frontend/` is unchanged;
- no API, runtime, Flyway, schema or EOP/IAM change.

Final gate:
- documentation head `8e2fdc6a55167fa18ba5eb501a76c189dcdc118c`;
- compatibility `46904449409`: backend full regression PASS, frontend-unit PASS, Chromium + WebKit PASS;
- isolated DR `46904449496`: PASS through V18;
- this Master Plan-only evidence update does not retrigger either workflow;
- PR #61 is ready to merge if main has not advanced.


---

# P0 — Performance, reliability, and production safety

## P0.1 Adaptive polling and cache policy

Status: **DONE**

### Problem

The live session UI currently polls several runtime endpoints every 5 seconds. With many players and concurrent sessions, request volume grows linearly with connected clients. Some reference data also refetches more often than necessary.

### Goals

- Stop runtime polling when a session is terminal.
- Keep high-frequency polling only for data that can change during an active session.
- Give reference/static data longer stale windows.
- Keep manual refresh behavior.
- Preserve Player TurnCall correctness.
- Do not suppress the first fresh snapshot after reconnect.

### Proposed implementation

- Introduce shared interval helpers rather than repeating literal `5000`.
- Active runtime data:
  - participants: 5s
  - matches: 5s
  - match plans: 5s
- Lower-volatility active data:
  - session metadata: 10s
  - session courts: 10s
- Static/reference data:
  - players: stale for 60s
  - venue: stale for 5m
  - venue courts: stale for 5m
- Stop all session-scoped polling when status is `COMPLETED` or `CANCELLED`.
- Keep browser-hidden polling disabled using React Query default behavior.
- Preserve manual refresh invalidation across all query keys.

### Test gates

- Unit test adaptive interval helpers.
- Existing `useLiveSessionData` tests PASS.
- Full frontend Vitest PASS.
- Lint PASS.
- Production build PASS.
- Player PWA Chromium/WebKit simulation PASS.

### Evidence

Implementation committed on branch `chore/platform-optimization-roadmap-p0-1`.

Implemented:
- active runtime polling remains 5s for participants, matches, and match plans;
- session metadata and session-court polling reduced to 10s;
- session-scoped polling returns `false` for COMPLETED/CANCELLED sessions;
- player reference data uses 60s stale time;
- venue and venue-court reference data use 5m stale time;
- manual refresh still invalidates all eight query groups;
- adaptive policy covered by unit tests.

CI evidence:
- PR: #17
- tested code HEAD: `848380b000905a6d02c4bbe31c1519d27a94f121`
- frontend lint: PASS
- frontend Vitest: **53 files / 474 tests PASS**
- frontend production build: PASS
- backend TurnCall + Web Push regression: **19 tests PASS**, BUILD SUCCESS
- player-replacement integration: **1 test PASS**, BUILD SUCCESS
- Player PWA browser simulation: **Chromium + WebKit PASS**
- first CI attempt exposed an invalid test-only SessionStatus literal (`ACTIVE`); corrected to the real `IN_PROGRESS` contract before final PASS.

Result:
- P0.1 implementation accepted.
- Next roadmap item: **P0.2 Player Session Snapshot API**.

---

## P0.2 Player Session Snapshot API

Status: **DONE — snapshot v2 migration is live; legacy API remains controlled fallback**

### Problem

Player View composes state from multiple endpoints and polling streams. Reads can land at slightly different versions and produce transient inconsistent UI.

### Target API

`GET /api/player-session-access/{token}/snapshot`

### Snapshot contents

- session identity/status/title
- participant identity/status
- masked phone state
- current court/activity
- active match
- queued match and queue position
- active TurnCall
- server timestamp/version marker

### Design requirements

- Token-scoped authorization only.
- Never expose other participants' personal tokens or phone numbers.
- Single transaction/read-consistency boundary where practical.
- Response version field for forward compatibility.
- Existing endpoints remain available during migration.

### Rollout

1. Add backend DTO/service/repository composition.
2. Add integration tests for WAITING/QUEUED/PLAYING/terminal states.
3. Add frontend client method.
4. Migrate Player View initial hydration.
5. Keep old requests as fallback for one release.
6. Remove fallback after production evidence.

### Test gates

- Backend unit + integration tests.
- Token isolation test.
- Frontend snapshot mapper tests.
- Existing Player View tests.
- PWA simulation.
- Production smoke.

### Phase A implementation — 2026-12-01

Implemented on branch `feature/p0-2-player-session-snapshot`:
- new `GET /api/player-session-access/{token}/snapshot` endpoint;
- schema version + server snapshot timestamp;
- session identity/status/version;
- token-scoped participant identity/status/version and masked phone;
- current PLAYING match containing only the resolved token participant;
- nearest QUEUED MatchPlan containing only the resolved token participant;
- current TurnCall;
- assignment IDs/team side/team slot for active/queued compositions;
- one TurnCall lookup per snapshot;
- unit test explicitly seeds foreign active/queued records and verifies they are not selected.

Phase A intentionally does **not** migrate Player View yet. Existing APIs remain the runtime source until backend CI passes and Phase B adds the frontend client/mapping.

Phase A test evidence:
- PR: #18
- tested code HEAD: `04291508bd596ea76b3fc94eb5b3e7895a22bb42`
- frontend lint: PASS
- frontend Vitest: **53 files / 474 tests PASS**
- frontend production build: PASS
- existing TurnCall + Web Push regression: **19 tests PASS**, BUILD SUCCESS
- player replacement integration: **1 test PASS**, BUILD SUCCESS
- snapshot contract isolation test: **1 test PASS**, BUILD SUCCESS
- Player PWA Chromium/WebKit simulation: first attempt timed out at the existing `waitForFunction` recovery check; rerun of the same SHA: **PASS**
- Vercel Preview: blocked by Hobby daily deployment quota (>100/day), unrelated to snapshot code.
- CI workflow was expanded so future snapshot backend changes trigger the compatibility workflow automatically.

Phase A result: **DONE**.

Performance note before frontend migration:
- Phase A deliberately composed the contract through existing `MatchService.getSessionMatches` and `MatchPlanService.list`.
- Those methods load complete session collections/compositions and may become N+1-heavy.
- Phase B replaces those full-session scans with participant-scoped repository queries.

### Phase B1 implementation — targeted lookups

Implemented on branch `feature/p0-2-snapshot-targeted-lookups`:
- participant-scoped PLAYING match query in `MatchRepository`;
- participant-scoped QUEUED MatchPlan query in `MatchPlanRepository`;
- `MatchService.getPlayingMatchForParticipant` loads at most one selected match composition;
- `MatchPlanService.getQueuedForParticipant` loads at most one selected plan composition;
- snapshot service no longer calls the full-session match/plan collection readers;
- snapshot unit test now verifies the targeted service methods are used;
- CI path coverage expanded to include these lookup dependencies.

Expected query-shape improvement:
- before: 1 collection query + up to N composition queries for matches, plus 1 collection query + up to M composition queries for plans;
- after: 1 targeted match query + at most 1 composition query, plus 1 targeted plan query + at most 1 composition query.

Phase B1 test evidence:
- PR: #19
- tested HEAD: `630fdd853460a653d902f89334ea57af6b0a2b53`
- frontend lint: PASS
- frontend Vitest: **53 files / 474 tests PASS**
- frontend production build: PASS
- TurnCall + Web Push regression: **19 tests PASS**, BUILD SUCCESS
- player replacement Spring integration: **1 test PASS**, BUILD SUCCESS
- snapshot contract: **1 test PASS**, BUILD SUCCESS
- participant-scoped JPQL queries validated by Spring integration startup: PASS
- Player PWA browser simulation: **Chromium + WebKit PASS on first run of the stabilized test**
- Vercel Preview remains externally blocked by Hobby daily deployment quota (>100/day).

Phase B1 result: **DONE**.

Next: Phase B2 frontend snapshot client + controlled fallback migration.

CI reliability adjustment included in this batch:
- repeated browser-simulation failures were the same flaky 30-second wait for downstream Player runtime text at `pwa-player-browser-sim.mjs:123`;
- routing verification now waits for the deterministic token-access HTTP 200, then asserts `/player-app`, Player manifest, visible Player root, and absence of Host View;
- the browser test no longer depends on unrelated downstream runtime APIs returning a particular error message within 30 seconds.

---

## P0.3 Server-Sent Events (SSE) for realtime session updates

Status: **DONE — Player + Host SSE are live; isolated real-network capacity test passed**

### Goal

Replace most 5-second polling with server-pushed invalidation/events.

### Initial event stream

`GET /api/player-session-access/{token}/events`

Player invalidation reasons:
- SESSION_UPDATED
- PARTICIPANT_UPDATED
- MATCH_PLAN_UPDATED
- MATCH_STARTED
- MATCH_FINISHED
- MATCH_CANCELLED
- TURN_CALL_CREATED
- TURN_CALL_ACKNOWLEDGED
- TURN_CALL_CANCELLED
- PLAYER_REPLACED

Host stream:
`GET /api/sessions/{sessionId}/events`

### Client strategy

- SSE event does not need to send full state initially.
- Event invalidates the smallest React Query key necessary.
- Snapshot/API remains source of truth.
- Reconnect with exponential backoff.
- First post-reconnect read becomes baseline; do not replay stale turn alerts.

### Production safety

- Heartbeat event.
- Connection cap/timeout.
- Proxy buffering disabled where needed.
- Metrics for open streams and reconnect rate.
- Polling fallback when SSE cannot connect.

### Test gates

- Backend event ordering tests.
- Reconnect tests.
- Duplicate event/idempotency tests.
- WebKit/Chromium browser tests.
- Load test with hundreds of SSE clients.

### Player realtime A-C implementation — 2026-12-02

Implemented in sandbox from main `c5f2adf49340b1ce1bdf54c9515ed0481d20ddfa`:
- token-scoped `GET /api/player-session-access/{token}/events`;
- SSE carries invalidation only; snapshot v2 remains the source of truth;
- mutations publish `PlayerSessionSnapshotChanged` and the broker delivers only after transaction commit;
- participant-specific changes target only affected participants; queue/session changes can invalidate the session;
- TurnCall create/cancel/replace/ack produces a second post-TurnCall-transaction invalidation so the client cannot refresh before TurnCall persistence commits;
- heartbeat every 20 seconds by default;
- 30-minute emitter timeout;
- maximum 1,000 open connections/process and 3 connections/participant;
- client disables 5-second snapshot polling while SSE is connected;
- EventSource failure immediately restores polling fallback and reconnects with exponential backoff from 1s to max 30s;
- reconnect performs one fresh snapshot read and treats it as a baseline to prevent stale queue alert replay;
- duplicate non-empty SSE event IDs are ignored;
- SSE starts only after a valid snapshot schema v2 has loaded; invalid token, old schema and terminal sessions do not open SSE;
- terminal sessions stop both SSE and snapshot polling.

Sandbox evidence before any branch push or hosted Preview:
- backend Java 25 compile/testCompile/package: PASS;
- realtime + snapshot + Push + TurnCall final targeted regression: **25/25 PASS**;
- broker fan-out test: **500 simultaneous Player subscriptions PASS**;
- frontend SSE unit tests: **7/7 PASS**, including invalidation refetch, duplicate event suppression, reconnect baseline and terminal no-connect;
- full frontend Vitest: **54 files / 486 tests PASS**;
- P0.3 hook-specific lint: **0 warnings / 0 errors**;
- full frontend lint: PASS with only pre-existing warnings outside P0.3;
- frontend production build: PASS;
- browser simulation uses a real EventSource stream fixture and proves `snapshot-invalidated` causes a snapshot refetch: **Chromium + WebKit PASS**.

Release discipline:
- no P0.3 GitHub branch push during implementation;
- no P0.3 hosted Preview yet;
- no P0.3 Production deployment yet;
- next gate is one final branch commit + GitHub Actions; if green, exactly one hosted Preview, then one Production release.

Remaining P0.3 work after the Player slice:
- **P0.3D Host SSE** for `GET /api/sessions/{sessionId}/events`;
- **P0.3E external/network load test + SSE connection/reconnect metrics**; in-memory broker fan-out of 500 connections is already covered, but it is not a substitute for infrastructure-level load testing.

---

## P0.4 Production observability

Status: **DONE — backend/platform observability implemented and sandbox-verified; metrics export is opt-in, health is public by default**

### Metrics

HTTP:
- request count
- p50/p95/p99 latency
- 4xx/5xx rate
- per-route latency

Database:
- connection pool active/idle/wait
- slow query count
- query latency where available

Domain:
- active sessions
- active participants
- active matches
- queued match plans
- push subscription count
- push delivery success/failure
- TurnCall created/acknowledged/overdue
- `turn_call_ack_seconds`
- SSE connected clients/reconnects

Frontend:
- production runtime errors
- API failure rate where observable
- PWA install/notification permission state if privacy-safe and intentionally instrumented

### Alert candidates

- 5xx rate > threshold
- p95 latency regression
- DB pool saturation
- push failure spike
- TurnCall overdue spike

---

## P0.5 Realistic load testing

Status: **DONE — repeatable isolated harness + saturation/SSE evidence captured**

### Scenarios

Scenario A:
- 1 host
- 50 players
- 4 courts
- active polling baseline

Scenario B:
- 20 concurrent sessions
- 50 players/session

Scenario C:
- 50 concurrent sessions
- 100 players/session
- TurnCall bursts

Scenario D:
- SSE equivalent after P0.3

### Measurements

- requests/sec
- backend CPU/memory
- DB connections
- p50/p95/p99
- error rate
- push dispatch latency
- TurnCall acknowledgement API latency
- saturation point

### Acceptance

Define limits from measured infrastructure rather than an arbitrary "10k users" number.

### 2026-12-02 evidence

Detailed evidence: `docs/03_TESTING_AND_QUALITY.md`.

Implemented:
- `scripts/load/session-load.mjs` — fixture creation + polling/SSE/TurnCall load runner;
- `scripts/load/load-core.mjs` — scenario definitions, concurrency helpers and percentile/metrics aggregation;
- `scripts/load/load-core.test.mjs` — production guard, scenario scaling, percentiles, concurrency and metrics regression;
- `scripts/load/README.md` — safe execution guide;
- production host guard is enabled by default.

Measured on an isolated 2-vCPU/4-GB sandbox with local PostgreSQL 18:
- Scenario A full, 50 players: 220/220 200, p95 148 ms; synchronized polling still produced Hikari pending 24;
- Scenario B ramp: 250 players p95 316 ms/pending 2; 570 players p95 1.15 s/pending 31; 1,000 players p95 1.29 s/system CPU 99.5%/pending 186;
- Scenario D full: **1,000 Player SSE + 20 Host SSE**, 1,020/1,020 connected, 0 errors, event p95 20 ms, p99 25 ms, Hikari pending 0;
- scaled Scenario C: 12/12 TurnCall ACK, ACK p95 15.9 ms.

Finding:
- polling becomes the bottleneck well before the current SSE connection cap;
- SSE removes continuous DB-pool pressure at the 1,000-player scale in this isolated environment;
- full Scenario C (5,000 players) is intentionally deferred to dedicated production-like staging because Scenario B already reached local saturation.

Next roadmap item: **P1.1 Host Control Center**.

---

# P1 — Host operations and fairness

## P1.1 Host Control Center

Status: **DONE — production release recorded in PR #26**

### One-screen operational summary

- active/idle courts
- current match per court
- next queued match
- waiting players
- longest waiting players
- unacknowledged TurnCalls
- planned matches
- session status
- finance mini-summary

### UX

- prioritize exceptions, not raw tables
- quick actions from each alert
- mobile/tablet responsive
- no duplicate source of truth; cards link to existing controls

### 2026-12-02 implementation evidence

Implemented without adding backend endpoints or duplicating runtime source-of-truth:
- Control Center directly below the Host session header;
- court summary: active / available / unavailable;
- current playing courts;
- waiting-player count + top 3 longest waiting;
- next queued MatchPlan + planned-match count;
- TurnCall exceptions: not acknowledged / overdue;
- finance mini-summary: participant revenue / expense / net;
- session status + operational health badge;
- quick actions scroll/open existing Court Board, People, MatchPlan History and Finance controls;
- Host SSE `TURN_CALL_*` events now invalidate `sessionTurnCalls` immediately; 5-second query polling remains fallback.

Responsive layout:
- desktop: 5 KPI cards + 3 operational detail columns;
- tablet: 2-column KPI layout + stacked details;
- mobile: compact 2-column KPIs with finance full-width and wrapped quick actions.

Sandbox validation:
- Control Center model tests: 2/2 PASS;
- Control Center component test: 1/1 PASS;
- LiveSession regression: 30/30 PASS;
- Host realtime targeted tests: 4/4 PASS;
- full frontend: **57 files / 493 tests PASS**;
- production build: PASS;
- `git diff --check`: PASS;
- lint: PASS with only pre-existing warnings outside P1.1.

Release discipline:
- no branch push occurred during implementation/testing;
- one final branch commit will be used for one hosted Preview;
- merge only after Preview/CI pass;
- one Production deployment after merge.

Next roadmap item after release: **P1.2 Fair-play and workload analytics**.

---

## P1.2 Fair-play and workload analytics

Status: **DONE — merged in PR #27; see PR for release evidence**

Per player:
- matches played
- estimated minutes played
- total/average waiting time
- unique teammates
- unique opponents
- repeated teammate count
- repeated opponent count

Session:
- max/min match-count difference
- wait-time distribution
- fairness score

### Purpose

Make matchmaking quality measurable rather than subjective.

### 2026-12-02 implementation evidence

Implemented as frontend analytics over existing session data; no new backend/API calls:
- per-player completed matches;
- estimated minutes played from PLAYING/COMPLETED match timestamps;
- estimated total/average waiting time from check-in, match timeline, current waiting state and total paused seconds;
- unique teammates/opponents and repeat counts from started doubles compositions;
- session min/max/spread of completed match counts;
- wait distribution P50/P95;
- transparent fairness score when enough match data exists.

Fairness score formula:
- 40% workload balance: `100 × (1 - (maxMatches - minMatches) / maxMatches)`;
- 40% wait balance: `100 × (1 - (maxWait - minWait) / maxWait)`;
- 20% diversity: mean unique/occurrence ratio across teammate and opponent assignments;
- score is not shown when no match has started or diversity data is unavailable.

UI:
- `Công bằng & tải chơi` panel directly after Host Control Center;
- fairness score + workload/wait/diversity KPI cards;
- horizontally scrollable per-player workload table;
- explicit methodology/limitations disclosure;
- Control Center quick action `Công bằng` scrolls to the panel;
- responsive KPI layout for tablet/mobile.

Data limitation handled explicitly:
- backend currently does not persist each historical waiting interval as a dedicated event;
- play/wait minute fields are therefore labeled estimates and are intended for within-session comparison, not absolute timesheets.

Sandbox validation:
- analytics model: 2/2 PASS;
- analytics panel component: 1/1 PASS;
- LiveSession + Control Center targeted regression: 31/31 PASS;
- full frontend: **59 files / 496 tests PASS**;
- lint: PASS with only pre-existing warnings outside P1.2;
- production build: PASS;
- `git diff --check`: PASS.

Release discipline:
- implementation/testing completed before any branch push;
- one final branch commit will create one hosted Preview;
- merge only after Preview/CI pass;
- one Production deployment after merge.

Next roadmap item after release: **P1.3 Reconnect and offline UX**.

---

## P1.3 Reconnect and offline UX

Status: **DONE**

- explicit offline banner
- "last updated" timestamp
- exponential retry
- stale-data indicator
- no stale turn alert replay
- reconnect event baseline
- manual retry
- terminal-session polling stop

### 2026-12-02 implementation

P0.3 already provided the transport safety needed by this item: SSE reconnect with exponential backoff, polling fallback, fresh reconnect baseline, stale-turn replay prevention and terminal-session polling/SSE shutdown. P1.3 adds the missing user-facing connection state without duplicating that transport logic.

Implemented:
- shared Host + Player connectivity banner;
- browser online/offline event tracking;
- explicit `Mất kết nối mạng` cached-data state;
- `Đã kết nối lại` synchronization notice after online recovery;
- latest successful query timestamp displayed as `Cập nhật gần nhất`;
- realtime-connected state that does **not** falsely become stale just because no event has happened recently;
- stale indicator only when the browser is online, the session is active, realtime is disconnected, and the last successful update is older than 20 seconds;
- background-query failure state keeps the last successful data visible;
- manual `Thử đồng bộ lại` button only when retry is useful;
- no retry button while the browser is actually offline;
- terminal sessions show a final-update timestamp and never report stale;
- Host `useLiveSessionData` and Player snapshot state now expose `lastUpdatedAt` + `realtimeConnected`;
- removed duplicate Host/Player background-warning UI in favor of one consistent banner.

Sandbox validation:
- connectivity banner behavior: **5/5 PASS**;
- Player snapshot / Host data / Host + Player page targeted regression: **86/86 PASS** plus banner = **91/91 PASS**;
- full frontend Vitest: **60 files / 501 tests PASS**;
- production build: PASS;
- lint: PASS with only pre-existing warnings outside P1.3;
- `git diff --check`: PASS.

Important correctness rule:
- staleness is not derived from timestamp age alone while SSE is connected; a quiet but healthy realtime connection is treated as healthy.

Release discipline:
- no hosted Preview was required during implementation;
- next: one final branch commit, one hosted Preview, merge only after CI + Preview pass, then one Production deployment.

### Release evidence

- PR #28 final head: `abc3869d92f0e0fcefbfca5b9ed12af2f2158cb5`.
- Preview `dpl_FAoQztw6M7Vf1b8EaDuWdPZxtYJW`: READY; hosted Host/Player smoke PASS.
- Final CI run `46825976583`: frontend **501/501 PASS**, backend regressions PASS, Chromium/WebKit PASS.
- Merge/main: `1081a451cb904418033777aa3eebebe14b59dca8`.
- Production `dpl_CbFPzQZ2jXVhas3ZdXPpAAoReMvc`: READY; canonical Host/Player smoke PASS; no runtime errors.
- Release discipline: exactly one Preview + one Production; no retry/redeploy.

---

## P1.4 Audit log

Status: **DONE — merged and production release verified in PR #29; physical UAT remains separate**

Track host mutations:
- player replacement
- court changes
- match start/cancel/finish
- match-plan edits
- participant status changes
- finance edits

Record:
- actor
- timestamp
- entity
- action
- previous state
- new state

Future-ready for authentication even if actor identity is initially session/operator-based.

### 2026-12-02 implementation

Architecture:
- append-only PostgreSQL table `session_audit_events`;
- Flyway V15 installs one trigger function plus table-specific triggers;
- audit insert runs in the **same transaction** as the operational mutation, so rolled-back mutations cannot leave false audit rows;
- action is inferred from authoritative database transitions, covering controller/service and internal mutation paths consistently;
- actor fields are future-ready through PostgreSQL settings `app.audit_actor_type` / `app.audit_actor_ref`; current fallback is `HOST_RUNTIME`;
- read API: `GET /api/sessions/{sessionId}/audit-events?limit=...`, newest first, default 100, max 200.

Mutation coverage:
- Session start/complete/cancel;
- Participant check-in/resume/pause/play/leave;
- Court add/enable/disable;
- Match court change/start/complete/cancel;
- active-match player replacement;
- MatchPlan create/move/enqueue/start/cancel/reorder/update;
- Session finance and shuttle-item add/update/remove.

Privacy/security:
- `personal_access_token` is stripped inside PostgreSQL before participant before/after JSON is persisted;
- audit storage does not subscribe to Player identity/phone-table changes;
- Host UI renders only an explicit allow-list of operational fields and never dumps raw JSON;
- Player credentials/phone therefore stay outside the audit display boundary.

Host UX:
- Control Center quick action `Nhật ký`;
- lazy query only while the panel is opened;
- newest 100 events first;
- Vietnamese action/entity labels;
- concise allow-listed before → after diffs;
- manual refresh plus clear loading/empty/error states;
- actor label `Host / hệ thống phiên` until authenticated actor identity becomes available.

Sandbox validation:
- Java 25 main + testCompile + package: PASS;
- V1 → V15 applied cleanly on local PostgreSQL 18: PASS;
- direct trigger smoke recorded `COURT_ADDED`, `PARTICIPANT_CHECKED_IN`, `MATCH_STARTED`, `SESSION_FINANCE_UPDATED`;
- participant before/after snapshots confirmed **no `personal_access_token`**;
- targeted frontend audit/API/Host tests: **34/34 PASS**;
- full frontend Vitest: **62 files / 504 tests PASS**;
- frontend production build: PASS;
- lint: PASS with only pre-existing warnings outside P1.4;
- `git diff --check`: PASS.

CI gate:
- compatibility workflow path filters include audit source/migration/tests;
- final PR must run `SessionAuditIntegrationTest` with PostgreSQL Testcontainers to verify Flyway V15, action classification and credential sanitization.

Release discipline:
- implementation has not created a hosted Preview;
- next: final PR SHA → exactly one Preview → CI/Preview pass → one merge → one Vercel Production + one automatic Render deployment.

---

# P2 — Product differentiation

## P2.1 Explainable smart matchmaking

Status: **MERGED — CI, Preview HTTP smoke and production frontend smoke PASS; backend/functional acceptance pending**

Candidate scoring inputs:
- rating balance
- waiting time
- matches played
- teammate diversity
- opponent diversity
- buddy preference
- recent rematch penalty

### Requirement

Every recommendation should expose a human-readable reason, for example:

> Balanced rating, all four players have waited at least 12 minutes, and no teammate pair is repeated from the previous two matches.

### Safety

Host remains final decision-maker.

### Explainability-first implementation — 2026-12-02

The existing v6 engine already uses the intended fairness signals as a deterministic lexicographic decision sequence. P2.1 therefore does **not** introduce a synthetic weighted score or change selection behavior in the first release.

Added evidence to each recommendation:
- skill-level spread of the selected quartet;
- spread in completed match counts inside the session;
- selected buddy-pair count;
- immediate-quartet-repeat flag;
- teammate repeat count;
- opponent repeat count;
- team rating difference;
- oldest selected waiting duration;
- explicit versioned criterion priority order.

Host UI now renders a `Vì sao đề xuất này?` section using those exact engine facts. The engine version remains `fairness-anchor-buddy-level-session-count-diversity-rating-sum-v6`; its comparator and hard buddy/oldest-waiting constraints remain unchanged.

Sandbox evidence before final push:
- frontend targeted recommendation/global/queue tests: **28/28 PASS**;
- full frontend: **62 files / 504 tests PASS**;
- frontend lint: PASS with pre-existing warnings only;
- frontend production build: PASS;
- backend Java 25 package/testCompile: PASS;
- core engine/controller/buddy/acceptance suite: **65/65 PASS**;
- all non-Docker matchmaking tests: **165 PASS**, zero assertion failures;
- 5 PostgreSQL/Testcontainers integration tests are BLOCKED-SANDBOX because Docker is unavailable and are required in the final GitHub Actions gate;
- `git diff --check`: PASS.

Release discipline:
- finish browser simulation and final CI before deployment;
- one final hosted Preview only;
- merge only after Preview + CI pass;
- one automatic Vercel Production + one automatic Render deployment after merge.

---

PR #30 merged into main at `a56e3bd89dbc7d1f4bf5a4364efc270ff2aa369a`. Exact-head CI [46834272434](https://github.com/vonghiazzz/sports-session-platform/actions/runs/46834272434) PASS; Vercel Preview `dpl_G2gxTzANXPYzm2is8JgbmTyJFY8p` READY, `/` and `/player-app` returned HTTP 200. Vercel production `dpl_EpnsKrb7NCjBaFaGzhcjvnFwJGVV` READY for merge SHA; canonical `/` and `/player-app` returned HTTP 200. Render deployment and production functional matchmaking acceptance remain UNVERIFIED; Render connector requires workspace confirmation. No production data was changed by these smoke checks.

## P2.2 Finance settlement and inventory

Status: **IN_PROGRESS — Phase B2A shuttle inventory snapshot**

Phase A scope:
- participant-level amount owed / amount paid;
- derived payment status;
- total collected / outstanding amount;
- finance closeout with outstanding-balance guard;
- closed finance becomes immutable;
- PostgreSQL migration + integration gate;
- backward-compatible save contract when participant payments are omitted.

Phase A: **PRODUCTION_VERIFIED**
- merged PR #32 at `8bdcc47bfbdebfc345ea353cd07e68c4139e239f`;
- exact-head CI run `46840805824` PASS;
- Preview `dpl_GKzRCG7tAHcPAQy8xj1fAmQoiaBg` READY;
- Vercel production `dpl_9vKAXvVDenJRgfNf8ZWPSoMHMpyH` READY;
- Render `dep-dc7tc8rbc2fs738ca2gg` LIVE;
- Flyway V16 applied successfully from V15;
- production error/fatal scan: 0.

Phase B1: **PRODUCTION_VERIFIED**
- merged PR #33 at `f6c013c40b53cccd479495aa729e692c0f31392e`;
- exact-head CI run `46843248647` PASS;
- Preview `dpl_Gv9L1UFxJcf9mvPdjgVUazJDrZFp` READY;
- Vercel production `dpl_3cdyxjxPxfoLkzTxAkfEg5ecTCuS` READY;
- Render `dep-dc7tjvou01pc73aqr7n0` LIVE;
- Flyway V17 applied successfully from V16;
- Spring/Tomcat startup clean; post-cutover `http_5xx=0`;
- production error/fatal scan: 0;
- direct read-only catalog GET from the assistant tool network was UNVERIFIED because the tool could not resolve/access onrender.com; CI Testcontainers + MockMvc contract remained PASS.

Phase B2A: **PRODUCTION_VERIFIED**
- optional opening/closing shuttle inventory snapshot per Finance shuttle row;
- usage is derived as opening minus closing pieces;
- existing manual used-pieces flow remains backward-compatible;
- V18 additive migration + PostgreSQL/UI gates.

Phase B2B: **TESTING**
- shuttle cost per match uses only MatchResponse.status = COMPLETED as the denominator;
- shuttle cost per player uses the real session participant set already loaded by Live Session, not manually entered male/female counts;
- zero-match and zero-participant cases render explicit unavailable states instead of dividing by zero;
- exportable settlement summary is generated client-side as UTF-8 BOM CSV from the current Finance draft/snapshot;
- CSV contains finance summary, derived unit costs, shuttle detail including inventory evidence when present, and participant payment detail;
- no database migration or backend API contract is added for these derived/export-only concerns.

Already completed in Phase A and must not be reimplemented:
- participant payment status;
- amount owed/paid;
- session closeout.

---

## P2.3 QR scanner improvements

Status: **PRODUCTION_VERIFIED**

Release evidence:
- PR #38 merged as `75f8b1f25bdf3fe98853d81422660322e3ba68b5`;
- code head `1781477db347d1de9ad3efefe295e752fce5bc5e`, Actions `46855183040`: backend full regression, frontend lint/tests/build and Chromium+WebKit all PASS;
- exactly one Preview `dpl_CCFx8ySXsnMSGUuTu5QTpZ4AJ6jt`: READY; Host/Player/bundle smoke PASS;
- production `dpl_29QissAsT2Ggju2L15RZUfPFVpUn`: READY; Host/Player HTTP 200, Player manifest correct, QR feature markers present, runtime errors 0;
- Render backend remained LIVE on `dep-dc7ugp9srm7s73an27u0` because P2.3 had no backend delta;
- physical iPhone camera/torch/photo-library acceptance remains **UNVERIFIED-DEVICE**.

Implemented:
- decode throttle 100 ms (~10 FPS);
- camera selector + rear-camera fallback;
- progressive torch support;
- photo-library scan;
- manual same-origin Player View link/path;
- haptic success and 1.5-second duplicate debounce;
- explicit iPhone/iPad and Android permission recovery;
- no QR auto check-in or backend mutation.

---

## P2.4 Session report/export

Status: **PRODUCTION_VERIFIED — PR #39 merged; exact merge SHA live on Vercel; backend unchanged**

First-release scope:
- read-only end-of-session summary over authoritative Session data;
- attendance and participant state;
- completed Match results with teams, winner and optional scores;
- rating changes from existing Player rating history, filtered strictly by completed Match IDs belonging to the Session;
- Fair-play Analytics reuse for workload, wait and diversity metrics;
- Session Finance summary and shuttle usage from the existing Finance endpoint;
- broad CSV export for operational analysis;
- browser print view suitable for save/print workflows;
- explicit unavailable/partial-data states instead of fabricated values.

Architecture boundary:
- no new backend endpoint, database table or persisted report snapshot;
- no change to rating, matchmaking, fairness or finance calculation semantics;
- report is assembled only while Host opens it, so rating-history reads are on-demand rather than part of the normal Live Session polling loop;
- existing P2.2 finance CSV remains the finance-reconciliation export; P2.4 adds a broader cross-domain Session report CSV;
- PDF generation remains deferred; the first release target is print + CSV.

Implementation candidate:
- `SessionReportPanel.tsx`;
- `sessionReportModel.ts`;
- `sessionReportExport.ts`;
- model/export/component tests;
- Host Live Session entry button and print/report CSS.

Release evidence:
- exact-head code `189c822791fa823dece2c8d4aebd10877ebecf53`, Actions `46857530354`: frontend lint/full tests/build PASS, Chromium+WebKit PASS, backend full regression PASS;
- two same-SHA Preview records (`dpl_AKV2HNZa4jvtV1dHRwkFwA5eNURd`, `dpl_5TLsKexRAZTUhbuK8jpxgfFjrfs6`) were created by a manual/automatic deployment race; both READY; smoke used `dpl_AKV2HNZa4jvtV1dHRwkFwA5eNURd` and Host/Player routes HTTP 200, Player manifest correct, report bundle markers PASS; no further Preview is permitted for this batch;
- PR #39 merged as `4f257a835d64eeb55e0f565ddde39dbf3c9f85c4`; final-head CI `46858401930` PASS; Vercel production `dpl_HsNCqFZVyasSt9X3Kp6777V9Cr3q` READY for the exact merge SHA; checked runtime errors were 0; Render remained LIVE on `dep-dc7ugp9srm7s73an27u0` because P2.4 has no backend/schema/API delta; Flyway remains V18.

---

---

## Earlier feature coverage and backlog (historical audit; reconcile before execution)

## 8. Feature Status Matrix

| Capability | Backend | Frontend | Overall | Notes |
| --- | --- | --- | --- | --- |
| Create Player | DONE | DONE | DONE | SkillLevel 14 mức; tạo mới phải chọn trình rõ ràng, không mặc định TB |
| Global Player Code V1 | DONE | DONE | DONE | Global display/search code; UUID vẫn canonical |
| Session-local completed Match count visibility | N/A | DONE | DONE | People rows hiển thị count từ authoritative Match collection |
| Player Session View manual refresh | N/A | DONE | DONE | Bổ sung refetch chủ động, giữ polling/read-only |
| Recommendation refresh wording clarification | N/A | DONE | DONE | Recompute dùng “Cập nhật đề xuất”, không hứa phương án khác |
| Create Venue | DONE | DONE | DONE | Có trong Session Setup |
| Create Court | DONE | DONE | DONE | Tạo physical Court trong Setup hoặc Control Room |
| Create Session | DONE | DONE | DONE | Setup UI không cần Swagger |
| Session Discovery / Resume | DONE | DONE | DONE | Home list và mở lại bằng Session UUID |
| PLANNED Session Recovery Start V1 | DONE | DONE | DONE | Start tại Session page bằng API lifecycle hiện có |
| Add Participant | DONE | DONE | DONE | Allocate lúc Setup |
| Add Court | DONE | DONE | DONE | Allocate lúc Setup |
| Start Session | DONE | DONE | DONE | Normal path trong Setup |
| Complete Session | DONE | DONE | DONE | Control Room có confirmation |
| Cancel Session | DONE | DONE | DONE | Control Room có confirmation |
| Runtime Add Participant | DONE | DONE | DONE | Thêm existing eligible Player |
| Runtime Add Court | DONE | DONE | DONE | Chọn existing Court hoặc tạo physical Court rồi allocate |
| Runtime Create Physical Court V1 | DONE | DONE | DONE | Hai API tuần tự, có recovery khi allocation thất bại |
| Check-In | DONE | DONE | DONE | Host desk và People action |
| Buddy Pair | DONE | DONE | DONE | Create/remove, có matchmaking invariant |
| Manual Match | DONE | DONE | DONE | Backend create vẫn tồn tại; Host UI giữ start/cancel/complete recovery cho Match hiện có |
| Matchmaking | DONE | DONE | DONE | Generate, dismiss và queue; accept/start API vẫn tồn tại nhưng không còn là primary Host action |
| MatchPlan Queue | DONE | DONE | DONE | Per-court queue và điều phối plan |
| Host Match Placement Simplification | N/A | DONE | DONE | Hai entry point chính hội tụ vào MatchPlan Queue |
| Manual MatchPlan Buddy Consistency | DONE | DONE | DONE | Server reject split Buddy; editor hiển thị Buddy và chặn submit sai team |
| Deployment Readiness | DONE | DONE | PARTIALLY VERIFIED | Render backend health 200; URL Vercel và Supabase chưa được xác minh độc lập |
| EOP IAM Integration Architecture | NOT IMPLEMENTED | NOT IMPLEMENTED | AUDITED / DESIGNED | Contract, tenancy, role/scope và roadmap tại `docs/02_SYSTEM_ARCHITECTURE.md` |
| Complete/Cancel Match | DONE | DONE | DONE | Manual và recommendation Match |
| Personal Link | DONE | DONE | DONE | Opaque token được cấp theo participant |
| QR | DONE | DONE | DONE | QR mở personal read-only page |
| Player Session View | DONE | DONE | DONE | Hỗ trợ toàn bộ participant runtime states |
| Player Push Subscription Persistence | DONE | DONE | VERIFIED LOCALLY | Tùy chọn qua đường dẫn cá nhân, lưu theo SessionParticipant UUID. |
| Player Turn Web Push | DONE | DONE | VERIFIED LOCALLY | Gửi sau commit. Chrome thực nhận thông báo đúng sân, người chơi đang chờ không nhận. Mặc định tắt trên backend. |
| Player Turn Notification Click | DONE | DONE | VERIFIED LOCALLY | Chrome thực nhận đường dẫn riêng của hai người chơi. Kiểm thử worker xác nhận mở hoặc chuyển tiêu điểm đúng tab. Thao tác nhấn thông báo hệ điều hành cần kiểm thử thủ công. |
| Foreground Player Turn Alert | N/A | DONE | VERIFIED LOCALLY | Cảnh báo một lần theo Match UUID. Tải lại trong lúc đang chơi không phát cảnh báo. Âm thanh và rung thực tế trên thiết bị cần xác minh thủ công. |
| Next Match Alert | N/A | DONE | VERIFIED LOCALLY | Dùng vị trí hàng chờ từ API và chống trùng theo MatchPlan trong trình duyệt. Kiểm tra Chrome với dữ liệu fixture. |
| Turn Call + ACK + Arrival | DONE | DONE | STAGING/BROWSER PASS / PHONE PENDING | DB-backed reminder, token-scoped ACK, Session-scoped ARRIVED và 30-second overdue; staging V10.1 và hosted browser E2E PASS, real-phone reminder smoke chưa hoàn tất. |
| Host Vietnamese UI | N/A | DONE | DONE | Thuật ngữ hiển thị đã được Việt hóa nhất quán; giữ QR theo cách dùng tự nhiên |

## 9. Host UI Capability Checklist

- [x] Start Session
- [x] Complete Session
- [x] Cancel Session
- [x] Runtime Add Participant
- [x] Runtime Add Court
- [x] Runtime Create Physical Court V1
- [x] Setup without Swagger
- [x] Session Discovery / Resume
- [x] PLANNED Session Recovery Start V1
- [x] Vietnam timezone
- [x] Host Check-In Desk
- [x] Personal Link
- [x] QR Personal Link
- [x] Vietnamese terminology polish
- [x] Rating uncertainty explanation / history presentation
- [x] Session → Home navigation
- [x] Global Player Code V1 cho duplicate-name selection
- [x] Session-local completed Match count visibility
- [x] Player Session View manual refresh
- [x] Recommendation refresh wording clarification
- [x] Host Match Placement Simplification
- [x] Manual MatchPlan Buddy Consistency

## 16. Current Work

**Current Work: PUSH-09 — local/staging/browser QA PASS; real-phone reminder acceptance pending; production NO-GO**

PUSH-09 đã triển khai Turn Call, ACK, ARRIVED, DB scheduler và migration V10.1. Full backend 684 và frontend 467 tests, lint/build, Render staging V10 → V10.1, Vercel Preview và hosted browser ACK/OVERDUE/ARRIVED E2E đều PASS. Còn phải hoàn tất real-phone T0/T5/ACK reminder UAT. PUSH-08 vẫn chưa được đánh dấu hoàn tất vì click routing và recipient isolation cần bằng chứng riêng.

IAM integration remains paused during this UAT readiness slice. Current product
scope remains `BADMINTON` + `DOUBLES` only.

## 17. Next Recommended Work

1. **Chạy real-phone reminder UAT trên Match staging đã chuẩn bị: T0, T5, ACK dừng.**
2. **Ghi kết quả thiết bị thật vào PUSH-09; chỉ PASS khi receipt và ACK suppression được xác nhận.**
3. **Không merge/rebase main, không xử lý conflict PR #3 và không deploy production trong PUSH-09.**

## 18. Deferred / Not Now

- `SINGLES`.
- Player self check-in.
- QR auto check-in.
- Auth redesign.
- Token rotation, expiry hoặc revocation.
- WebSocket/realtime infrastructure, trừ khi requirement tương lai chứng minh polling hiện tại không đủ.

## 20. Obsolete Backlog

Các item sau đã được source/test/UI xác nhận **DONE** và không còn là current backlog:

- Session Start / Complete / Cancel UI.
- Runtime Add Participant / Runtime Add Court.
- Full Session Setup UI không cần Swagger.
- Vietnam timezone handling.
- Buddy Pair backend và Host UI.
- Session Participant Code backend và Host UI.
- Manual Match runtime và frontend lifecycle.
- Matchmaking recommendation, stale protection và Queue; accept/start backend vẫn được giữ.
- MatchPlan Queue và Court Queue UI.
- Host Match Placement Simplification với hai primary entry point hội tụ vào Queue.
- Manual MatchPlan Buddy consistency ở backend và Host queue editor.
- Player Session View.
- Personal random token, Host personal link và QR personal link.
- Host Check-In Desk và Host manual check-in.
- Session Discovery / Resume V1 với deterministic backend ordering.
- PLANNED Session Recovery Start V1 tại Session page.
- Runtime Create Physical Court V1 với partial-failure recovery.
- Global Player Code V1 với duplicate-name-safe selectors.
- Session-local completed Match count visibility.
- Player Session View manual refresh.
- Recommendation refresh wording clarification.

Không chuyển các item này trở lại `Current Work` nếu chưa có regression hoặc requirement mới được source chứng minh.

## 21. Known Gaps / Caveats

- Manual browser acceptance là bước verification, không phải missing feature.
- PUSH-09 thay hàng đợi Turn Call chỉ-in-memory bằng lịch DB bền vững. Một process crash sau khi claim nhưng trước provider send có thể bỏ lỡ riêng một send opportunity; lần due kế tiếp vẫn được DB khôi phục cho tới T30. Match vẫn ở trạng thái đã commit.
- Host Match Placement Simplification đã hoàn tất; tiếp tục manual browser acceptance trước release checkpoint.
- Player self check-in và QR auto check-in không được triển khai và không phải current requirement.
- Render backend đã phản hồi health 200 ngày 2026-09-22. Repository không chứng minh URL Vercel production và health response không xác minh Supabase độc lập; hai phần này vẫn cần kiểm tra trước Host UAT.
- EOP IAM integration vẫn paused và không thuộc Production UAT Readiness slice này; Authentication chưa `DONE`.

## 22. How To Use This Document

Trước mỗi feature mới:

1. Đọc tài liệu này.
2. Audit source liên quan.
3. Xác nhận feature chưa `DONE`.
4. Cập nhật `Current Work`.
5. Implement một coherent slice.
6. Chạy focused verification.
7. Chỉ chạy full checkpoint khi phù hợp.
8. Cập nhật Feature Status.
9. Cập nhật Remaining Gaps / Next Recommended Work.
10. Commit/push feature cùng project-state update khi phù hợp.


---

## Player notification requirements and acceptance criteria (PUSH-00–08; historical phase specification)

# Player Turn Push Notification — Implementation Status & Phase Gates

## Current scope and handoff — 2026-12-02

PUSH-00–09 sections below retain their original implementation and release checkpoints; they are historical evidence, not the latest overall project status. Current work is tracked in [optimization roadmap](./01_MASTER_PLAN.md). P0.2 migrated Player View to snapshot v2; P0.3 added post-commit Player/Host SSE invalidation, reconnect baseline, duplicate suppression and polling fallback. See PR [#21](https://github.com/vonghiazzz/sports-session-platform/pull/21), [#22](https://github.com/vonghiazzz/sports-session-platform/pull/22), [#28](https://github.com/vonghiazzz/sports-session-platform/pull/28). Web Push and iPhone PWA remain separate required capabilities: SSE is foreground realtime, not a replacement for OS notifications. P1.3 adds connectivity UI; preserve the no-stale-turn-alert invariant. The existing physical-device acceptance evidence must not be replaced by browser simulations. Re-run device-specific acceptance when changing Push, PWA routing, permissions or TurnCall. Refer to [iPhone fix](./02_SYSTEM_ARCHITECTURE.md) and [UAT checklist](./03_TESTING_AND_QUALITY.md).


> Canonical execution/status document for the Sports Session & Player Management Platform player turn notification work.
>
> Repository: `vonghiazzz/sports-session-platform`
>
> Scope: `BADMINTON + DOUBLES` only.
>
> Last initialized: 2026-11-28.

## 1. Goal

Allow a player who opened their personal Session page from the Host QR/personal link to opt in to turn notifications.

Expected MVP behavior:

```text
Host starts an authoritative Match
        ↓
Backend confirms Match = PLAYING
        ↓
Notify the 4 SessionParticipants
        ↓
Player receives OS Web Push notification
        ↓
"Tới lượt bạn"
        ↓
Tap notification
        ↓
Open/focus the same read-only Player Session View
```

When Player Session View is already foregrounded, the web app may additionally play a local chime/vibration after the user has explicitly enabled notifications.

This work must not turn the Player page into a mutation surface for Session business state.

## 2. Non-Negotiable Engineering Boundaries

- Work **ONLY** in the Sports repository.
- Do **NOT** open, modify, commit, fetch, merge, or push IAM/EOP repositories for this feature.
- Current product scope remains `BADMINTON + DOUBLES`.
- Do **NOT** implement `SINGLES`.
- Host remains authoritative for Check-In and Match lifecycle.
- Player Session View remains read-only for Sports business state.
- QR/personal link remains a read-only entry point.
- Player UUID remains the canonical global Player identity.
- SessionParticipant UUID remains the canonical identity inside a Session.
- `playerCode` and `participantCode` remain display/search identifiers only.
- `personalAccessToken` remains an opaque external locator; it is not a Player/Participant business identity.
- Backend business transitions remain authoritative.
- Existing Flyway migrations `V1–V10` are **IMMUTABLE**.
- Any schema change must use the next available migration version **after PUSH-00 confirms the current migration head in source**.
- Do not weaken existing Match, MatchPlan, Buddy Pair, Court, Session, or Participant invariants.
- Push delivery failure must not roll back a successfully committed Match lifecycle transition.
- Never put Web Push private keys or database secrets in frontend/Vite variables.

## 3. Status Vocabulary

Each phase must be exactly one of:

- `NOT_STARTED`
- `IN_PROGRESS`
- `PASS`
- `BLOCKED`

A later phase must not start until all required earlier phases are `PASS`.

If a phase finds a P0 blocker, mark the phase `BLOCKED`, record the evidence, fix it in the same phase, and only change to `PASS` after verification.

# PUSH-00 — Architecture & Source Audit

## Objective

Identify exact integration points before editing code.

## Required audit

Trace, with file/class/function names:

1. `/player-session/:token` route and token resolution.
2. SessionParticipant UUID use in Player Session View.
3. Personal-access backend controller/application/repository path.
4. MatchPlan Start path.
5. Match Start lifecycle transaction.
6. Exact point where Match becomes `PLAYING`.
7. Exact point at which the transaction is known to have succeeded.
8. Current frontend application bootstrap.
9. Existing service-worker/PWA code, if any.
10. Existing frontend API client conventions.
11. Existing error/loading/permission UI patterns.
12. Current Flyway migration head in source.
13. Test layout for backend and frontend.
14. Production config affecting service worker, HTTPS, Vercel SPA routing, and API origin.

## Required decisions from audit

The report must explicitly state:

```text
Player token controller:
Player token application service:
SessionParticipant identity source:
MatchPlan start controller:
Match start application service:
Authoritative PLAYING transition:
Post-commit notification hook strategy:
Frontend bootstrap:
Service worker current state:
Next Flyway version:
Target backend test classes:
Target frontend test files:
```

## Tests

No full suite.

```bash
git status --short
git branch --show-current
git log -5 --oneline
git diff --check
```

Do not edit production code during PUSH-00.

## PASS gate

PUSH-00 is PASS only when all required integration points above are identified from source and there is no unresolved architectural guess.

# PUSH-01 — PWA + Service Worker Foundation

## Objective

Add the minimum web-app/service-worker foundation required for Web Push.

## Allowed scope

- Web app manifest.
- Service worker.
- Registration/bootstrap.
- Required public icons/metadata.
- Vercel-compatible static asset handling.

Do not add backend push persistence or notification trigger yet.

## Required verification

```bash
cd frontend
npm test -- --run
npm run lint
npm run build
```

Manual/browser acceptance:

- Manifest loads.
- Service Worker registers.
- Existing Home/Host routes still load.
- Existing `/player-session/:token` behavior is not regressed.
- Direct SPA refresh still works on Vercel-compatible routing.
- No secret is bundled.

## PASS gate

PWA/service-worker foundation is working and current application behavior is unchanged.

# PUSH-02 — Explicit Permission + Browser PushSubscription

## Objective

Allow a Player to explicitly opt in from Player Session View.

## UX

Use an explicit user action such as:

```text
🔔 Bật thông báo tới lượt
```

Do not request notification permission automatically on page load.

## Required browser behavior

- Detect support.
- Request notification permission only after explicit click.
- Register/create PushSubscription.
- Use only a **public** VAPID key in frontend configuration.
- Handle `default`, `granted`, `denied`, and unsupported states.
- Repeated enable action must not create uncontrolled duplicate subscriptions.

## Required targeted tests

- permission default.
- granted.
- denied.
- unsupported browser.
- service worker unavailable.
- subscription creation success.
- subscription creation failure.
- existing subscription reuse/idempotency behavior.

## PASS gate

A supported browser can produce a valid PushSubscription through explicit Player action.

# PUSH-03 — Backend Push Subscription Persistence

## Objective

Persist browser subscriptions safely and associate them with the correct SessionParticipant/device.

## Schema

`V10__create_player_push_subscriptions.sql` creates
`sports_private.player_push_subscriptions`. The UUID primary key identifies the
subscription and `session_participant_id` references `session_participants.id`.
The row holds the endpoint, `p256dh`, `auth`, and creation and update timestamps.

## API shape

```text
POST /api/player-session-access/{token}/push-subscriptions
{ "endpoint": "https://...", "keys": { "p256dh": "...", "auth": "..." } }
```

The server resolves the token to the participant UUID. Successful creates and
updates return `204 No Content`. A different participant claiming an existing
endpoint receives `409 Conflict`. Invalid requests return `400` and an unknown
token returns `404` using the standard API error body.

The server resolves:

```text
personalAccessToken
→ SessionParticipant
→ subscription
```

## Required targeted tests

- valid token saves subscription.
- invalid token rejected.
- malformed payload rejected.
- same endpoint is idempotent/upserted safely.
- participant/device association is correct.
- another participant cannot mutate unrelated subscription.
- repository/JPA mapping + Flyway integration passes.

Run a full backend verification once at the final checkpoint of this phase if schema/application code changed materially.

## PASS gate

Subscription persistence is correct, tested, and no notification is sent yet.

# PUSH-04 — "Tới lượt" Push on Authoritative Match Start

## Objective

Send turn notification only after a Match has successfully become authoritative `PLAYING`.

## Required lifecycle

```text
Host starts MatchPlan/Match
        ↓
backend validates invariants
        ↓
Match = PLAYING
        ↓
transaction succeeds
        ↓
notify the 4 SessionParticipants
```

Do not send before the authoritative transition succeeds.

Push failure must not roll back a successful Match transition.

## Required targeted tests

- exactly the 4 Match participants are targeted.
- participant without subscription is skipped safely.
- one failed endpoint does not stop other deliveries.
- expired/invalid push endpoint is handled safely.
- failed Match start sends zero notifications.
- duplicate/replayed mutation does not generate uncontrolled duplicate pushes.
- unrelated lifecycle transitions do not send `PLAYER_TURN`.
- push provider/network failure does not roll back Match state.

## PASS gate

Fake/stub WebPushGateway tests pass, then one real browser push test passes.

# PUSH-05 — Notification Click Opens Correct Player View

## Objective

Make the OS notification actionable.

On notification click:

1. Prefer focusing an existing Sports window containing the correct Player View.
2. Otherwise open the correct personal Player Session route.

## Required tests

- existing tab → focus/reuse.
- no tab → open new Player View.
- valid route → correct Player Session.
- stale/old notification fails safely.
- no Player business-state mutation occurs.

## PASS gate

Clicking a real notification reliably returns the Player to their read-only Session page.
When the test environment cannot click native OS notifications, record physical-device click acceptance as pending. The implementation checkpoint requires passing worker click tests, live push delivery, and read-only route verification.

# PUSH-06 — Foreground Sound + Vibration

## Objective

When Player Session View is already foregrounded, provide a stronger local alert.

## Requirements

- Explicit notification opt-in interaction may be used to unlock browser audio.
- Use a short local chime.
- Use `navigator.vibrate` only when supported.
- Do not attempt to bypass OS silent/DND settings.
- Background behavior remains Web Push/system notification.

## Required tests

- foreground transition → one local alert.
- no duplicate sound from repeated polling of same state.
- permission denied → no crash.
- unsupported audio/vibration → graceful fallback.
- background flow remains Web Push.

## PASS gate

Foreground Player receives one clear alert for the relevant transition without repeated polling spam.

# PUSH-07 — "Sắp tới lượt" Queue Notification

## Objective

Notify a Player when their MatchPlan becomes the next queued Match for a Court.

Trigger only on an authoritative transition such as:

```text
position != 1
→ position = 1
```

Do not send on every polling refresh.

Event concepts:

- `NEXT_MATCH`
- `PLAYER_TURN`

## Required tests

- transition into first queue position sends once.
- staying first during polling/re-read does not resend.
- reorder away then later back to first follows the chosen dedupe rule.
- cancelled/stale MatchPlan does not notify incorrectly.
- correct participant set is used.

## PASS gate

Preparation notification is useful and deduplicated.

# PUSH-08 — Production Device & Real Session UAT

## Objective

Verify the complete player-notification story on production.

## Minimum devices

- Android Chrome.
- iPhone Safari/Home Screen PWA where Web Push requirements are satisfied.
- Desktop Chrome/Chromium.
- Host device controlling Match lifecycle.

## Minimum Session scenario

```text
8 players
2 courts

P1 P2 P3 P4 → first Match
P5 P6 P7 P8 → waiting/next
```

Verify:

- Starting first Match notifies only P1–P4 with `PLAYER_TURN`.
- P5–P8 do not receive first-turn alert.
- Complete first Match.
- Start next Match.
- Correct next 4 receive `PLAYER_TURN`.
- Notification click opens correct Player View.
- Locked/background device receives system notification where supported.
- Foreground Player receives local chime after opt-in.
- Permission denied path remains usable.
- Expired subscription does not break Match start.

## PASS gate

No P0/P1 issue remains in the notification flow.

## Future security and commercial readiness

IAM integration design and eight implementation slices are in [System Architecture](./02_SYSTEM_ARCHITECTURE.md). Do not treat token-scoped Player access or audit logging as Host authorization or tenant isolation. Before charging hosts, verify tenant/security boundaries, real-device acceptance, operational limits, backup/restore and costs. No new implementation acceptance is asserted.

## Session handoff

Read this checkpoint; verify actual GitHub HEAD/PR/CI and provider deployment SHA; implement next task; run targeted/regression tests; update this plan and evidence; release only when applicable; record blockers and next action. Keep requirements here and link historical evidence rather than duplicating new execution logs.


## P2.2A execution evidence — 2026-12-02

- Branch: `feature/p2-2-finance-settlement-core`.
- PR: #32.
- Candidate backend commit: `d2ae6b3729208d0f2ef0ef3641d4f89315605526`.
- Candidate CI: run `46839776683` — all three jobs PASS, including `SessionFinanceSettlementIntegrationTest`, existing audit integration, explainable matchmaking regression, frontend regression/build, Chromium and WebKit Player PWA simulation.
- Final candidate adds capability-gated Host settlement UI, V16 composite participant/session FK, payment audit trigger, and backward-compatible constructor/API behavior. Final exact-head CI is still required after the final commit is pushed.
- Preview policy: exactly one hosted Preview for the final SHA. Until the backend advertises `participantPayments`, the frontend intentionally keeps Finance V1 behavior and hides settlement/closeout controls to tolerate Vercel/Render rollout skew.
- Production: not attempted for P2.2A.


### P2.2A final-gate correction — CI run 46840520010

- Exact-head run `46840520010` on SHA `0349bfd65d20be2bc118e5955d822b91c5fc80f4` was **FAIL** and is retained as evidence.
- Frontend lint passed.
- Component suite: 505 PASS / 1 FAIL. Failure was test-only ambiguity because both “Phải thu” and “Đã thu” legitimately rendered 180,000 VND; matcher was narrowed.
- Browser job stopped at TypeScript build because legacy Host Control Center finance fixtures did not include the new response fields.
- Contract correction: settlement response fields are optional capability fields so a frontend can safely run against the previous backend during independent Vercel/Render rollout.
- Concurrency review additionally serializes Finance save/close on the parent Session row before checking/setting closeout state.
- A new exact-head CI run is required; run `46840520010` must not be treated as a passing release gate.


## P2.2B1 execution checkpoint — 2026-12-02

- P2.2A is **PRODUCTION_VERIFIED** on merge SHA `8bdcc47bfbdebfc345ea353cd07e68c4139e239f`.
- New branch: `feature/p2-2b1-shuttle-catalog-presets`.
- B1 acceptance:
  - global shuttle preset catalog with active/inactive state;
  - default tube price and pieces/tube;
  - list/create/update API;
  - Finance UI loads presets lazily and copies defaults into a new shuttle expense row;
  - Finance keeps a value snapshot rather than a preset foreign key;
  - V17 additive migration and PostgreSQL integration gate.
- Production for B1: not attempted.
- Next after B1: B2 beginning/ending inventory, cost-per-match/player, and exportable settlement summary.


### P2.2B1 CI correction — run 46842376504

- Exact-head run `46842376504` on `1ac2f568124b6b4d098cb48abadf411f0cd82513` is retained as **FAIL** evidence.
- Browser production build and Chromium/WebKit PWA simulation passed.
- Frontend lint passed; suite result was 506 PASS / 1 FAIL.
- The failing preset test waited for the Finance heading, which is already present during the loading state, then attempted to click `Mẫu cầu` before the Finance GET resolved.
- Correction: the test now waits for the `Mẫu cầu` button itself before asserting lazy catalog behavior.
- No Preview, merge, migration, or production deployment occurred from the failed head.
- A new exact-head CI run is required; run 46842376504 must not be treated as a release pass.


### P2.2B1 backend contract correction — CI run 46842680915

- Corrected exact-head run `46842680915` on `4c710d7c466c090c8408d91f67bc463818b4ead2` is retained as **FAIL** evidence.
- Frontend: 507/507 tests PASS, lint PASS, production build PASS, Chromium/WebKit PASS.
- Backend regressions through Audit + Explainable Matchmaking PASS; Flyway V17 applied successfully in Testcontainers.
- The only failing assertion exposed a repository exception-boundary bug: a duplicate preset DB constraint was translated by Spring `@Repository` after the repository wrapped it in `IllegalArgumentException`.
- Correction: repository leaves DB integrity exceptions untouched; service maps duplicate-name races to a dedicated conflict exception, and missing preset IDs to a dedicated not-found exception. Global API mapping is 409 / 404 respectively.
- No Preview, merge, or production deployment occurred from this failed head.


## P2.2B2A execution checkpoint — 2026-12-02

- B1 production exact merge: `f6c013c40b53cccd479495aa729e692c0f31392e`.
- New branch: `feature/p2-2b2a-shuttle-inventory`.
- V18 strategy: add nullable `opening_pieces` / `closing_pieces` to existing Session Finance shuttle snapshots.
- Inventory invariant: when tracked, `used_pieces = opening_pieces - closing_pieces`, closing cannot exceed opening, and pieces/tube is required.
- Existing rows remain valid with null inventory columns.
- Frontend capability-gates inventory controls using `inventoryTrackingSupported`, preserving Vercel/Render rollout compatibility.
- Next after B2A: B2B cost-per-match/player + exportable settlement summary.

## CR-14 — Host Operational UX & Workflow Improvements

**Status (2026-12-03): LOCAL_FULL_REGRESSION_VERIFIED / PR_GATE_PENDING / NOT_RELEASED**

Branch: `feature/cr-14-host-operational-ux` from exact main `f0a353d1af8e9ba0974066abc3e9a28e99cb6383`.

### CR-14C — Playing state and TurnCall acknowledgement
- Root cause: TurnCalls are created by the existing `MatchStarted` after-commit listener, while Host/Player presentation and reminders still treated missing acknowledgement as actionable during the already-`PLAYING` Match.
- Implemented invariant: authoritative Match/Participant `PLAYING` state wins over notification acknowledgement.
- Host Control Center excludes TurnCalls belonging to active Matches from actionable unacknowledged/overdue counts.
- Host playing panel shows `Đang thi đấu`; it no longer elevates `Đã thấy/Chưa thấy` badges above real Match state. Player replacement remains available.
- Player foreground wording changes from `Tới lượt bạn!` to `Đang thi đấu`; the TurnCall ACK card is not rendered while the player is `PLAYING`.
- Backend retains the TurnCall record and one initial push delivery opportunity, but does not schedule reminder retries after the Match is already `PLAYING`.
- Observability overdue gauge counts only still-actionable `CREATED`-Match calls.
- No fake ACK and no audit-history deletion.
- **Known limitation:** this slice does not redesign TurnCall creation to occur before Match start. Existing TurnCall creation remains attached to `MatchStarted`. A future pre-start call-state redesign would require a separate explicit contract and concurrency review.

### CR-14A — Thu đủ
- Uses the existing Session Finance save contract; no migration or endpoint added.
- `Thu đủ` persists `amountPaid = amountOwed` rather than adding another payment.
- Success state is shown only after the finance API succeeds; failure leaves the previous amount visible and reports an error.
- Zero-owed rows show `Không cần thu`; manual editing remains available while finance is open.
- Existing Session Finance locking/closed-ledger invariants remain authoritative.

### CR-14B — Xóa mẫu cầu
- Uses the existing Shuttle Catalog update contract and soft-deactivates with `active=false`.
- Confirmation names the preset and states that historical Session shuttle cost is unchanged.
- Inactive presets disappear from default selection without deleting historical snapshots.
- No migration or new endpoint added.

### CR-14E — Nhật ký hoạt động
- Host action mounts the audit panel and scrolls to it through a React ref/effect lifecycle.
- Re-click scrolls to the already-open panel.
- Respects `prefers-reduced-motion`; no arbitrary timeout; refreshes do not retrigger scrolling.
- Scroll target has margin spacing; current page has no outer sticky header/nested audit scroll container requiring extra routing.

### CR-14D — Vietnamese presentation sweep
- Localized remaining operational user-facing terms including Control Center, Host/Player View wording, Session report status/check-in/fairness/workload/rating-history labels, and `Newbie`.
- API enums, database values, identifiers and business contracts remain unchanged.
- Machine-oriented CSV schema headers remain unchanged in this batch to preserve compatibility; UI and printed report text are localized. Any CSV header localization requires an explicit compatibility/versioning decision.

### Validation and release gate
- Regression tests were added/updated for CR-14A/B/C/D/E.
- Local targeted and full suites PASS: frontend 550/550, backend 770/770, dependency audits and builds PASS.
- Hosted Chromium/WebKit and exact-head GitHub Actions remain required before merge.
- Git integration created no branch Preview, so exactly one manual exact-code Preview was created after CI and is READY; no Production deployment was created before merge.
- Release policy remains: one final candidate → required tests/CI → at most one useful Preview → merge → one Production deployment → smoke.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

