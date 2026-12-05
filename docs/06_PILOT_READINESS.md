# Sports Session Platform — CR-12A Controlled Pilot Readiness Runbook

Status: **PREPARATION_COMPLETE / PILOT_NOT_LAUNCHED**

Last updated: 2026-12-03

## 1. Purpose and release boundary

This document prepares the operational package for a future controlled Sports pilot. It is **not authorization to launch a real multi-Host pilot**, create billing, change authentication, or collect new categories of personal data.

Current application release baseline:

- application SHA: `136eaa60ccdf2acfeba2009f57f6c4b3b269a03c`;
- CR-14A/B/C/D/E: `PRODUCTION_VERIFIED`;
- Flyway: V18;
- EOP/IAM and tenant isolation: `DEFERRED_EOP_INTEGRATION`;
- physical iPhone acceptance: `UNVERIFIED_DEVICE`.

A real multi-Host pilot remains **NO-GO** until EOP/IAM tenant/security boundaries are integrated and independently verified. This runbook can be used to prepare or later operate an explicitly authorized controlled single-Host evaluation, but this CR does not start one.


### 2026-12-05 - Final isolated HTTPS UAT checkpoint

Feature commit: `c35955484b3f1553ba3bbdf1b1d79e159f212daf`.
Feature tree: `2b2aecf248947d74bf8bc4097e6977d6fe1a8807`.
Local branch: `integration/sports-online-uat`.
Remote/main baseline: `d52adf6eafb76027a32e5c1238024e48305f452f`.
Flyway V18; 39 cumulative feature paths; zero migration changes.
[PM authorization](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434470132); [Final feature build](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7434524167).

CR-12A preparation remains DONE; no real pilot launched.
The earlier application baseline above is historical.
This update concerns isolated Owner evaluation only,
not a multi-Host or paid pilot.

| Scope | Status |
|---|---|
| Owner synthetic HTTPS UAT | CONDITIONAL_GO, deployment pending |
| Real-user single-Host pilot | PENDING applicable release gates |
| Real multi-Host pilot | BLOCKED |
| Paid pilot | BLOCKED |
| Tenant isolation/EOP | DEFERRED |
| Finance concurrent writes | BLOCKED |
| Actual production recovery | D04 HOLD |
| Real Web Push/iPhone | NOT_TESTED / UNVERIFIED_DEVICE |

Owner UAT: Player History, Court Visibility, Finance full/partial/free
and receipt persistence, Host Match Result with or without scores,
notification while history is open, ACK Host update, audio,
SSE/reconnect, QR/rescan and installed PWA on physical iPhone.
Use a synthetic roster and receipts, test-only subscription keys
and explicitly authorized devices. Restrict direct backend access.
One Finance writer at a time for synthetic evaluation only.
Do not claim this prevents concurrent writes in the application.

All five original Notification FAILs must be classified separately.
Record runtime evidence before any correction. No automatic
P0 diagnostic rerun and no speculative fix.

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

The existing entry gates in section 3 and decisions in section 13
remain mandatory for any real pilot; no historical checkbox
is promoted to PASS by this checkpoint.

## 2. Pilot scope that is allowed to be prepared

Allowed preparation:

- Host onboarding checklist;
- Player onboarding and QR/PWA instructions;
- session-operation checklist;
- support and incident triage;
- feedback form;
- retention/privacy decision checklist;
- measurable success-metric dictionary;
- release/rollback evidence template;
- GO/NO-GO decision template.

Not authorized by CR-12A:

- multi-Host production pilot;
- billing, subscriptions, quotas, payment gateway or enforcement;
- EOP/IAM implementation or a replacement auth/RBAC system inside Sports;
- destructive production fixtures;
- new paid infrastructure or provider upgrades;
- 10k production load tests;
- claims that physical iPhone UAT has passed;
- invented provider costs, retention periods, SLAs or product-success percentages.

## 3. Entry gates before any explicitly authorized pilot

### 3.1 Product and release

- [ ] Exact application release SHA is recorded.
- [ ] Vercel production deployment for that SHA is READY.
- [ ] Render production deployment for that SHA is LIVE.
- [ ] Flyway version is recorded and startup has no migration error.
- [ ] Required exact-head CI is PASS.
- [ ] Dependency audits have no unresolved release-blocking vulnerability.
- [ ] Host and Player critical journeys have current regression evidence.
- [ ] No open P0/P1 product incident is accepted as normal pilot behavior.

### 3.2 Security and tenancy

- [ ] Pilot topology is explicitly declared before inviting users.
- [ ] For any multi-Host pilot, EOP/IAM integration is complete.
- [ ] For any multi-Host pilot, cross-Host/tenant isolation has dedicated positive and negative tests.
- [ ] Capability tokens, personal-access URLs and notification subscriptions are not exposed in screenshots, support tickets or analytics labels.
- [ ] No production DB is used for automated integration tests.

**Current result:** multi-Host gate is **BLOCKED** by `DEFERRED_EOP_INTEGRATION`.

### 3.3 Backup and recovery

- [ ] Isolated backup/restore drill remains PASS for the current Flyway head.
- [ ] Real provider backup evidence is available before advertising a recovery guarantee.
- [ ] Restore destination is isolated; a drill never restores over production.
- [ ] Rollback runbook names the frontend and backend deployment candidates.
- [ ] Database rollback is treated separately from application rollback; Flyway history is never casually reversed.

**Current result:** isolated DR foundation is verified; provider-managed/live-backup evidence remains a known gap.

### 3.4 Device coverage

- [ ] Android Chrome acceptance evidence is current.
- [ ] Chromium/WebKit automated compatibility is current.
- [ ] Physical iPhone install, Home Screen relaunch, background/locked Web Push, notification click, camera/torch/photo/manual QR and reconnect are tested before claiming iPhone completion.

**Current result:** physical iPhone remains `UNVERIFIED_DEVICE`.

## 4. Host onboarding checklist

Before the first session:

- [ ] Confirm the Host understands the difference between Host View and Player View.
- [ ] Create or select Venue/Court data using normal product flows.
- [ ] Review player setup and phone-number identification behavior.
- [ ] Explain QR access and QR re-scan recovery.
- [ ] Explain that notification permission is optional and Host operational state remains authoritative.
- [ ] Confirm shuttle presets and Finance rules relevant to the session.
- [ ] Confirm who will record real-world payments; Sports does not act as a payment gateway.
- [ ] Explain how to open Activity Log, Session Report and Finance.
- [ ] Record the application release SHA used for the evaluation.
- [ ] Record known limitations, especially physical iPhone status.

During a session:

- [ ] Verify players can enter through the expected QR/Player route.
- [ ] Verify check-in and waiting state before matchmaking.
- [ ] Verify the correct court and players when a Match starts.
- [ ] If notification ACK is missing after play starts, trust authoritative `PLAYING` state rather than creating a fake ACK.
- [ ] Use replacement only through supported Host controls.
- [ ] For payments, use `Thu đủ` only when the Host has actually received the full amount; use manual amount for partial/special cases.
- [ ] Never reopen a closed Finance ledger through unsupported means.
- [ ] Record operational defects with timestamp, Session identifier and user-visible symptoms; do not copy secrets.

After a session:

- [ ] Confirm Match/session completion state.
- [ ] Reconcile Finance totals and outstanding amounts.
- [ ] Review shuttle cost/inventory snapshot.
- [ ] Review Activity Log and Session Report.
- [ ] Export only when needed and handle exported files as operational data.
- [ ] Capture Host feedback using the template below.
- [ ] Classify any incident before expanding the pilot.

## 5. Player onboarding checklist

- [ ] Open the exact Player View from Host-provided QR/link.
- [ ] Confirm the displayed identity before play.
- [ ] On supported devices, enable notifications only through explicit user action.
- [ ] If installing to Home Screen, verify relaunch opens Player View.
- [ ] Explain `Sắp tới lượt`, `Tới lượt bạn` and `Đang thi đấu`.
- [ ] Explain `Đã thấy` is acknowledgement history, not the source of truth for whether the player is already playing.
- [ ] If QR/camera fails, use photo/manual/re-scan recovery paths that the UI exposes.
- [ ] Do not share personal-access URLs or tokens.

## 6. Support severity and incident rules

No staffing SLA is invented by this runbook. Response-time targets remain **TBD** until a real support owner and operating window are assigned.

### P0 — stop / security or data integrity

Examples:

- suspected cross-Host or cross-tenant data exposure;
- unrecoverable data loss;
- confirmed unauthorized capability access;
- systemic Finance corruption;
- a release makes the core service unavailable without a safe workaround.

Action:

1. stop pilot expansion;
2. preserve evidence;
3. avoid speculative production data mutation;
4. identify exact release/deployment SHA;
5. assess rollback and recovery;
6. resume only after root cause and verification.

### P1 — core session blocked or materially wrong

Examples:

- Host cannot create/run/complete a session;
- active Match/court/player state is materially wrong;
- Finance cannot be reconciled through supported flows;
- Player access is broadly broken;
- notification flow repeatedly causes incorrect operational action.

Action: pause the affected evaluation, gather evidence, use a safe workaround only when business state remains authoritative, and require a verified fix before expansion.

### P2 — degraded UX with safe workaround

Examples:

- recoverable QR/camera issue;
- non-critical copy/layout problem;
- manual refresh/reconnect needed but authoritative data remains correct.

Action: document frequency, device/browser and workaround; prioritize from evidence.

### P3 — suggestion

Examples: convenience request, terminology preference, workflow optimization with no correctness impact.

Action: collect with qualitative feedback; do not treat it as a release incident.

## 7. Incident evidence template

Record:

- timestamp and timezone;
- release SHA;
- Vercel deployment ID;
- Render deployment ID;
- Flyway version;
- affected route/feature;
- Session/Match identifier only when operationally necessary;
- device/browser/network;
- user-visible symptom;
- expected behavior;
- whether data changed;
- HTTP/status/error category when known;
- relevant redacted logs/audit events;
- workaround used;
- severity;
- owner/status;
- rollback decision;
- verification evidence after resolution.

Never place passwords, capability tokens, personal-access URLs, push subscription secrets or unrelated personal data in the incident record.

## 8. Incident triage sequence

1. Confirm whether the issue is presentation-only or authoritative business-state corruption.
2. Capture exact release/deployment evidence before changing anything.
3. Check Vercel runtime errors and route availability.
4. Check Render deploy state, application errors, DB connectivity and Flyway status.
5. Check relevant Sports observability/audit evidence.
6. Reproduce on isolated data when mutation is required.
7. Decide workaround, code rollback or fix-forward.
8. Do not reverse Flyway merely to roll back application code.
9. Verify the repaired flow with the smallest safe regression set, then full required gate.
10. Record the decision and prevent recurrence before expanding pilot scope.

## 9. Data, privacy and retention boundary

CR-12A adds no new telemetry table, PII field or analytics endpoint.

Rules:

- use existing product data only for its intended operational purpose;
- do not copy personal-access tokens or push secrets into feedback/analytics;
- aggregate metrics should remain low-cardinality and privacy-minimized;
- do not infer Host satisfaction or time saved from runtime proxies;
- exported CSV/report files are operational artifacts and should not be shared beyond the pilot need;
- a production deletion/retention period is **NOT_DEFINED** by current evidence and must not be invented;
- before an external pilot promises retention/deletion behavior, define and approve the policy, data categories, deletion process and backup interaction;
- deleting mutable catalog data must not rewrite historical finance snapshots.

## 10. Pilot metric dictionary

### 10.1 Metrics already supportable from authoritative data

These may be measured without inventing new meaning:

| Metric | Source | Interpretation boundary |
|---|---|---|
| Sessions total/completed | Session data / `sports.pilot.*` | usage/completion only |
| Participant entries | SessionParticipant aggregate | entries, not unique-person growth |
| Average players per Session | existing aggregate | includes zero-participant Sessions |
| Completed Matches | Match data | completed Match volume |
| Completed-Session duration | Session timestamps | duration, not Host time saved |
| TurnCalls total/acknowledged | TurnCall data | ACK is not OS push-delivery proof |
| Closed Finance ledgers | Session Finance | closeout volume, not payment-provider proof |
| Outstanding settlement amount | participant settlement | recorded outstanding amount, not accounting audit opinion |

### 10.2 Metrics that require deliberate qualitative/manual collection

- Host satisfaction;
- setup difficulty;
- QR/Player onboarding friction;
- notification usefulness;
- Finance/report usefulness;
- feature requests;
- blockers and workaround frequency;
- Host-estimated time saved compared with their previous manual process.

These remain `NOT_MEASURED` until a pilot deliberately collects them. Do not derive them from unrelated telemetry.

### 10.3 Metrics not currently supported truthfully

- QR-source attribution/success percentage;
- OS push delivery percentage from ACK;
- finance "accuracy percentage" without an independent ground truth;
- multi-Host isolation success before tenancy is implemented/tested.

## 11. Host feedback template

For each evaluated session, record only what is needed:

- session date/time;
- release SHA;
- device/browser mix;
- approximate player/court count;
- core flow completed: yes/no;
- setup friction: free-text summary;
- Player QR/PWA friction: free-text summary;
- notification usefulness/problems;
- matchmaking/queue problems;
- Finance/shuttle/report problems;
- any P0/P1/P2 incident references;
- most useful feature;
- most confusing step;
- requested improvement;
- Host-estimated minutes saved or added versus their old workflow, explicitly self-reported;
- would the Host use the product again: yes/no/unsure with reason.

Do not require phone numbers or secrets in feedback.

## 12. Expansion GO/NO-GO rules

### Preparation is COMPLETE when

- this runbook exists;
- onboarding, support, incident, privacy/retention and feedback templates exist;
- current release evidence and known limitations are recorded;
- success metrics distinguish measured, manually collected and unsupported claims.

### Controlled evaluation can be considered only when

- an explicit owner authorizes it;
- no open P0/P1 blocker exists;
- release and rollback evidence are current;
- backup/recovery risk is understood;
- device limitations are disclosed;
- the evaluation topology does not claim unverified tenant isolation.

### Real multi-Host pilot remains NO-GO until

- EOP/IAM integration is complete;
- tenant/cross-Host isolation is verified with dedicated tests;
- security review accepts the boundary;
- backup/recovery evidence is sufficient for the promised operating model;
- retention/deletion policy is defined;
- no unresolved P0/P1 issue remains.

### Paid pilot / billing remains NO-GO until

- CR-13A pricing design is complete, but a final commercial model and package entitlements are accepted only after pilot/cost evidence;
- actual CR-11 provider costs needed for the decision are known;
- pilot evidence supports the business assumptions;
- security/tenant gates are met;
- billing/enforcement is explicitly authorized as a separate implementation.

## 13. Current decision

- CR-12A operational preparation: **COMPLETE**.
- Pilot launched by this change: **NO**.
- Multi-Host pilot: **BLOCKED — DEFERRED_EOP_INTEGRATION**.
- Billing: **NOT IMPLEMENTED / NOT AUTHORIZED**.
- Physical iPhone: **UNVERIFIED_DEVICE**.
- 10k load: **NOT PROVEN; production load test prohibited**.
- Unknown provider/account costs: remain **UNKNOWN**, not zero.

CR-13A now provides the next pricing-decision framework in `docs/07_BUSINESS_MODEL_AND_PRICING.md`; this still does not authorize a pilot or billing.
