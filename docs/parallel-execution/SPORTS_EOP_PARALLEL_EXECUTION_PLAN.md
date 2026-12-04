# SPORTS × EOP — PARALLEL EXECUTION MASTER PLAN

**Plan ID:** SPORTS-EOP-PARALLEL-02  
**Revision:** 2 — supersedes conflicting execution details in earlier Team B/C assignments  
**Date:** 2026-12-03  
**Repository:** `vonghiazzz/sports-session-platform`  
**Plan branch:** `docs/sports-parallel-execution-20261203`  
**Base:** `d52adf6eafb76027a32e5c1238024e48305f452f`  
**Project Manager:** Central Sports project coordination session  
**Execution:** Teams A, B and C run concurrently inside isolated scopes  
**Codex:** PAUSED — EOP repository transfer / quota / access not verified

> This plan is the current execution source of truth for Team A, Team B and Team C. Where earlier prompts or issues conflict with this revision, this revision wins. No team may interpret parallel execution as permission to merge or deploy.

---

## 0. Executive summary

Three teams are authorized to work at the same time, with explicit ownership boundaries:

| Team | Workstream | Current mode | Expected output |
|---|---|---|---|
| A | CR-16B Active Session Release Gate | Design finalization and implementation plan only | Final release-gate architecture, state matrix, race analysis, acceptance tests, updated PR #101 |
| B | Sports Data Boundary & Legacy Ownership Preflight | Read-only Sports source/migration audit only; EOP integration paused | Resource ownership inventory, data relationship map, ambiguity/quarantine report, cross-team dependency map |
| C | SPORTS-NOTIFY-04 Call-to-Court Acknowledgement Gate | Feature implementation in isolated branch; migration separately gated | Match call lifecycle, per-player ACK, Host ACK, exactly three automatic notifications per call cycle, 4/4 gate, tests and PR |

**Important EOP ownership decision:** EOP must be transferred to the private personal repository `vonghiazzz/enterprise-operations-platform`. EOP and Sports remain independent repositories. Until transfer, source-use rights and repository integrity are independently verified, all EOP source development and Sports × EOP integration work remain paused. Team B is therefore reassigned to a Sports-only, read-only data-boundary audit. Team B must not continue PR #100 or create a replacement IAM in Sports.

**Important notification decision:** Host's initial Start action begins the call-to-court phase, not official Match play. Each of four participants must acknowledge individually through Player or Host. Only after all four distinct participants have acknowledged may Match become `PLAYING`. Each participant receives exactly three automatic notification attempts per call cycle: T0, T+10 seconds and T+20 seconds. At T+30 seconds the call becomes overdue; it does not auto-start and does not continue automatic pushes indefinitely. Host may explicitly resend to pending participants, beginning a new audited notification cycle.

---

## 1. Verified baseline and current holds

### 1.1 Sports repository

- Repository: `vonghiazzz/sports-session-platform`.
- Main baseline at plan creation: `d52adf6eafb76027a32e5c1238024e48305f452f`.
- Existing PR #99: implementation and tests accepted by PM; merge held due potential automatic Vercel production deployment and quota impact.
- Existing PR #101: CR-16B design package; Team A continues in place.
- Existing PR #100: EOP/IAM architecture documents; frozen and unmerged due the new EOP repository ownership decision.
- Existing PR #98: historical EOP/IAM plan; do not continue or merge during EOP transfer hold.
- Existing PR #95: completed CR-16A audit evidence; do not repeat.

### 1.2 EOP repository ownership hold

Owner's final direction:
- EOP source of truth must be the private personal repository `vonghiazzz/enterprise-operations-platform`.
- No EOP source, commit, branch, tag, database, secrets or CI/CD may be pushed to or maintained in GPV repositories.
- Sports remains independent.
- No replacement IAM may be created in Sports.
- Future Sports × EOP integration is a separate decision after repository transfer and source-use rights are verified.

Current connector limitation:
- GitHub authentication is `vonghiazzz`.
- The current GitHub App installation exposes selected repositories and does not currently provide verified access to the EOP source or target.
- HTTP 404 from the current connector is an access limitation, not proof that either repository is deleted.
- EOP transfer has not been verified as complete.

Therefore:
- Codex remains paused for EOP.
- PR #100 remains OPEN / UNMERGED / FROZEN.
- Team B must not edit PR #100 or EOP files.
- Team B may only inspect Sports repository source and migrations for the independent data-boundary audit defined below.

### 1.3 Release and quota holds

- PR #99 is PM-approved for implementation quality, but merge remains held until the owner accepts the automatic deployment/quota consequence or a separately approved release path is available.
- Vercel Ignored Build Step cancellations still count toward deployment quota and concurrent build slots; do not claim it solves the Hobby 100 deployments/day limit.
- No Vercel/Render settings change is authorized by this plan.
- No production deployment is authorized by this plan.

---

## 2. Final business decisions for Team C

These decisions supersede earlier ambiguous descriptions of persistent reminders.

### 2.1 Match start lifecycle

`HOST INITIATES CALL`  
→ `CALLING / WAITING FOR ACKNOWLEDGEMENTS`  
→ `0/4 → 1/4 → 2/4 → 3/4`  
→ `4/4 ACKNOWLEDGED`  
→ `MATCH PLAYING`

The Host's first action is not the official start of play. It initiates the call-to-court phase and sends notifications.

While the call is pending:
- Match is not `PLAYING`.
- Court and four participants must be reserved against conflicting Match allocation.
- The system exposes per-player acknowledgement state.
- The Host can see who has acknowledged.
- The Player can acknowledge their own TurnCall.

The implementation may use a dedicated `CALLING` state or a persisted start-request/call aggregate. Team C must select the smallest safe model after source audit and document its impact. Do not leave Court/participants available if this allows double allocation.

### 2.2 Player actions

Each of the four distinct participants has an independent TurnCall.

1. **ĐÃ THẤY**
   - Set `acknowledged_at`.
   - Do not set `arrived_at`.
   - Stops reminders for this participant only.

2. **ĐÃ THẤY VÀ VÀO SÂN**
   - Set `acknowledged_at`.
   - Set `arrived_at`.
   - Arrival implies acknowledgement.
   - Stops reminders for this participant only.

Player may acknowledge only their own participant capability. Do not use phone number as identity or token recovery.

### 2.3 Host actions

For each participant individually, Host may:
- Confirm **ĐÃ THẤY** on behalf.
- Confirm **ĐÃ THẤY VÀO SÂN** on behalf.

Host may only confirm after directly verifying the person has seen the call or is physically present, respectively.

Record:
- actor type (PLAYER or HOST);
- actor reference where existing trusted authentication supports it;
- action;
- timestamp;
- Match, Session, participant and TurnCall references;
- reason/source for manual Host confirmation where appropriate.

Do not create an unauthenticated Host endpoint authorized only by a public Session UUID. If the existing Host flow cannot safely identify the actor, Team C must stop and submit the smallest safe design gap to PM rather than weakening authorization.

Host confirmation for one participant must never acknowledge the other three.

### 2.4 Official 4/4 gate

- 0/4, 1/4, 2/4 and 3/4: Match must not be `PLAYING`.
- Once all four distinct required participants have acknowledged by Player or Host, backend atomically transitions Match, Court and participants to official playing state.
- Publish `MatchStarted` exactly once.
- Duplicate/concurrent fourth acknowledgement must not start twice.
- Acknowledgement alone must not trigger multiple start events.
- If another business constraint prevents transition, preserve acknowledgements and permit safe retry.
- No timeout may auto-start the Match.

### 2.5 Exactly three automatic notification attempts per call cycle

For each pending participant:
- T0: initial notification.
- T+10 seconds: second notification if still pending.
- T+20 seconds: third notification if still pending.
- T+30 seconds: mark/display `OVERDUE`; no automatic fourth notification and no automatic Match start.

The earlier idea of continuing automatic reminders indefinitely is superseded. The owner specifically wants the three notifications to be sent before the Match can become officially PLAYING.

Host may explicitly press **Gửi lại thông báo** for still-pending participants. This must create a new, auditable notification cycle/generation with a new T0/T+10/T+20 schedule. It must not reset or overwrite a Player acknowledgement already recorded.

Stop a participant's current and future reminder cycles when:
- Player acknowledges;
- Host acknowledges on behalf;
- participant is replaced;
- Match is cancelled/completed;
- call is explicitly cancelled.

One participant acknowledging does not stop the other three.

### 2.6 Sound

- One consistent foreground sound profile for the same event type.
- Deduplicate by TurnCall ID + notification cycle/generation + attempt number.
- Do not play the same event through both AudioContext and Service Worker.
- If a Player page is visible, prefer the page-delivered event and foreground audio; if no visible Player client exists, use native Web Push.
- Background notification sound is OS-controlled; do not promise identical iOS/Android/browser sound.
- Refresh/reconnect must not replay an already handled sound.
- Keep the existing approximately 2.4-second foreground chime unless Team C proves a reason to change it.
- Sound volume must be consistent and not excessively loud.

---

## 3. Governance and non-negotiable rules

### 3.1 PM authority

Only PM may:
- approve architecture and business-rule changes;
- approve exact database DDL and Flyway migration;
- approve API/data contracts;
- approve security boundaries;
- approve PR merge;
- approve Vercel/Render settings;
- approve preview/production release;
- approve emergency override.

### 3.2 Git and PR

- Dedicated branch per team.
- No direct push to `main`.
- No team merges its own PR.
- Team A continues PR #101.
- Team B does not continue PR #100 during EOP hold; produce its read-only Sports audit in a new branch/PR only if a documentation commit is needed.
- Team C creates one feature branch and one PR for SPORTS-NOTIFY-04.
- No team edits another team's branch.
- Preserve unrelated WIP.
- Every handover includes base SHA, final SHA, changed files, exact-head CI, test commands/results and known limitations.

### 3.3 Deployment and database

- No production deployment.
- No Vercel/Render setting changes.
- No production DB reads/writes for audit fixtures.
- No migration against production.
- Team C must submit exact proposed DDL and migration test plan to PM before adding an executable Flyway migration.
- Never edit V10.1 or another applied migration.
- Use disposable PostgreSQL matching the supported major version for migration validation.
- No secrets, raw JWT, refresh tokens, Player capability tokens or Push subscription secrets in logs/reports.

### 3.4 Scope boundaries

| Domain | Owner | Other teams |
|---|---|---|
| CR-16B release-gate docs and future release-gate implementation | A | Review only |
| Sports data relationship / legacy ownership audit | B | Read-only source review |
| Match start / Match state / Court and Participant call reservation / TurnCall / reminders / Player notification / Host acknowledgement UI | C | Do not edit |
| EOP repository transfer and EOP source | Owner/Codex after access verification | A/B/C do not modify |
| Root Master Plan and cross-team decisions | PM | Teams submit status in owned task docs/issues |

---

## 4. TEAM A — CR-16B Active Session Release Gate

**GitHub task:** [Issue #103](https://github.com/vonghiazzz/sports-session-platform/issues/103)  
**Existing PR:** [#101](https://github.com/vonghiazzz/sports-session-platform/pull/101)  
**Owner:** Team A  
**Mode:** Design finalization only in this parallel round.

### A1. Reconcile existing CR-16B PR

- Continue PR #101; do not create a duplicate.
- Check its four design documents and latest branch head.
- Reconcile CR-15E to `PRODUCTION_VERIFIED / REAL_UAT_PENDING`.
- Preserve the shared management URL warning: trusted operators only, no Host IAM authorization.
- Preserve PR #99's merge hold and quota limitation.
- Do not repeat CR-16A audit already evidenced in PR #95.

### A2. Release classification

Define explicit GO / WAIT / NO-GO rules for:
1. safe frontend-only;
2. backward-compatible backend;
3. risky backend;
4. database expand migration;
5. database contract/destructive migration;
6. emergency security release.

For each class define active-session requirement, write drain, compatibility, readiness, rollback/forward recovery and approval authority.

### A3. Active Session authority

- Primary PostgreSQL is the authoritative source.
- Count distinct Session IDs, not Matches, Courts, tabs or SSE connections.
- An `IN_PROGRESS` Session remains active between queue turns.
- Parent/child inconsistency is an anomaly, never zero.
- Database failure, stale/replica data, malformed result or unknown state => `UNKNOWN / NO-GO`.
- Redis, browser tabs, SSE count and metrics may be observability only, not authority.

### A4. Race-free start fence

Design the transaction ordering between:
- Host starting a PLANNED Session;
- release gate entering QUIESCE_REQUESTED.

Prove both orderings:
- Session start commits first => gate sees active Session.
- Quiesce fence commits first => new Session start is rejected/retryable.

A zero count must never become stale before the release starts.

### A5. Write drain and continuity

Cover:
- Session Finance writes and dirty forms;
- Queue and MatchPlan;
- Player/Host snapshots;
- SSE reconnect;
- PWA recovery;
- graceful shutdown;
- readiness and current Render single-instance topology.

Do not force reload or discard user work during an active Session.

### A6. Emergency release

Two-person approval, exact artifact SHA, incident ID, known active count, reason, scope and append-only audit. Unknown state remains NO-GO. No destructive migration may be bundled.

### A7. Deliverables and acceptance

- CR16B_ARCHITECTURE.md
- CR16B_STATE_MATRIX.md
- CR16B_RELEASE_SEQUENCE.md
- CR16B_ACCEPTANCE_TESTS.md
- Source-to-requirement map.
- Bounded implementation plan, including exact DDL proposal if needed.
- Updated PR #101 and exact-head documentation validation.

Acceptance:
- all six release classes explicit;
- active Session count fail-closed and authoritative;
- Session-start race closed;
- Finance/Queue/Match preserved;
- emergency override cannot bypass unknown state;
- no provider changes or deployment;
- no edits to Team C files.

---

## 5. TEAM B — Sports Data Boundary & Legacy Ownership Preflight

**GitHub task:** [Issue #104](https://github.com/vonghiazzz/sports-session-platform/issues/104)  
**Existing EOP/IAM PR:** [#100](https://github.com/vonghiazzz/sports-session-platform/pull/100) — frozen, do not edit or merge.  
**Owner:** Team B  
**Mode:** READ-ONLY Sports repository audit; EOP-independent.

### B1. Purpose

Prepare a verified map of Sports domain data relationships and ownership boundaries so future multi-tenant work can be planned after EOP transfer is complete. This is not an authorization implementation and not a replacement IAM.

### B2. Source inventory

Inspect Sports source and applied migration history for:
- Player / PlayerSportProfile;
- PlayerRating / RatingEvent / RatingAdjustment;
- Venue / Court;
- Session / SessionParticipant / SessionCourt;
- Match / MatchParticipant;
- MatchPlan / MatchPlanParticipant;
- SessionFinance / participant payments / shuttle items;
- SessionAudit;
- TurnCall;
- PlayerPushSubscription;
- participant personal access tokens;
- notification and operational records referencing the above.

For each table/entity record:
- current PK and FK;
- relationship cardinality;
- current unique indexes and constraints;
- parent/source of truth;
- data lifecycle;
- API and background-job consumers;
- whether current code assumes global visibility;
- candidate ownership boundary as a hypothesis only;
- unresolved ambiguity;
- source path and migration version evidence.

### B3. Player / Rating / history analysis

- Identify how Player is linked to Sessions and Match history.
- Identify whether a Player can appear in Sessions that would later belong to different operators/venues.
- Identify Rating input dependencies and ordering.
- Identify RatingAdjustment records that lack an auditable owner.
- Identify what would be required to split Player profiles without losing completed Match history.
- Do not calculate or invent Workspace assignment.
- Do not replay or modify production Rating.
- Do not infer identity from phone, display name, PlayerCode, UUID, sequence or creation time.

### B4. Finance and audit analysis

- Map FinancePayment to SessionParticipant and Session.
- Map shuttle and settlement records to their parent Session.
- Identify any global queries or exports that could expose cross-operator financial data in a future tenant model.
- Identify audit actor fields and missing attribution.
- Do not change Finance behavior or data.

### B5. Venue and Court analysis

- Map Venue owner assumptions and Court relationship.
- Identify whether Session can currently reference a Venue/Court without proving a common owner.
- Identify what a future own-Venue vs borrowed-Venue model would require, but do not implement grants.
- Record active Session effects of a future Court/Venue ownership model.

### B6. Team C dependency

Team C is changing the Match call-to-court lifecycle. Team B must:
- inspect current TurnCall and MatchParticipant relations;
- list any affected ownership/foreign-key assumptions;
- mark proposed Team C state/schema as pending until PM accepts it;
- not edit Team C files or branch.

### B7. Deliverables

Create an audit package on a dedicated documentation branch only if needed:
1. SPORTS_DATA_RESOURCE_INVENTORY.md
2. SPORTS_PLAYER_RATING_HISTORY_MAP.md
3. SPORTS_FINANCE_AUDIT_MAP.md
4. SPORTS_VENUE_COURT_RELATIONSHIP_MAP.md
5. SPORTS_TENANT_BOUNDARY_RISKS.md
6. CROSS_TEAM_DEPENDENCIES.md

Each finding must be VERIFIED / INFERRED / UNKNOWN and cite source file, method, migration and line references.

### B8. Restrictions and acceptance

- READ ONLY: no Sports source modifications.
- No EOP source access or changes.
- No IAM implementation or replacement login.
- No Workspace schema, tenant_id, Flyway V19 or database migration.
- No PR #100 commits; keep PR #100 frozen.
- No production database access.
- No merge/deployment.

Acceptance:
- all listed resources inventoried;
- Player/Rating history relationships explained;
- Finance and Venue ownership assumptions documented;
- Team C dependency listed;
- no guessed ownership;
- complete source evidence and handover.

---

## 6. TEAM C — SPORTS-NOTIFY-04 Call-to-Court Acknowledgement Gate

**GitHub task:** [Issue #105](https://github.com/vonghiazzz/sports-session-platform/issues/105)  
**Owner:** Team C  
**Mode:** Isolated implementation; database migration requires separate PM approval.

### C1. Root cause

Current Match start flow moves Match to PLAYING before all four players have acknowledged. The TurnCall reminder query suppresses reminders when Match is PLAYING, causing only the first notification or an incomplete reminder sequence.

The corrected behavior is to separate:
- Host initiating the call;
- per-player notification and acknowledgement;
- official Match start after 4/4 acknowledgement.

### C2. Match and reservation lifecycle

At Host's initial Start action:
- initiate CALLING / WAITING_ACK;
- do not set Match to official PLAYING;
- create four independent TurnCalls;
- reserve the selected Court and four participants so they cannot be allocated to another Match;
- expose 0/4 acknowledgement state to Host and Player.

At 4/4:
- backend atomically transitions Match, Court and participants to official PLAYING;
- publish MatchStarted once;
- stop all pending notifications/reminders.

Team C must inspect the existing Match/Court/Participant state model and propose the smallest safe persisted lifecycle. Do not assume simply keeping Court AVAILABLE and participants WAITING is safe if it permits conflicting allocations.

### C3. Player acknowledgement

Two actions:
1. `ĐÃ THẤY`: set acknowledged_at only.
2. `ĐÃ THẤY VÀ VÀO SÂN`: set acknowledged_at and arrived_at.

ARRIVED implies ACKNOWLEDGED. Each Player can only update their own TurnCall.

### C4. Host acknowledgement

For each participant:
1. Host confirms `ĐÃ THẤY`.
2. Host confirms `ĐÃ THẤY VÀO SÂN`.

Host may only confirm after direct verification. Each action records actor type, actor reference where available, timestamp, participant and Match. One Host action updates only one participant.

Reuse trusted Host access. Do not create a public Session-UUID-only authorization endpoint. If current Host actor identity cannot be proven, stop and report the gap.

### C5. Exactly three automatic notifications

Per unacknowledged participant, per call cycle:
- T0: first notification.
- T+10 seconds: second notification.
- T+20 seconds: third notification.
- T+30 seconds: OVERDUE display state only.
- No automatic fourth push.
- No automatic Match start.

After the third notification, the Match remains in CALLING if any participant is unacknowledged. Host may explicitly resend to pending participants. Resend creates a new audited notification generation and starts a fresh three-attempt schedule. Already acknowledged participants are excluded.

This exactly-three-attempt rule supersedes any earlier instruction to continue automatic reminders indefinitely.

### C6. Individual stop rules

Stop the selected participant's pending/future notifications when:
- Player acknowledges;
- Host acknowledges on behalf;
- participant is replaced;
- Match is cancelled/completed;
- call is explicitly cancelled.

A participant acknowledgement never stops the other three.

### C7. Database migration gate

Known existing V10.1 constraints:
- expires_at = created_at + 30 seconds;
- reminder_count BETWEEN 0 AND 6;
- next_reminder_at < expires_at.

Team C must inspect exact current main schema and propose how a new call lifecycle and notification generation fit those constraints.

Before adding an executable migration:
1. Submit exact DDL.
2. Explain lock/transaction behavior and index changes.
3. Explain backfill/default behavior for existing TurnCalls.
4. Explain rollback/forward recovery.
5. Test on disposable PostgreSQL of the supported major version.
6. Wait for PM written approval.

Never edit V10.1 or any applied migration. Do not assume a migration version. No production database access.

### C8. Sound

- One consistent foreground chime, approximately the existing 2.4 seconds unless evidence supports change.
- Deduplicate by TurnCall ID + notification generation + attempt number.
- Do not play the same event through AudioContext and Service Worker.
- Visible Player page should use page-delivered event/foreground sound; otherwise use native Web Push where supported.
- Background sound remains OS-controlled.
- Refresh/reconnect must not replay an already handled event.

### C9. Source scope

Inspect and modify only the Match/TurnCall/Player notification area:
- MatchService create/start flows;
- MatchController and Match state;
- Court/Participant reservation state;
- MatchStarted and call-initiated lifecycle;
- TurnCallRepository/Service/Controller;
- TurnCallLifecycleListener;
- TurnCallReminderScheduler;
- PlayerTurnPushDeliveryService;
- Player notification hooks/components;
- Host TurnCall panel;
- Service Worker;
- relevant tests.

Do not modify IAM/tenant files or Team A release-gate files.

### C10. Required tests

Business:
- Host initiates call without official PLAYING.
- Four distinct TurnCalls created.
- 0/4 through 3/4 remain non-PLAYING.
- 4/4 transitions once.
- Player ACK updates only own participant.
- Player ARRIVED sets ACK + arrival.
- Host ACK/ARRIVED updates only selected participant and records audit.
- Replacement cancels old call and requires new acknowledgement.
- Cancel/complete stops pending calls.
- Court and participants cannot be double-allocated while calling.

Notifications:
- T0/T10/T20 exactly three automatic attempts.
- No fourth automatic attempt at/after T+30.
- ACK before T+10 suppresses later attempts for that player.
- ACK between T+10 and T+20 suppresses the third attempt.
- Other participants continue independently.
- Explicit Host resend creates a new generation only for pending participants.
- Worker restart preserves schedule and generation.
- Multiple workers cannot double-send one attempt.
- Delivery failure behavior is deterministic and idempotent.

Concurrency:
- simultaneous fourth acknowledgements;
- duplicate ACK;
- ACK racing with reminder claim;
- ACK racing with cancellation;
- replacement racing with ACK;
- duplicate call initiation;
- competing Court/Participant allocation.

Frontend/PWA:
- foreground sound once;
- background notification once;
- no double sound;
- hidden-to-visible recovery;
- refresh/reconnect persistence;
- notification click remains Player View;
- iPhone PWA route regression.

Full regression:
- Queue and MatchPlan;
- planned/recommended/manual Match;
- participant replacement;
- Finance/settlement;
- Host and Player;
- SSE and Web Push.

### C11. Handover

One PR, dedicated branch, exact base/head SHA, changed files, DDL approval reference, backend/frontend test counts, concurrency evidence, browser/PWA evidence, exact-head CI and known limitations. No merge/deployment.

---

## 7. Parallel dependency and conflict rules

| Dependency | Rule |
|---|---|
| A ↔ C Session lifecycle | A designs release fence around Session lifecycle; C owns Match call state. C must not redefine Session IN_PROGRESS semantics. |
| B ↔ C TurnCall/Match | B inventories existing relationship; C owns changes. B records proposed schema as pending until PM acceptance. |
| B ↔ EOP transfer | EOP work remains paused. B must not edit PR #100 or EOP source. |
| A ↔ B shared docs | Do not edit root Master Plan concurrently. Each team uses its own docs/issue. PM consolidates. |
| A ↔ C shared source | No shared-file edits. If unavoidable, stop and ask PM for a coordinated patch boundary. |
| All teams ↔ production | No deployment or provider settings changes. |

---

## 8. Required status reporting

Each team posts a short progress comment in its GitHub issue at:
- start;
- first blocker;
- design/DDL ready for PM review;
- each implementation milestone;
- final handover.

Use these states:
- NOT_STARTED
- IN_PROGRESS
- BLOCKED
- READY_FOR_PM_REVIEW
- CHANGES_REQUESTED
- ACCEPTED
- COMPLETE

A team must report blockers immediately. Do not wait until the whole task is complete.

## 9. PM review gates

### Gate 1 — Design and source inventory
- A: CR-16B design and race analysis.
- B: Sports data boundary inventory.
- C: call-state/reservation design and exact proposed DDL.

### Gate 2 — PM decisions
PM separately accepts or requests changes for A, B and C. C cannot create an executable migration before written DDL approval.

### Gate 3 — Implementation and regression
- A: only after design approval, if implementation is separately authorized.
- B: read-only audit only; no tenant implementation.
- C: implement approved Match/TurnCall changes and run regression.

### Gate 4 — Security and compatibility
Verify Host identity, per-player capability isolation, cross-player denial, concurrency, queue/finance compatibility, PWA and notification behavior.

### Gate 5 — Merge and release
PM checks PR exact head, CI, migration, Vercel/Render impact, deployment quota and release gate. Teams never merge/deploy independently.

---

## 10. Explicit non-goals

This plan does not:
- transfer EOP repository;
- modify EOP source;
- integrate Sports with EOP;
- create a replacement IAM in Sports;
- create Workspace/tenant schema or V19;
- infer legacy Workspace ownership;
- change Vercel or Render settings;
- solve Vercel deployment quota;
- expose shared Host management links;
- merge PR #99, #100 or #101 automatically;
- deploy to production;
- perform real-player UAT without a separate approved plan.

---

## 11. Current control board

| Work item | Owner | Status |
|---|---|---|
| PR #99 CR-16A-02 | PM / Team A | Implementation accepted; merge held for deployment/quota impact |
| PR #101 CR-16B design | Team A | In progress |
| PR #100 IAM-02A.1 | Team B | Frozen due EOP transfer decision |
| Team B Sports data boundary audit | Team B | Authorized read-only |
| SPORTS-NOTIFY-04 | Team C | Authorized implementation; DDL gated |
| EOP repository transfer | Owner / authorized local operator | Preflight required; not verified |
| Codex EOP remediation | Codex | Paused |
| Production release | PM | Not authorized |

**Plan status:** `A_B_C_PARALLEL_EXECUTION_AUTHORIZED / EOP_TRANSFER_HOLD / TEAM_B_SPORTS_READ_ONLY / TEAM_C_NOTIFY_IMPLEMENTATION_DDL_GATED / NO_MERGE / NO_PRODUCTION_DEPLOYMENT`.


---

## 18. PM review checkpoint — first parallel handovers (2026-12-03)

### Team A — CR-16B / PR #101
- Submitted head: 7c6e6f5929a3c8849b96efc8d220aca763390e00.
- Seven design-only Markdown files; no source or executable migration.
- PM decision: **DESIGN ACCEPTED WITH REQUIRED CORRECTIONS; IMPLEMENTATION NOT AUTHORIZED**.
- Required: cover INSERT of IN_PROGRESS Session in admission fence; exhaustive V18 write-barrier inventory; close Render auto-deploy bootstrap bypass; single fresh primary count/anomaly observation; specify lock/role/privilege contract; prove Finance and indirect writes are drained.
- PR #101 remains OPEN / UNMERGED.

### Team B — Sports data boundary / PR #106
- Submitted head: 5a6217633c0fe502aef3223c25ecb4edd9ea7b54.
- Six read-only Markdown audit files; 1,087 additions; no source or database changes.
- PM decision: **AUDIT FINDINGS ACCEPTED; PR CONTENT ACCEPTED; MERGE HELD** due possible Vercel deployment/quota impact.
- Key facts: V11 global non-null phone uniqueness; global Player/Rating; no persisted Workspace/Venue/Session owner; independent FK gaps in SessionCourt/Match/MatchParticipant; V8 raw participant bearer without expiry/revocation; partial audit actor coverage.
- Actual production ownership, duplicate phone population, Player overlap and Finance reconciliation remain UNKNOWN.
- Follow-up: create a source-only V1–V18 candidate-key/FK matrix to independently review Team C's revised DDL. No production DB.

### Team C — SPORTS-NOTIFY-04 / Issue #105
- Feature branch exists at base d52adf6eafb76027a32e5c1238024e48305f452f; no source commit or migration yet.
- Exactly three automatic notifications per generation: T0, T+10s, T+20s; T+30s overdue display only; no fourth automatic push; no timeout auto-start.
- PM decision: **V19 DDL CHANGES REQUESTED; NO EXECUTABLE MIGRATION AUTHORIZED**.
- Correction to initial review: V5 already provides exact candidate keys session_courts(id, session_id) and session_participants(id, session_id); do not add duplicates.
- Still required: enforce reservation child (match_id, session_id) against the same parent reservation; remove or justify unsynchronized turn_calls.notification_generation; preserve notification/audit history against cascades; enforce append-only acknowledgement audit; bind Player actor to participant capability; qualify schema names; define delivery failure/crash semantics.
- Host identity is not verifiable in current source. PM authorizes **design-only** proposal for a narrowly scoped per-Session Host capability credential; no Host mutation endpoint until separately accepted. This is not a replacement IAM.
- Player ACK, Match call lifecycle, reservation and non-migration code/tests may continue in isolated branch.

### Team B EOP hold
- EOP transfer to private personal repository is not yet independently verified.
- PR #100 remains OPEN / UNMERGED / FROZEN.
- No EOP source, IAM, Workspace schema, V19 or Sports × EOP integration work.

### Current control state
TEAM_A_DESIGN_CHANGES_REQUESTED / TEAM_B_AUDIT_ACCEPTED_MERGE_HELD / TEAM_C_DDL_CHANGES_REQUESTED_PLAYER_SIDE_WORK_ALLOWED / EOP_TRANSFER_HOLD / NO_MERGE / NO_PRODUCTION_DEPLOYMENT.


---

## PM review checkpoint — Round 3 (2026-12-04)

- Team A PR #101 head 6ff7709bd79ac6958bb16a957cd98b2284b39ee0: design direction ACCEPT WITH CONDITIONS. Seven documentation files; 98 proposed scenarios, not executed. Next: isolated PostgreSQL proof, canonical SQL, locks/MVCC/roles/write drain; no executable migration, provider change or production implementation. Decision: issue #103 comment 7397668536.
- Team B PR #106 head a6b98b7bc930f520dc92c68cd05bc1aab6b54cc5: FK matrix accepted as source documentation, merge held. Review actual Team C DDL fixture, NULL CHECK semantics, retention/replacement and scope invariants; no production data or schema writes. Decision: issue #104 comment 7397669289.
- Team C draft PR #107 head d731f3cac9975743d67a0528dfee3b1cb760dc06: CHANGES REQUESTED. Workflow 47170082025: frontend 599 pass/1 fail; backend testCompile fails (two MatchService constructor usages and removed PlayerTurnMessage.forMatch); PWA cancelled. ACK commits before AFTER_COMMIT start; require durable recovery and exact current composition. ACK/ARRIVED repository predicates at this SHA lack terminal Match/Session check. Host capability document not found at this head; V19 and Host mutation remain blocked. Team C owns fix commits. Decision: issue #105 comment 7397669896.
- Codex: user reports availability restored. Independent local Sports QA on pinned PR #107 head; no branch changes or push, no production DB, no deployment. Run full backend/frontend, disposable PostgreSQL and concurrency/browser checks where possible; report failures and rerun latest head after C fixes. EOP target remains inaccessible (404); transfer and source-use authorization unverified. EOP development and integration remain held. No GPV push.
- Main remains d52adf6eafb76027a32e5c1238024e48305f452f at review. No merge or release authorized. PR #99 and #106 merge held; #100 frozen. PM comments are decisions, not runtime acceptance.


## PM Round 3 — follow-up checkpoint (2026-12-04)

- A #101 at 6ff7709bd79ac6958bb16a957cd98b2284b39ee0: PoC reported prepared; not yet visible in PR. PostgreSQL execution unavailable in Team A environment. Publish harness and exact SHA, then Codex runs it. Issue #103 comment 7397862936.
- B #106 at d77c68855f41d52e4cd3ae62306b85e19ab77266: independent review accepted as static review of previous C head d731f3c; delta review only, no repeated audit. Issue #104 comment 7397863733.
- C draft #107 at e624d7463d31d39b03b9f0eeb7fda4f000b192f8: synchronous ACK transition, terminal scope predicates, DDL NULL/physical keys and legacy backfill changes inspected; not runtime accepted. CI 47243569307 in progress at observation. New P0: invalid single-dollar PL/pgSQL delimiters, partial unique index incompatible with unqualified ON CONFLICT target, V18 replacement re-entry, runtime integration of proposed tables and deferred invariant concurrency. Host capability proposal now published; design only, pilot trust/provisioning not yet approved. Issue #105 comment 7397864549.
- Codex reported initial SHA failure reproduction (backend testCompile, frontend 599/600) and available Docker daemon in Issue #105 comment 7397807930. Test new exact C head, B negative matrix and A harness once committed, using disposable DB only. No source pushes.
- No executable V19, Host mutation, EOP work, merge, provider change or production deployment approved. PM checkpoint comment #102: 7397865329.


## PM checkpoint — Team C exact-head CI and CR16B PoC (2026-12-04)

- C #107 @29a55c8ebeecb4c8b07276d14ce6c08057c3a908: CI 47243985617 completed; frontend and PWA simulation PASS; backend 780 tests, 0 failures, 2 errors, 0 skipped. Errors: StartMatchApiIntegrationTest.cancelledSessionRejectsStaleAcknowledgementAndDueCalls (cancelledAt before startedAt), Notify04ProposedV19DdlPostgresTest (SQL syntax at single dollar delimiter). Fix targeted errors without weakening invariants, then full exact-head CI. Partial unique index/ON CONFLICT compatibility, A-B-A replacement history, durable runtime integration, Host capability and V19 remain gated.
- A #101 @49231591af2cb1692d855cd80ca3b120e0e000b6: disposable PoC published under docs/CR16B_POC; not executed. Codex may execute after current C QA, separate disposable database. B #106 @d77c68855f41d52e4cd3ae62306b85e19ab77266: delta review pending; no repeated audit.
- PM decision in Issue #105 comment 7397969566. Codex currently executing per owner report; no final independent QA result. No competing edits, executable migration, Host mutation, merge, EOP changes or deployment approved.


## PM checkpoint — 2026-12-04
A #101@49231591af2cb1692d855cd80ca3b120e0e000b6: harness handover accepted, execution pending (0/10). B #106@b3c7a4934964769ff36690a3b968f6ea13657b88: bounded static delta review accepted for its reviewed SHA; stop expanding documentation. C #107@3e92b533b3275b9d0d1a34f7e557c414cc1e4233: verified tagged PL/pgSQL delimiters, ON CONFLICT predicate and cancellation test fixture edit; CI 47245320940 in progress at observation. Remaining OLD/NEW invariant checks, parent locking/concurrency, A-B-A replacement, integration of five proposed tables and Host authorization remain open. Codex continues isolated QA; run A PoC after Notify04 checks. Owner reports independent repository push completed; connector access and transfer/rights evidence still unverified. No external integration, migration, merge or deployment authorized.
- Decision record: Issue #102 comment 7398092368.


## PM Round 4 — Independent QA acceptance and correction assignments (2026-12-04)

- C PR #107 @e7daaf874d2b8d1d7e513ff255cc909f5575ea07: exact-head CI 47245572334 all 3 jobs SUCCESS; backend 781/781, frontend 600/600, local Chromium PASS. Codex evidence #105 comment 7398346459. Accept regression only. WebKit macOS 320px finance style failure remains unresolved (Linux CI PASS); physical iPhone unverified; proposed V19 fixture tested, five tables not wired to runtime. Team C authorized isolated test-profile integration and WebKit correction only, no executable Flyway migration or Host mutation. Default V18 compatibility and fail-closed schema boundary required. See #105 comment 7398385036.
- A PR #101 @49231591af2cb1692d855cd80ca3b120e0e000b6: Codex PoC 2/10 PASS, P03 FAIL (55P03 without gate token), P04–P10 NOT RUN; disposable cleanup PASS. Root cause not established. Investigate lock timeout vs actual gate rejection; preserve assertions and run all groups at revised head. #103 comment 7398383639.
- B PR #106 @b3c7a4934964769ff36690a3b968f6ea13657b88: static review accepted; bounded DB/runtime/security reviewer role only. #104 comment 7398384292.
- Codex: independent QA completed for pinned heads; provide raw failure evidence to A/C and targeted revalidation after new commits; no competing push. EOP separate repository access now verified; transfer/history/source-use authorization remains unverified. Private repository details stay outside public Sports reports. PR #100 frozen. No EOP source work or integration authorized.
- PM decision #102 comment 7398385722. All merge/deploy/provider/production DB changes remain held. No V19 executable migration approved. No new unrelated features.


## PM Round 4 — Team A/B handovers and Team D activation (2026-12-04)

- A #101 @67537a2abe9dc4775f257ea81a84ed42eea408d7: two-file harness correction accepted for execution; P03 historical root cause unconfirmed; corrected P01–P10 NOT RUN. Freeze branch pending D results. Decision #103 comment 7398518804.
- B #106 @2558820bae757e091147161a95d2dad3e269c76c: static review accepted at reviewed C e7daaf87, not runtime approval. Active CALLING mixed-version cutover, role boundary, rollback and reservation invariants remain gates. Freeze until C candidate and D evidence. #104 comment 7398519454.
- C #107 @b2dc69f225cd88103dd42f6d111ad6c703bbd66e: 48 files, draft; durable ledger and integration test present, CI 47248388500 in progress at observation. Prior 781/600 pass does not transfer. Continue Round 4 only, incorporate B/D findings and pin final candidate. #105 comment 7398520247.
- Team D (Sport GitHub) officially assigned database QA/CI; local runtime unavailable, static review and CI inspection completed partially. D-04 conditionally authorized one branch-scoped isolated GitHub Actions CR16B QA workflow on test/sports-team-d-database-validation, exact A SHA + harness SHA, unchanged assertions, least privilege, no secrets/production DB/deploy, actual PG image identity and logs/cleanup. Verify provider deployment exclusions before push; if unknown, stop and report. Reuse C CI, no duplicate runs or main merge. No workflow created by PM. See #102 comment 7398520836.
- Codex quota reserved for final independent QA and macOS WebKit/device-specific reproduction; no baseline rerun or EOP work now. All production, executable migration, Host mutation and EOP integration gates remain held.


## PM Round 4 — frozen candidate acceptance and targeted QA (2026-12-04)

- C #107 @76858db132cd177711070541b59d9ce3e68b6fe8: exact-head CI 47249088757 all three jobs SUCCESS. Backend 782 tests, 0 failures/errors/skips, explicit Notify04DurableRuntimeIntegrationTest and Notify04ProposedV19DdlPostgresTest PASS; frontend 600/600, 0 vulnerabilities. Accept isolated test-profile runtime integration and regression, NOT production activation. Freeze pending B bounded review and targeted macOS QA. #105 comment 7398716817.
- A #101 @67537a2abe9dc4775f257ea81a84ed42eea408d7: corrected P01-P10 still NOT RUN; historical P03 cause unconfirmed. D-04 offline workflow preparation blocked before push by unverified Vercel branch exclusion; hold workflow push. Codex targeted PoC rerun with original harness and same PG18.6 image if available. #103 comment 7398715383.
- B #106 @2558820bae757e091147161a95d2dad3e269c76c: bounded final review of C frozen SHA assigned; exact negative SQLSTATE, injected partial-DDL rollback, restricted reservation TRUNCATE, dedicated worker datasource/login, lock evidence and cutover/release/retention gates. No repeated audit. #104 comment 7398716115.
- D: static review and CI inspection accepted as such; offline workflow not committed, no PG execution. A/C/D source hold pending actionable evidence. Codex limited quota: one targeted assignment CR16B P01-P10 and macOS WebKit 320px baseline vs frozen C; no duplicate full regression on this unchanged candidate. Physical iPhone remains unverified. EOP work/integration frozen. No executable migration, Host mutation, provider changes, merge or deployment. PM decision #102 comment 7398717521.


## PM Round 5 — architecture review closed, migration/production readiness (2026-12-04)

- B #106 @1179b9b5172a9adf0b5c6b9ccb0099ab4a27b563: final review #104 comment 7398811901 accepted. Approve DDL design and isolated runtime integration for C @76858db132cd177711070541b59d9ce3e68b6fe8; no executable migration or production activation. Database architecture review CLOSED, delta review only. PM #104 comment 7398986417.
- A #101 @67537a2abe9dc4775f257ea81a84ed42eea408d7: Codex targeted rerun #103 comment 7398772220, PG18.6, P01/P02 PASS, P03–P10 NOT RUN, exit 1, cleanup PASS. Diagnostic SQLSTATE 42725 at run.py:300, text || pg_trigger.tgenabled type char. Minimal explicit text-cast correction assigned; historical P03 race failure cause unconfirmed. PM #103 comment 7398985780.
- C #107 @76858db132cd177711070541b59d9ce3e68b6fe8: previous CI 47249088757 782 backend/600 frontend and 3 jobs PASS. Codex #105 comment 7398942673 macOS WebKit failure on both baseline and candidate, BASELINE_EXISTING_ISSUE. Scoped accessible Finance select CSS correction; D-DB-05 exact SQLSTATE/constraint, D-DB-06 injected mid-DDL atomic rollback, D-DB-07 direct restricted parent/child TRUNCATE. D-DB-08 integrity closed; representative lock-duration evidence remains pending. C to prove actual restricted LOGIN and dedicated worker datasource in isolated test profile, role separation and transaction safety; production activation and Host issuance unapproved. PM #105 comment 7398987132.
- D to inspect existing CI and changed evidence, read-only operational cutover prerequisites. D-04 push held because Vercel exclusion unverified; no new workflow authorized. Codex quota reserved for corrected A P01-P10 and targeted macOS retest, no unchanged regression. EOP remains frozen. PM #102 comment 7398988009. No source production, executable migration, provider settings, merge/deploy authorized.


## PM Round 5 — A/D handover and bounded DR extension (2026-12-04)

- A #101 @0137484b2618a1efe3910bab16dc4774c75359e6: verified minimal text-cast correction at run.py:300, one runner line + README delta. Corrected P01-P10 NOT RUN; freeze A. #103 comment 7399210433.
- B #106 @1179b9b5172a9adf0b5c6b9ccb0099ab4a27b563: architecture review remains CLOSED.
- C #107 @4fb97c618b0e18c2d90491369757e397b3c9381b: 54 files, new worker/configuration/SQLSTATE support and Finance CSS, CI 47253261370 in progress at observation. Continue existing Round 5; no interruption or inherited PASS.
- D report #102 comment 7399094119 accepted. PM verified main backup-logical.sh, sql/schema-signature.sql and sql/table-counts.sql are public-only; archive excludes owner/privileges. D-OPS-01 P0: bounded offline DR extension assigned to D, include current public/sports_private and optional approved sports_ops fixture, consistent snapshot/freeze, schema-qualified signatures/counts, sequence/constraint/trigger/index and data integrity, explicit safe role/grant/owner reconstruction, checksums, isolated restore guard and versioned archive compatibility. Synthetic V18 and separate proposed-schema validation only. No branch push or CI until provider safety verified or separate owner authorization. Historical isolated restore and target RPO24h/RTO4h do not establish actual production backup/recovery. Render bypass remains open. D-04 push held. PM #102 comment 7399211157.
- A/B hold, C continues, D limited DR preparation. Codex reserved for corrected A PoC and C macOS retest; owner may execute unchanged harness locally to conserve AI quota. EOP frozen; no production DB, executable migration, provider change, merge/deploy.


## PM Round 5 — Team C exact-head acceptance (2026-12-04)

- C #107 @9f1f31de92623f344c6bd53546c9cfbe81f6a7ae OPEN/DRAFT: CI 47253750452 all 3 jobs SUCCESS. Backend 782/782, 0 failures/errors/skips; both Notify04DurableRuntimeIntegrationTest and Notify04ProposedV19DdlPostgresTest actually executed PASS; frontend 600/600, zero vulnerabilities. Read actual worker/configuration/test code. D-DB-05/06/07 and dedicated restricted LOGIN/datasource/transaction, scheduler/delivery with stub gateway accepted as isolated test-profile evidence. macOS CSS retest pending. Freeze C. PM #105 comment 7399328281.
- A #101 @0137484b corrected PoC still pending; B architecture closed; D continues bounded offline DR extension. After D handover, combine targeted Codex P01-P10, macOS WebKit and isolated DR validation if runnable patch available; no duplicate unchanged full regression. Review changed security/DR evidence only. Production worker sizing/roles/activation, representative lock measurement, backup/restore and release fence, Host trust boundary, executable migration remain gated. Planned cutover zero lost committed writes is an objective, not measured RPO. EOP frozen. No production DB, provider change, merge/deploy. PM #102 comment 7399328840.


## PM Round 5 complete — consolidated targeted QA (2026-12-04)

- A #101 @0137484b2618a1efe3910bab16dc4774c75359e6, B #106 @1179b9b5172a9adf0b5c6b9ccb0099ab4a27b563, C #107 @9f1f31de92623f344c6bd53546c9cfbe81f6a7ae verified unchanged and unmerged. C accepted CI 47253750452 (782 backend/600 frontend/3 jobs). Freeze all team source changes pending QA.
- D owner-provided handover: offline full-scope DR v2 patch, five new files under scripts/dr/full-scope, legacy files unchanged; reported 17/17 offline PASS, 0/3 actual PG drills NOT RUN; no commit/run. Reported patch SHA256 6ed53692b02a24ebde715eb19bfde458de2752fdf41a696b2a9e409a5c964062; actual patch bytes not supplied or independently verified by PM. D-OPS-01 remains OPEN. Transfer patch/runbook to Mac; verify checksum/scope/safety, use disposable detached worktree at main d52adf6. D fixture C pin 4fb97c61 differs from accepted 9f1f31de; compare relevant fixture bytes, preserve exact declared pins or explicitly revalidate newer fixture separately. Synthetic Flyway history does not establish actual checksum recovery. Production backup/roles/snapshot/workflow integration pending.
- One consolidated targeted Codex task: unchanged A P01-P10 on prior PG18.6 image, C macOS WebKit browser retest, D offline patch safety/static + three isolated DR scenarios if files and prerequisites available. Independent tasks continue if one blocked; no duplicate full regression, source fix/push/merge/deploy/provider changes, live DB, executable V19/Host mutation/EOP. D-04 workflow held. PM #102 comment 7399423766.


## PM Round 5 independent QA results — targeted harness and DR handover (2026-12-04)

- A #101 @0137484b2618a1efe3910bab16dc4774c75359e6: Codex #103 comment 7399607244 verified, PG18.6, P01 PASS, P02 FAIL, P03–P10 NOT RUN, exit 1, cleanup PASS. SQLSTATE 42725 resolved in this execution; server reports expected P0001/DRAIN_NO_GO, client marker receives empty primary-error list. Host-side stderr merge after Docker transport plus early marker stop is a plausible ordering hypothesis, not verified cause. A owns deterministic stream/framing correction and offline protocol tests, preserve all SQLSTATE/token assertions, gate/fixture and acceptance scope. PM #103 comment 7399746396. Owner can run exact harness locally without AI quota.
- C #107 @9f1f31de92623f344c6bd53546c9cfbe81f6a7ae: Codex #105 comment 7399615338 verified; macOS WebKit all 5 viewports PASS, build/browser simulation/diagnostic exit 0, 8.8px radius, 40px height, SVG indicator and focus outline, no overflow. Baseline layout defect CLOSED. Keyboard value-navigation automation and physical iPhone remain unverified. Prior CI 47253750452 accepted; freeze C. PM #105 comment 7399747137.
- D: Codex #102 comment 7399620925 verified; all five offline artifacts absent in Mac Downloads, DR 0/3 NOT RUN. PM search of available conversation/Library titles returned no actual patch/runbook/raw log. Require D to supply original five files as one verified downloadable ZIP, original patch SHA256 6ed53692b02a24ebde715eb19bfde458de2752fdf41a696b2a9e409a5c964062; if originals unavailable, versioned regenerated bundle with new checksum and actual static evidence. No branch/push/workflow required. Owner extracts and verifies hash; D-OPS-01 remains OPEN.
- A/D active only, B/C hold, Codex quota conserved until runnable artifacts available. Main d52adf6, A/B/C PR heads unchanged/unmerged. No unchanged regression rerun, executable migration, production activation, Host mutation, provider changes, live DB, EOP, merge/deploy. PM #102 comment 7399747913.


## PM — transport correction and DR transfer ready for targeted QA (2026-12-04)

- A #101 @99d97d314a3ef61448616da876eba6dd8e3de26b: verified four-file delta vs 0137484b, actual runner/protocol/tests inspected, P01-P10 test bodies byte-identical; ordered in-container stream, nonce framing, strict primary SQLSTATE/token validation. Reported offline 9/9 PASS, actual corrected PostgreSQL NOT RUN, historical root cause unverified. Freeze A; #103 PM comment 7400026912.
- D owner-provided Mac terminal evidence: five handover files extracted into Downloads/sports-team-d-dr and patch SHA256 matches 6ed53692b02a24ebde715eb19bfde458de2752fdf41a696b2a9e409a5c964062. Transfer blocker cleared, patch bytes not independently inspected by PM, DR actual 0/3 NOT RUN. Retain exact fixture pins (A 0137484b, C 4fb97c61), compare relevant bytes vs accepted newer heads and report differences. No production backup/roles/DR workflow approval.
- A/B/C/D hold. Targeted local QA only: A P01-P10, D three isolated DR scenarios following actual runbook/safety review. No repeat WebKit or full regression. Owner shell currently EOP, explicitly verify Sports checkout/origin before any Git operations. No live DB, production migration/activation, provider changes, Host mutation, EOP development, merge/deploy. PM #102 comment 7400027728.


## PM — CR16B PoC accepted, isolated implementation authorized (2026-12-04)

- A #101 @99d97d314a3ef61448616da876eba6dd8e3de26b: independent Codex #103 comment 7400178908 verified. PG18.6 historical image, protocol 9/9, runtime P01-P10 10/10 PASS, exit 0, cleanup PASS. P02 P0001/DRAIN_NO_GO and P03 both admission rejections exact SQLSTATE/token, negative control distinct from lock timeout. PoC correction loop CLOSED; preserve evidence SHA. Not full 98 scenario or production runtime proof.
- PM authorizes isolated Phase 1–4 CR16B application integration only: actual Flyway V1–V18, test-only gate SQL, restricted principals, primary active/anomaly reader, transaction fences, HTTP/Finance tests. Default V18 unchanged, no executable migration or production activation; coordinate C accepted DDL/lock/grants contract without editing C. Phase 0 production deployment bypass and role separation unresolved. Preserve #101 head; separate offline patch/worktree, no new branch push/CI until deployment safety verified or separately authorized. PM #103 comment 7400518810.
- D exact patch 6ed53692b02a24ebde715eb19bfde458de2752fdf41a696b2a9e409a5c964062: Codex #102 comment 7400181336 verified. Relevant original A/C fixture bytes identical to accepted newer heads. Offline 17/17 PASS, DR-V18 backup/source invariants/manifest PASS, restore composite signature mismatch FAIL, V19/CR16B NOT RUN, cleanup PASS. D to diagnose actual patch/log and per-component source/target differences, preserve strict integrity and ACL checks, provide corrected versioned ZIP/checksum/static evidence and V18 reproduction. No new workflow/push; later scenarios only after V18 passes. D-OPS-01 OPEN.
- A/D active; B architecture CLOSED, C frozen @9f1f31de, macOS/CI accepted; Codex reserve. Production roles/activation, executable migrations, Host trust, provider bypass, physical iPhone, actual DR/RPO remain gated. No live DB, provider changes, EOP, merge/deploy. PM #102 comment 7400519568.


## PM — A/D offline handover and quota-independent QA (2026-12-04)

- A #101 @99d97d314a3ef61448616da876eba6dd8e3de26b unchanged. Handover #103 7400998039: Phase1–4 offline candidate 13 files/1013 insertions, reported patch SHA256 0a33e415f1cada130f56eb26dc778272c6bb3658316593e9e7d257806e50e990; JDK21 reader/9 assertions, offline checks PASS; full JDK25/Maven/Spring/Flyway/PostgreSQL/HTTP/Vitest NOT RUN. Accept preparation only. Actual patch not inspected by PM. Test-source adapter does not establish production runtime coverage, actual C worker W pre-domain-lock acquisition, all writer coverage, Finance stale retry/two-request close remain open. PM #103 7401586613.
- D DR-v2.1 #102 7400923071 isolated missing public PUBLIC USAGE ACL; v2.2 #102 7401399332 offline 44/44, full source/restored signature equality incl ACL PASS; canonical schema mismatch line 369, DR-V18 FAIL, V19/CR16B NOT RUN, cleanup PASS. Reported diagnostic ZIP prepared, 7/7 extra offline checks, actual replay NOT RUN. D-OPS-01 OPEN. No speculative patch. Replay preserved synthetic V18 archive v18-755e88b9c6f6 in one isolated target following exact verified diagnostic runbook, capture actual schema diff; then A exact-patch milestone QA on Mac. No new backup/migration for D diagnostic. Owner Terminal can run prepared commands without Codex quota. PM search of available Project/Library did not find actual A patch/runbook or D ZIP; no independent byte/execution review. Codex quota exhausted/reset timing owner-reported. A/B/C/D hold changes pending evidence, D resumes on exact diff, A on actual milestone failure. Main d52adf6, #101/#106/#107 unchanged/unmerged. No repeat completed audits/tests, new workflow/push, live DB, executable migration, production activation, Host mutation, provider changes, EOP, merge/deploy. PM #102 7401587425.


## PM — D-OPS-01 synthetic DR accepted / retention preparation (2026-12-04)

- Owner-provided D v2.4 final handover: base d52adf6eafb76027a32e5c1238024e48305f452f; patch SHA256 fe277f3f4d0fc947e068df1c050c7d57e386c1c1e667196525348ea37907989d; harness SHA256 4fe18d4056055e7683fc8610abbb75ccb92600a535ea8b305ea89fa33e2cd239. Reported 73/73 offline, fresh DR-V18/V19/CR16B 3/3, role negatives 8/8, signatures/manifests/invariants and 6/6 cleanup PASS. Archives v18-2de9a15375b9, v19-5f8e92e65b2b, cr16b-72e496c498cf. SYNTHETIC_DR_ACCEPTED based on handover, actual v2.4 raw logs/patch not independently inspected; latest independent GitHub report still v2.2 7401399332. D to publish exact sanitized evidence and preserve artifact; no repeat identical drills. Authorize bounded actual Flyway V1–V18 disposable backup/restore and validate real history/checksums, plus production recovery runbook preparation only. Actual production roles, backup/recovery, PITR/RPO/RTO, workflow integration pending. D-04 held. PM #102 7403611415.
- Owner requested cleanup before Dec 1 2026. Proposed cutoff 2026-12-01T00:00:00+07:00 (2026-11-30T17:00:00Z). B authorized read-only dry-run script and guarded transactional deletion rehearsal in synthetic V18 only. Protect active/planned/cross-cutoff sessions, all retained dependencies and December-created players, venue/court/catalog, Flyway/sequence; preserve current retained-player rating values as proposed pending owner business policy, disclose removed rating-event history/recalculation implications. Audit/finance/FK order, stable candidate IDs/digest, retained fingerprints, rollback/recovery and writer freeze. No actual deletion until verified production backup/restore and explicit owner approval of exact dry-run scope. PM #104 7403612281.
- A Phase1–4 offline candidate waiting actual QA; C frozen accepted test profile/CI/WebKit. B retention and D actual Flyway/recovery prep active, Codex targeted only. PR101/106/107 unchanged/unmerged, main d52adf6. No production DB access, executable migration, provider changes, EOP, merge/deploy.


## PM — priority Host replacement responsive hotfix (2026-12-04)

- Owner screenshots show PLAYING court card overflow on mobile/tablet. Main d52adf6 and frozen C #107@9f1f31de actual HostTurnCallPanel and CSS identical: fixed minimum grid widths 8rem/16rem and nested 9rem+button cause overflow. C authorized independent frontend-only bounded hotfix against main, preserve #107 head. Native select placeholder 'Đổi người', selection opens accessible confirm dialog, cancel no mutation, confirm one existing replacement API call, guard stale/pending, authoritative refetch and feedback. Preserve match state and existing replacement notification semantics; no backend/schema change. Card-width wrapping, min-width:0, long names and four-court containment; no clipping/forced reload. Test confirm/cancel/error/pending/stale/no-candidate and actual PLAYING card Chromium/WebKit across 320/390/768/1024/1440; preserve earlier assertions. Offline/detached worktree, no push/merge/deploy until separately approved; active session protected. A QA/B retention/D DR independent. PM #105 comment 7403880422.


- Hotfix scope extension (owner request): A–Z display sorting for attendance/session player lists and manual queue/match/replacement candidate selectors. Main waitingParticipants model intentionally uses waitingSince priority; preserve it, match queue and team-slot ordering. Non-mutating Vietnamese locale view sort, deterministic ties, preserve status filters and IDs. Test accented/duplicate names and unchanged queue priority. Same frontend-only hotfix/test/release batch; no backend/schema or #107 changes, no unapproved push/deploy. PM #105 comment 7404119531.


## PM — actual Flyway recovery accepted / retention QA pending (2026-12-04)

- D handover #102 7404046984 verified (v2.4 evidence retention 7403669784). Accept ACTUAL_FLYWAY_V18_RECOVERY_VERIFIED on disposable PG18.6 based on reported owner terminal transcript. Package SHA256 7d88d3f522f01f5724790631f56f93b2cd7905762b312b7208b8e27de78dd5f5; offline 13/13, actual Flyway 20/20 + pre/post validate, composite signatures, CHECK equivalence 15/15, negative permissions 4/4, Java25 startup/Hibernate and unchanged post-startup DB signature, cleanup/exit0. Archive actual-v18-7829077e3b94. Production runbook design accepted as reported, actual artifact/raw logs not independently inspected by PM. Freeze D; no repeated identical drills. Actual production roles/schema, populated finance/rating recovery, writer freeze, encrypted backup/restore, PITR/RPO/RTO unverified; D-04 held.
- B handover #104 7403865497: retention offline package prepared/static 10/10, PostgreSQL NOT RUN; candidate counts/digests expected synthetic only, rehearsal ROLLBACK. Actual ZIP/SQL not available to PM (Project/Library search no result). Authorize targeted disposable V18 PostgreSQL QA of verified package, inspect scripts/runbook and checksum first, execute 05/06 per runbook, test default rating-history ABORT and separate synthetic preserve-current-rating branch, expected scope/digests, protected fingerprints/sequence, cross-scope/mismatch abort, rollback and idempotency. All timestamps before cutoff is conservative proposed policy; report old sessions excluded by later updates. Owner rating decision pending; no production rating-history deletion approved. Preserve current rating snapshot recommended but disclose truncated replay history/rebuild risk. Actual production backup/restore, writer freeze and exact scope approval required. PM #104 7404169019.
- A waiting Phase1-4 runtime QA; B/D hold source changes pending evidence; C active standalone responsive/replacement/A-Z frontend hotfix; #107 frozen 9f1f31de, main d52adf6. Codex/local Terminal targeted QA only. No production access/deletion, executable migration, provider changes, EOP, merge/deploy. PM #102 7404168217.


## PM — independent UX and code optimization reviews (2026-12-04)

- Owner requests two parallel read-only reviews. E UI/UX audit and F code quality/performance audit authorized at main d52adf6eafb76027a32e5c1238024e48305f452f; C #107 frozen 9f1f31de92623f344c6bd53546c9cfbe81f6a7ae and responsive/replacement-confirm/A-Z hotfix already assigned. E reviews Host/Player journeys, responsive/accessibility, copy, errors/offline and IAM UX; F reviews actual frontend/backend/SQL, query/render/lock/notification/SSE performance, maintainability, security/EOP boundaries. Evidence-based top 5–10 findings each, SHA/path/line or repro, impact/severity/effort/acceptance/dependency, distinguish measured vs suspected and NOT RUN. No redundant DR/data audits, no production write/load/data access, secrets, EOP source inspection, code edits, branches/PRs/CI, merge/deploy or provider changes. PM triage must-fix launch blockers only, defer cosmetic/refactor work. Existing A–D/Codex unchanged. PM #102 comment 7404463413.
