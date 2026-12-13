# Cross-Team Dependencies — TEAM B Sports Data Audit

**Baseline:** main@d52adf6eafb76027a32e5c1238024e48305f452f
**Team C issue:** #105 — SPORTS-NOTIFY-04
**Team A issue:** #103 — CR-16B Active Session Release Gate
**Team B issue:** #104 — Sports data boundary audit

## 1. Scope and coordination

**VERIFIED:** Team C is authorized to implement SPORTS-NOTIFY-04 on its dedicated branch. The final rule is Host initiates CALLING, each of four participants independently acknowledges, and official PLAYING starts only at 4/4. Exactly three automatic notification attempts occur at T0/T+10/T+20; T+30 is overdue display only; no automatic start. Host resend creates a new audited generation for pending participants only.

**VERIFIED:** Team B inspected current main source and Team C's Issue #105 plus canonical TEAM_C_NOTIFY04_EXECUTION.md. Team B has not edited Team C source, branch or migration.

**UNKNOWN:** Team C's unmerged implementation head/DDL may evolve after this audit. Re-review exact PR head and approved DDL before integrating findings.

## 2. Current Match lifecycle dependency

### 2.1 Existing Match start behavior

- V3 Match status constraint allows only CREATED, PLAYING, COMPLETED, CANCELLED (V3__create_match_runtime.sql:21-23).
- MatchService.createAndStartNewMatch validates Session/Court/participants, creates Match, starts Match, sets SessionCourt/participants to PLAYING and publishes MatchStarted (MatchService.java:230-332).
- MatchService.startMatch transitions a CREATED Match to PLAYING and publishes MatchStarted (MatchService.java:334-436).
- MatchPlanService.start calls createAndStartPlannedMatch, which currently starts the Match immediately (MatchPlanService.java:400-435).

**Dependency:** Team C must separate call initiation from official MatchStarted. Any new CALLING state, if chosen, requires PM-approved DDL because V3 status CHECK does not include CALLING. Alternatively Team C must document a safe persisted state model using existing CREATED plus a separate call state.

### 2.2 TurnCall creation timing

- TurnCallLifecycleListener.onStarted listens to MatchStarted (TurnCallLifecycleListener.java:11-21).
- TurnCallService.createAfterCommit inserts one TurnCall for each event participant after MatchStarted (TurnCallService.java:42-54).
- TurnCallRepository.insertForParticipant inserts from SessionParticipant by participant ID + Session ID and uses ON CONFLICT match_id/session_participant_id DO NOTHING (TurnCallRepository.java:33-62).

**Dependency:** Four TurnCalls must exist at CALLING initiation, before official MatchStarted. Team C needs a separate call-initiated lifecycle event or equivalent transaction-safe orchestration. Do not retain the old post-PLAYING creation path as the only creator.

## 3. TurnCall schema and query dependencies

### 3.1 Current schema

V10.1 creates sports_private.turn_calls with:
- id PK
- match_id FK to Match, ON DELETE CASCADE
- session_id FK to Session
- session_participant_id FK to SessionParticipant
- player_id FK to Player
- optional court_id FK to Court
- created/acknowledged/arrived/expiry/reminder/cancel timestamps and reminder_count
- unique match_id/session_participant_id
- reminder_count 0–6
- expiry exactly created_at + 30 seconds

Evidence: V10.1__create_turn_call_runtime.sql:1-47.

All five FKs are independent. They do not prove that Match, Session, SessionParticipant, Player and Court belong to one consistent Match/Session chain.

### 3.2 Current reads hide pre-PLAYING calls

TurnCallRepository.findForToken joins Match and filters m.status = PLAYING (TurnCallRepository.java:181-190). findForSession does the same (TurnCallRepository.java:192-200).

**Dependency:** If TurnCalls are created while Match remains CREATED/CALLING, these queries will not expose the calls to Player or Host until PLAYING. Team C must change the read projection/filter to expose the call state while not officially playing.

### 3.3 Reminder sequence

- V10.1 expires a call at exactly 30 seconds and allows reminder_count 0–6 (V10.1:11-24).
- lockDue uses FOR UPDATE SKIP LOCKED to claim due rows (TurnCallRepository.java:65-77).
- markClaimed schedules the next attempt at +10 seconds and stops scheduling after attempt 3; it also stops when Match is PLAYING (TurnCallRepository.java:78-98).
- Scheduler polls every 500ms by default (TurnCallReminderScheduler.java:14-42).

**Dependency:** T0/T+10/T+20 can align with the existing 10-second interval, but Team C must verify initial T0 delivery, third attempt stop, overdue display after T+30, restart behavior and no duplicate worker delivery. expires_at currently defines a 30-second hard expiry; final business rule says call remains pending after the third attempt. Team C must not let expiry hide or invalidate the pending acknowledgement.

### 3.4 Acknowledgement and arrival semantics

- Player ACK uses the raw participant capability token and updates only the TurnCall owned by the matching SessionParticipant (TurnCallRepository.java:146-158).
- Host/session arrival endpoint updates arrived_at using Session ID + TurnCall ID (TurnCallRepository.java:159-165; TurnCallController.java:32-39).
- Current arrive does not set acknowledged_at.
- TurnCall.status prioritizes ARRIVED, then ACKNOWLEDGED (TurnCall.java:25-38).

**Dependency:** Issue #105 requires ARRIVED implies ACKNOWLEDGED. Team C must update both fields atomically. Host actions must use trusted Host access and record actor type/reference; a Session UUID alone must not become public authorization.

## 4. Resend generation and audit dependencies

**VERIFIED:** Current V10.1 has one row per match_id/session_participant_id and no notification generation, attempt-event table or resend history.

**VERIFIED:** V15 audit triggers do not include sports_private.turn_calls; they cover selected public Session tables and Finance (V15__create_session_audit_log.sql:227-258).

**Dependency:** Host resend for pending participants creates a new audited notification generation. A design that only resets reminder_count/timestamps on the existing TurnCall would overwrite cycle history. Team C should submit exact DDL for generation/attempt history and actor attribution, or document an equally auditable append-only alternative. PM approval is required before executable migration.

## 5. Court and participant reservation dependencies

Current behavior:
- Manual Match creation requires Session IN_PROGRESS, SessionCourt AVAILABLE and all four participants WAITING (MatchService.java:105-180).
- Recommended/planned Match start locks Session, SessionCourt and participants, then changes Court and participants to PLAYING (MatchService.java:230-332).
- MatchPlan queue prevents the same participant from being in another QUEUED MatchPlan in the same Session (MatchPlanService.java:570-630).
- MatchPlan creation and queueing do not create a CALLING reservation state (MatchPlanService.java:80-150).
- SessionCourt statuses are AVAILABLE/PLAYING/UNAVAILABLE (V2:120-137).
- SessionParticipant statuses are REGISTERED/WAITING/PLAYING/PAUSED/LEFT (V2:52-113).

**Dependency:** While CALLING, the SessionCourt may still be AVAILABLE and participants may still be WAITING unless Team C adds a durable reservation state/lock. This permits another Manual Match or MatchPlan start path to target the same resources. The call-to-court gate must reserve one Court and four distinct participants until ACK completion, cancellation or replacement.

Replacement dependency:
- Existing replacePlayingParticipant only permits Match status PLAYING and SessionCourt PLAYING (MatchService.java:438-470).
- Existing TurnCall replacement listener cancels old participant call and inserts a new one after MatchParticipantReplaced (TurnCallService.java:67-89).

**Dependency:** Replacement during CALLING requires a new path that cancels the old participant's call/reminders and creates a fresh acknowledgement requirement for the replacement. It must not reuse an already acknowledged call.

## 6. Host identity and audit dependency

Current TurnCallController.markArrived route is /api/sessions/{sessionId}/turn-calls/{turnCallId}/arrive; method accepts only Session ID and TurnCall ID (TurnCallController.java:32-39). The service calls repository.arrive(sessionId, callId, now) (TurnCallService.java:117-129).

**VERIFIED:** The method signature has no explicit actor identity parameter. This audit cannot confirm whether an upstream trusted Host gate supplies authentication. Team C's specification requires reuse of trusted Host access and forbids a public Session-UUID-only endpoint. If the Host principal cannot be resolved, this is a blocker for Host ACK/ARRIVED.

## 7. Player Push and SSE dependencies

- Push subscription is private and belongs to SessionParticipant (V10__create_player_push_subscriptions.sql:1-24).
- Push delivery looks up subscriptions by SessionParticipant IDs and sends Match/Court context (PlayerTurnPushDeliveryService.java:21-98).
- Push endpoint and p256dh/auth are secret material; do not expose in reports or logs.
- Player and Host SSE brokers use in-memory ConcurrentMaps (HostSessionRealtimeBroker.java:19-26; PlayerSessionRealtimeBroker.java:22-38).

**INFERRED:** SSE subscription state is process-local and non-durable. Cross-instance delivery/reconnect behavior depends on snapshots and client recovery; it is not a tenant ownership store.

**Dependency:** Team C must preserve Player capability scoping, Push secrecy, no foreground/background double sound, and PWA route behavior.

## 8. Team A CR-16B dependency

Team A treats Session state in primary PostgreSQL as the authoritative active Session count. A Session remains active while IN_PROGRESS even between Matches/queue turns.

**VERIFIED:** Team C's call lifecycle is a child Match/TurnCall state within an existing Session. It must not create a second Session or alter the meaning of Session IN_PROGRESS. A CALLING Match is not a new Session.

**Dependency:** Any new Match/TurnCall reservation must remain subordinate to the existing Session. Team A's release gate must continue counting the Session once, whether Match is CALLING, PLAYING, queued or between turns.

## 9. Required cross-team acceptance before Team C migration

1. PM reviews exact DDL and all candidate keys/FKs.
2. No edit to applied V10.1.
3. CALLING persistence and Match status compatibility are explicit.
4. Four TurnCalls exist before official MatchStarted.
5. Player/Host reads expose pending calls before PLAYING.
6. ARRIVED atomically implies ACKNOWLEDGED.
7. Host identity and audit actor are verified; no Session UUID-only public authorization.
8. Resend generation and append-only audit are preserved.
9. Court and four participants cannot be double-allocated while CALLING.
10. Replacement/cancellation stops old reminders and starts a fresh generation.
11. T0/T10/T20 and overdue behavior survive worker restart/concurrency.
12. Team A active Session counting remains Session-root based.
13. Finance/MatchPlan/queue regressions pass.

## 10. Restrictions honored

Team B did not edit Team C source, branch, migration or issue specification. No Team C DDL was applied. No database, test, merge or deployment action was performed.

---

# Addendum — V1–V18 FK Candidate-Key Review (2026-12-04)

**Task:** SPORTS-V1-V18-FK-CANDIDATE-KEY-MATRIX / Issue #104  
**Detailed matrix:** SPORTS_V1_V18_FK_CANDIDATE_KEY_MATRIX.md  
**Baseline:** main@d52adf6eafb76027a32e5c1238024e48305f452f

## A. Candidate-key facts confirmed

- **VERIFIED — V5:** uk_session_courts_id_session is UNIQUE (id, session_id).
- **VERIFIED — V5:** uk_session_participants_id_session is UNIQUE (id, session_id).
- **VERIFIED — V16:** uk_session_participants_session_id_id is UNIQUE (session_id, id), and is the exact ordered target for Finance Payment.
- No duplicate candidate keys should be added for the two V5 tuples.
- V3's partial unique index for a PLAYING Match and V5's partial unique index for queued MatchPlan positions are not FK candidate keys.
- Current main has no composite Match candidate key. Team C's proposed UNIQUE (id, session_id, session_court_id) is a new key and must be created before its reservation FK.

## B. Existing relationship gaps relevant to Team C

1. Match.session_id and Match.session_court_id are independent FKs. V5's SessionCourt candidate key exists, but V3 Match does not use it.
2. MatchParticipant.match_id and session_participant_id are independent FKs. The application checks same-Session assignment, but PostgreSQL does not.
3. TurnCall has independent FKs to Match, Session, SessionParticipant, Player and optional Court. Its unique (match_id, session_participant_id) is not an FK to MatchParticipant.
4. Finance Payment is stronger: V16 uses the exact composite target (session_id, id) on SessionParticipant and enforces same-Session payment ownership.
5. SessionAuditEvent is Session-scoped; entity_id and actor_ref remain generic values, not FK-bound.

## C. Team C DDL validation result

**Reviewed source:** Issue #105 comment 7385262978, review-only V19 DDL.  
**PM decision:** Issue #105 comment 7385471162 — CHANGES REQUESTED; no executable migration authorized.

- Every explicit FK tuple in the submitted proposal points to a valid existing or proposed candidate key, provided new keys are created before the referencing constraints.
- The proposal correctly reuses V5 SessionCourt and SessionParticipant keys; no duplicate V5 key is needed.
- **Critical missing FK:** match_call_reservation_participants currently references its parent reservation only by match_id. Add parent UNIQUE (match_id, session_id) and child FK (match_id, session_id) to prove the reservation participant Session equals the parent Match/Reservation Session.
- Qualify all public objects explicitly; keep sports_private objects qualified.
- The proposed TurnCall identity FK for acknowledgement audit does not prove the underlying TurnCall's Match/Session/Participant/Player/Court values are mutually consistent.
- The proposed generation column on TurnCall is unsynchronized with the generation table; remove it unless an invariant is defined.
- Generation/attempt cascade paths can erase notification history through Match deletion. Define retention before approval.
- Append-only acknowledgement audit is not enforced by the submitted DDL. Add mutation rejection/privilege design.
- PLAYER/HOST actor_ref is not bound to an authenticated capability identity.
- Attempt CHECK permits at most three attempt rows; application logic must ensure exactly three scheduled rows per generation.
- Four reservation participant rows and parent/child release consistency remain transactional application invariants, not simple FK guarantees.
- Finance V13/V16 relationships must remain unchanged.

## D. PM review checklist

Before migration approval, require:
1. Exact child/referenced tuple list and candidate-key evidence for every FK.
2. Reservation parent/child composite Session FK.
3. Explicit public/sports_private schema qualification.
4. TurnCall-to-MatchParticipant and Match/Session/Court consistency decision.
5. Generation single source of truth and exactly-three-attempt creation invariant.
6. Append-only acknowledgement audit, actor binding and retention policy.
7. Reservation cardinality/release transaction tests.
8. Finance and SessionAudit retention regression.
9. Disposable PostgreSQL V18 upgrade, negative cross-Session FK tests and concurrency evidence.
10. Written PM approval before any executable V19 file.

No Team C source/branch was edited. No production database was accessed. No V19 was created.
