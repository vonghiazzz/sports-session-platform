# Sports Session Platform — System Architecture

## CR-15F/G draft workspace boundary — 2026-12-03

- Release baseline is PR #92 / `5ffbed26ead5c78c54d89c6b527c7890a94cd278`; CR-15F/G changes frontend presentation, local draft state/tests and canonical documentation only.
- Draft identity remains a stable UUID URL and a versioned, per-draft localStorage record. A successful write advances revision and `updatedAt`; UI save status is derived from the write result, publish journal and execution state.
- Venue/Court/Player resources marked “vào nháp” use temporary IDs and do not call create APIs. Removing them mutates the local draft only. Removing a staged Venue also removes dependent staged Courts to prevent orphaned temporary selections.
- Home discovery reads device-local drafts, searches normalized title/date/staged Player names and paginates client-side by six. This does not alter backend Session discovery.
- `CollapsibleSection.summary` is presentation-only and appears only while collapsed; content stays mounted so form/draft state is not reset.
- The shared Host action CSS now defines Primary, Secondary, Danger and Ghost controls for draft and runtime surfaces; no new component library/provider is added.
- Publish performs fresh reference validation, persists a step journal before each non-idempotent create, reconciles known IDs and fails closed on unknown outcomes. It is a saga-like client workflow, **not a backend atomic transaction**.
- Web Locks are a same-browser best-effort mutex. Revision compare and persisted journals remain required because Web Locks may be unavailable and do not provide cross-device coordination.
- There is no backend endpoint, schema/Flyway, Render runtime, authentication or tenant change. EOP/IAM remains `DEFERRED_EOP_INTEGRATION`; CR-15E remains deferred.

## 2026-12-03 — Owner-directed capacity pause and consolidated frontend release

**CR-06: PAUSED_BY_OWNER / 2K_DEFERRED / 5K_10K_DEFERRED.** Stop further load escalation, CPU profiling and capacity experiments for now; prioritize actual user acceptance. Earlier 100/500 isolated PASS and 1,000 hard-gate PASS with CPU headroom warning (run 47044112345, 2 CPU/Hikari20) remain historical evidence only. No 2,000 run, no production capacity claim, no provider configuration or upgrade, no production load. Supersedes older next-step instructions below; resume only on explicit owner request.

**CR-14F/G/H consolidated release:** integrate PR #81 Host check-in/shared controls and responsive finance drawer (initial Compatibility 47036576430, DR 47036576327 PASS) with PR #85 duplicate advisory, masked phone suffix search and Setup roster pagination (initial combined Compatibility 47050637683, DR 47050637744 PASS). Both source histories retained; merge via one integrated PR #85 after fresh exact-head CI. No backend/schema/EOP change; Render remains unchanged. One Vercel production release for the batch, not separate production releases for each feature. Browser geometry tests in Chromium/WebKit; physical/user acceptance and production verification pending. Pagination is client-side; full roster API unchanged. Phone match is advisory four-digit suffix only. Status: **INTEGRATED / CI_PENDING / PRODUCTION_PENDING**.


## CR-06D CPU-headroom architecture note — 2026-12-03

- Increasing isolated Hikari to 20 removed pool waiting; raising isolated backend CPU to 2.0 brought 1k p95 under the hard gate.
- The backend container nevertheless reached ~201.5% CPU under a 2-CPU cap, while DB/load generator remained below saturation.
- This supports CPU-bound connection-handshake/request processing as the next bottleneck class, but it does not identify a safe code-level optimization by itself.
- No production pool/CPU change, horizontal scaling, distributed fan-out, cache layer or schema change is authorized from this result.
- Next implementation work, if any, must begin with profiling/root-cause evidence on the same 1k workload.


## CR-06D post-O1 pool diagnostic architecture note — 2026-12-03

- Every Player SSE handshake still resolves the indexed personal-access token through a read-only repository transaction before broker subscription.
- Hikari20 on the same 1k workload reduced pending from 55 to 0 and p95 from 2268 to 1628 ms, proving pool contention was a material component.
- Database CPU/connections remain well below saturation; missing index is not supported by evidence because `personal_access_token` is UNIQUE since V8.
- With pool pending eliminated, backend CPU headroom is the next evidence-backed diagnostic dimension.
- No production Hikari, CPU, schema, cache or horizontal-scaling change is approved.


## CR-06B isolated-capacity topology — 2026-12-03

- `sports-capacity` Docker Compose contains PostgreSQL, backend and a separate load-generator container.
- The runtime network is Docker `internal`; PostgreSQL publishes no host port and backend Web Push is disabled.
- Backend source must match application release `136eaa60ccdf2acfeba2009f57f6c4b3b269a03c` under `backend/`; scripts/docs may be newer.
- PostgreSQL database identity is fixed to `sports_load_test` with test-only credentials.
- Only backend localhost port 18080 is published for operator health/metrics checks.
- Load generator calls `http://backend:8080` over the internal network and writes evidence to `.load-artifacts/`.
- No Vercel, Render, Supabase production or external Push service is part of the topology.
- Notification test-sink workload is intentionally deferred to CR-06C rather than weakening outbound-provider validation in production code.



## CR-06A load-test boundary — 2026-12-03

- Load tooling remains under `scripts/load/` and is not part of frontend/backend runtime.
- Production hosts stay denylisted by default.
- Remote non-production targets now require explicit acknowledgement because the harness creates persistent synthetic fixtures and currently has no cleanup path.
- Dry-run performs no HTTP requests and exists only for capacity planning.
- Exact Session/player/Court overrides avoid treating nonlinear `LOAD_SCALE` as exact player-count evidence.
- A staging URL is not sufficient evidence by itself: the running commit and database isolation/reset policy must match the intended test.
- No CR-06A load was sent to Render, Vercel or production.



## CR-13A commercial architecture boundary — 2026-12-03

- Pricing design is documentation only; runtime architecture is unchanged.
- There is no Subscription, Credit Ledger, Invoice, Payment or Entitlement aggregate in Sports as a result of CR-13A.
- CR-11A remains the single offline infrastructure-cost engine; CR-13A does not duplicate cost calculations.
- 99k/199k/299k are scenario hypotheses and are not persisted product plans.
- Any future multi-Host billing enforcement depends on verified tenant identity/authorization boundaries; EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.
- Any future credit or payment ledger requires its own idempotency, audit, finance, security and migration design.
- Detailed decision framework: `docs/07_BUSINESS_MODEL_AND_PRICING.md`.



## CR-12A pilot boundary — 2026-12-03

- CR-12A is documentation/operations preparation only; it adds no runtime component, endpoint, schema, identity model, tenant model or provider.
- The application remains a single Sports runtime with existing Host/Player capability flows; those flows must not be represented as verified multi-tenant authorization.
- A future real multi-Host pilot requires EOP/IAM integration plus dedicated tenant-isolation positive/negative tests.
- Pilot feedback is intentionally separated from operational telemetry: authoritative aggregate usage may come from existing `sports.pilot.*` signals, while satisfaction, feature requests and time saved require deliberate manual collection.
- Retention period remains `NOT_DEFINED`; architecture does not invent a deletion SLA or silently add data collection.
- Pilot operations reference `docs/06_PILOT_READINESS.md`.
- No billing/payment gateway or quota enforcement is introduced; CR-13 remains design-only.




## CR-11A cost-model boundary — 2026-12-02

Status: **MERGED / VERIFIED** — PR #71 → `1d0c0b424a6be8afb97f9eadc5f0ad0f63366f78`; tooling-only boundary unchanged.

- CR-11A is offline engineering/operations tooling under `scripts/cost/`; it does not change browser, API, domain, persistence or deployment topology.
- Verified account-plan facts are kept separate from operator-entered monthly VND costs.
- Unknown provider/account costs are represented as `null`/unknown, never silently replaced with zero.
- Revenue and break-even calculations are projections only and are not persisted as Sports business state.
- Package prices 99k/199k/299k are scenario inputs, not implemented subscriptions.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## CR-14 production architecture checkpoint — 2026-12-03

- Application release SHA: `136eaa60ccdf2acfeba2009f57f6c4b3b269a03c`; frontend Vercel `dpl_BpnKovPZrYCnCjMXQcNXc1xajTvG` READY; backend Render `dep-dc8d8um7bikc73aomev0` LIVE.
- Runtime topology is unchanged: Vite frontend on Vercel, Spring Boot backend on Render, PostgreSQL on the existing provider; Flyway remains V18.
- CR-14 introduced no new endpoint, schema migration, auth subsystem, tenant boundary, payment gateway or provider dependency.
- Production preserves the dedicated Player PWA manifest contract (`id=/player-app`, `start_url=/player-app`, standalone) and existing security headers.
- Mutation acceptance remains isolated-test evidence; production verification is intentionally non-destructive.
- Physical iPhone acceptance remains `UNVERIFIED_DEVICE`; EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## CR-14 operational-state contracts — 2026-12-03

- Finance “Thu đủ” is a persisted mutation, not an optimistic cosmetic toggle. It reuses the authoritative Session Finance save contract and refreshes the React Query cache from the response.
- Shuttle preset “delete” is `active=false`; no preset row or historical Session Finance snapshot is deleted or rewritten.
- Match `PLAYING` is authoritative over TurnCall acknowledgement state. TurnCall rows remain audit history, but Host badges, Player CTA and Control Center alerts must not represent a playing participant as still awaiting acknowledgement.
- TurnCall initial delivery remains valid when a Match starts. The claim transaction sets `next_reminder_at=NULL` for a PLAYING Match so no retry is scheduled. PostgreSQL requires the alternate CASE value to be explicitly cast to `timestamp with time zone`.
- The overdue TurnCall metric counts only actionable calls whose Match is still `CREATED`; a `PLAYING` Match is intentionally excluded from both stale-alert presentation and overdue operational telemetry.
- Audit navigation is a UI concern: open the panel, then scroll its stable DOM target into view. `prefers-reduced-motion: reduce` changes smooth scrolling to immediate scrolling.
- Vietnamese copy changes only presentation strings. API enums, metrics, route segments, CSV machine headers and persistence identifiers remain stable.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`; CR-14 adds no authentication, role, tenant or identity subsystem.
- Exact-code Preview preserves the existing SPA/PWA architecture: Host and Player deep links return the correct entry document, Player manifest remains `/player-app` + standalone, and security headers remain unchanged.

## CR-10A pilot analytics boundary — 2026-12-02

Status: **PRODUCTION_VERIFIED** — PR #69 / merge `f4587fa911f5d0ee8f888e61bcc3d7d9cf175f91`; Render `dep-dc8465psrm7s73b0jbl0` LIVE; Flyway V18; Vercel frontend skipped.

- CR-10A extends the existing observability bounded context with **aggregate DB-backed gauges only**; it does not add an analytics REST endpoint or a new persistence model.
- Gauge namespace: `sports.pilot.*`.
- Sources are authoritative V18 tables: Sessions, SessionParticipants, Matches, TurnCalls and Session Finance.
- The metric surface contains no IDs, names, phone numbers, capability tokens, free text or high-cardinality labels.
- Existing management exposure remains opt-in; default production `APP_OBSERVABILITY_ENDPOINTS` behavior continues to expose health only.
- Existing push/error/SSE metrics remain the source for operational reliability. TurnCall acknowledgement aggregates are not labeled as OS push-delivery proof.
- Average players per Session deliberately includes zero-participant Sessions by starting from `sessions` and left-joining `session_participants`; this avoids survivorship bias in pilot usage telemetry.
- QR-source attribution and qualitative Host feedback are intentionally outside CR-10A because current data cannot distinguish them truthfully.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## CR-05B2 verified frontend query policy — 2026-12-02

- Application release baseline: `80a3b569b4f481a43edba95bddff093b242889a6` (PR #66).
- Shared reference freshness is explicit rather than global: Player lists 60 seconds; Venue/Court reference data 5 minutes.
- Live Session, Host Check-In and Session Setup reuse the same logical query keys and freshness policy, allowing fresh cache reuse across route transitions without suppressing explicit manual refresh.
- Host Check-In Session/Participant polling now uses the existing terminal-session policy and stops for `COMPLETED` / `CANCELLED`.
- This is a frontend request/cache optimization only: no API, backend, schema, business-rule, EOP or IAM change.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

Source baseline: [main b8e9b0d](https://github.com/vonghiazzz/sports-session-platform/tree/b8e9b0dc9521485d1e28db05350ae4278a130848), CR-08A merged and Render-verified. Historical records below are dated snapshots; current task status belongs in [Master Plan](./01_MASTER_PLAN.md).

# Sports Session & Player Management Platform — Project State

## CR-08B finance determinism verification — 2026-12-02

- No runtime architecture, API contract, database schema or Flyway change.
- Existing Session-row `FOR UPDATE` serialization is now exercised by a real two-transaction PostgreSQL regression.
- Existing HALF_UP whole-VND rounding is pinned for court and partial-shuttle costs.
- Mutable global shuttle presets are explicitly verified not to mutate historical Session Finance snapshots.
- Code gate `46902763911`: backend 769 PASS, frontend/browser PASS.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## CR-08A finance integrity verification — 2026-12-02

- No runtime architecture, API contract, database schema or Flyway migration changes.
- Existing serialization remains Session-row `FOR UPDATE`; CR-08A does not change its semantics.
- Existing V16 compatibility contract is now regression-covered: omitted `participantPayments` leaves settlement rows intact.
- Existing V16 database invariant `amount_paid <= amount_owed` is now verified by direct PostgreSQL integration assertion.
- Final rebased gate `46900882600`: backend 765 PASS, frontend/browser PASS; DR `46900882800` PASS. PR #58 merged as `b8e9b0dc9521485d1e28db05350ae4278a130848`; Render `dep-dc82ig0u01pc73b2hdqg` reached LIVE with normal startup and Flyway remained V18.
- EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## CR-05A production evidence — 2026-12-02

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

Runtime architecture result:
- Home keeps the root discovery path eager;
- route entry points are lazy chunks;
- route/API/Player capability contracts are unchanged;
- no route chunk exceeds 500 kB, so deeper subfeature splitting is not an architectural requirement at this checkpoint.

## CR-05A route-loading boundary — 2026-12-02

- Root Home + Session discovery stay eager.
- Feature route pages become dynamic-import boundaries through `React.lazy`.
- Route URLs, API contracts, Player capability semantics and EOP/IAM boundaries do not change.
- One shared `Suspense` fallback is an accessibility/loading affordance only; server-state authority remains React Query/backend.
- Baseline before splitting is 656.08 kB minified / 195.86 kB gzip for the monolithic main JS chunk.
- CR-05A is measurement-driven: if route splitting leaves a >500 kB Live Session chunk, Finance/Report/QR subfeature splitting becomes CR-05B rather than hiding the warning.

## CR-04A production evidence — 2026-12-02

Production evidence:
- PR #55 merged as `0caaa987e982ed74e5a77a0cd8b69cee9b958383`;
- final-head Player PWA Compatibility `46892663242`: backend full regression, frontend lint/full tests/build and Chromium+WebKit PASS;
- final-head CR DR Restore Drill `46892663236`: PASS;
- Vercel production `dpl_6e5iXPdWXJc1R3KU8HkasjvWPsFM`: READY on exact merge SHA; canonical `/` and `/player-app` HTTP 200; runtime-error query found no Vercel runtime errors;
- production bundle `main-BUJ9tS6B.js` contains the telemetry endpoint and bounded error/route markers; Player manifest remains `start_url=/player-app`, standalone;
- Render `dep-dc81t967bikc73dcfcsg`: LIVE on exact merge SHA; startup has no error-level logs in checked window;
- production startup validated 20 Flyway migrations and confirmed current schema version **V18**, no migration required.


## CR-04A preview evidence — 2026-12-02

Exact-code evidence:
- code head `429de486538047540e6fb68d3f21dcfc03f4ac65`;
- Player PWA Compatibility `46891967602`: backend full regression PASS, frontend lint/full tests/build PASS, Chromium+WebKit PASS;
- CR DR Restore Drill `46891967445`: PASS through Flyway V18;
- one Preview only: `dpl_GqYndMCNgEX5Lho9R5TwZPEUYRXg` READY;
- Preview `/` and `/player-app`: HTTP 200; Player manifest keeps `start_url=/player-app`, standalone display and expected icons;
- Preview document headers retain CSP, no-referrer, DENY frame policy, nosniff and `Permissions-Policy: camera=(self)`;
- bundle `main-DsL-oN6A.js` contains the telemetry endpoint and bounded `WINDOW_ERROR`, `UNHANDLED_REJECTION`, `PLAYER_CAPABILITY` markers.


## CR-04A frontend runtime-error observability — 2026-12-02

Frontend runtime telemetry is operational monitoring, not product analytics or identity. The browser sends only bounded enums `kind` and `routeGroup`; dynamic IDs/tokens are collapsed before transmission and raw messages/stacks are never sent. The public intake is separately rate-limited because Host authentication remains `DEFERRED_EOP_INTEGRATION`. Backend metrics use bounded tags and feed the existing observability reporter/alert evaluator.

## CR-03E production verification — 2026-12-02

CR-03E is **PRODUCTION_VERIFIED** on main `fd26439108de99b5db01aa1d36c9d04650a9d2bd`.

- Render `dep-dc81asajnfac73b0a0kg` is LIVE; build/DB/Flyway V18/startup PASS.
- The deployment-window Render log query for `springdoc`, `swagger`, and `api-docs` returned no matching lines; the previous default-enabled warnings are gone.
- SpringDoc remains available only through explicit environment opt-in.
- No business API, database schema, Player capability or EOP/IAM contract changed.

## CR-03E deployed-runtime API documentation boundary — 2026-12-02

SpringDoc remains a build dependency, but API documentation is now **opt-in** rather than public-by-default:

- `springdoc.api-docs.enabled=${APP_SPRINGDOC_API_DOCS_ENABLED:false}`;
- `springdoc.swagger-ui.enabled=${APP_SPRINGDOC_SWAGGER_UI_ENABLED:false}`.

This preserves intentional local/dev documentation without exposing `/v3/api-docs` or Swagger UI in a deployment that does not explicitly enable them. It changes no business API route, tenant/auth semantics, database schema, or Player capability contract.

Candidate head `57fc5d8127a75bf0a651b705506db13309b26846` passed backend 758/758, SpringDoc policy 2/2, frontend 525/525, build and Chromium/WebKit. EOP/IAM remains `DEFERRED_EOP_INTEGRATION`.

## CR-03D production boundary and CR-03E discovery — 2026-12-02

CR-03D is **PRODUCTION_VERIFIED** on main `63fea91044a0250cbc425315cb307cbfb5739b73`.

- Player capability abuse controls run only on `/api/player-session-access/**`.
- Current production Render topology is one instance; local fixed-window counters are therefore service-wide only for the current tier. Horizontal scaling still requires a shared counter authority before cluster-wide limits can be claimed.
- Limiter state contains hashes, not raw capability tokens or client IPs; CORS preflight is excluded; rejection metrics use bounded coarse tags.
- The production rollout kept Flyway at V18 and did not add EOP/IAM behavior.
- The CR-02 isolated DR harness now waits through the official Postgres temporary bootstrap-server phase before accepting final readiness.

Production startup also exposed the next independent security gap: SpringDoc reported `/v3/api-docs` and `/swagger-ui.html` enabled by default. CR-03E owns the deployed-runtime API-documentation policy. This is independent of EOP/IAM.

## CR-03D rate-limit boundary — current single-instance tier

CR-03D adds an application-layer abuse guard only for the opaque Player capability surface.

Architecture:
- request filter runs after the API security-header filter and before controllers;
- one coarse client bucket limits rotating/malformed-token scans;
- valid UUID capability paths additionally consume one of three token buckets: READ, MUTATION or SSE connect;
- keys are SHA-256 fingerprints, so raw client addresses and raw personal capability tokens are not retained by the limiter;
- a synchronized fixed-window limiter makes acquisition atomic within one JVM;
- the key map is bounded; new keys fail closed when full, and stale entries are removed at the next minute boundary;
- cleanup executes at most once per window so reaching capacity does not turn each request into an O(maxKeys) scan;
- CORS preflight bypasses accounting.

Client identity:
- production Render traffic passes through managed proxies;
- when forwarded-client trust is enabled, the first `X-Forwarded-For` value is used; otherwise the servlet remote address is used;
- the current production service is one Render instance, so in-memory counters represent the complete current service tier;
- horizontal scaling invalidates cluster-wide semantics unless a shared counter store is introduced.

This layer does not authenticate a Player or Host, does not authorize a tenant, and does not replace EOP. EOP-dependent boundaries remain `DEFERRED_EOP_INTEGRATION`.

CR-03D exact-head verification candidate:
- `202bf3be190cb6696fb8429ee159a50b524dd851`;
- Actions `46881976457`: backend 756/756, frontend 525/525, build + Chromium/WebKit PASS;
- DR `46881976552`: Flyway V18 restore drill PASS;
- no Vercel deployment for the backend-only head.

## CR-03C production boundary — 2026-12-02

CR-03C is now **PRODUCTION_VERIFIED** on merge `21fe60ef59e13f4e6b5e50b004d13e6da2a53f86`.

- Player QR/manual/photo navigation accepts only same-origin UUID-shaped capability URLs before browser navigation.
- Backend API error serialization redacts the capability segment to `{token}`.
- Backend API responses use the restrictive API CSP from `ApiSecurityHeadersFilter`.
- Vercel document responses preserve the three SPA rewrites and enforce anti-sniff/frame/referrer/CSP headers while allowing `camera=(self)`.
- Token lifetime/rotation semantics remain unchanged.
- This remains capability hardening, not authentication or tenant authorization.

Next independent security slice is CR-03D rate/abuse control. EOP-owned authentication, RBAC and tenant isolation remain `DEFERRED_EOP_INTEGRATION`.

## Current verified checkpoint — 2026-12-02

This section supersedes historical snapshots and old next-work descriptions below.

- Audited main before CR execution: `b2775cbcc7c4731fe3310d6ccfcf74ec7a1c25ba` (PR #41 merged).
- P0.1–P0.6, P1.1–P1.4 and P2.1–P2.4 have reached their recorded release gates.
- P2.4 is a read-only frontend report assembled from existing authoritative APIs; it added no backend endpoint, database table or migration.
- Frontend production: Vercel `dpl_HsNCqFZVyasSt9X3Kp6777V9Cr3q` READY for the exact P2.4 merge SHA.
- Backend production: Render `dep-dc80dhk0916s739r0j7g` is LIVE on CR-03B merge `8a60dba686377bd1fe4619048de51da367fba27a`; current verified migration head remains **V18**.
- Player snapshot v2 remains authoritative for Player View; Player/Host SSE is post-commit invalidation with polling fallback.
- P1.4 audit is append-only with credential redaction, but audit is **not** an authentication/authorization boundary.
- EOP/IAM implementation is explicitly `DEFERRED_EOP_INTEGRATION` to a separate workstream. Keep the TO-BE design below unchanged; do not build replacement Sports identity/RBAC.
- Independent Sports hardening continues: backup/restore, non-IAM security, monitoring, performance, load, device UAT, finance integrity, UX, feedback, costs and pilot preparation.
- Real multi-host tenant isolation remains deferred until EOP integration is available and verified.

## CR-03C capability-input and error-path boundary

The Player personal token remains an opaque UUID capability, not an IAM identity.

Defense-in-depth added by CR-03C:
- browser QR, manual-link and photo-library paths must be same-origin and UUID-shaped before navigation;
- backend UUID binding remains authoritative;
- API error serialization redacts the first `/api/player-session-access/{token}` segment even when the supplied token itself is malformed;
- API responses add a restrictive non-document CSP;
- Vercel document responses add anti-sniff/frame/referrer headers and a narrow CSP;
- all existing SPA rewrites remain intact;
- `Permissions-Policy` explicitly allows camera for self while disabling microphone/geolocation/payment/USB.

This slice intentionally does not change token expiry/rotation and does not introduce a local-only rate limiter. Rate/abuse control remains CR-03D.

## CR-03B public HTTP boundary — 2026-12-02

Authentication is intentionally **not** added in this slice. Until EOP integration is resumed, the server has two distinct unauthenticated surfaces:

1. **Intentionally public**
   - `GET /api/health`;
   - opaque Player capability routes rooted at `/api/player-session-access/{token}`, including snapshot, SSE, phone-if-missing, push subscription, TurnCall read and ACK.
2. **Temporarily unauthenticated Host/operator APIs**
   - Venue/Court, Player, Session, Match, MatchPlan, Matchmaking, Finance, Audit and shuttle-preset endpoints.
   - These are not reclassified as safe public APIs; authentication/tenant enforcement remains `DEFERRED_EOP_INTEGRATION`.

Independent hardening applied now:
- all `/api/**` responses receive baseline anti-sniff/frame/referrer/browser-capability headers;
- Player capability responses are `no-store` to reduce token-bound data persistence in browser/proxy caches;
- Player SSE is `no-cache, no-store, no-transform`;
- Swagger/non-API paths are left untouched by this filter.

Deferred within CR-03:
- rate limiting and abuse thresholds;
- capability-token rotation/expiry policy changes;
- Host authentication and tenant authorization.


CR-03B release boundary:
- exact code contract is covered by `ApiSecurityHeadersFilterTest` and full backend regression;
- Render is LIVE on the exact merge SHA and the application completed startup against production PostgreSQL with Flyway V18;
- current tooling did not expose raw HTTP response headers from the public Render URL, so runtime header-value capture is recorded as `HEADER_PROBE_PENDING`;
- this does not weaken the code/CI result, but it prevents claiming a direct production header observation.

## CR-02 disaster-recovery boundary

Sports application state is Flyway-owned PostgreSQL `public`. CR-02 therefore backs up the application-owned `public` schema, including `flyway_schema_history`, while excluding Supabase-managed Auth/Storage schemas that Sports does not currently use.

The restore path fails closed:
- production may be a backup source, never a drill target;
- restore tooling accepts only explicitly acknowledged isolated hosts/database names;
- target `public` must be empty;
- SHA-256 is checked before restore;
- schema signature, every public-table row count, and Flyway head must match after restore.

If Sports later adopts Supabase Auth, Storage or other managed-schema state, this backup boundary must be revised before claiming complete DR coverage.

## Independent security boundary — CR roadmap

Independent hardening is allowed before EOP integration: CSV/export safety, response headers, rate/abuse controls, QR/personal-token review, secret/error leakage review, dependency gates and public endpoint inventory. Host authentication itself remains deferred to EOP.

CR-03A centralizes Finance and Session Report CSV escaping. Only string cells are formula-neutralized with a leading apostrophe when they begin, optionally after whitespace, with spreadsheet formula operators. Numeric values remain numeric, including negative finance amounts.

---

## AS-IS system and domain model (original audit, with current checkpoint above)

## 3. Architecture

### Backend

- Maven single-module, package-based modular monolith dưới base package `com.sportssession.platform`.
- Các module chính: `player`, `venue`, `session`, `match`, `matchplan`, `matchmaking`, `rating`, `shared`.
- Mỗi feature tách lớp `api`, `application`, `domain`, `infrastructure` khi phù hợp.
- Spring MVC REST, Bean Validation, transaction tại application service; domain giữ business invariant.
- Lỗi API được chuẩn hóa tập trung qua `shared.api.GlobalExceptionHandler`.

### Frontend

- React SPA với TypeScript, React Router và TanStack Query.
- Feature packages: `session-setup`, `live-session`, `check-in`, `player-session`, `player-management`.
- API client và DTO contract nằm trong `frontend/src/api`.
- Runtime query được polling; mutation invalidate/refetch dữ liệu có thẩm quyền từ backend, không tự suy diễn business state.
- Vite proxy `/api` đến `http://localhost:8080` trong môi trường development.

### Database

- PostgreSQL là nguồn dữ liệu bền vững; JPA mapping được kiểm tra với `ddl-auto=validate`.
- Flyway quản lý schema. Current verified migration head is **V18**; all already-applied migrations are immutable. Historical V10/V10.1 TurnCall evidence remains valid but is no longer the schema head.
- UUID là khóa định danh chính của các aggregate/runtime record; enum domain được lưu dưới dạng giá trị chuỗi theo schema hiện tại.

### Deployment

- Backend production service is directly verified through the Render connector as LIVE on deployment `dep-dc7ugp9srm7s73an27u0`; free-tier cold start can still make the first request slower.
- Frontend production project is directly verified through the Vercel connector; P2.4 production `dpl_HsNCqFZVyasSt9X3Kp6777V9Cr3q` is READY and aliases the canonical production domain. API base URL remains public configuration via `VITE_API_BASE_URL`.
- Production database target là Supabase PostgreSQL qua Session Pooler, SSL bắt buộc; chỉ backend nhận JDBC credentials. Health response hiện tại không tự chứng minh nhà cung cấp/kết nối database nên Supabase chưa được xác minh độc lập.
- Flyway tiếp tục là schema owner và áp dụng đầy đủ immutable migration chain through **V18** trên database trống; Hibernate chỉ validate schema.
- Hướng dẫn dashboard, biến môi trường, thứ tự triển khai và smoke test nằm tại [`docs/04_DEPLOYMENT_AND_OPERATIONS.md`](04_DEPLOYMENT_AND_OPERATIONS.md).
- Checklist cho Host chạy một phiên cầu lông đôi production nằm tại [`docs/03_TESTING_AND_QUALITY.md`](03_TESTING_AND_QUALITY.md).

### Runtime Data Flow

`React UI → /api qua Vite proxy → Controller → Application Service → Domain → Repository/JPA/JDBC → PostgreSQL`

TanStack Query giữ server state phía client. Player View prefers snapshot v2 and Player/Host SSE invalidates authoritative queries after commit; polling remains a fallback and terminal Sessions stop session-scoped polling. Mutation dùng `retry: false`, sau thành công sẽ invalidate/refetch dữ liệu authoritative liên quan.

## 4. Domain Model

### Session

State machine đã xác thực:

`PLANNED → IN_PROGRESS → COMPLETED`

`PLANNED | IN_PROGRESS → CANCELLED`

Session chứa cấu hình venue, sport, match format, thời gian dự kiến và lifecycle timestamps. Luồng hiện tại chỉ hỗ trợ `BADMINTON` + `DOUBLES`.

### SessionParticipant

Các trạng thái hiện tại:

- `REGISTERED`: đã được thêm, chưa check-in.
- `WAITING`: đã check-in hoặc được release/resume, sẵn sàng ghép trận.
- `PLAYING`: đang tham gia Match.
- `PAUSED`: tạm ngừng tham gia matchmaking.
- `LEFT`: đã rời Session.

`SessionParticipant UUID` là identity nghiệp vụ. `participantCode`, Buddy Pair và personal access token là các thuộc tính/quan hệ bổ sung, không thay thế identity này.

### Match

State machine:

`CREATED → PLAYING → COMPLETED`

`CREATED | PLAYING → CANCELLED`

Match `CREATED` chưa chiếm Court/Player; việc Start mới chuyển tài nguyên sang `PLAYING`. Complete/Cancel giải phóng trạng thái runtime theo invariant hiện tại.

### MatchPlan

State machine:

`QUEUED → STARTED | CANCELLED`

MatchPlan là kế hoạch/hàng đợi theo Session Court, hỗ trợ tạo, sửa đội hình, di chuyển court, đổi thứ tự, cancel và start. MatchPlan không phải một Match đã chơi. Manual create/update bắt buộc hai thành viên của cùng Buddy Pair phải cùng team nếu cả hai được chọn; chỉ chọn một thành viên vẫn hợp lệ theo semantics hiện tại.

### Buddy Pair

- Là quan hệ giữa đúng hai SessionParticipant trong cùng Session.
- Matchmaking phải chọn đủ cả cặp và xếp họ cùng đội khi cặp còn eligible/được chọn.
- Thay đổi Buddy làm recommendation cũ không còn khớp authoritative evidence và bị từ chối như stale.
- Match/MatchPlan đã tồn tại không bị viết lại hồi tố khi Buddy thay đổi.

### Player / Rating

- Player là identity lâu dài; UUID vẫn là canonical identity, còn `playerCode`
  là mã global immutable do hệ thống sinh để Host hiển thị và tìm kiếm.
- Sports profile hiện có `BADMINTON` và ladder `SkillLevel` 14 mức theo cách gọi thực tế của sân: `NEWBIE`, `WEAK_MINUS`, `WEAK`, `WEAK_PLUS`, `LOWER_INTERMEDIATE_MINUS`, `LOWER_INTERMEDIATE`, `LOWER_INTERMEDIATE_PLUS`, `INTERMEDIATE_MINUS`, `INTERMEDIATE`, `INTERMEDIATE_PLUS`, `UPPER_INTERMEDIATE`, `GOOD_MINUS`, `GOOD`, `GOOD_PLUS`.
- Prior Rating tương ứng: `7, 11, 15, 19, 20, 21, 22, 23, 27, 31, 33, 34, 35, 39`; sáu prior legacy (`WEAK=15`, `WEAK_PLUS=19`, `INTERMEDIATE_MINUS=23`, `INTERMEDIATE=27`, `INTERMEDIATE_PLUS=31`, `GOOD=35`) được giữ nguyên; uncertainty ban đầu là `25/3`.
- Rating hiện tại được persist theo Player/Sport/MatchFormat; rating history được ghi thành event theo kết quả Match.
- Host có thể đổi `SkillLevel` mà giữ nguyên Rating đã học, hoặc chọn recalibrate Rating theo prior của trình mới. Recalibration giữ `ratedMatches`, `rating_events`, `initialSkillLevel` và `weng-lin-pl-v1`, reset uncertainty về prior và ghi audit vào `rating_adjustments`.

## 5. Identity Model

### Player ID

UUID là canonical identity của Player xuyên suốt hệ thống. API mutation,
navigation và persistence relationship tiếp tục dùng UUID.

### playerCode

Mã global, immutable và human-readable của Player, ví dụ `P000123`:

- PostgreSQL lưu số sequence dạng `BIGINT`; API/UI format `P%06d`;
- globally unique, system-generated và không do client cung cấp;
- chỉ dùng cho display/search, không thay thế UUID làm relational/business identity;
- độc lập với `participantCode` cục bộ của từng Session.

### SessionParticipant UUID

Identity nội bộ/nghiệp vụ canonical của một người trong một Session. Được dùng cho:

- check-in và People operations;
- Buddy Pair;
- Match và MatchPlan;
- quan hệ/candidate matchmaking;
- mọi mutation theo participant.

### participantCode

Mã hiển thị dễ đọc, cục bộ trong Session, ví dụ `#3`, `#12`. Chỉ dùng để hiển thị, Host search và phân biệt tên trùng; không bao giờ dùng làm business identity.

### personalAccessToken

Opaque external locator cho Player Session View:

- UUID ngẫu nhiên, được persist;
- immutable và globally unique;
- không phải identity chung của participant;
- dùng để resolve đường dẫn `/player-session/:token` và xác thực lưu đăng ký thông báo cho đúng SessionParticipant.

## 6. Current End-to-End Host Flow

Luồng tạo mới qua UI:

`Home → Create New Session → create/select Venue → create/select Courts → create/select Players → create Session → allocate Courts → add Participants → Start Session → Control Room → Check-In Desk / People Check-In → REGISTERED → WAITING → Buddy / People operations → Runtime Add Court bằng cách chọn existing Court hoặc tạo physical Court rồi allocate → Tạo đề xuất ghép trận hoặc Xếp vào hàng chờ → MatchPlan Queue → Start Match → Complete / Cancel Match → Complete / Cancel Session`

Luồng placement canonical của Host:

```text
WAITING
├─ Tạo đề xuất ghép trận
└─ Xếp vào hàng chờ
        ↓
MatchPlan Queue
        ↓
Court
        ↓
Match
```

Manual Match backend capability và lifecycle của Match đã tồn tại vẫn được giữ
cho recovery, API compatibility và future admin, nhưng tạo Manual Match trực
tiếp không còn là primary Host UI path.

Player trùng `displayName` được phân biệt trước khi cấp phát vào Session bằng
`playerCode · displayName`; mọi lựa chọn/mutation vẫn gửi Player UUID.

Luồng discovery/resume, gồm recovery cho Session chưa bắt đầu:

`Home → discover PLANNED Session → open Session bằng Session UUID → Start → IN_PROGRESS → Control Room`

**A Host can operate a newly created Session end-to-end using UI only.** Normal path không cần Swagger.

## 7. Current End-to-End Player Flow

`Host lấy personal link/QR → /player-session/:token → resolve Session + SessionParticipant UUID → Player Session View chỉ đọc`

Player View hiển thị runtime state `REGISTERED`, `WAITING`, `QUEUED`, `PLAYING`, `PAUSED`, `LEFT`; khi phù hợp còn hiển thị Court, teammate và opponents.

- Player View là read-only đối với trạng thái nghiệp vụ Sports. Qua đường dẫn cá nhân, người chơi có thể chủ động đăng ký nhận thông báo trên trình duyệt có hỗ trợ. Khi backend bật Web Push, trận chuyển sang `PLAYING` và commit thành công sẽ gửi thông báo “Tới lượt bạn!” tới thiết bị đã đăng ký của các thành viên trận.
- Khi người chơi nhấn thông báo, service worker chuyển tiêu điểm tới tab Player View đang mở đúng đường dẫn cá nhân hoặc mở trang đó. Token cũ hoặc không tồn tại dùng màn hình báo không tìm thấy liên kết hiện có.
- Khi tab Player View đang hiển thị và dữ liệu cập nhật cho thấy người chơi vừa chuyển sang một trận `PLAYING` mới, trang hiển thị “Tới lượt bạn!” và tên sân. Thao tác “Bật thông báo tới lượt” chuẩn bị âm thanh và rung cho trang hiện tại nếu trình duyệt hỗ trợ.
- Khi quan sát cùng một MatchPlan của người chơi từ vị trí sau lên vị trí 1, tab đang hiển thị sẽ báo “Sắp tới lượt” cùng tên sân. Cảnh báo này chỉ hiện trong Player View và nhường chỗ cho “Tới lượt bạn!” khi trận bắt đầu.
- PUSH-09 thêm Turn Call bền vững theo Match × SessionParticipant. Player có thể ACK `TÔI ĐÃ THẤY` bằng personal token; ACK chỉ là metadata thông báo và không phải trạng thái nghiệp vụ Sports. Host riêng biệt đánh dấu `Đã tới sân`. Reminder dùng lịch DB T0/5/10/15/20/25, dừng khi ACK/ARRIVED hoặc ở T30; người chưa tới sân hiển thị OVERDUE.
- Player View tiếp tục polling và có nút `Làm mới` để chủ động refetch dữ liệu
  authoritative mà không reload trình duyệt.
- Host thực hiện check-in.
- Player self check-in: **NOT IMPLEMENTED**, không phải current requirement.
- QR auto check-in: **NOT IMPLEMENTED**, không phải current requirement.
- QR chỉ mở personal page, không tạo mutation.

## 10. Matchmaking Current State

Algorithm hiện tại: `fairness-anchor-buddy-level-session-count-diversity-rating-sum-v6`.

Thứ tự chọn đã xác thực:

1. Chỉ xét candidate hợp lệ và bắt buộc chứa participant chờ lâu nhất (oldest anchor).
2. Buddy Pair phải được chọn đủ và nằm cùng team.
3. Tối thiểu hóa `SkillLevel` spread.
4. Tối ưu vector số Match đã chơi trong Session.
5. Tránh lặp ngay quartet gần nhất.
6. Tối thiểu teammate repeat count.
7. Tối thiểu opponent repeat count.
8. Tối thiểu chênh lệch tổng Rating hai team.
9. Waiting vector tie-break.
10. Player UUID và partition key làm deterministic tie-break.

Recommendation là preview, không tự chiếm resource. Queue/Accept backend tái tạo và so sánh authoritative evidence; thay đổi participant, Court, Buddy, algorithm version hoặc composition khiến evidence cũ bị từ chối như stale. Trong Host UI bình thường, recommendation chỉ được đưa vào MatchPlan Queue; accept-and-start backend vẫn tồn tại cho API compatibility nhưng không còn được expose như primary action.

People rows hiển thị số Match `COMPLETED` trong Session theo
`SessionParticipant UUID`, cùng semantics với fairness reader của backend.
Recommendation là deterministic với cùng authoritative state; UI dùng “Cập
nhật đề xuất” và giải thích kết quả có thể không đổi.

## 11. Rating Current State

- Model: Weng-Lin Plackett-Luce, algorithm `weng-lin-pl-v1`, khóa ở `BADMINTON` + `DOUBLES`; taxonomy 14 mức không đổi rating algorithm version.
- Prior Rating được khởi tạo từ `SkillLevel`; Rating và uncertainty được persist trong `player_ratings`.
- Với persisted Rating, Host có thể chọn `recalibrateRating=true` khi sửa đánh giá trình ban đầu: `rating_value` về prior của level mới, uncertainty về `25/3`, còn `rated_matches` và lịch sử `rating_events` được giữ nguyên; audit được ghi vào `rating_adjustments`.
- Match `COMPLETED` result version 1 là evidence; mỗi lần áp dụng tạo `rating_events`, có idempotency/integrity check.
- Reconciliation tìm completed Match chưa xử lý theo chronology, dùng PostgreSQL advisory lock theo rating context và xử lý atomic.
- Scheduler reconciliation bật mặc định, fixed delay 5 giây; test profile tắt scheduler. Vì vậy cập nhật Rating là asynchronous đối với lifecycle hoàn tất Match.
- Player API trả current Rating và lịch sử Rating; frontend Player Management hiển thị các thông tin này.

## 12. API Capability Map

| Nhóm | API hiện có |
| --- | --- |
| Player | Create, list/search theo name/code, get detail, update SkillLevel với tùy chọn Rating recalibration, read Rating history |
| Venue/Court | Create/list/get Venue; create/list Court theo Venue; get Court |
| Session | Create/list/get; start/complete/cancel; add/list Participants; check-in/pause/resume/leave; add/list/enable/disable Session Courts |
| Buddy/Personal access | Create/remove Buddy Pair; get participant personal access; resolve personal token; register browser push subscription using personal token |
| Match | List theo Session; create manual; start/complete/cancel |
| MatchPlan | Create/list/update/move/reorder/cancel/start |
| Matchmaking | Generate theo Court; accept/start; queue; session-wide preview và queue batch |

`GET /api/sessions` trả collection phẳng, không load Participants/Courts/Matches. Backend sắp xếp `IN_PROGRESS → PLANNED → terminal`, rồi `plannedStartAt DESC`, `id ASC`. Pagination được hoãn cho đến khi volume Session thực tế yêu cầu.

## 13. Frontend Page / Component Map

| Route / khu vực | Trách nhiệm |
| --- | --- |
| `/` | Home; tạo Session mới, xem/mở lại Session hiện có hoặc vào Player Management |
| `/sessions/new` | Full Session Setup: master data, Session, allocations và Start |
| `/sessions/:sessionId` | Host Live Control Room: People, Buddy, Courts, Matches, Matchmaking, Queue, lifecycle |
| `/sessions/:sessionId/check-in` | Host Check-In Desk, tìm kiếm/mã participant và personal link |
| `/player-session/:token` | Resolve opaque token và mở Player View |
| `/sessions/:sessionId/player/:sessionParticipantId` | Player Session View nội bộ, read-only |
| `/players` | Player list/search/create |
| `/players/:playerId` | Player detail, SkillLevel 14 mức, current Rating/history và tùy chọn recalibration |

Các component/hook chính được tổ chức trong `session-setup`, `live-session`, `check-in`, `player-session` và `player-management`; API calls không đặt trực tiếp vào page component.

## 14. Database Migrations

| Version | Nội dung |
| --- | --- |
| V1 | Player / Venue foundation |
| V2 | Session runtime |
| V3 | Match runtime |
| V4 | Rating runtime |
| V5 | MatchPlan Queue |
| V6 | Session Buddy Pair |
| V7 | Session Participant Code |
| V8 | Participant Personal Access Token |
| V9 | Global Player Code |
| V9.1 | Expand Badminton SkillLevel + Rating recalibration audit |
| V10 | Player Push Subscription Persistence in `sports_private.player_push_subscriptions` |
| V10.1 | Turn Call + ACK + ARRIVED runtime in `sports_private.turn_calls` |

**V1–V10.1 IMMUTABLE.** Thứ tự canonical là V1 → V9 → V9.1 → V10 → V10.1. Mọi thay đổi schema tương lai phải dùng migration version mới; không sửa migration đã áp dụng.

## 19. Engineering Invariants

- V1 hiện tại chỉ hỗ trợ `BADMINTON` + `DOUBLES`; `SINGLES` được hoãn.
- Backend `Instant`/UTC là thời gian authoritative; frontend trình bày bằng `Asia/Ho_Chi_Minh`.
- Backend business state là authoritative; không optimistic business-state transition.
- Production mutation dùng `retry: false`.
- `SessionParticipant UUID` là identity thật cho business operation.
- Player UUID là canonical identity; `playerCode` chỉ dùng display/search.
- `participantCode` chỉ dùng hiển thị/search, không làm khóa nghiệp vụ.
- `personalAccessToken` chỉ là locator cho Player View, không phải participant identity.
- V1–V10 là immutable; migration PUSH-09 là V10.1 và không được thay bằng V11.
- Live status thuộc `SessionCourt`, không thuộc physical `Court`.
- Buddy Pair không được tách khi pair eligible/được chọn.
- Manual MatchPlan create/update phải xếp hai Buddy được chọn vào cùng team; một Buddy member được chọn riêng vẫn hợp lệ.
- Buddy change không viết lại hồi tố Match/MatchPlan hiện có.
- Recommendation phải được kiểm tra stale với authoritative state trước Accept/Queue.
- QR chỉ mở Player View; không thực hiện check-in mutation.
- Host kiểm soát check-in.


---

## Current realtime and audit architecture

Snapshot v2 is authoritative for Player View; REST/React Query remain authoritative for Host. SSE publishes post-commit invalidations; fallback polling and fresh reconnect baselines prevent stale turn alerts. Web Push remains a distinct OS notification transport. P1.4 database audit events are transaction-local with token redaction; V15 is the last audited production migration. See [Master Plan](./01_MASTER_PLAN.md) and [QA](./03_TESTING_AND_QUALITY.md).

```mermaid
flowchart TD
  H[Host View] --> F[React / Vercel]
  P[Player PWA] --> F
  F -->|REST and snapshot| B[Spring Boot / Render]
  B -->|SSE invalidation| F
  B --> DB[(Supabase PostgreSQL / Flyway)]
  B --> WP[Web Push service]
  WP --> P
```



---

## iPhone Player PWA contract and root cause

# iPhone Player PWA fix

## Follow-up compatibility checkpoint — 2026-12-02

The 2026-12-01 root-cause and release record below is preserved. P0.2 snapshot v2, P0.3 SSE and P1.3 reconnect/offline UX were subsequently integrated (PRs [#20](https://github.com/vonghiazzz/sports-session-platform/pull/20), [#21](https://github.com/vonghiazzz/sports-session-platform/pull/21), [#22](https://github.com/vonghiazzz/sports-session-platform/pull/22), [#28](https://github.com/vonghiazzz/sports-session-platform/pull/28)). Preserve Player-specific manifest/start route, token-scoped access, OS Web Push permission and notification-click routing. SSE is not a substitute for Web Push when the app is closed. The P2.1 PR #30 CI run [46834272434](https://github.com/vonghiazzz/sports-session-platform/actions/runs/46834272434) completed Chromium and WebKit simulation successfully; this is not a new physical iPhone acceptance result. Recheck installed PWA relaunch, notification receipt/tap and QR rescan on a real iPhone after relevant changes. Track open work in [optimization roadmap](./01_MASTER_PLAN.md).


Date: 2026-12-01

## Root cause

Production manifest before the fix had:

- id = /
- start_url = /
- scope = /
- display = standalone

Route "/" renders HomePage, which is the Host/session-operations UI. The QR Player route is "/player-session/:token". Because index.html exposed only the global manifest, Add to Home Screen installed the global app and cold launch returned to "/", which explains why iPhone players opened Host View.

Source audit also confirmed:

- one origin-wide service worker "/sw.js" already existed;
- PushSubscription reuse/deduplication already existed;
- there was no Player-specific installed-app launch route;
- notification click previously depended on the personal Player route in the push payload.

The launch bug was therefore the manifest/routing/restore architecture, not duplicate service workers or duplicate subscriptions.

## Architecture after the fix

Host:

- index.html
- /manifest.webmanifest
- id=/
- start_url=/

Player:

- player.html
- /player-manifest.webmanifest
- id=/player-app
- start_url=/player-app
- display=standalone
- one shared /sw.js remains

QR bootstrap:

1. Open /player-session/<existing personal access token>.
2. Backend resolves the exact SessionParticipant.
3. Store one verified Player binding for the current browser.
4. Replace the visible browser history URL with /player-app.
5. Render Player View.

Installed-app / notification launch:

1. Open /player-app.
2. Read the stored binding.
3. Resolve the stored Player access again with the backend.
4. Confirm sessionId and sessionParticipantId still match.
5. Render Player View.

If storage is missing, invalid, expired, or mismatched, /player-app never falls back to Host Home. It shows a safe "scan QR again" recovery flow.

## Security and privacy

- Player manifest contains no phone number, participant identity, or credential.
- Push payload no longer contains the personal Player URL/token.
- Notification click opens/focuses /player-app, not a credential-bearing route.
- No new service worker is created.
- Existing PushSubscription reuse and endpoint ownership checks remain unchanged.
- Phone number stays optional and is not placed in manifest, launch URL, push data, or logs.
- The existing QR credential is removed from visible browser history after successful bootstrap when storage is available.

The repository currently has no backend Host authentication/authorization layer. This change guarantees that Player PWA routing does not grant or redirect into Host UI, but it cannot claim an authorization boundary the platform does not currently implement.

## iPhone UX

Player View shows installation instructions only when iOS is detected and the app is not already standalone:

1. Open Player View.
2. Tap Share in Safari or Chrome.
3. Choose Add to Home Screen.
4. Open the installed app "Người chơi".
5. Tap "Bật thông báo tới lượt".
6. Choose "Cho phép".

When notification permission is denied in standalone mode, Player View points the user to iPhone Settings > Notifications > Người chơi.

## Notification behavior retained

- "Sắp tới lượt" foreground notification.
- "Tới lượt bạn" Web Push.
- Existing foreground reminder/chime behavior.
- ACK remains valid after 30 seconds while the TurnCall is still actionable.
- Host still observes "Đã thấy".
- Reminder stops after acknowledgement.
- Host can replace a player after acknowledgement.
- Replacement rotates TurnCalls to the replacement participant; the old participant's acknowledgement does not carry over.


---

## PUSH-00 source audit (historical technical details)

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
  `frontend` as root and `dist` as output (`docs/04_DEPLOYMENT_AND_OPERATIONS.md`, sections 2 and
  6). `frontend/vercel.json:1-9` has a catch-all SPA rewrite to `index.html`;
  static files retain filesystem precedence per `docs/04_DEPLOYMENT_AND_OPERATIONS.md`, so a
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


---

## TO-BE: EOP IAM integration design — not verified as deployed

# EOP IAM Integration Architecture

## Status and scope — 2026-12-02

This document is the **TO-BE integration design**, not proof of deployed IAM enforcement. The original context below is a historical design audit. P0/P1 runtime improvements, token-scoped Player APIs, and P1.4 audit logging do not establish Host authentication, authorization, or organization isolation. No IAM implementation/release was verified during this documentation sync. Keep all eight implementation slices and deferred decisions as design/backlog until code, authorization tests and release evidence establish otherwise. Before commercial multi-host onboarding, explicitly validate tenant isolation, resource ownership, authentication and authorization. Track current priorities in the [optimization roadmap](./01_MASTER_PLAN.md); see [project state](./02_SYSTEM_ARCHITECTURE.md) for the runtime checkpoint.


## 1. Context

The Sports Session Platform currently has no authentication or authorization.
All Host screens and APIs operate over one shared data space. Enterprise
Operations Platform (EOP) is the central IAM bounded context and already owns
users, credentials, login, JWT issuance, authentication sessions, refresh-token
rotation, logout, authorization versions, roles, permissions, organization
scopes, and permission overrides.

This document records the audited integration design. It does not mark Sports
authentication as implemented and does not create an EOP roadmap phase.

Audited repository state:

- EOP branch `feature/be-nghia`, HEAD
  `78d22e654153ec715bb271350551ad20245f8796`, Flyway head V018.
- Sports branch `feature/host-live-session-ui-v1`, HEAD
  `ee8e692d447befbc94395d360d1b4a6357409372`, Flyway head V9.

## 2. System Boundaries

EOP owns:

- user identity and credentials;
- login, refresh-token rotation, logout, and authentication sessions;
- JWT signing keys and JWKS publication;
- Auth Clients;
- permission definitions, roles, assignments, organization scopes, hierarchy,
  and ALLOW/DENY overrides;
- authoritative runtime authentication and authorization state.

Sports owns:

- Sports organizations' local configuration and external IAM scope references;
- Venue, Court, Player, Session, SessionParticipant, Buddy, Match, MatchPlan,
  Matchmaking, and Rating business rules;
- mapping Sports endpoints to permission codes;
- resource ownership, tenant-aware queries, and Host operational constraints.

Sports must never read the EOP PostgreSQL database or Redis. It stores IAM UUIDs
as external references without cross-database foreign keys. IAM references are
accepted only from an authenticated, authoritative EOP contract and are checked
again when an ownership/assignment is created or changed.

The Player personal-link route remains a separate, opaque-token, read-only
capability in V1. It does not create an IAM identity or grant Host permissions.

## 3. Authentication Ownership

The audited EOP HTTP contract is:

| Concern | Current implementation | Source | Suitable for Sports? |
| --- | --- | --- | --- |
| Registration | `POST /api/v1/auth/register`; email, username, password | `RegistrationController`, `RegisterRequest` | Technically reusable, but not an Owner-scoped Host invitation workflow |
| Login | `POST /api/v1/auth/login`; `usernameOrEmail`, `password`, `clientCode` | `AuthController`, `LoginRequest` | Yes after provisioning `SPORTS_WEB` |
| Login result | Access token, `Bearer`, seconds-to-expiry, rotating opaque refresh token | `LoginResponse` | Yes; browser storage needs an explicit security decision |
| Refresh | `POST /api/v1/tokens/refresh`; raw opaque refresh token in JSON | `TokenController`, `TokenLifecycleServiceImpl` | Yes; rotation/replay semantics must be preserved |
| Logout | `POST /api/v1/auth/logout`; authenticated Bearer token | `AuthController`, `LogoutServiceImpl` | Yes |
| Current actor endpoint | No general `/me` or authentication-context response | Controller audit | No; required for external resource-server integration |
| Introspection | No token introspection/runtime-validation endpoint | Controller audit | No |
| Service-to-service authorization | No supported external resource-server contract | Controller/security audit | No |

EOP remains the only component that handles passwords and refresh-token family
state. Sports must not create a second user/password/role system.

## 4. Authorization Ownership

EOP owns permission codes and the facts that grant or deny them. Sports owns the
meaning of those codes at each endpoint and the mapping from a Sports resource
to an IAM authorization scope.

The authorization formula is:

```text
AUTHORIZED =
  authenticated and runtime-valid IAM actor
  AND required Sports permission is effective
  AND resource belongs to an IAM scope covered by the actor's effective grants
  AND any Sports-specific assignment rule is satisfied
```

An organization ID, Venue ID, or scope ID supplied by the browser is never
authorization evidence. Sports resolves the requested resource, derives its
scope from persisted ownership, and applies the rule server-side.

## 5. JWT Contract

EOP issues RS256 access tokens with JOSE `typ=at+jwt` and a configured `kid`.
The public key is exposed at `GET /.well-known/jwks.json` and the route is public
in every profile.

| Claim | Meaning | Produced/required by EOP | Sports usage |
| --- | --- | --- | --- |
| `iss` | Configured EOP issuer | Produced; decoder validates | Require exact configured issuer |
| `aud` | One globally configured EOP audience | Produced; decoder validates | Require exact audience; currently not client-specific |
| `sub` | IAM User UUID | Produced; converter requires UUID | `iamUserId` |
| `sid` | Persisted Auth Session UUID | Produced; converter requires UUID | `authSessionId` and runtime validation |
| `client_id` | Auth Client UUID, not client code | Produced; converter requires UUID | Bind token to expected `SPORTS_WEB` client/context |
| `jti` | Unique access-token ID | Produced; converter requires nonblank | Revocation/audit/cache identity |
| `token_type` | Literal `access` | Produced; decoder and converter validate | Reject non-access tokens |
| `authz_version` | User authorization version at issuance/refresh | Produced; converter requires positive number | Runtime staleness and cache key |
| `policy_version` | Global policy version at issuance/refresh | Produced; converter requires positive number | Runtime staleness and cache key |
| `amr` | Authentication methods; currently includes `PASSWORD` | Produced; converter requires non-empty supported array | Authentication context/audit |
| `aal` | Assurance level; password login currently `1` | Produced; converter requires 1..3 | Future step-up policy; retain now |
| `iat` | Issued-at instant | Produced | Audit and token age |
| `nbf` | Not-before instant | Produced; timestamp validation applies | Standard validation |
| `exp` | Access-token expiry | Produced; decoder/converter require valid expiry | Hard upper cache/token lifetime |

Roles, permission codes, scoped grants, organization scope IDs, and overrides
are intentionally not embedded in the JWT. EOP loads global authorities from
cache/database after runtime validation. Scoped authorization is evaluated from
database-backed assignments, hierarchy, and overrides.

The signing configuration loads one RSA private/public key pair at startup and
publishes one public JWK. `kid` supports key identification, but there is no
multi-key rotation window or automatic key rotation. A future key rotation must
publish old and new verification keys during overlap before switching signing.

Sports can use Spring Security `oauth2ResourceServer().jwt(...)` with:

- issuer: the exact EOP `EOP_JWT_ISSUER` value;
- JWK set URI: `<EOP_BASE_URL>/.well-known/jwks.json`;
- RS256 only;
- exact audience validation;
- JOSE `typ=at+jwt` validation;
- `token_type=access` validation;
- required UUID/version/method/assurance claims.

Local signature verification is necessary but not sufficient.

```text
Can Sports verify EOP access-token signatures locally using JWKS? YES
```

## 6. Runtime Validation Contract

For each EOP API request, `IamJwtAuthenticationConverter` currently checks:

- the User exists and remains `ACTIVE`;
- token `authz_version` equals the current User version;
- Auth Session exists and belongs to the token User and Auth Client;
- Session is not revoked and is within idle and absolute expiry;
- Session authorization and policy versions equal the token versions;
- password credential is not expired when password expiry is enabled;
- global policy version equals the token version;
- token is an access token.

`JwtBlacklistFilter` additionally checks Redis `jti` blacklist state and falls
back to authoritative PostgreSQL Auth Session state if Redis is unavailable.
Logout revokes the Session and refresh tokens, and blacklists the current JTI.
Refresh-token replay revokes the whole Session/token family.

JWKS-only Sports validation cannot immediately detect logout, administrative
session revocation, user lock/disable/delete, authorization-version changes,
policy-version changes, or refresh-token replay revocation. It detects them
only after access-token expiry. JWKS-only therefore weakens EOP's current
security semantics.

Current conclusion:

```text
EXTERNAL RESOURCE SERVER RUNTIME VALIDATION CONTRACT MISSING
```

Architecture comparison:

| Option | Strength | Cost/risk | Decision |
| --- | --- | --- | --- |
| A — JWKS only | Lowest latency; Sports can continue during an EOP outage while cached keys remain valid | Logout, replay revocation, User/session disable, and version changes remain accepted until `exp` | Reject because it weakens current IAM semantics |
| B — JWT + IAM runtime introspection/context | Preserves authoritative User, Session, Client, version, policy, and scoped authorization checks | One EOP dependency per uncached request; needs strict timeout/failure policy | Recommended correctness baseline |
| C — JWT + versioned/cached context | Reduces read latency and IAM load | Bounded stale window; cache key/invalidation errors can extend revoked access | Allow only as a measured optimization for reads; not mutation authority |
| D — direct EOP database/Redis or copied IAM tables | None that justifies boundary violation | Tight coupling, credential exposure, split authority | Prohibited |

Recommended contract: EOP exposes a supported authenticated token-context
endpoint for external resource servers. Over TLS, Sports presents the end-user
Bearer token. EOP applies the same decoder, blacklist/session/user/version
checks as its own requests and returns a minimal context containing:

- User, Session, Auth Client, JTI, expiry, authz version, and policy version;
- client code or an authoritative `SPORTS_WEB` binding;
- effective global permissions;
- effective organization-scoped grants and DENY/ALLOW override results needed
  for tenant filtering and endpoint decisions.

The exact URL and response DTO are intentionally deferred to the first
implementation slice. The existing `/api/v1/authorization/inspect` endpoint is
not this contract: it requires global `iam.authorization.inspect`, can inspect
an arbitrary user/scope, and is an administrative explanation API.

Recommended external resource-server pattern:

1. Sports validates signature, issuer, audience, time, JOSE type, token type,
   and required claim shapes locally with cached JWKS.
2. Sports obtains authoritative runtime token and scoped authorization context
   from EOP.
3. Sports maps that context to `CurrentSportsActor`.
4. Sports resolves the target resource and enforces permission, IAM scope, and
   any local assignment.

Security-sensitive mutations require fresh EOP validation and fail closed.
Read-only requests may later use a bounded context cache, never beyond token
expiry and with a target TTL of 30 seconds or less. Cache keys must include at
least User ID, Session ID, Client ID, JTI, authorization version, and policy
version. A cache is an explicit revocation-delay tradeoff, not an authority of
its own.

## 7. Auth Client Model

The only provisioned first-party client is currently:

| Code | Type | Status | Access TTL | Refresh idle | Refresh absolute | Refresh allowed |
| --- | --- | --- | ---: | ---: | ---: | --- |
| `EOP_WEB` | `WEB` | `ACTIVE` | 600 seconds | 7 days | 30 days | Yes |

A separate `SPORTS_WEB` public client is appropriate because EOP sessions are
bound to an Auth Client UUID and TTL/disable policy is client-specific.

Recommended provisioning mirrors the established web policy:

| Field | Value |
| --- | --- |
| code | `SPORTS_WEB` |
| type | `WEB` |
| status | `ACTIVE` |
| access TTL | 600 seconds |
| refresh idle TTL | 604800 seconds (7 days) |
| refresh absolute TTL | 2592000 seconds (30 days) |
| allow refresh token | `true` |

Provisioning requires a new EOP migration but no Auth Client schema change.
The current JWT audience is globally configured and does not derive from the
Auth Client. Therefore audience alone cannot distinguish `SPORTS_WEB` from
`EOP_WEB`. Until EOP gains per-client audiences, Sports must require the
authoritative `SPORTS_WEB` client binding from the external token-context
contract (or a securely configured expected Auth Client UUID).

## 8. Sports Roles and Permissions

EOP permission codes require exactly `module.resource.action`, so Sports codes
fit naturally. Permissions should be system-provisioned, `ORG_SCOPED`, and
active. Read actions are `NORMAL`; state-changing management actions are
`SENSITIVE`; Host delegation is `CRITICAL`.

```text
Can Sports permissions live naturally in EOP IAM? YES
```

Proposed minimum catalog:

- `sports.venue.read`, `sports.venue.manage`
- `sports.court.read`, `sports.court.manage`
- `sports.player.read`, `sports.player.manage`
- `sports.session.read`, `sports.session.create`, `sports.session.manage`
- `sports.participant.manage`
- `sports.match.read`, `sports.match.manage`
- `sports.match_plan.manage`
- `sports.matchmaking.manage`
- `sports.host.assign`

| Permission | SPORTS_OWNER | SPORTS_HOST | Scope |
| --- | --- | --- | --- |
| `sports.venue.read` | Allow | Allow | COMPANY/BRANCH |
| `sports.venue.manage` | Allow | Deny | COMPANY/BRANCH |
| `sports.court.read` | Allow | Allow | COMPANY/BRANCH |
| `sports.court.manage` | Allow | Deny | COMPANY/BRANCH |
| `sports.player.read` | Allow | Allow | COMPANY/BRANCH through membership |
| `sports.player.manage` | Allow | Deny | COMPANY |
| `sports.session.read` | Allow | Allow | COMPANY/BRANCH |
| `sports.session.create` | Allow | Allow | COMPANY/BRANCH |
| `sports.session.manage` | Allow | Allow | COMPANY/BRANCH |
| `sports.participant.manage` | Allow | Allow | COMPANY/BRANCH |
| `sports.match.read` | Allow | Allow | COMPANY/BRANCH |
| `sports.match.manage` | Allow | Allow | COMPANY/BRANCH |
| `sports.match_plan.manage` | Allow | Allow | COMPANY/BRANCH |
| `sports.matchmaking.manage` | Allow | Allow | COMPANY/BRANCH |
| `sports.host.assign` | Allow | Deny | COMPANY/BRANCH |

`SPORTS_OWNER` and `SPORTS_HOST` should be assignable system roles supporting
COMPANY and BRANCH scopes. They must not receive `iam.rbac.manage`,
`iam.user.update`, or other global IAM-administration permissions.

EOP already supports role assignment revocation, active/expired assignment
filtering, hierarchy coverage, and DENY > ALLOW > role grant > default-deny.
Although the schema supports assignment expiry, the current assignment request
does not expose `expiresAt`; that is not required for the first Sports slice.

## 9. Organization Mapping

Recommended mapping is:

```text
Sports Club / Business -> EOP COMPANY
Sports Venue           -> EOP BRANCH
Sports Court           -> Sports-only child of Venue
```

This reuses EOP's COMPANY-to-BRANCH hierarchy and closure-based ancestor
coverage without introducing a Sports-specific IAM scope type. A COMPANY Owner
can cover all child Venue/BRANCH scopes, while a Host can be limited to one or
more BRANCH scopes.

Sports should keep its own organization/venue business records and persist the
corresponding EOP authorization-scope UUIDs as external references. The EOP
branch is authorization identity; the Sports Venue remains the scheduling
aggregate. No database foreign key crosses bounded contexts.

## 10. Sports Resource Ownership

| Resource | Scope/ownership strategy |
| --- | --- |
| Sports Organization | References one EOP COMPANY authorization scope |
| Venue | Belongs to Sports Organization and references one EOP BRANCH scope |
| Court | Derives organization/BRANCH through Venue |
| Session | Derives scope through its persisted Venue; never trusts request scope |
| SessionCourt | Derives through Session and physical Court; both must belong to the same tenant |
| SessionParticipant | Derives through Session; Player membership is checked when added |
| Buddy Pair | Derives through both SessionParticipants and Session |
| Match | Derives through Session |
| MatchPlan | Derives through Session |
| Matchmaking recommendation | Ephemeral; authorized through Session/Court scope |
| Player | Global identity plus organization membership, described below |
| Rating | Global per Player/Sport/MatchFormat; access is mediated by Player membership and tenant-aware history presentation |

Current tenancy hotspots:

| Current Sports operation | Current behavior | Required future scoping |
| --- | --- | --- |
| `GET /api/venues` | Returns every Venue | Filter by visible COMPANY/BRANCH scopes |
| Venue/Court create/get/list | Loads by raw ID or lists all children | Require permission and derive/verify Venue scope; hide foreign-tenant IDs |
| `GET /api/sessions` | `findAllForDiscovery()` returns every Session | Query only Sessions under visible Venue scopes |
| Session get/lifecycle | Loads Session by ID only | Resolve Session plus Venue scope and Host grant before use |
| Participants/Buddy/personal-access administration | Checks Session relationships, not actor scope | Require Session scope; personal-access issuance is Host-only |
| Public `/api/player-session-access/{token}` | Opaque token resolves read-only Player view | Keep public, minimize returned data, rate-limit, retain unguessable token |
| Player list/search/get/history | Global search/read | Restrict to organization memberships; avoid cross-tenant history leakage |
| Player create/update | Global mutation | Owner-scoped membership rules and explicit global-identity policy |
| Match list/create/start/complete/cancel | Session or Match ID only | Derive Session scope before read/mutation |
| MatchPlan list/update/move/reorder/cancel/start | Session or plan ID only | Derive Session scope and return 404 across tenants |
| Matchmaking generate/accept/queue | Session/Court IDs only | Require matchmaking/manage permission in derived Session/Venue scope |
| Rating reconciliation | Internal scheduler, no actor | Remains system-internal; tenant-aware reads are enforced at API boundary |

Adding authentication without changing these repository/service entry points
would still leak or mutate cross-organization data.

## 11. Host Assignment

V1 recommendation is H2, Venue-level Host membership, implemented through an
EOP `SPORTS_HOST` role assignment at the Venue's BRANCH scope. Sports should
not duplicate the same assignment in a `venue_host_assignments` table unless a
future Sports-only assignment attribute is proven necessary.

A Host can operate Sessions under assigned Venue scopes. COMPANY-scoped Owners
cover all Venue branches beneath the Company. H1 (`sessions.host_user_id`) is
too restrictive for shift/backup Hosts. H3 can later add an optional primary
Host for accountability or scheduling, but it is not needed for authorization
V1.

Current EOP administration is not safe for Owner self-service delegation:

- role assignment/revocation requires global `iam.rbac.manage`;
- user listing requires `iam.user.read` and is not scope-filtered;
- public registration is not an invitation or scoped account-provisioning API;
- no API constrains an administrator to roles/scopes below their own grant.

Therefore a delegated Host administration contract is missing. It must enforce
that an Owner can invite/find a user, assign only `SPORTS_HOST`, target only
covered COMPANY/BRANCH scopes, revoke only covered Sports assignments, and list
only Hosts in scope. Granting global IAM administration is prohibited.

```text
Can SPORTS_OWNER safely administer Hosts using existing IAM APIs? NO
```

## 12. Player Ownership Decision

Options considered:

- P1, organization-owned Player: simplest isolation but duplicates one human
  across clubs and fragments the existing global Player code/rating identity.
- P2, global Player plus organization membership: preserves global identity
  while allowing strict tenant visibility and membership lifecycle.
- P3, globally shared Player directory: simplest reuse but leaks identity and
  activity between unrelated organizations.

V1 recommendation is P2:

```text
players (global identity, global playerCode)
organization_players (organization, player, membership status/metadata)
```

Organizations may search/read only their members plus an explicit, privacy-safe
join/invite flow. `playerCode` must not become an unrestricted global directory
lookup. Rating can remain global because the existing model is keyed to Player,
Sport, and MatchFormat, but detailed Rating history must not reveal another
organization's Session/Match data. Cross-organization profile linking,
consent, duplicate resolution, and history redaction require product decisions
before migration design.

## 13. CurrentSportsActor Model

Conceptual immutable request actor:

```text
CurrentSportsActor
- iamUserId
- authSessionId
- authClientId
- tokenId
- tokenExpiresAt
- authorizationVersion
- policyVersion
- authenticationMethods
- assuranceLevel
- globalPermissions
- scopedPermissionGrants
- scopedPermissionDenies
- coveredOrganizationScopeIds
```

Sources:

- JWT: User, Session, Client, JTI, expiry, versions, AMR, and AAL.
- EOP runtime context: current validity, authoritative Client binding,
  permissions, scoped grants/denies, and organization coverage.
- Sports database: Organization/Venue external scope mapping, Player
  membership, resource parentage, and future Sports-only assignment metadata.

## 14. Request Authorization Flow

Example: check in a SessionParticipant.

1. Require a Bearer access token.
2. Validate EOP JWT signature and fixed claims locally.
3. Obtain fresh EOP runtime context for this mutation.
4. Require `sports.participant.manage` (or the finalized equivalent).
5. Load SessionParticipant by participant ID and Session ID.
6. Load the Session and its persisted Venue ownership mapping.
7. Derive the EOP BRANCH scope; never accept scope from the request.
8. Confirm the effective grant/override covers that BRANCH.
9. Apply any future Sports-local assignment constraint.
10. Execute the existing lifecycle command.

For an inaccessible cross-tenant object, return 404 to avoid confirming its
existence. For collection endpoints, return only visible rows.

HTTP policy:

- 401: missing, malformed, expired, wrong issuer/audience/type, or
  authoritatively stale/revoked token.
- 403: runtime-valid actor can see the tenant/resource but lacks the required
  permission or assignment.
- 404: resource does not exist or is outside the actor's visible scope.
- 503: EOP runtime validation is unavailable and no permitted fresh context is
  usable; dependency outage is not falsely reported as invalid credentials.

## 15. Deployment Topology

```text
Browser
  -> Vercel Sports SPA
  -> EOP login/refresh/logout
  -> Render Sports API with Bearer access token
       -> EOP JWKS + runtime token-context API
       -> Supabase Sports PostgreSQL

EOP service
  -> EOP PostgreSQL and Redis (never accessed by Sports)
```

Conceptual future environment variables:

Sports frontend (public):

- `VITE_API_BASE_URL`
- `VITE_EOP_BASE_URL`
- `VITE_EOP_CLIENT_CODE=SPORTS_WEB`

Sports backend:

- `EOP_ISSUER`
- `EOP_JWK_SET_URI`
- `EOP_EXPECTED_AUDIENCE`
- `EOP_RUNTIME_CONTEXT_URI`
- expected `SPORTS_WEB` binding/configuration if not returned by context
- bounded timeout/cache settings

EOP:

- exact allowed Sports Vercel origin if the SPA calls EOP directly;
- any future resource-server contract authentication/configuration.

EOP currently enables Spring Security CORS but defines no audited application
`CorsConfigurationSource`; direct Vercel-to-EOP browser calls therefore require
an explicit, exact-origin CORS configuration or an approved same-origin/BFF
topology.

## 16. Failure Policy

| Failure | Required policy |
| --- | --- |
| JWKS temporarily unreachable | Use already cached, unexpired verification keys; unknown `kid`/cold cache fails closed with 503 |
| Runtime-context endpoint unavailable | Mutations fail closed with 503; reads may use only an explicitly fresh bounded cache entry |
| IAM database unavailable | EOP cannot establish runtime truth; Sports fails closed/503 |
| IAM Redis unavailable | EOP's existing PostgreSQL Auth Session fallback remains authoritative; Sports consumes the EOP result |
| Sports has cached context | Never use after token expiry/cache TTL; never blind fail-open; mutation path requires fresh validation |

Calling EOP on every Sports request adds network/database latency and makes EOP
a synchronous availability dependency. Start with correctness: fresh validation
for mutations and a small read cache only after measurements. Use short connect
and response timeouts, circuit-break dependency failures as 503, and observe
latency/error rates. Do not cache by User ID alone.

## 17. Security Rules

- EOP is the sole credential, session, token, role, permission, and IAM scope
  authority.
- Sports never reads EOP database/Redis and never stores passwords or raw
  refresh-token families in its domain database.
- Never use JWKS-only validation as proof of current session/user/policy state.
- Require exact issuer, audience, algorithm, JOSE type, token type, and
  `SPORTS_WEB` client binding.
- Never accept tenant/scope claims from request parameters as authority.
- Never create cross-database foreign keys.
- Never grant `iam.rbac.manage` globally to a Sports Owner.
- Apply EOP DENY overrides before ALLOW/role grants.
- Mutations fail closed when current authorization cannot be established.
- Cross-tenant IDs return 404; collection queries are tenant-scoped at the
  repository boundary, not filtered only in the UI.
- Keep the Player personal-token flow read-only, opaque, rate-limited, and
  isolated from Host APIs.
- Frontend hides controls for usability only; backend authorization is final.

Frontend token storage recommendation for the current JSON-token EOP contract:

- keep the access token in memory;
- for an MVP direct-SPA flow, keep the rotating refresh token in
  `sessionStorage`, never `localStorage`, acknowledging that XSS can still read
  it and page/tab lifecycle affects login persistence;
- apply a strict CSP and clear all token state on logout/refresh replay;
- prefer a later same-origin BFF/HttpOnly Secure cookie design before broader
  production exposure, but do not add a second password/role system in Sports.

## 18. API Contract Gaps

Already available in EOP:

- registration, login, refresh rotation/replay detection, and logout;
- RS256 access tokens and public JWKS;
- runtime User/Session/Client/version/policy validation inside EOP;
- global and scoped RBAC with hierarchy and ALLOW/DENY overrides;
- user/session/RBAC administration for global IAM administrators.

Reusable with no change:

- login/refresh/logout payloads and token semantics;
- JWKS signature verification;
- User UUID, Session UUID, Client UUID, JTI, version claims;
- COMPANY/BRANCH hierarchy and scoped authorization engine.

Requires provisioning only:

- `SPORTS_WEB` Auth Client;
- Sports permission catalog;
- `SPORTS_OWNER` and `SPORTS_HOST` roles and mappings.

Requires a new EOP public/service contract:

- external resource-server runtime token/context validation;
- authoritative `SPORTS_WEB` client-code binding or per-client audience policy;
- scoped grants/denies/covered scopes suitable for Sports list filtering;
- delegated Owner Host invitation/list/assign/revoke constrained by scope;
- exact-origin CORS if the SPA calls EOP directly.

Requires Sports-side implementation:

- Spring Security resource-server foundation and `CurrentSportsActor`;
- public-route policy for health and Player personal access;
- organization/Venue external IAM scope mapping;
- Player organization membership;
- tenant-aware repositories/services and endpoint permissions;
- Host/Owner frontend authentication and role-aware navigation.

Requires product decisions:

- Player membership invitation/linking/privacy and Rating-history exposure;
- direct SPA token storage versus BFF hardening;
- whether EOP adopts per-client audiences or Sports validates Client UUID/context;
- whether Owner can create IAM users or only invite existing/self-registered
  users;
- whether Session gains an optional primary Host after Venue-scoped V1.

## 19. Migration Plan

Current heads:

- EOP: V018 (`V018__create_password_recovery_request_queue.sql`).
- Sports: V9 (`V9__add_player_code.sql`).

Likely future EOP migration work:

- provision `SPORTS_WEB`;
- provision Sports system permissions, roles, supported scope types, and role
  permission mappings;
- schema only if the chosen external contract/client-auth model proves it is
  required.

Likely future Sports migration work:

- Sports Organization with external EOP COMPANY scope UUID;
- Venue organization ownership and external EOP BRANCH scope UUID;
- `organization_players` membership and constraints;
- indexes supporting organization-scoped Venue, Session, and Player queries;
- optional local audit/assignment fields only when required by an approved
  slice.

At implementation time use the next available migration version after
rechecking each repository. With the audited heads those would currently be
EOP V019 and Sports V10, but neither file is created by this design task.

## 20. Implementation Slices

### Slice 1 — External IAM Resource Server Contract

- Repo: EOP
- Goal: expose runtime-valid token context with client binding and scoped
  authorization data while preserving current validation semantics.
- Migration: no, unless service authentication design requires persistence.
- API: yes, new supported external context contract.
- Acceptance: logout, replay, user disable, authz/policy changes, Session expiry,
  scoped DENY, and Redis-to-PostgreSQL fallback are covered.
- Risk: contract leakage, latency, and accidentally weakening runtime checks.

### Slice 2 — SPORTS_WEB and Sports Authorization Catalog

- Repo: EOP
- Goal: provision Auth Client, permissions, roles, scope types, and mappings.
- Migration: yes, next verified EOP version.
- API: no behavior change expected.
- Acceptance: deterministic provisioning; `SPORTS_WEB` issues 10-minute access
  tokens; roles grant only Sports permissions at COMPANY/BRANCH scopes.
- Risk: wrong scope/risk classification or client-binding ambiguity.

### Slice 3 — Sports Authentication Foundation

- Repo: Sports backend
- Goal: local JWT validation, EOP runtime context adapter,
  `CurrentSportsActor`, public route allow-list, consistent 401/503 handling.
- Migration: no.
- API: Host APIs become authenticated; health and personal-token read remain
  explicitly public.
- Acceptance: wrong issuer/audience/type/client and revoked/stale contexts fail;
  no business authorization is inferred from browser input.
- Risk: regressions to public Player personal access or outage semantics.

### Slice 4 — Organization/Venue Ownership

- Repo: Sports backend
- Goal: add Sports Organization external COMPANY scope and Venue external BRANCH
  scope; scope Venue/Court reads and writes.
- Migration: yes, next verified Sports version.
- API: organization-aware creation/read contracts.
- Acceptance: Owner sees own hierarchy; foreign-tenant IDs return 404; no
  cross-database foreign keys.
- Risk: backfilling existing shared Venue data.

### Slice 5 — Player Organization Membership

- Repo: Sports backend
- Goal: implement P2 membership and tenant-safe Player search/read/write/history.
- Migration: yes.
- API: membership/invitation or linking contract required.
- Acceptance: global UUID/playerCode retained; no unrestricted cross-tenant
  directory or Match-history leakage.
- Risk: identity linking, privacy, duplicate resolution, and Rating visibility.

### Slice 6 — Session-Derived Tenancy and Host Enforcement

- Repo: Sports backend
- Goal: scope Session, Participant, Buddy, Court allocation, Match, MatchPlan,
  Matchmaking, and Rating-history operations through persisted Venue scope.
- Migration: normally no beyond Slice 4; optional audit fields may require one.
- API: authorization behavior/404 semantics change, domain contracts remain.
- Acceptance: every listed tenancy hotspot has positive and cross-tenant tests;
  Venue-scoped Host can operate only covered Sessions.
- Risk: one unscoped ID lookup can become a tenant escape.

### Slice 7 — Delegated Host Administration

- Repo: EOP, then Sports frontend
- Goal: Owner safely lists/invites and assigns/revokes `SPORTS_HOST` only in
  covered COMPANY/BRANCH scopes.
- Migration: possibly no; recheck after contract design.
- API: yes, constrained delegated-administration endpoints.
- Acceptance: Owner cannot assign IAM/admin roles, escape owned hierarchy, or
  enumerate unrelated users; authz versions increment on change.
- Risk: privilege escalation; requires adversarial integration tests.

### Slice 8 — Frontend Authentication and Role-Aware UX

- Repo: Sports frontend, plus deployment configuration
- Goal: login/refresh/logout, Bearer attachment, 401 recovery, route guards, and
  Owner/Host navigation using the approved token-storage topology.
- Migration: no.
- API: consumes EOP and authenticated Sports APIs.
- Acceptance: `SPORTS_WEB` login, refresh rotation, logout, expired/revoked
  handling, and direct-route reload work on Vercel; QR Player flow still works.
- Risk: browser token exposure, concurrent refresh races, and CORS.

## 21. Deferred Decisions

- Per-client JWT audience versus authoritative Client UUID/context binding.
- Exact external runtime-context URL, DTO, caller authentication, cache TTL,
  and rate limits.
- Direct SPA/sessionStorage MVP versus same-origin BFF/HttpOnly-cookie hardening.
- Owner invitation versus existing-user assignment workflow.
- Player linking/consent and cross-organization Rating-history redaction.
- Optional Session primary Host and operational audit attribution.
- Multi-key JWKS rotation overlap.
- Any IAM scope type beyond existing COMPANY/BRANCH; `VENUE` is not proposed.
- Player account authentication; the V1 QR read-only flow remains accountless.


## P2.2A — Finance settlement core (TESTING on PR #32)

### AS-IS production before P2.2A
- Session Finance V1 persists aggregate male/female revenue, court cost, and shuttle items.
- V14 supports partial-tube shuttle pricing through `used_pieces / pieces_per_tube * unit_price`.
- There is no participant-level owed/paid ledger or closeout state in production yet.

### TO-BE contract under test
- Flyway V16 adds nullable `session_finances.closed_at`.
- V16 creates `session_finance_participant_payments` keyed by `(session_id, session_participant_id)`.
- A composite FK to `session_participants(session_id, id)` enforces that a payment row cannot reference a participant from another Session.
- Amounts are non-negative and `amount_paid <= amount_owed` is enforced in both application validation and PostgreSQL.
- Payment status is derived, not persisted: `NOT_DUE | UNPAID | PARTIAL | PAID`.
- Existing `PUT /api/sessions/{sessionId}/finance` remains backward-compatible: omitting `participantPayments` preserves existing payment rows.
- New `POST /api/sessions/{sessionId}/finance/close` closes only when outstanding participant balance is zero. A closed ledger rejects later save attempts with conflict semantics.
- Payment insert/update/delete mutations emit Session Audit events through a V16 trigger. Existing V15 finance/shuttle audit remains unchanged.
- Host UI receives participants from the existing Live Session read model; opening Finance does not add a new polling source.
- Frontend settlement controls are capability-gated on the presence of `participantPayments` in the finance response. During a Vercel-before-Render rollout window, Finance V1 remains usable and the new controls stay hidden.
- P2.2A does not yet implement shuttle presets, beginning/ending inventory, cost-per-match/player, or export. Those remain P2.2B.


## P2.2B1 — Shuttle catalog presets (IN_PROGRESS)

- Presets are global configuration, not historical Finance entities.
- A preset contains: `name`, `defaultTubePrice`, `defaultPiecesPerTube`, `active`.
- Session Finance shuttle items continue to persist value snapshots (`name`, price, pieces/tube, usage). They deliberately do **not** hold a foreign key to the preset.
- Changing or deactivating a preset therefore cannot rewrite a closed or historical Session ledger.
- Host Finance loads presets lazily only when the “Mẫu cầu” control is opened; normal Finance V1/P2.2A rendering adds no extra catalog request.
- B1 provides list/create/update. Deactivation is an update, preserving stable preset IDs and avoiding destructive deletion.


## P2.2B2A — Shuttle inventory snapshot (IN_PROGRESS)

- Inventory is stored on `session_finance_shuttle_items`, not on the global preset catalog.
- V18 adds optional `opening_pieces` and `closing_pieces`.
- When both are present, the authoritative usage invariant is:
  `used_pieces = opening_pieces - closing_pieces`.
- PostgreSQL rejects partial inventory pairs, negative inventory, closing > opening, missing pieces/tube, or a used-pieces mismatch.
- Existing manual usage rows remain valid because both inventory columns are nullable.
- Session Finance continues to store copied shuttle name/price/pieces-per-tube values; preset edits never rewrite historical inventory.
- Response capability `inventoryTrackingSupported=true` lets the frontend hide the new controls while an older backend is still serving during independent Vercel/Render rollout.
- Existing V15 shuttle audit trigger serializes the full row with `to_jsonb`, so V18 inventory columns are automatically included in audit before/after state without a new trigger.


## P2.2B2B — Finance analytics and settlement export (TO-BE under test, 2026-12-02)

- This slice is intentionally frontend-derived; it adds no database table, migration, or persisted aggregate.
- shuttleCost remains sourced from the Session Finance draft/snapshot and therefore preserves existing whole-tube, manual piece, and B2A inventory-derived pricing semantics.
- Cost per match denominator is the count of raw Live Session matches whose status is exactly COMPLETED; PLAYING, CREATED, and CANCELLED are excluded.
- Cost per player denominator is the real SessionParticipant set already loaded by Live Session across waiting, registered, paused, playing, and left states. Manual finance male/female counts are not treated as identity or attendance truth.
- Derived VND values are rounded to the nearest integer. A zero denominator produces an explicit unavailable state, not zero or infinity.
- Settlement export is generated in the browser from the current displayed Finance state as UTF-8 BOM CSV. It contains summary totals, denominator counts, derived shuttle unit costs, shuttle rows, and participant payment rows.
- CSV export is read-only and does not close, save, or mutate Session Finance. P2.4 remains the broader end-of-session reporting/export feature; B2B export is finance-specific only.


## P2.3 — QR scanner progressive-enhancement architecture (TO-BE under test, 2026-12-02)

- Existing Player View URL validation remains same-origin and limited to /player-session/{token}; photo/manual inputs reuse the same parser as live camera decoding.
- Live-camera QR decoding is limited to one decode attempt every 100 ms (~10 FPS) while requestAnimationFrame remains responsible only for frame scheduling.
- Camera acquisition prefers facingMode environment. When a user selects a concrete camera, exact deviceId is attempted first; failure falls back to the environment camera rather than breaking the scanner.
- Video inputs are enumerated only after camera permission so browser labels can be available. The selector is rendered only when multiple inputs exist.
- Torch is feature-detected through MediaTrackCapabilities.torch and toggled with applyConstraints; failure disables the torch control without disabling scanning.
- Photo-library decode is entirely client-side. createImageBitmap is preferred; an Image/object-URL fallback supports browsers that lack that API.
- Manual link paste, photo decode and camera decode all pass through one acceptance path with same-origin validation, 1.5-second duplicate suppression and optional haptic success feedback.
- P2.3 does not change backend APIs, authentication, Player PWA routing, service worker, Web Push or TurnCall semantics.


## P2.4 Session report architecture — 2026-12-02

AS-IS release candidate:
- Session report is a frontend read model; it does not persist a second copy of Session truth.
- Attendance/results come from existing SessionParticipant and Match reads already present in Live Session.
- Rating deltas use the existing Player rating-history API and are filtered by the Session's completed Match IDs before aggregation. Current rating alone is never used to invent a session delta.
- Fairness data reuses `composeFairPlayAnalytics` without changing score semantics.
- Finance/shuttle data uses the existing Session Finance read endpoint; unavailable finance remains explicit rather than defaulting to fabricated zero evidence.
- Rating-history queries are lazy because `SessionReportPanel` mounts only when Host opens the report.
- CSV is generated client-side; print uses browser print CSS. No backend report/PDF service is introduced in this phase.
- P2.4 changes no auth, SSE, Snapshot v2, PWA, Web Push, TurnCall, matchmaking, audit, finance persistence, database schema or migration.

## CR-14 architecture note — operational state precedence (2026-12-03)

CR-14 formalizes one presentation/runtime invariant: **Match and SessionParticipant runtime state is authoritative for whether a player is currently playing; TurnCall acknowledgement is notification history, not playing-state authority.**

- Host and Player views must not derive `PLAYING` from ACK/arrival state.
- Active-Match TurnCalls are retained for audit but are not actionable overdue items.
- A `PLAYING` Match receives no reminder retry after the initial delivery claim.
- Participant payment `Thu đủ` reuses the existing Session Finance aggregate/save transaction; no parallel payment aggregate was introduced.
- Shuttle preset deletion is a catalog deactivation (`active=false`); historical Session Finance values remain snapshots.
- Audit scrolling is presentation-only and does not affect polling/SSE/query semantics.
- CR-14D changes presentation labels only; API/domain enums remain stable.
- CSV machine headers are intentionally retained for compatibility in this batch.

**Known TurnCall limitation:** the current architecture still creates TurnCalls from the after-commit `MatchStarted` event. CR-14C reconciles stale/actionable behavior after start but does not introduce a new pre-start notification lifecycle.

