# Sports V1–V18 FK & Candidate-Key Matrix — TEAM B

**Task:** SPORTS-V1-V18-FK-CANDIDATE-KEY-MATRIX

**Issue:** #104 | **Existing PR:** #106

**Baseline:** main@d52adf6eafb76027a32e5c1238024e48305f452f
**Mode:** READ-ONLY. No production DB, executable migration, source change, merge or deployment.

## 1. Executive findings

- **VERIFIED:** Every explicit FK in the scoped V1–V18 migration graph references a valid PK or UNIQUE candidate-key tuple. No invalid existing FK declaration was found.
- **VERIFIED:** V5 already creates session_courts(id, session_id) and session_participants(id, session_id). Do not duplicate these candidate keys.
- **VERIFIED:** V16 additionally creates session_participants(session_id, id). This is a different ordered tuple and is the exact target of the Finance Payment composite FK.
- **VERIFIED:** SessionCourt, Match, MatchParticipant and TurnCall have individually valid FK paths that do not fully enforce combined same-Session/same-Match integrity.
- **VERIFIED:** MatchPlan and MatchPlanParticipant use composite FKs for same-Session consistency.
- **VERIFIED:** Finance Payment has valid Finance-parent and same-Session Participant FK constraints.
- **VERIFIED:** SessionAuditEvent references Session only. entity_id and actor_ref are not FK-bound.
- **VERIFIED:** Team C's submitted review-only DDL uses valid candidate-key targets for all explicit FK tuples if its proposed UNIQUE constraints are created first. Its reservation participant child is missing a composite (match_id, session_id) FK to the reservation parent.
- **UNKNOWN:** Production row anomalies, orphan counts and lock impact. No production DB was accessed.

## 2. Schema and FK rules

- **public:** V1–V9.1 and V11–V18 use unqualified table names. application.yml enables Flyway but does not set spring.flyway.schemas, default-schema or JDBC currentSchema. public is the expected/default schema. Actual production search_path was not inspected (**INFERRED**).
- **sports_private:** V10 and V10.1 explicitly create their tables in sports_private. Their unqualified references to domain tables resolve to public under the standard PostgreSQL search path.
- All tuples below preserve exact column order.
- An omitted ON DELETE clause means PostgreSQL default NO ACTION. No reviewed FK is declared DEFERRABLE.
- A valid FK proves the referenced tuple exists; it does not necessarily prove multiple FK paths belong to the same Session, Match or Venue.

## 3. Candidate-key registry

| Table (schema) | PK tuple | Additional UNIQUE candidate-key tuples | Evidence |
|---|---|---|---|
| venues (public) | (id) | — | V1:35-43 |
| courts (public) | (id) | (venue_id, name) | V1:45-59 |
| players (public) | (id) | (player_code) | V1:1-7; V9:28-35 |
| sessions (public) | (id) | — | V2:1-48 |
| session_participants (public) | (id) | (session_id, player_id); (id, session_id); (session_id, id); (session_id, participant_code); (personal_access_token) | V2:52-113; V5:4-5; V7:18-23; V8:8-11; V16:4-6 |
| session_courts (public) | (id) | (session_id, court_id); (id, session_id) | V2:120-142; V5:1-2 |
| matches (public) | (id) | — in current V1–V18 | V3:1-96 |
| match_participants (public) | (id) | (match_id, session_participant_id); (match_id, team_side, team_slot) | V3:104-123 |
| match_plans (public) | (id) | (id, session_id); (started_match_id) | V5:7-62 |
| match_plan_participants (public) | (id) | (match_plan_id, session_participant_id); (match_plan_id, team_side, team_slot) | V5:64-85 |
| turn_calls (sports_private) | (id) | (match_id, session_participant_id) | V10.1:1-24 |
| player_push_subscriptions (sports_private) | (id) | (endpoint) | V10:5-20 |
| session_finances (public) | (session_id) | — | V13:1-12 |
| session_finance_shuttle_items (public) | (id) | — | V13:14-21 |
| session_finance_participant_payments (public) | (session_id, session_participant_id) | Same tuple is PK | V16:8-21 |
| session_audit_events (public) | (id) | — | V15:1-16 |

**Important candidate-key distinctions**
- V5 uk_session_participants_id_session is exactly (id, session_id).
- V16 uk_session_participants_session_id_id is exactly (session_id, id). It is not a duplicate of V5; it supports Finance Payment in reverse column order.
- V3 uk_matches_playing_session_court is a partial unique index on session_court_id WHERE status = PLAYING. It cannot be an FK target.
- V5 uk_match_plans_queued_court_position is a partial unique index on (session_court_id, queue_position) WHERE status = QUEUED. It cannot be an FK target.
- V11's phone index is partial; V17's preset-name index is expression-based. Neither is a referenced key here.
- Current matches has no composite key (id, session_id), (id, session_court_id) or (id, session_id, session_court_id). Team C proposes adding the last tuple.

## 4. V1–V18 FK matrix

### 4.1 Venue, Session, Participant and Court

| Child table | Child FK tuple | Referenced table | Referenced PK/UNIQUE tuple | Version | Schema | Nullable | ON DELETE | PostgreSQL enforces tuple | Application validation | Same-scope guarantee |
|---|---|---|---|---|---|---|---|---|---|---|
| courts | (venue_id) | venues | (id) PK | V1 | public→public | NOT NULL | NO ACTION | YES | Venue/Court creation loads Venue | Direct Court→Venue guaranteed |
| sessions | (venue_id) | venues | (id) PK | V2 | public→public | NOT NULL | NO ACTION | YES | SessionService.createSession loads Venue and requires active Venue | Direct Session→Venue guaranteed; no Host/Workspace owner implied |
| session_participants | (session_id) | sessions | (id) PK | V2 | public→public | NOT NULL | NO ACTION | YES | SessionService.addParticipant loads/locks Session and checks allocation open | Parent Session guaranteed |
| session_participants | (player_id) | players | (id) PK | V2 | public→public | NOT NULL | NO ACTION | YES | SessionService.addParticipant checks Player existence | Player exists; Player remains global |
| session_courts | (session_id) | sessions | (id) PK | V2 | public→public | NOT NULL | NO ACTION | YES | SessionService.addCourt loads Session | Parent Session guaranteed |
| session_courts | (court_id) | courts | (id) PK | V2 | public→public | NOT NULL | NO ACTION | YES | SessionService.addCourt checks Court/Venue active, Court Venue equals Session Venue, sport matches | Same-Venue consistency is application-only |

**Critical gap:** V2 SessionCourt FKs independently reference Session and Court. They do not enforce sessions.venue_id = courts.venue_id. SessionService.addCourt performs this check (SessionService.java:496-588). A direct SQL writer or future service that omits it can create a cross-Venue SessionCourt.

### 4.2 Match and MatchParticipant

| Child table | Child FK tuple | Referenced table | Referenced PK/UNIQUE tuple | Version | Schema | Nullable | ON DELETE | PostgreSQL enforces tuple | Application validation | Same-scope guarantee |
|---|---|---|---|---|---|---|---|---|---|---|
| matches | (session_id) | sessions | (id) PK | V3 | public→public | NOT NULL | NO ACTION | YES | MatchService loads/locks Session and checks IN_PROGRESS | Session exists; no tie to SessionCourt |
| matches | (session_court_id) | session_courts | (id) PK | V3 | public→public | NOT NULL | NO ACTION | YES | MatchService loads SessionCourt scoped by Session and checks sessionId | SessionCourt exists; same Session application-only |
| match_participants | (match_id) | matches | (id) PK | V3 | public→public | NOT NULL | NO ACTION | YES | MatchService creates assignments for new Match | Match exists |
| match_participants | (session_participant_id) | session_participants | (id) PK | V3 | public→public | NOT NULL | NO ACTION | YES | MatchService loads participants by Match Session and checks sessionId/status | Participant exists; same Session application-only |

**Critical gaps**
1. matches.session_id and matches.session_court_id are independent FKs. V5 later adds session_courts(id, session_id), but V3 Match does not use it. PostgreSQL does not prove the SessionCourt belongs to the Match Session.
2. match_participants.match_id and match_participants.session_participant_id are independent FKs. V3 does not store session_id on MatchParticipant and has no composite FK. PostgreSQL does not prove the participant belongs to the Match Session.
3. uk_match_participants_match_session_participant prevents duplicate assignment of the same participant to one Match. It is a candidate key for that pair, not an FK to a parent composition.
4. The one-PLAYING-Match-per-SessionCourt partial unique index is a lifecycle constraint, not an FK candidate key.

Application evidence:
- MatchService.createManualMatch validates Session, scoped SessionCourt and each SessionParticipant (MatchService.java:105-180).
- MatchService.createAndStartNewMatch locks Session/Court/Participants and validates participant Session (MatchService.java:230-332).
- MatchService.startMatch repeats scoped SessionCourt and participant validation (MatchService.java:334-435).

### 4.3 MatchPlan and MatchPlanParticipant

| Child table | Child FK tuple | Referenced table | Referenced PK/UNIQUE tuple | Version | Schema | Nullable | ON DELETE | PostgreSQL enforces tuple | Application validation | Same-scope guarantee |
|---|---|---|---|---|---|---|---|---|---|---|
| match_plans | (session_id) | sessions | (id) PK | V5 | public→public | NOT NULL | NO ACTION | YES | MatchPlanService requires Session/planning state | Parent Session guaranteed |
| match_plans | (session_court_id, session_id) | session_courts | (id, session_id) UNIQUE — V5 uk_session_courts_id_session | V5 | public→public | Both NOT NULL | NO ACTION | YES | MatchPlanService.requireScopedSessionCourtForUpdate | Same-Session Court guaranteed by PostgreSQL |
| match_plans | (started_match_id) | matches | (id) PK | V5 | public→public | NULLABLE until STARTED | NO ACTION | YES | MatchPlanService.start creates Match from plan Session/Court | Match exists; same Session application-only |
| match_plan_participants | (match_plan_id, session_id) | match_plans | (id, session_id) UNIQUE — V5 uk_match_plans_id_session | V5 | public→public | Both NOT NULL | NO ACTION | YES | MatchPlanService creates assignments using plan Session | Same-Session plan guaranteed |
| match_plan_participants | (session_participant_id, session_id) | session_participants | (id, session_id) UNIQUE — V5 uk_session_participants_id_session | V5 | public→public | Both NOT NULL | NO ACTION | YES | MatchPlanService.validatePlanningParticipants loads by Session | Same-Session participant guaranteed |

**V5 decision:** Reuse uk_session_courts_id_session and uk_session_participants_id_session; do not add duplicates. MatchPlan Court child tuple (session_court_id, session_id) references (id, session_id). MatchPlan Participant child tuple (session_participant_id, session_id) references (id, session_id).

V16's (session_id, id) candidate key is separate and used by Finance Payment, not a replacement for V5.

Application evidence: MatchPlanService create/planned/recommended validates Session, scoped Court and participant membership (MatchPlanService.java:80-180); MatchPlanService.start delegates Match creation using stored plan Session/Court and assignments (MatchPlanService.java:400-450).

### 4.4 Push subscription and TurnCall

| Child table | Child FK tuple | Referenced table | Referenced PK/UNIQUE tuple | Version | Schema | Nullable | ON DELETE | PostgreSQL enforces tuple | Application validation | Same-scope guarantee |
|---|---|---|---|---|---|---|---|---|---|---|
| player_push_subscriptions | (session_participant_id) | session_participants | (id) PK | V10 | sports_private→public | NOT NULL | CASCADE | YES | PlayerPushSubscriptionService resolves capability to SessionParticipant | Participant ownership guaranteed; no Workspace boundary |
| turn_calls | (match_id) | matches | (id) PK | V10.1 | sports_private→public | NOT NULL | CASCADE | YES | Created from MatchStarted after Match start | Match exists; no composite Match/Session proof |
| turn_calls | (session_id) | sessions | (id) PK | V10.1 | sports_private→public | NOT NULL | NO ACTION | YES | MatchStarted event supplies Session ID | Session exists; not proven to be Match's Session |
| turn_calls | (session_participant_id) | session_participants | (id) PK | V10.1 | sports_private→public | NOT NULL | NO ACTION | YES | insertForParticipant SELECTs participant by ID and supplied Session ID | Insert SQL verifies participant belongs to supplied Session; no FK ties participant to Match |
| turn_calls | (player_id) | players | (id) PK | V10.1 | sports_private→public | NOT NULL | NO ACTION | YES | insertForParticipant selects Player ID from SessionParticipant | Player copied from participant at insert; no composite FK binds them |
| turn_calls | (court_id) | courts | (id) PK | V10.1 | sports_private→public | NULLABLE | NO ACTION | YES | MatchStarted event supplies physical Court ID | Court exists; no DB proof it belongs to Match's SessionCourt |

**Critical TurnCall gaps**
- V10.1's independent FK paths do not prove Match, Session, SessionParticipant, Player and Court form one consistent Match/Session chain.
- uk_turn_calls_match_participant UNIQUE (match_id, session_participant_id) prevents duplicate TurnCall per Match/participant, but is not an FK to match_participants(match_id, session_participant_id). A TurnCall can reference a participant not assigned to that Match if orchestration is wrong.
- TurnCallRepository.insertForParticipant constrains SessionParticipant lookup by participant ID and supplied Session ID, and copies Player ID from that participant (TurnCallRepository.java:33-62). It does not validate that Match's own Session or Court agrees.
- TurnCall creation currently occurs after MatchStarted (TurnCallService.createAfterCommit, TurnCallService.java:42-54). This is a Team C lifecycle dependency, not a reason to edit V10.1.

### 4.5 Finance, shuttle items and SessionAudit

| Child table | Child FK tuple | Referenced table | Referenced PK/UNIQUE tuple | Version | Schema | Nullable | ON DELETE | PostgreSQL enforces tuple | Application validation | Same-scope guarantee |
|---|---|---|---|---|---|---|---|---|---|---|
| session_finances | (session_id) | sessions | (id) PK | V13 | public→public | NOT NULL | CASCADE | YES | SessionFinanceService.requireSession before get/save/close | Finance belongs to one Session |
| session_finance_shuttle_items | (session_id) | session_finances | (session_id) PK | V13 | public→public | NOT NULL | CASCADE | YES | Repository writes item using command Session ID | Shuttle item belongs to one Finance aggregate/Session |
| session_finance_participant_payments | (session_id) | session_finances | (session_id) PK | V16 | public→public | NOT NULL | CASCADE | YES | SessionFinanceService requires Session and locks it | Payment belongs to Finance Session |
| session_finance_participant_payments | (session_id, session_participant_id) | session_participants | (session_id, id) UNIQUE — V16 uk_session_participants_session_id_id | V16 | public→public | Both NOT NULL | CASCADE | YES | SessionFinanceService.validateParticipantPayments checks each participant belongs to command Session | Same-Session payment participant guaranteed by PostgreSQL |
| session_audit_events | (session_id) | sessions | (id) PK | V15 | public→public | NOT NULL | CASCADE | YES | V15 trigger derives target_session_id; SessionAuditService checks Session on reads | Audit row belongs to Session; entity_id and actor_ref are not FK-bound |

**Finance key-order decision:** V16 creates uk_session_participants_session_id_id UNIQUE (session_id, id), then defines the payment FK in that same order: (session_id, session_participant_id) → (session_id, id). Do not reverse the referenced tuple to the V5 order without changing the child tuple and providing the exact candidate key.

**Shuttle catalog:** V17 creates global shuttle_catalog_presets; V13 shuttle line items do not FK to that catalog. Finance line items store name/quantity/price snapshots. V14/V18 add partial-tube and inventory fields, not FK relationships.

**Audit limitations**
- session_audit_events.entity_id is nullable and has no FK because entity_type can refer to several table types.
- actor_ref is nullable free text, not an FK to Host, Player or capability credential.
- V15 removes personal_access_token from SessionParticipant before/after JSON.
- V15/V16 audit rows cascade with Session deletion. This is a retention decision, not an immutable archive guarantee.

## 5. Application checks versus PostgreSQL guarantees

| Relationship | PostgreSQL guarantee | Additional application guarantee | Remaining gap |
|---|---|---|---|
| Session → Venue | Venue row exists | Venue active at Session creation | No Session owner/Workspace |
| SessionParticipant → Session/Player | Both parents exist | Session open; Player exists; duplicate Player within Session rejected | Player remains global |
| SessionCourt → Session/Court | Both parents exist | Court and Venue active; Court Venue equals Session Venue; sport matches | Same-Venue check is not a DB composite FK |
| Match → Session/SessionCourt | Both parents exist | MatchService loads SessionCourt scoped by Session | Same-Session link not DB-enforced |
| MatchParticipant → Match/SessionParticipant | Both parents exist | MatchService loads participants by Match Session and checks statuses | Same-Session link not DB-enforced |
| MatchPlan → SessionCourt | Composite FK enforces same Session | Service repeats scoped lookup | No known gap for this tuple |
| MatchPlanParticipant → MatchPlan/SessionParticipant | Two composite FKs enforce same Session | Service validates participants and team slots | Four-row completeness is application rule |
| MatchPlan → started Match | Match exists | Service creates Match from plan Session/Court | Same-Session started Match not DB-enforced |
| TurnCall → Match/Session/Participant/Player/Court | Each parent exists independently | Insert SQL ties Participant to supplied Session and derives Player ID | No composite TurnCall-to-MatchParticipant or Match/Session/Court integrity |
| Finance Payment → SessionFinance/Participant | Finance FK and composite participant FK enforce same Session | Service validates duplicate IDs and Session membership | No Player snapshot FK; display name joined at read |
| Finance Shuttle Item → Finance | FK enforces Finance Session | Repository writes using command Session ID | No FK to Shuttle Catalog by design |
| SessionAuditEvent → Session | Session FK enforced | Trigger derives Session ID for supported mutations | entity_id/actor_ref not FK-bound; trigger coverage partial |

## 6. Team C proposed DDL — exact FK/candidate-key review

**Reviewed artifact:** Team C Issue #105 comment 7385262978, section “V19 exact proposed DDL — REVIEW ONLY”.

**PM disposition:** comment 7385471162 — DDL CHANGES REQUESTED; no executable migration authorized.
**Team C branch at audit time:** feature/sports-notify-04-call-to-court-ack-gate still points to V18 base SHA; no migration file is present. This is a review of the issue-comment proposal, not an applied or committed migration.

### 6.1 Explicit proposed FK tuple validation

| Proposed child table | Child FK tuple | Referenced table | Referenced candidate-key tuple | Candidate-key source | Tuple valid? | ON DELETE | Review result |
|---|---|---|---|---|---|---|---|
| turn_call_notification_generations | (turn_call_id) | sports_private.turn_calls | (id) PK | V10.1 | YES | CASCADE | Valid tuple; retention conflict below |
| turn_call_notification_attempts | (turn_call_id, generation) | sports_private.turn_call_notification_generations | (turn_call_id, generation) PK | Proposed DDL | YES, if generation table created first | CASCADE | Exact order |
| turn_call_acknowledgements | (turn_call_id, match_id, session_id, session_participant_id) | sports_private.turn_calls | (id, match_id, session_id, session_participant_id) UNIQUE | Proposed uk_turn_calls_ack_identity | YES, if key created first | NO ACTION | Exact order |
| match_call_reservations | (match_id, session_id, session_court_id) | public.matches | (id, session_id, session_court_id) UNIQUE | Proposed uk_matches_call_reservation_identity | YES, if key created first | NO ACTION | Exact order; schema should be explicit |
| match_call_reservations | (session_court_id, session_id) | public.session_courts | (id, session_id) UNIQUE | Existing V5 uk_session_courts_id_session | YES | NO ACTION | Reuse V5 key |
| match_call_reservation_participants | (match_id) | sports_private.match_call_reservations | (match_id) PK | Proposed table PK | YES | CASCADE | Valid but insufficient for same-Session parent/child integrity |
| match_call_reservation_participants | (match_id, session_participant_id) | public.match_participants | (match_id, session_participant_id) UNIQUE | Existing V3 uk_match_participants_match_session_participant | YES | NO ACTION | Exact order |
| match_call_reservation_participants | (session_participant_id, session_id) | public.session_participants | (id, session_id) UNIQUE | Existing V5 uk_session_participants_id_session | YES | NO ACTION | Reuse V5 key |

**Result:** No explicit FK tuple in the submitted Team C proposal points to a nonexistent candidate key, assuming proposed UNIQUE constraints are created before referencing constraints. The critical defect is a **missing FK**, not an invalid declared FK: the reservation participant child must also reference the reservation parent's exact (match_id, session_id) tuple.

### 6.2 Required correction — reservation parent/child Session equality

Submitted parent table:
- PK: (match_id).
- No candidate key (match_id, session_id).

Submitted child table:
- FK (match_id) → match_call_reservations(match_id).
- Separate FK (session_participant_id, session_id) → session_participants(id, session_id).
- Separate FK (match_id, session_participant_id) → match_participants(match_id, session_participant_id).

These FKs are individually valid but allow child session_id to differ from parent reservation session_id. A cross-Session MatchParticipant row is also possible under current V3 independent FKs. The reservation child can therefore describe a participant Session that does not match the reserved Match Session.

**Required database invariant**
1. Add exact candidate key UNIQUE (match_id, session_id) to sports_private.match_call_reservations.
2. Add child FK (match_id, session_id) → sports_private.match_call_reservations(match_id, session_id).
3. Retain both existing child FKs to MatchParticipant and SessionParticipant.
4. Keep the parent FK to Match (id, session_id, session_court_id) and parent FK to SessionCourt (id, session_id).

This makes participant Session, reservation Session and Match Session agree for each reservation participant. PM already required this correction in comment 7385471162.

### 6.3 Exact schema qualification

The proposal explicitly qualifies sports_private objects but leaves public objects unqualified in ALTER TABLE matches and REFERENCES match_participants/session_courts statements.

**Required correction:** explicitly use public.matches, public.match_participants, public.session_courts, public.session_participants and other public tables in executable DDL. Do not rely on search_path to select a public object when creating cross-schema constraints.

### 6.4 TurnCall relationship review

The proposal adds Match and TurnCall candidate keys, generation/attempt/acknowledgement tables and reservation parent/child tables. It does **not** add composite FKs from TurnCall to:
- Match's Session;
- SessionParticipant's Session;
- MatchParticipant (match_id, session_participant_id);
- Player ID belonging to that SessionParticipant;
- Court belonging to Match's SessionCourt.

The new acknowledgement FK proves only that the audit tuple equals the tuple stored in TurnCall. It does not prove that TurnCall's stored Match/Session/Participant/Player/Court tuple is itself coherent.

**Required review decision:** either add a safe composite identity design for TurnCall with exact candidate keys and any required denormalized columns, or explicitly accept application transaction logic as the only same-Match/same-Session guard and add negative integration tests. Do not assume the acknowledgement FK closes existing TurnCall integrity gaps.

Also review whether TurnCall should reference MatchParticipant directly using existing V3 candidate key (match_id, session_participant_id). This would prevent a call for a participant not assigned to that Match. It is not currently an FK.

### 6.5 Generation and acknowledgement audit review

- turn_calls.notification_generation is a mutable integer, while generation rows independently store (turn_call_id, generation). No FK or synchronization rule ties them together. PM requires removing this column unless a concrete invariant and synchronization mechanism are documented.
- Generation FK uses ON DELETE CASCADE to TurnCall; attempts cascade from generation. V10.1 TurnCall itself cascades from Match. Deleting a Match can erase generation/attempt history when no acknowledgement row blocks TurnCall deletion.
- Acknowledgement audit FK defaults to NO ACTION and can block TurnCall deletion while acknowledgement rows exist, but this is not a complete retention policy.
- The proposal calls acknowledgements append-only but has no mutation-rejection trigger, privilege boundary or separate runtime/migration role contract.
- actor_ref is VARCHAR, not an FK. The proposed CHECK does not bind PLAYER actor_ref to the TurnCall SessionParticipant or HOST actor_ref to an approved Host capability credential.

### 6.6 Notification-attempt constraints

- CHECK attempt_number BETWEEN 1 AND 3 plus the composite PK permits **at most** three distinct attempt rows per generation. It does not require all three rows to be created.
- Application transaction logic must create three scheduled rows atomically for each generation, or document another invariant.
- Define claim expiry/reclaim, failure and suppression transitions. Retry after delivery failure must remain the same scheduled attempt, not create a fourth notification.
- External Web Push send/commit crash window cannot be made exactly-once by an FK. Use stable attempt identity/tag and document idempotent retry semantics.
- Preserve the final rule: T0/T+10/T+20 only; T+30 overdue display only; no fourth automatic notification; no automatic Match start.

### 6.7 Reservation cardinality and release review

- Active Court partial unique index enforces at most one unreleased reservation per SessionCourt.
- Active Participant partial unique index enforces at most one unreleased reservation per SessionParticipant.
- Child PK (match_id, session_participant_id) prevents duplicate participant rows within one reservation.
- No DB constraint guarantees exactly four child rows or exactly four distinct Match participants; service transaction and tests must enforce the four-person invariant.
- No DB constraint ties parent released_at/release_reason to every child participant's released_at/release_reason. Service transaction and concurrency tests must prove consistent release on start, cancellation, completion and replacement.
- Parent reservation FKs to Match and SessionCourt have no ON DELETE CASCADE; default NO ACTION prevents deleting those parents while a reservation exists. Confirm this is intentional and define explicit release/cancel behavior.

### 6.8 Finance integrity must remain unchanged

No Finance FK change is included in the submitted Team C proposal. Preserve:
- session_finances(session_id) → sessions(id), V13.
- shuttle_items(session_id) → session_finances(session_id), V13.
- payment session_id → session_finances(session_id), V16.
- payment (session_id, session_participant_id) → session_participants(session_id, id), V16.
- V16 uk_session_participants_session_id_id exact order.
- V15/V16 audit triggers for Finance and participant payments.

Any reservation or notification FK must not replace SessionParticipant IDs used by Finance or mutate closed Finance history.

## 7. PM-ready Team C DDL acceptance checklist

### Candidate keys and FK tuples
- [ ] List every new FK with child tuple, referenced tuple and exact order.
- [ ] Prove every target is PK/UNIQUE/non-partial unique candidate key.
- [ ] Reuse V5 session_courts(id, session_id); do not duplicate.
- [ ] Reuse V5 session_participants(id, session_id); do not duplicate.
- [ ] Reuse V16 session_participants(session_id, id) for Finance Payment.
- [ ] Add reservation parent UNIQUE(match_id, session_id) and child FK (match_id, session_id), or equivalent DB-enforced invariant.
- [ ] Create proposed Match triple key before reservation FK.
- [ ] Create proposed TurnCall acknowledgement identity key before acknowledgement FK.
- [ ] Ensure notification attempt FK references exact generation PK order.
- [ ] Qualify all public and sports_private tables explicitly.

### Match, Session and reservation consistency
- [ ] Match reservation tuple proves Match ID, Session ID and SessionCourt ID equal values stored on Match.
- [ ] Reservation parent SessionCourt FK proves SessionCourt belongs to that Session using V5 candidate key.
- [ ] Reservation participant child Session equals reservation parent Session.
- [ ] Reservation participant is assigned to reserved Match through MatchParticipant.
- [ ] Reservation participant belongs to same Session as Match.
- [ ] TurnCall is tied to an actual MatchParticipant or equivalent exact invariant.
- [ ] TurnCall SessionParticipant and Player identity are coherent.
- [ ] TurnCall Court is the physical Court represented by Match's SessionCourt.
- [ ] Four distinct reservation participants are enforced transactionally and tested.
- [ ] Active Court and participant uniqueness races are tested at PostgreSQL level.
- [ ] Replacement releases old reservation/call and requires new participant acknowledgement.
- [ ] Parent/child release states are transactionally consistent.

### Notification and acknowledgement history
- [ ] Generation identity has one source of truth; remove redundant unsynchronized TurnCall generation column.
- [ ] Exactly three attempt rows are created per generation or a documented invariant proves it.
- [ ] Fourth attempt cannot be scheduled.
- [ ] Retry of failed/expired lease remains same attempt, not a fourth notification.
- [ ] ACK suppresses only that participant's pending attempts.
- [ ] ARRIVED implies ACKNOWLEDGED at DB and application level.
- [ ] Player actor is bound to participant capability owning the TurnCall.
- [ ] Host actor is bound to approved per-Session Host capability, not arbitrary actor_ref text.
- [ ] Acknowledgement audit is append-only by trigger/privilege design.
- [ ] Notification/acknowledgement retention survives Match deletion and TurnCall cleanup according to explicit policy.
- [ ] Match cancellation/completion releases reservation without erasing required audit evidence.
- [ ] Web Push crash-after-send behavior is idempotent and documented.

### Finance and audit regression
- [ ] Finance V13/V16 FK tuples remain unchanged and valid.
- [ ] Payment remains bound to same SessionParticipant/Session.
- [ ] Shuttle items remain children of SessionFinance and retain pricing/inventory snapshots.
- [ ] SessionAudit actor metadata remains non-secret and correctly attributed.
- [ ] New TurnCall acknowledgement audit has deliberate retention policy separate from Session cascade deletion.
- [ ] Closed Finance values and participant payment rows remain unchanged by Match/TurnCall lifecycle changes.

### Migration and validation gate
- [ ] V10.1 remains immutable.
- [ ] No executable V19 exists before written PM approval.
- [ ] Exact DDL and ordering are submitted for PM review.
- [ ] V18→candidate migration is tested on disposable PostgreSQL with a V18 fixture.
- [ ] Cross-Session negative FK tests prove composite relationships reject mismatched parents.
- [ ] Concurrency tests cover competing Court/Participant reservation, ACK, cancellation, replacement and worker claims.
- [ ] Backfill, legacy TurnCall treatment, rollback/forward recovery and DDL lock budget are documented.
- [ ] No production DB is used for this task.

## 8. Critical integrity gaps for PM decision

| ID | Severity | Gap | Current enforcement | PM decision required |
|---|---|---|---|---|
| FK-01 | P0 | SessionCourt Court must belong to Session Venue | Application check only | Future DB composite integrity or accepted app-only boundary with tests |
| FK-02 | P0 | Match Session must equal SessionCourt Session | Application check only; V5 candidate key exists but Match does not use it | Approve composite Match FK or document accepted app boundary |
| FK-03 | P0 | MatchParticipant SessionParticipant must belong to Match Session | Application check only | Composite design or explicit app-only boundary |
| FK-04 | P0 | TurnCall tuple must correspond to Match, Session, MatchParticipant, Player and Court | Independent FKs; partial insert SQL validation | Exact invariant or app-only contract with negative tests |
| FK-05 | P0 | Reservation participant Session must equal reservation parent Session | Submitted Team C DDL lacks composite parent FK | Add parent UNIQUE(match_id,session_id) and child composite FK |
| FK-06 | P1 | MatchPlan.started_match_id same Session as MatchPlan | Match ID FK only; service creates correct Match | Decide whether DB composite FK is required |
| FK-07 | P1 | TurnCall notification/ack audit retention | Proposed generation/attempt cascade; Match→TurnCall cascade | Explicit immutable retention policy |
| FK-08 | P1 | SessionAudit entity_id/actor_ref not relationally bound | Generic nullable UUID/free text | Keep generic by design or introduce typed audit references separately |
| FK-09 | P1 | Exactly four reservation participants | Unique constraints only; no four-row DB invariant | Transactional service enforcement and tests |
| FK-10 | P1 | Parent/child reservation release consistency | Independent nullable release fields | Transactional invariant and concurrency tests |

## 9. Evidence index

### Flyway
- V1: backend/src/main/resources/db/migration/V1__create_player_and_venue.sql:1-59
- V2: backend/src/main/resources/db/migration/V2__create_session_runtime.sql:1-142
- V3: backend/src/main/resources/db/migration/V3__create_match_runtime.sql:1-124
- V5: backend/src/main/resources/db/migration/V5__create_match_plan_queue.sql:1-89
- V7: backend/src/main/resources/db/migration/V7__add_session_participant_code.sql:1-24
- V8: backend/src/main/resources/db/migration/V8__add_session_participant_personal_access_token.sql:1-11
- V9: backend/src/main/resources/db/migration/V9__add_player_code.sql:1-35
- V10: backend/src/main/resources/db/migration/V10__create_player_push_subscriptions.sql:1-25
- V10.1: backend/src/main/resources/db/migration/V10.1__create_turn_call_runtime.sql:1-47
- V11: backend/src/main/resources/db/migration/V11__add_player_phone_number.sql:1-13
- V12: backend/src/main/resources/db/migration/V12__add_planned_match_plan_status.sql:1-38
- V13: backend/src/main/resources/db/migration/V13__create_session_finance.sql:1-25
- V15: backend/src/main/resources/db/migration/V15__create_session_audit_log.sql:1-258
- V16: backend/src/main/resources/db/migration/V16__add_session_finance_settlement.sql:1-73
- V17: backend/src/main/resources/db/migration/V17__create_shuttle_catalog_presets.sql:1-13
- V18: backend/src/main/resources/db/migration/V18__add_shuttle_inventory_snapshot.sql:1-20

### Application source
- Session create/list/start: backend/src/main/java/com/sportssession/platform/session/application/SessionService.java:90-140
- Session participant creation: SessionService.addParticipant, SessionService.java:194-270
- Session Court allocation: SessionService.addCourt, SessionService.java:496-590
- Manual Match validation/create: backend/src/main/java/com/sportssession/platform/match/application/MatchService.java:105-190
- Match start and participant locking: MatchService.java:230-435
- MatchPlan create/participant validation: backend/src/main/java/com/sportssession/platform/matchplan/application/MatchPlanService.java:80-180
- MatchPlan start: MatchPlanService.java:400-450
- TurnCall insert/claim/ACK/list: backend/src/main/java/com/sportssession/platform/notification/turncall/TurnCallRepository.java:30-205
- Push subscription registration: backend/src/main/java/com/sportssession/platform/session/application/PlayerPushSubscriptionService.java, register method
- TurnCall lifecycle service: backend/src/main/java/com/sportssession/platform/notification/turncall/TurnCallService.java:35-160
- Finance validation: backend/src/main/java/com/sportssession/platform/sessionfinance/application/SessionFinanceService.java:35-115
- Finance read/write: backend/src/main/java/com/sportssession/platform/sessionfinance/infrastructure/SessionFinanceRepository.java:20-215
- SessionAudit read: backend/src/main/java/com/sportssession/platform/sessionaudit/application/SessionAuditService.java:25-50
- SessionAudit repository: backend/src/main/java/com/sportssession/platform/sessionaudit/infrastructure/SessionAuditRepository.java:20-50
- Flyway schema configuration: backend/src/main/resources/application.yml:1-18

## 10. Restrictions and validation status

- Source code unchanged.
- Flyway V1–V18 unchanged.
- No V19 created.
- No production DB accessed.
- No Team C branch/source modified.
- No EOP/IAM or Workspace schema.
- No PR merge or deployment.
- Static matrix review only; no PostgreSQL migration test was run because this task is READ-ONLY and no executable DDL is authorized.
- Actual production data anomalies and FK violation counts remain UNKNOWN.
