# Player Turn Push Notification — Implementation Status & Phase Gates

## Current scope and handoff — 2026-12-02

PUSH-00–09 sections below retain their original implementation and release checkpoints; they are historical evidence, not the latest overall project status. Current work is tracked in [optimization roadmap](./SPORTS_PLATFORM_OPTIMIZATION_PLAN.md). P0.2 migrated Player View to snapshot v2; P0.3 added post-commit Player/Host SSE invalidation, reconnect baseline, duplicate suppression and polling fallback. See PR [#21](https://github.com/vonghiazzz/sports-session-platform/pull/21), [#22](https://github.com/vonghiazzz/sports-session-platform/pull/22), [#28](https://github.com/vonghiazzz/sports-session-platform/pull/28). Web Push and iPhone PWA remain separate required capabilities: SSE is foreground realtime, not a replacement for OS notifications. P1.3 adds connectivity UI; preserve the no-stale-turn-alert invariant. The existing physical-device acceptance evidence must not be replaced by browser simulations. Re-run device-specific acceptance when changing Push, PWA routing, permissions or TurnCall. Refer to [iPhone fix](./PWA_IPHONE_PLAYER_FIX.md) and [UAT checklist](./UAT_CHECKLIST.md).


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

## PUSH-00 Source Audit — 2026-11-28

### Repository and scope proof

- Working directory: `sports-session-platform`.
- Git remote: `origin https://github.com/vonghiazzz/sports-session-platform.git` for fetch and push.
- Branch audited: `feature/host-live-session-ui-v1`.
- Only the Sports repository was inspected. No IAM/EOP repository was opened or modified.
- Pre-existing unrelated `.DS_Store` and root `README.md` working-tree entries were not touched.

### Player token and Player Session View path

- Browser route: `frontend/src/App.tsx:48` maps `/player-session/:token` to
  `PlayerSessionAccessPage`.
- Token query: `frontend/src/features/player-session/PlayerSessionAccessPage.tsx:7-14`
  reads `token`, uses query key `['playerSessionAccess', token]`, disables retries,
  and calls `resolvePlayerSessionAccess`.
- Frontend API: `frontend/src/api/playerSessionAccessApi.ts:8-12` performs
  `GET /api/player-session-access/{encoded-token}` through the shared `getJson`
  client.
- Backend controller: `backend/src/main/java/com/sportssession/platform/session/api/PlayerSessionAccessController.java:11-25`
  binds the path token as a UUID and calls
  `SessionService.resolvePlayerSessionAccess`.
- Application/repository resolution:
  `backend/src/main/java/com/sportssession/platform/session/application/SessionService.java:259-265`
  performs a read-only transaction and calls
  `SessionParticipantRepository.findByPersonalAccessToken`; the repository method
  is at `backend/src/main/java/com/sportssession/platform/session/infrastructure/SessionParticipantRepository.java:29-31`.
- Persistence source: `SessionParticipantEntity.personalAccessToken` maps the
  unique, non-null `session_participants.personal_access_token` column at
  `backend/src/main/java/com/sportssession/platform/session/infrastructure/SessionParticipantEntity.java:20-33`.
- Identity returned to the frontend: `PlayerSessionAccessResponse.from` returns
  `participant.sessionId()` and canonical `participant.id()` as
  `sessionParticipantId` at
  `backend/src/main/java/com/sportssession/platform/session/api/PlayerSessionAccessResponse.java:7-15`.
  The opaque token is therefore only a locator and is not reused as business
  identity.
- View hand-off: `PlayerSessionAccessPage` passes the resolved `sessionId` and
  `sessionParticipantId` to `PlayerSessionView` at lines 51-55. The internal UUID
  route remains `/sessions/:sessionId/player/:sessionParticipantId` at
  `frontend/src/App.tsx:49-52`.
- Player Session View data path:
  `PlayerSessionView` calls `useLiveSessionData(sessionId)` at
  `frontend/src/features/player-session/PlayerSessionPage.tsx:193-207`.
  `useLiveSessionData` reads Session, Participants, Session Courts, Players,
  Matches, MatchPlans, Venue, and Courts through shared API modules at
  `frontend/src/features/live-session/useLiveSessionData.ts:64-133`, polling the
  runtime collections every 5 seconds. It composes the authoritative result at
  lines 218-230. `composePlayerSessionViewModel` selects the player solely by
  `SessionParticipantResponse.id === sessionParticipantId` and resolves Match and
  MatchPlan assignments by the same UUID at
  `frontend/src/features/player-session/playerSessionModel.ts:161-252`.
- The Player page remains read-only; the only local interaction is refresh at
  `frontend/src/features/player-session/PlayerSessionPage.tsx:87-177`.

### Match start paths and authoritative transition

- MatchPlan start controller:
  `backend/src/main/java/com/sportssession/platform/matchplan/api/MatchPlanController.java:97-100`
  maps `POST /api/match-plans/{planId}/start` to `MatchPlanService.start`.
- MatchPlan start application service:
  `backend/src/main/java/com/sportssession/platform/matchplan/application/MatchPlanService.java:281-329`
  is `@Transactional`, locks and validates the queue head/court/composition, then
  calls `MatchService.createAndStartPlannedMatch` at lines 307-319. It marks the
  plan `STARTED`, flushes, and compacts the queue at lines 321-324 in the same
  outer transaction.
- Planned/recommended new-Match application service:
  `backend/src/main/java/com/sportssession/platform/match/application/MatchService.java:161-205`
  funnels both `createAndStartRecommendedMatch` and
  `createAndStartPlannedMatch` into `createAndStartNewMatch`.
- Retained recommendation accept-and-start path:
  `MatchmakingRecommendationAcceptanceController.acceptAndStart` at
  `backend/src/main/java/com/sportssession/platform/matchmaking/api/MatchmakingRecommendationAcceptanceController.java:31-46`
  calls the transactional
  `MatchmakingRecommendationAcceptanceService.acceptAndStart` at
  `backend/src/main/java/com/sportssession/platform/matchmaking/application/MatchmakingRecommendationAcceptanceService.java:31-72`,
  which calls `MatchService.createAndStartRecommendedMatch`.
- Separate existing-Match controller/service:
  `backend/src/main/java/com/sportssession/platform/match/api/MatchController.java:66-72`
  maps `POST /api/matches/{matchId}/start` to the transactional
  `MatchService.startMatch` at
  `backend/src/main/java/com/sportssession/platform/match/application/MatchService.java:307-391`.
- Authoritative `Match -> PLAYING` transition:
  `backend/src/main/java/com/sportssession/platform/match/domain/Match.java:65-68`
  is the single domain transition, `Match.start(now)`, changing only a `CREATED`
  Match to `PLAYING` and setting `startedAt`.
  The create-and-start path invokes it at `MatchService.java:264-270`; the
  existing-Match path invokes it at `MatchService.java:376-383`.
- Persistence/runtime coupling: create-and-start persists the already-PLAYING
  Match and its four assignments at `MatchService.java:276-293`, then applies
  the PLAYING Court and four PLAYING SessionParticipants and flushes at lines
  295-299. Direct start applies the PLAYING Match entity, Court, and participants
  and flushes at lines 383-388. `MatchEntity.applyRuntimeState` persists the
  status and `startedAt` at
  `backend/src/main/java/com/sportssession/platform/match/infrastructure/MatchEntity.java:95-103`.
- Transaction boundary: `MatchService.startMatch`,
  `MatchService.createAndStartPlannedMatch`, and
  `MatchService.createAndStartRecommendedMatch` are `@Transactional`.
  `MatchPlanService.start` and recommendation acceptance also provide outer
  `@Transactional` boundaries. Default propagation means the MatchService call
  joins its caller's transaction. A repository `flush()` proves SQL execution,
  not commit; commit is known only after the outermost proxied application
  service returns successfully. For MatchPlan start that includes marking the
  plan STARTED and compacting its queue.
- Safest post-commit hook: publish one immutable `MatchStarted` application event
  after the final successful flush in both `createAndStartNewMatch` (after line
  299) and `startMatch` (after line 388), carrying `matchId`, `sessionId`, and the
  exact four SessionParticipant UUIDs. Consume it with
  `@TransactionalEventListener(phase = AFTER_COMMIT)` and isolate/catch delivery
  failures in the notification handler. Because the listener is bound to the
  outermost transaction, MatchPlan and recommendation starts cannot notify
  before their complete transaction commits, and delivery failure cannot roll
  back the Match transition. No existing `ApplicationEventPublisher`,
  `TransactionalEventListener`, transaction synchronization, or push gateway is
  present in source, so PUSH-04 must add this explicitly.

### Frontend, PWA, API, and deployment findings

- Frontend bootstrap: `frontend/src/main.tsx:8-24` creates the TanStack
  `QueryClient`, then renders `StrictMode -> QueryClientProvider -> BrowserRouter
  -> App` into `#root`.
- Service worker current state: none. There is no service-worker file,
  registration, web app manifest, PWA/Workbox dependency, PushManager call, or
  Notification API usage. `frontend/package.json:14-33`,
  `frontend/vite.config.ts:5-18`, `frontend/index.html:1-12`, and the full
  frontend source/file audit confirm the absence. PUSH-01 therefore starts from
  a plain React/Vite SPA.
- API convention: feature modules build encoded `/api/...` paths and call the
  shared helpers in `frontend/src/api/http.ts:48-132`. The helper uses `fetch`,
  JSON `Accept`/`Content-Type`, `AbortSignal`, structured `HttpError`, and no
  implicit retry. `frontend/src/api/apiConfig.ts:1-18` prefixes the public,
  normalized `VITE_API_BASE_URL`; an empty value preserves relative URLs for the
  local Vite proxy.
- Existing loading/error UI: token loading uses `aria-live="polite"`; token
  errors distinguish 404 from retryable failures and expose an explicit retry
  button at `PlayerSessionAccessPage.tsx:16-49`. Player data has loading,
  not-found, error/retry, refresh-pending, and stale-data warning states at
  `PlayerSessionPage.tsx:41-85` and `164-172`. There is no existing browser
  permission UI pattern; PUSH-02 must add explicit user-initiated notification
  permission states without automatic page-load prompting.
- Flyway source head: `backend/src/main/resources/db/migration` contains exactly
  `V1` through `V9`; `V9__add_player_code.sql` is the current head. The next
  available migration is `V10`. V1-V9 remain immutable, and no migration was
  created in PUSH-00.
- Vercel/service-worker constraints: production builds from `main`, with
  `frontend` as root and `dist` as output (`docs/DEPLOYMENT.md`, sections 2 and
  6). `frontend/vercel.json:1-9` has a catch-all SPA rewrite to `index.html`;
  static files retain filesystem precedence per `docs/DEPLOYMENT.md`, so a
  future root service-worker asset must remain a real static file and be served
  as JavaScript rather than falling through to the SPA HTML. Production push
  and service-worker behavior requires HTTPS. The frontend may receive only
  public `VITE_API_BASE_URL` and public VAPID material; private VAPID and database
  secrets must stay in backend deployment variables. The cross-origin Render
  API is constrained by exact `APP_CORS_ALLOWED_ORIGINS` configuration at
  `backend/src/main/resources/application.yml:31-33` and
  `ApiCorsConfiguration.java:29-35`.

### Target tests for later implementation phases

Backend test classes:

- `SessionRuntimeApiIntegrationTest` — personal token resolution and canonical
  SessionParticipant UUID behavior.
- `StartMatchApiIntegrationTest` — direct Match start, rollback, replay, and
  concurrency behavior.
- `MatchPlanApiIntegrationTest` — atomic queue-head start and MatchPlan state.
- `MatchmakingRecommendationAcceptanceIntegrationTest` — retained
  recommendation accept-and-start path.
- `MatchTest` and `MatchRuntimeConstraintIntegrationTest` — domain transition
  and database invariants.
- New focused notification event/listener/gateway tests will be required in the
  phase that adds those components.

Frontend test files:

- `frontend/src/App.test.tsx`
- `frontend/src/api/playerSessionAccessApi.test.ts`
- `frontend/src/api/http.test.ts`
- `frontend/src/api/apiConfig.test.ts`
- `frontend/src/api/liveSessionApi.test.ts`
- `frontend/src/api/matchPlanApi.test.ts`
- `frontend/src/features/player-session/PlayerSessionAccessPage.test.tsx`
- `frontend/src/features/player-session/PlayerSessionPage.test.tsx`
- `frontend/src/features/player-session/playerSessionModel.test.ts`
- `frontend/src/features/live-session/useLiveSessionData.test.tsx`
- `frontend/src/features/live-session/MatchPlanQueue.test.tsx`
- `frontend/src/features/live-session/ManualMatchActions.test.tsx`

### Required PUSH-00 output

```text
Player token controller: PlayerSessionAccessController.resolve — GET /api/player-session-access/{token}
Player token application service: SessionService.resolvePlayerSessionAccess -> SessionParticipantRepository.findByPersonalAccessToken
SessionParticipant identity source: PlayerSessionAccessResponse.from uses SessionParticipant.id; PlayerSession model joins only by SessionParticipant UUID
MatchPlan start controller: MatchPlanController.start — POST /api/match-plans/{planId}/start
Match start application service: MatchService.createAndStartPlannedMatch/createAndStartNewMatch; separate direct path MatchService.startMatch; retained recommendation path MatchService.createAndStartRecommendedMatch
Authoritative PLAYING transition: Match.start(Instant), persisted by MatchService after locking/validation and coupled to Court/SessionParticipant PLAYING updates
Post-commit notification hook strategy: publish immutable MatchStarted after the final start-path flush; handle with @TransactionalEventListener(AFTER_COMMIT) and failure isolation
Frontend bootstrap: frontend/src/main.tsx — StrictMode -> QueryClientProvider -> BrowserRouter -> App
Service worker current state: absent; no manifest, registration, PWA dependency, PushManager, or Notification API usage
Next Flyway version: V10
Target backend test classes: SessionRuntimeApiIntegrationTest; StartMatchApiIntegrationTest; MatchPlanApiIntegrationTest; MatchmakingRecommendationAcceptanceIntegrationTest; MatchTest; MatchRuntimeConstraintIntegrationTest
Target frontend test files: App.test.tsx; playerSessionAccessApi.test.ts; http.test.ts; apiConfig.test.ts; liveSessionApi.test.ts; matchPlanApi.test.ts; PlayerSessionAccessPage.test.tsx; PlayerSessionPage.test.tsx; playerSessionModel.test.ts; useLiveSessionData.test.tsx; MatchPlanQueue.test.tsx; ManualMatchActions.test.tsx
```

PUSH-00 decision: `PASS`. Every required integration point is proven from
source. No production code or database migration was changed. PUSH-01 is
unlocked but was not started.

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
- docs/PLAYER_TURN_PUSH_STATUS.md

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
- docs/PLAYER_TURN_PUSH_STATUS.md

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
- docs/PLAYER_TURN_PUSH_STATUS.md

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
- docs/PLAYER_TURN_PUSH_STATUS.md
- docs/PROJECT_STATE.md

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
- docs/DEPLOYMENT.md
- docs/PLAYER_TURN_PUSH_STATUS.md
- docs/PROJECT_STATE.md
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
- docs/PLAYER_TURN_PUSH_STATUS.md
- docs/PROJECT_STATE.md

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
- docs/PLAYER_TURN_PUSH_STATUS.md
- docs/PROJECT_STATE.md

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
- docs/PLAYER_TURN_PUSH_STATUS.md
- docs/PROJECT_STATE.md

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

Detailed evidence and PWA-01..PWA-20 mapping: docs/PWA_IPHONE_PLAYER_FIX.md.
