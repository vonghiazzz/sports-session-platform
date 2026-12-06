# SPORTS-NOTIFY04 — Independent DDL Review

**Task:** SPORTS-NOTIFY04-INDEPENDENT-DDL-REVIEW

**Team:** TEAM B — Sports Data Architecture & Ownership Audit

**PM Round:** Round 3

**Reviewed Team C commit:** d731f3cac9975743d67a0528dfee3b1cb760dc06

**Reviewed DDL:** backend/src/test/resources/db/notify04/proposed-v19.sql

**Team C PR:** #107

**Team B PR:** #106

**Mode:** READ ONLY. No Team C branch edits, no executable migration, no production DB, no EOP/IAM, no merge/deploy.

## 1. Recommendation

**CHANGES REQUIRED**

The revised Team C fixture fixes several issues from the earlier issue-only proposal: public schema qualification is explicit; reservation parent/child Session identity is now composite; acknowledgement actor binding is narrowed to PLAYER; append-only acknowledgement mutation rejection exists; and new notification/audit relationships use ON DELETE RESTRICT.

However, the exact DDL at commit d731f3c is not ready for PM migration approval because material integrity gaps remain:

1. PostgreSQL CHECK three-valued logic allows CLAIMED attempts with NULL claim_expires_at.
2. Reservation release CHECKs allow half-populated release state when release_reason or released_at is NULL.
3. Active Court uniqueness is only by session_court_id, so two Sessions can reserve the same physical Court simultaneously at database level.
4. Active Participant uniqueness is only by session_participant_id, so the same Player represented by two SessionParticipant rows can be reserved simultaneously across Sessions at database level.
5. ON DELETE RESTRICT from reservation participant to MatchParticipant conflicts with the current replacement implementation, which mutates match_participants.session_participant_id in place.
6. Legacy TurnCall backfill labels three rows LEGACY but does not itself neutralize existing next_reminder_at/reminder_count scheduling state. The exact Team C runtime at this commit still claims notifications from sports_private.turn_calls, so replay prevention is not proven by the DDL.
7. Exactly four current reservation participants is enforced in current application logic, not by the DDL. That can be acceptable only if PM explicitly accepts it as a transactional invariant and negative/concurrency tests cover it.
8. Parent/child release consistency is not database-enforced.
9. The disposable PostgreSQL test at this exact commit does not exercise negative constraints and contains an incorrect final Flyway assertion: it expects version 5 after first asserting version 18.
10. CI for the exact commit is failing before PostgreSQL DDL validation can be considered complete.

## 2. Verified source snapshot

### 2.1 DDL identity

The reviewed fixture explicitly states it is TEST-ONLY and outside Flyway locations. No executable V19 is created.

Source:
- proposed-v19.sql:1-2.

### 2.2 Team C runtime and test wiring

In PR #107, the new reservation, generation, attempt and acknowledgement table names appear only in:
- Notify04ProposedV19DdlPostgresTest.java
- proposed-v19.sql

They are not yet runtime persistence tables in the Team C Java code at the reviewed commit. Current runtime scheduling and reservation checks still use sports_private.turn_calls:
- TurnCallRepository.java:65-96 — due reminder claim state.
- TurnCallRepository.java:221-248 — active Court and SessionParticipant checks.
- TurnCallService.java:40-63 — creates TurnCalls for CALLING.
- TurnCallService.java:81-100 — Court and SessionParticipant reservation queries.
- TurnCallService.java:103-124 — replacement cancels old TurnCall and inserts a new one.

This is not itself a defect because the SQL is a review fixture, but PM must not treat the new tables as already integrated runtime behavior.

## 3. Candidate keys and composite FK review

### 3.1 Accepted candidate-key relationships in the fixture

| Child relationship | Referenced key | Result |
|---|---|---|
| generation.turn_call_id → turn_calls.id | Existing V10.1 PK | ACCEPTABLE |
| attempts(turn_call_id, generation) → generations(turn_call_id, generation) | Proposed generation PK | ACCEPTABLE |
| acknowledgement(turn_call_id, match_id, session_id, session_participant_id) → TurnCall four-column UNIQUE | Proposed lines 8-10 | ACCEPTABLE |
| acknowledgement(actor_ref, session_id) → session_participants(id, session_id) | Existing V5 candidate key | ACCEPTABLE |
| reservation(match_id, session_id, session_court_id) → matches(id, session_id, session_court_id) | Proposed lines 4-6 | ACCEPTABLE |
| reservation(session_court_id, session_id) → session_courts(id, session_id) | Existing V5 candidate key | ACCEPTABLE |
| reservation participant(match_id, session_id) → reservation(match_id, session_id) | Proposed parent UNIQUE lines 156-157 | ACCEPTABLE |
| reservation participant(match_id, session_participant_id) → match_participants(match_id, session_participant_id) | Existing V3 candidate key | ACCEPTABLE |
| reservation participant(session_participant_id, session_id) → session_participants(id, session_id) | Existing V5 candidate key | ACCEPTABLE |

The earlier missing reservation parent/child Session FK is fixed at proposed-v19.sql:156-165 and 188-199.

### 3.2 PostgreSQL column-order nuance

For documentation, this review records child and referenced tuples in declared order. That should not be confused with a claim that PostgreSQL requires a UNIQUE index to have the same physical index column order in every case. PostgreSQL can use an eligible unique key covering the referenced column set even when index ordering differs. If a future design intentionally relies on reordered unique columns, Codex should prove that behavior explicitly on the disposable PostgreSQL 18 fixture rather than relying on documentation wording.

No current Round 3 finding depends on reordered-key acceptance because the reviewed FK targets are already directly supported by declared PK/UNIQUE keys.

## 4. PostgreSQL CHECK three-valued logic

PostgreSQL CHECK accepts a row when the CHECK result is TRUE or UNKNOWN; it rejects only FALSE. Therefore nullable operands must be handled explicitly when NULL is invalid.

### 4.1 CLAIMED attempt with NULL claim_expires_at — defect

Source: proposed-v19.sql:68-88.

The CLAIMED branch requires:
- status = CLAIMED
- claim_token IS NOT NULL
- claimed_at IS NOT NULL
- claim_expires_at > claimed_at
- delivered_at IS NULL
- failed_at IS NULL

If claim_expires_at is NULL while the other CLAIMED fields are valid, the comparison claim_expires_at > claimed_at evaluates UNKNOWN. The branch can evaluate UNKNOWN rather than FALSE; the whole CHECK can therefore pass.

**Required outcome:** CLAIMED must explicitly require claim_expires_at IS NOT NULL in addition to the ordering comparison.

Negative test PG-CHECK-01 below must prove the current fixture accepts the invalid row and the corrected fixture rejects it.

### 4.2 Parent reservation release state — defect

Source: proposed-v19.sql:166-172.

Current rule:
- unreleased: released_at IS NULL AND release_reason IS NULL
- released: released_at >= reserved_at AND release_reason IN allowed values

Invalid half-states can evaluate UNKNOWN and pass:
- released_at non-NULL + release_reason NULL.
- released_at NULL + allowed release_reason non-NULL.

**Required outcome:** the released branch must explicitly require both released_at IS NOT NULL and release_reason IS NOT NULL before comparisons.

### 4.3 Reservation participant release state — defect

Source: proposed-v19.sql:200-206.

The child release CHECK has the same UNKNOWN problem as the parent table and requires the same explicit non-NULL treatment.

### 4.4 ARRIVED implies ACKNOWLEDGED — acceptable

Source: proposed-v19.sql:12-19.

The DDL first backfills existing ARRIVED rows with acknowledged_at = arrived_at, then applies:
arrived_at IS NULL OR acknowledged_at IS NOT NULL.

This correctly rejects a new row/state with arrived_at non-NULL and acknowledged_at NULL.

## 5. ON DELETE RESTRICT and retention review

### 5.1 Notification and acknowledgement retention

The fixture uses RESTRICT:
- generation → TurnCall: lines 31-34.
- attempt → generation: lines 59-63.
- acknowledgement → TurnCall: lines 112-120.
- reservation → Match/SessionCourt: lines 158-165.
- reservation participant → reservation/MatchParticipant/SessionParticipant: lines 188-199.

Acknowledgements also reject UPDATE or DELETE through an append-only trigger at lines 135-147.

**Benefit:** notification and acknowledgement history cannot be silently erased through ordinary parent deletion.

**Consequence:** retention becomes hard referential retention. Match/TurnCall/Participant cleanup can be permanently blocked unless the application has a deliberate archival or immutable-parent policy.

### 5.2 Participant replacement — P0 incompatibility

Current Team C replacement mutates the same MatchParticipant row in place:
- MatchParticipantEntity.replaceSessionParticipant changes sessionParticipantId.
- MatchService.java:613-626 mutates the assignment, then calls TurnCall replacement, then flushes MatchParticipant.

The new FK at proposed-v19.sql:192-195 references match_participants(match_id, session_participant_id) ON DELETE RESTRICT.

If an active or released reservation participant row still references the old pair, updating the parent MatchParticipant pair is a referenced-key update and is blocked. Merely setting the child reservation row to released does not remove the FK reference, so RESTRICT still blocks the parent mutation.

**Required PM decision before migration approval:**
- either MatchParticipant history becomes immutable and replacement creates a new assignment identity;
- or reservation history is split from the mutable current-assignment FK;
- or another retention-safe model is approved.

Deleting the reservation child to permit replacement would discard the very history the new design is trying to retain and is not acceptable as an implicit workaround.

### 5.3 Match deletion

Two independent paths can block Match deletion:
1. match_call_reservations → matches uses RESTRICT.
2. matches → turn_calls is currently ON DELETE CASCADE in V10.1, but the cascaded TurnCall delete can be blocked by RESTRICT from generations or acknowledgements.

Therefore a Match with notification/audit/reservation history can become intentionally non-deletable.

This may be a valid retention policy, but it must be explicitly accepted and tested. Cancellation/completion should normally mutate state, not delete the Match.

### 5.4 Session deletion

The base V1–V18 graph already has non-cascading Session children such as Match, SessionParticipant and SessionCourt, while Finance and SessionAudit contain cascades. Notify04 RESTRICT adds more hard blockers indirectly through Match/Participant/Court references.

No normal domain flow reviewed here deletes a Session. If deletion is ever introduced, PM must define whether it is prohibited for historical Sessions or requires archival. Do not design a destructive cascade merely to make deletion convenient.

## 6. Reservation integrity

### 6.1 Exactly four current participants

The DDL does not enforce exactly four reservation participant rows for one Match. It enforces:
- unique pair (match_id, session_participant_id);
- membership in MatchParticipant;
- same Session;
- active uniqueness per SessionParticipant.

Current application logic does enforce four at CALLING/start boundaries:
- MatchService validates four assignments and unique team slots.
- MatchService.java:449-462 checks four participants before transition to PLAYING.
- TurnCallService.java:71-79 requires four distinct active TurnCalls for full acknowledgement.

**Recommendation:** Treat exactly-four as a transactional application invariant only if Codex negative tests prove that:
1. a Match with only three reservation children cannot reach the application transition to PLAYING;
2. replacement returns to four current reservation children atomically;
3. duplicate/concurrent writers cannot expose a committed 3/5-current-child state through the supported application path.

The DDL by itself permits a parent reservation with zero to four child rows, and permits a committed subset if direct SQL is used.

### 6.2 Parent/child release consistency

The parent reservation and each participant reservation have independent released_at/release_reason columns. No FK, CHECK or trigger requires:
- parent STARTED ⇒ all current children STARTED;
- parent CANCELLED/COMPLETED ⇒ every unreleased child released;
- child REPLACED ⇒ parent remains active;
- no active child after parent release.

This must be a transaction-level invariant or must receive database support. Negative concurrency tests are required.

### 6.3 Same-Session integrity — improved

The Round 3 fixture fixes the earlier parent/child Session gap:
- parent has UNIQUE(match_id, session_id);
- child has FK(match_id, session_id) to parent;
- child has FK(session_participant_id, session_id) to SessionParticipant;
- parent has FK(session_court_id, session_id) to SessionCourt.

For reservation rows that exist, these relationships enforce the stored reservation Session consistently.

### 6.4 Physical Court conflict across Sessions — P0 gap

Source: proposed-v19.sql:175-177.

Active reservation uniqueness is on session_court_id. session_court_id is Session-specific. The same physical Court can be represented by different SessionCourt rows in different Sessions.

Therefore:
- Session A / SessionCourt A1 / physical Court C
- Session B / SessionCourt B1 / physical Court C

can both satisfy UNIQUE(session_court_id) because A1 ≠ B1.

Current Java reduces this race by locking the physical Court row and querying active TurnCalls by court_id before CALLING, but the proposed reservation table itself does not protect the physical Court invariant.

**Required for new-write database protection:** the reservation model needs a stable physical Court identity participating in the active uniqueness invariant, or another DB-enforced mechanism. Do not rely on session_court_id for cross-Session physical Court exclusion.

### 6.5 Player conflict across Sessions — P0 gap

Source: proposed-v19.sql:209-211.

Active reservation uniqueness is on session_participant_id. The same Player can have different SessionParticipant rows in different Sessions.

Therefore one Player can be actively reserved in two Sessions at DB level.

Current Java check also queries by session_participant_id, not player_id:
- TurnCallRepository.java:236-248.
- TurnCallService.java:98-101.

**Required for new-write database protection:** the active reservation model needs a stable Player identity for cross-Session conflict, or another explicit DB-enforced invariant. This is not a phone-based identity merge; it uses the persisted Player FK already present on SessionParticipant.

No Workspace ownership inference is authorized by this finding.

## 7. Legacy V18 migration review

### 7.1 ARRIVED without ACK — acceptable direction

Source: proposed-v19.sql:12-19.

Existing TurnCalls with arrived_at set and acknowledged_at NULL are normalized before the new CHECK. This is a deterministic repair derived from the same row and does not fabricate skill/ownership data.

Negative fixture must include at least:
- ACK-only TurnCall;
- ARRIVED-only TurnCall;
- unacknowledged TurnCall;
- cancelled TurnCall.

### 7.2 Existing TurnCall history backfill

Source: proposed-v19.sql:213-228.

Every existing TurnCall receives:
- generation 1 with reason LEGACY_CUTOVER;
- three attempt rows with status LEGACY at T0/T+10/T+20.

This prevents the new attempt table itself from exposing PENDING rows, but those three rows are synthetic migration markers, not proof that three historical deliveries actually occurred. Reporting must not interpret them as observed push deliveries.

### 7.3 Notification replay prevention — not proven

The DDL does not clear or transform current TurnCall scheduling columns:
- next_reminder_at;
- reminder_count;
- expires_at.

At the exact reviewed commit, current runtime still claims due notifications from sports_private.turn_calls:
- TurnCallRepository.java:65-96.
- TurnCallService.java:171-176.

The generation/attempt tables are not used by runtime Java at this commit.

Therefore the comment “never replay them as new notifications” at proposed-v19.sql:213-214 is not guaranteed by this DDL alone.

**Required before executable migration approval:**
- define the cutover point between old TurnCall scheduler state and new attempt state;
- prove legacy rows cannot be claimed by either old or new scheduler after cutover;
- prove mixed-version deployment cannot double-send;
- preserve history without manufacturing delivery claims.

Do not blindly clear production scheduler state until PM reviews exact compatibility/backfill semantics.

## 8. FK-01 through FK-04 — new writes vs legacy validation

Round 3 requires protection for new writes while separating legacy cleanup from future full validation.

### FK-01 — SessionCourt Court must belong to Session Venue

**Current:** application validation only.

**Round 3 requirement:** new supported application writes must retain this check. A simple existing composite FK cannot express it because session_courts does not persist venue_id.

**Recommendation:** broader DB enforcement requires a separate reviewed design, such as explicit denormalized venue identity with candidate keys or a constraint trigger. Do not add blind backfill. Legacy validation is separate.

**Status:** BLOCKED for exact database constraint design; application guard remains required.

### FK-02 — Match Session must equal SessionCourt Session

**Current:** application validation; V5 already provides session_courts(id, session_id).

**Recommendation for new writes:** a direct composite Match FK using existing Match columns can protect this relationship. A future constraint can be introduced in a new-write-enforcing / legacy-not-yet-validated mode and validated only after legacy audit/cleanup.

**Status:** CHANGES REQUIRED in the future constraint plan; no blind legacy repair.

### FK-03 — MatchParticipant SessionParticipant must belong to Match Session

**Current:** application validation. MatchParticipant does not store session_id.

**Notify04 reservation rows partly close the path for reserved participants by joining Match, reservation Session and SessionParticipant Session. They do not make all MatchParticipant rows globally same-Session.

**Recommendation:** broader database protection needs denormalized session_id or an approved constraint trigger/immutable composition model. Keep current application validation for new writes and design legacy validation separately.

**Status:** BLOCKED for exact database constraint design outside this DDL fixture.

### FK-04 — TurnCall must correspond to Match, Session, MatchParticipant, Player and Court

**Current:** independent FKs plus application orchestration.

**Minimum new-write hardening candidates:**
- TurnCall(match_id, session_participant_id) → MatchParticipant existing candidate key.
- TurnCall(session_participant_id, session_id) → SessionParticipant existing V5 candidate key.
- Additional approved invariant tying Match Session to TurnCall Session.
- Additional approved invariant tying TurnCall Court to the Match SessionCourt physical Court.
- Preserve Player identity coherence with SessionParticipant; do not infer from phone.

The Round 3 acknowledgement FK only proves acknowledgement values equal the stored TurnCall tuple; it does not validate the underlying TurnCall tuple.

**Status:** CHANGES REQUIRED before claiming database-complete same-scope Notify04 integrity.

### Legacy strategy for FK-01..04

Do not rewrite existing rows to guessed values.

For constraints that PostgreSQL supports as NOT VALID:
1. add only after PM approves exact DDL;
2. enforce new/updated rows immediately;
3. separately inspect legacy violations;
4. quarantine or repair only from persisted authoritative relationships;
5. validate the constraint in a later reviewed phase.

For relationships that require new columns/triggers, produce a separate migration/backfill proposal first. No production cleanup is authorized by this review.

## 9. Constraint risk matrix

| ID | Severity | Constraint / area | Finding | Recommendation |
|---|---|---|---|---|
| R3-01 | P0 | chk_turn_call_notification_attempt_claim | CLAIMED + NULL claim_expires_at can pass UNKNOWN | Add explicit claim_expires_at IS NOT NULL and negative test |
| R3-02 | P0 | parent reservation release CHECK | Half-null release state can pass UNKNOWN | Require both release fields NULL or both non-NULL with valid ordering/reason |
| R3-03 | P0 | participant reservation release CHECK | Same half-null defect | Same correction and negative test |
| R3-04 | P0 | active Court uniqueness | session_court_id does not protect physical Court across Sessions | Add physical Court DB invariant |
| R3-05 | P0 | active Participant uniqueness | session_participant_id does not protect same Player across Sessions | Add Player-level DB invariant |
| R3-06 | P0 | replacement + RESTRICT | Mutable MatchParticipant key update is blocked by retained reservation child | Redesign mutable-current vs immutable-history relationship |
| R3-07 | P0 | legacy notification cutover | LEGACY attempt rows do not stop existing TurnCall scheduler state | Define mixed-version safe cutover and replay prevention |
| R3-08 | P1 | exactly four reservations | Not DB-enforced | Explicitly accept transactional invariant + concurrency/negative tests |
| R3-09 | P1 | parent/child release state | Parent and children can diverge | Enforce transactionally or via DB mechanism |
| R3-10 | P1 | Match deletion | RESTRICT and TurnCall retention can make Match undeletable | Explicit retention policy; test expected rejection |
| R3-11 | P1 | Session deletion | Existing + new references block destructive delete | Treat history as retained; define archival policy if needed |
| R3-12 | P1 | legacy attempt meaning | Three LEGACY rows are synthetic, not observed deliveries | Keep semantics explicit in reporting |
| R3-13 | P1 | Notify04 PostgreSQL harness | Final assertion expects Flyway version 5 instead of 18 | Fix test before using it as evidence |
| R3-14 | P1 | CI exact head | Backend and frontend jobs failed at reviewed commit | DDL approval evidence remains incomplete |

## 10. Negative PostgreSQL test matrix for Codex

All cases must run on disposable PostgreSQL 18 starting from Flyway V18. Do not use production data.

### A. Harness and candidate keys

| Test ID | Setup/action | Expected result |
|---|---|---|
| PG-BASE-01 | Run Flyway V1→V18 | Flyway head = 18 |
| PG-BASE-02 | Apply proposed fixture | Applies without creating Flyway V19 |
| PG-BASE-03 | Re-read Flyway head after fixture | Still 18; fixes current erroneous expected value 5 |
| PG-CK-01 | Inspect all proposed FK conindid/target constraints | Every FK has eligible PK/UNIQUE target |
| PG-CK-ORDER-01 | Disposable temp table: UNIQUE(a,b), FK references same unique column set in reversed order | Record actual PostgreSQL 18 acceptance behavior; use as engine proof only |

### B. Three-valued CHECK logic

| Test ID | Setup/action | Expected corrected behavior |
|---|---|---|
| PG-CHECK-01 | Insert CLAIMED attempt with token + claimed_at but claim_expires_at NULL | REJECT |
| PG-CHECK-02 | CLAIMED with claim_expires_at = claimed_at | REJECT |
| PG-CHECK-03 | CLAIMED with claim_expires_at < claimed_at | REJECT |
| PG-CHECK-04 | CLAIMED with valid future claim_expires_at | ACCEPT |
| PG-CHECK-05 | Parent reservation: released_at non-NULL, release_reason NULL | REJECT |
| PG-CHECK-06 | Parent reservation: released_at NULL, valid release_reason | REJECT |
| PG-CHECK-07 | Child reservation: released_at non-NULL, release_reason NULL | REJECT |
| PG-CHECK-08 | Child reservation: released_at NULL, valid release_reason | REJECT |
| PG-CHECK-09 | Released timestamp before reserved_at | REJECT |
| PG-CHECK-10 | ARRIVED TurnCall with acknowledged_at NULL after constraint | REJECT |

### C. Same-Scope and candidate-key negatives

| Test ID | Setup/action | Expected result |
|---|---|---|
| PG-FK-01 | Reservation Match tuple uses wrong Session | REJECT |
| PG-FK-02 | Reservation Match tuple uses wrong SessionCourt | REJECT |
| PG-FK-03 | Reservation SessionCourt belongs to another Session | REJECT |
| PG-FK-04 | Reservation participant child Session differs from parent Session | REJECT |
| PG-FK-05 | Reservation participant is not a MatchParticipant | REJECT |
| PG-FK-06 | Reservation participant belongs to another Session | REJECT |
| PG-FK-07 | Acknowledgement tuple mismatches TurnCall Match/Session/Participant | REJECT |
| PG-FK-08 | PLAYER actor_ref differs from TurnCall participant | REJECT |
| PG-FK-09 | TurnCall references SessionParticipant not in MatchParticipant | CURRENTLY ACCEPTS at DB level; demonstrates FK-04 gap |
| PG-FK-10 | Match session_id and session_court_id point to different Sessions | CURRENTLY ACCEPTS at base DB level; demonstrates FK-02 gap |

### D. RESTRICT and retention

| Test ID | Setup/action | Expected result / purpose |
|---|---|---|
| PG-DEL-01 | Delete TurnCall with generation | REJECT |
| PG-DEL-02 | Delete generation with attempt rows | REJECT |
| PG-DEL-03 | Delete TurnCall with acknowledgement | REJECT |
| PG-DEL-04 | UPDATE or DELETE acknowledgement row | REJECT by append-only trigger |
| PG-DEL-05 | Delete Match with reservation | REJECT |
| PG-DEL-06 | Delete Match whose TurnCall has retained generation/ack | REJECT through retention chain |
| PG-DEL-07 | Delete Session with historical Match/Participant/Court/Notify data | REJECT according to retained parent graph; document first blocking constraint |
| PG-REPLACE-01 | Active reservation child exists, update MatchParticipant from old SessionParticipant to replacement | REJECT; proves current replacement incompatibility |
| PG-REPLACE-02 | Mark reservation child RELEASED, then update same MatchParticipant key | Still REJECT; release status does not remove FK reference |

### E. Reservation cardinality and cross-Session conflict

| Test ID | Setup/action | Expected result / purpose |
|---|---|---|
| PG-RES-01 | Create reservation parent with zero children | CURRENTLY ACCEPTS; documents DB cardinality gap |
| PG-RES-02 | Insert only 3 of 4 MatchParticipants as reservation children | CURRENTLY ACCEPTS; application must prevent progression |
| PG-RES-03 | Concurrent transactions reserve same session_court_id | Exactly one active reservation succeeds |
| PG-RES-04 | Two Sessions allocate the same physical Court into different SessionCourt rows, then reserve both | CURRENTLY BOTH CAN SUCCEED at DDL level; P0 physical Court gap |
| PG-RES-05 | Same Player joins two Sessions as different SessionParticipant IDs; reserve both | CURRENTLY BOTH CAN SUCCEED at DDL level; P0 Player gap |
| PG-RES-06 | Parent released but one child remains active | CURRENTLY CAN COMMIT; demonstrates release-consistency gap |
| PG-RES-07 | Child REPLACED while parent active and other current children remain | ACCEPT only if lifecycle contract explicitly allows it |
| PG-RES-08 | Two concurrent replacements target the same replacement Player | Exactly one business operation should win after Player-level invariant exists |

### F. Legacy V18 fixtures and replay safety

| Test ID | V18 fixture | Expected after proposed/corrected cutover |
|---|---|---|
| PG-LEGACY-01 | arrived_at set, acknowledged_at NULL | acknowledged_at becomes arrived_at |
| PG-LEGACY-02 | acknowledged legacy TurnCall | Generation=1 + LEGACY attempt rows; no new PENDING attempt |
| PG-LEGACY-03 | cancelled legacy TurnCall | LEGACY rows retained; no replay |
| PG-LEGACY-04 | pending legacy TurnCall with reminder_count 0 and next_reminder_at non-NULL | Must not be claimed after cutover |
| PG-LEGACY-05 | pending legacy TurnCall with reminder_count 1 or 2 | Must not receive duplicate post-cutover automatic sends |
| PG-LEGACY-06 | legacy TurnCall with reminder_count 3 | Must remain terminal for automatic attempts |
| PG-LEGACY-07 | run old scheduler and new scheduler against cutover fixture in controlled compatibility test | No duplicate notification |
| PG-LEGACY-08 | inspect LEGACY attempt records | Must be documented as migration markers, not observed delivery proof |

### G. Parent/child release concurrency

| Test ID | Race | Expected result |
|---|---|---|
| PG-RACE-01 | ACK vs Match cancellation | No PLAYING transition after cancellation; audit retained |
| PG-RACE-02 | fourth ACK vs Participant replacement | Exactly one coherent four-person composition reaches PLAYING |
| PG-RACE-03 | parent release vs child replacement | No committed parent-released / child-active invalid state |
| PG-RACE-04 | Court reservation in Session A vs Session B for same physical Court | Exactly one wins after physical-Court invariant is added |
| PG-RACE-05 | Player reservation in Session A vs Session B for same Player | Exactly one wins after Player-level invariant is added |

## 11. Exact validation evidence at reviewed commit

### 11.1 Proposed PostgreSQL test is incomplete

Notify04ProposedV19DdlPostgresTest.java only checks:
- V18 Flyway head before fixture;
- five tables exist;
- selected constraints exist;
- append-only trigger exists.

It does not test:
- CHECK NULL/UNKNOWN cases;
- RESTRICT behavior;
- replacement;
- exactly four;
- cross-Session physical Court/Player conflicts;
- legacy populated TurnCalls;
- replay prevention;
- concurrency.

### 11.2 Test harness defect

Notify04ProposedV19DdlPostgresTest.java:38-45 correctly asserts Flyway head = "18" before applying fixture.

Lines 80-86 re-read the same Flyway head but request Integer and assert it equals 5. That is inconsistent with the test's own purpose and with the earlier V18 assertion.

The expected post-fixture Flyway head must remain 18 because proposed-v19.sql is outside Flyway locations.

### 11.3 CI exact commit

For d731f3cac9975743d67a0528dfee3b1cb760dc06:
- Player PWA Compatibility workflow run 47170082025: FAILURE.
- backend-push job failed during test compilation before DDL validation.
- reported compilation errors include stale MatchService constructors in two tests and a missing PlayerTurnMessage.forMatch method.
- frontend-unit also failed; browser-simulation was cancelled.

Therefore no exact-head CI PASS is claimed.

## 12. PM decision package

### ACCEPTED AS IMPROVEMENTS

- Exact public/sports_private schema qualification.
- New Match triple candidate key for reservation identity.
- New TurnCall acknowledgement identity candidate key.
- Reservation parent UNIQUE(match_id, session_id).
- Reservation child composite parent FK.
- SessionParticipant same-Session FKs.
- Player acknowledgement actor_ref bound to SessionParticipant and actor_type=PLAYER.
- ARRIVED→ACK deterministic legacy backfill.
- Append-only acknowledgement mutation trigger.
- RESTRICT as an explicit retention choice, subject to lifecycle redesign described above.

### CHANGES REQUIRED

1. Fix CHECK three-valued logic for claim_expires_at and both release CHECKs.
2. Protect physical Court conflicts across Sessions at database level for new writes.
3. Protect same Player conflicts across Sessions at database level for new writes.
4. Reconcile reservation history RESTRICT with mutable MatchParticipant replacement.
5. Define and test parent/child release consistency.
6. Define exactly-four current reservation participant invariant and concurrency behavior.
7. Define legacy scheduler cutover so existing V18 TurnCalls cannot replay.
8. Harden FK-04 TurnCall new-write integrity.
9. Produce separate new-write protection / legacy validation plan for FK-01..04 without blind repair.
10. Fix disposable PostgreSQL test and run the negative matrix.
11. Obtain exact-head green regression evidence before requesting final DDL approval.

### BLOCKED

- Production legacy violation counts and cleanup plan remain BLOCKED because production DB access is prohibited.
- Exact DB constraint design for FK-01 and global FK-03 remains BLOCKED pending a separately reviewed schema/trigger design; do not guess or denormalize ownership.
- No executable V19 or production migration is authorized by this review.

## 13. Final Team B recommendation

**CHANGES REQUIRED — DO NOT APPROVE EXECUTABLE V19 YET.**

The DDL is materially improved and the earlier reservation parent/child Session defect is fixed, but the remaining P0 findings affect correctness under NULL semantics, replacement, cross-Session resource conflicts and legacy notification cutover.

PM remains the final approver. Team B made no changes to Team C branch, source or migration files.
---

## 14. PM Checkpoint — bounded delta review at e624d746

**Scope:** only the delta from Team C d731f3cac9975743d67a0528dfee3b1cb760dc06 to e624d7463d31d39b03b9f0eeb7fda4f000b192f8.

**PM checkpoint:** Issue #104 comment 7397863733.

**Recommendation:** **CHANGES REQUIRED**. Several earlier P0 findings are fixed in the fixture, but two hard execution blockers and incomplete runtime integration remain.

### 14.1 Prior P0 status

| Previous P0 | Delta status | Finding |
|---|---|---|
| NULL claim_expires_at accepted through CHECK UNKNOWN | FIXED IN FIXTURE | CLAIMED, DELIVERED and FAILED now require claim_expires_at IS NOT NULL before ordering checks. |
| Half-null parent release state | FIXED IN FIXTURE | Released branch now requires released_at and release_reason both non-NULL. |
| Half-null child release state | FIXED IN FIXTURE | Same explicit non-NULL guards added. |
| Physical Court conflict across Sessions | FIXED IN FIXTURE | Reservation stores court_id and active unique index is now on court_id. |
| Same Player conflict across Sessions | FIXED IN FIXTURE | Reservation child stores player_id and active unique index is now on player_id. |
| Reservation history blocked by mutable MatchParticipant FK | FIXED IN FIXTURE MODEL | Reservation child no longer references mutable MatchParticipant; it uses reservation_id PK and SessionParticipant/Player scope. |
| Existing legacy reminder replay | FIXED FOR EXISTING V18 FIXTURE ROWS | DDL now clears non-NULL turn_calls.next_reminder_at after LEGACY backfill. |
| Exactly four active reservation children | INTENDED FIX, NOT YET VALID | Deferred triggers added, but current function syntax is invalid and concurrency behavior remains unproven. |
| Parent/child release consistency | INTENDED FIX, NOT YET VALID | Deferred trigger attempts to enforce zero active children after parent release, but syntax/concurrency issues remain. |

### 14.2 P0 — invalid PL/pgSQL delimiters

proposed-v19.sql defines both sports_private.check_call_reservation_membership() and sports_private.check_call_attempt_slots() with a single-dollar delimiter:

    RETURNS TRIGGER LANGUAGE plpgsql AS $
    ...
    $;

A PostgreSQL dollar-quoted function body requires a matching delimiter such as $$...$$ or $tag$...$tag$. A single $ is not a valid delimiter.

**Impact:** the current proposed-v19.sql is not executable as written. Exact-head CI does not disprove this because backend compilation fails before the PostgreSQL fixture test runs.

### 14.3 P0 — partial unique index vs runtime ON CONFLICT

The fixture now drops V10.1 uk_turn_calls_match_participant and creates a partial unique index on (match_id, session_participant_id) WHERE cancelled_at IS NULL.

Runtime TurnCallRepository.insertForParticipant still uses:

    ON CONFLICT (match_id, session_participant_id) DO NOTHING

with no matching predicate. After the full unique constraint is dropped, the runtime conflict target is not compatible/proven against the partial index and is expected to fail unique-index inference.

**Impact:** new TurnCall creation and replacement are not safe after the proposed DDL until the exact runtime INSERT is proven/fixed for the partial index.

### 14.4 Replacement A → B → A

The new partial-active model is structurally capable of retaining cancelled historical calls while allowing re-entry: old A cancelled, B active, B cancelled, new A active with a new call ID.

However the current runtime is blocked by the ON CONFLICT issue above. TurnCallService.replaceParticipant cancels the old call, inserts the replacement and now requires created == 1.

Required Codex test: A→B→A must preserve cancelled A and B history, create a distinct second A call, and leave exactly one active call for A.

### 14.5 Deferred triggers — OLD/NEW key handling

check_call_reservation_membership validates OLD.match_id only for DELETE and NEW.match_id for INSERT/UPDATE. A key-changing UPDATE validates only the new parent and can leave the old parent invalid.

check_call_attempt_slots has the same issue: DELETE validates OLD generation; UPDATE validates only NEW turn_call_id/generation, so moving an attempt can leave the old generation missing a slot.

**Required:** on key-changing UPDATE, validate both OLD and NEW identities when distinct.

### 14.6 Deferred-trigger concurrency

The DDL comment requires future runtime writers to lock the reservation parent, but the trigger itself does not lock it.

A deferred count-based trigger is not sufficient proof of serialization under concurrent writes. Codex must run the race: start with three active children; Tx A and Tx B each insert a different fourth child and commit concurrently. At most one transaction may commit and final active count must be four.

Current Java does not write reservation tables, so there is no runtime parent-lock implementation for these tables to review yet.

### 14.7 Runtime integration of proposed tables

At e624d746, these table names appear only in proposed-v19.sql and Notify04ProposedV19DdlPostgresTest.java:

- match_call_reservations
- match_call_reservation_participants
- turn_call_notification_generations
- turn_call_notification_attempts
- turn_call_acknowledgements

No Java runtime persistence path currently uses them.

Runtime still:
- uses turn_calls.next_reminder_at/reminder_count for notification claiming;
- updates turn_calls directly for ACK/ARRIVED;
- uses Match/SessionParticipant/TurnCall joins for reservation/conflict checks;
- does not append acknowledgement audit rows;
- does not create reservation rows;
- does not create generation/attempt rows for new calls.

Therefore the new tables remain DDL/test-fixture design, not authoritative runtime state.

### 14.8 Legacy cutover delta

Improved and statically verified:
- populated V18 fixture includes four existing TurnCalls and ARRIVED-without-ACK;
- ARRIVED is normalized to ACK;
- four LEGACY generations and twelve LEGACY attempt markers are inserted;
- existing next_reminder_at values are cleared;
- Flyway head assertion is corrected to remain 18.

Boundary: new calls still use the legacy turn_calls scheduler at this head. LEGACY attempt rows are migration markers, not evidence of historic delivery.

### 14.9 Exact-head CI

For e624d7463d31d39b03b9f0eeb7fda4f000b192f8:
- frontend-unit: PASS;
- player-pwa-browser-simulation: PASS;
- backend-push: FAIL during main-source compilation;
- failure: TurnCallService imports MatchResourceConflictException from com.sportssession.platform.match.application, where the class is not found.

No exact-head PostgreSQL DDL PASS can be claimed.

### 14.10 Additional negative tests for Codex

| Test ID | Test | Expected |
|---|---|---|
| PG-D4-SYNTAX-01 | Execute current e624d746 proposed-v19.sql verbatim | FAIL at invalid AS $ delimiter; corrected fixture must then apply. |
| PG-D4-ONCONFLICT-01 | Apply corrected DDL then execute exact current TurnCallRepository INSERT | Prove current conflict target fails if only partial unique index remains. |
| PG-D4-ONCONFLICT-02 | Execute corrected partial-index-compatible INSERT twice for one active pair | Exactly one active row. |
| PG-D4-REENTRY-01 | A→B→A replacement | Cancelled A and B retained; new A has distinct ID; one active A. |
| PG-D4-OLDNEW-RES-01 | Move reservation child from Match A to Match B | Both old A and new B must be validated. |
| PG-D4-OLDNEW-MP-01 | Move MatchParticipant match_id A→B | Both parents must be validated. |
| PG-D4-OLDNEW-ATTEMPT-01 | Move attempt from generation/key A to B | Old and new generation slot sets both validated. |
| PG-D4-RACE-RES-01 | Concurrent fourth-child inserts into one 3-child parent | At most one commit; final active count = 4. |
| PG-D4-RACE-COURT-01 | Two Sessions concurrently reserve same court_id | Exactly one active reservation. |
| PG-D4-RACE-PLAYER-01 | Two Sessions concurrently reserve same player_id | Exactly one active reservation. |
| PG-D4-RUNTIME-01 | Supported CALLING flow after schema | Reservation parent + four active reservation children must exist if tables are authoritative. |
| PG-D4-RUNTIME-02 | New TurnCall | Generation + exactly three attempt rows must exist if scheduler tables are authoritative. |
| PG-D4-RUNTIME-03 | Player ACK/ARRIVED | Append acknowledgement audit row if audit table is authoritative. |
| PG-D4-RUNTIME-04 | Claim/send retry after cutover | Must use approved attempt-table scheduler, not legacy reminder columns. |
| PG-D4-LEGACY-01 | Existing V18 pending call after cutover | next_reminder_at NULL and no legacy replay. |
| PG-D4-CI-01 | Full backend clean verify | PASS before final PM DDL approval. |

### 14.11 Final bounded-delta handover

**Confirmed fixed in fixture:** NULL guards, physical Court/Player keys, reservation-history decoupling from MatchParticipant, existing legacy reminder neutralization.

**Remaining blockers:**
1. invalid AS $ delimiters in two PL/pgSQL functions;
2. runtime ON CONFLICT incompatible/unproven with the new partial unique index;
3. A→B→A not executable end-to-end until conflict handling is fixed;
4. key-changing UPDATE checks only NEW, not both OLD and NEW;
5. deferred cardinality trigger has no proven concurrent serialization;
6. reservation/generation/attempt/acknowledgement tables are not runtime-integrated;
7. backend exact-head CI fails before DDL tests.

No additional audit expansion, source modification, migration, production DB access, EOP/IAM work, merge or deployment was performed.
---

## 15. PM Round 4 — database integrity acceptance checkpoint

**Reviewed Team C head:** e7daaf874d2b8d1d7e513ff255cc909f5575ea07

**Codex evidence:** Issue #105 comment 7398346459

**PM directive:** Issue #104 comment 7398384292

**Scope:** actionable remaining database/runtime integrity only. Prior Sports Data Audit, FK Matrix and DDL review remain accepted and are not repeated.

**Recommendation:** **V19 APPROVAL BLOCKED / TEAM C RUNTIME HEAD REGRESSION PASS**.

Exact-head GitHub Actions run 47245572334 is green for backend-push, frontend-unit and player-pwa-browser-simulation. Backend log independently confirms Notify04ProposedV19DdlPostgresTest PASS, 781 backend tests with 0 failures/errors/skips, PostgreSQL 18.4 and BUILD SUCCESS.

### 15.1 Deferred OLD/NEW identities

**Unresolved blocker — reservation membership trigger.**

`sports_private.check_call_reservation_membership()` still selects one target only:
- DELETE → OLD.match_id
- INSERT/UPDATE → NEW.match_id

Therefore a key-changing UPDATE on either `match_call_reservation_participants.match_id` or `public.match_participants.match_id` can validate the new Match but not revalidate the old Match.

Team C must choose one explicit invariant:
1. make Match identity immutable for these rows and reject key-changing UPDATEs; or
2. validate both OLD.match_id and NEW.match_id when they differ.

Do not rely only on current application behavior if the database trigger is intended to protect all new writes.

**Attempt-slot OLD/NEW risk is largely closed by immutability.** `reject_call_attempt_replay()` now rejects changes to `(turn_call_id, generation, attempt_number, scheduled_at)` and rejects DELETE/TRUNCATE. The FK from attempts to generation also prevents moving a populated generation identity. Codex should still add direct negative tests proving attempt-key and generation-key mutation are rejected.

### 15.2 Concurrent reservation changes

**Accepted at key level:** partial UNIQUE indexes now protect physical `court_id` and physical `player_id`, so cross-Session competing inserts have database-level conflict protection once reservation rows are authoritative.

**Unresolved evidence:** the deferred exactly-four trigger has no direct concurrent reservation-table test. The DDL comment says future writers must lock the parent, but no production Java writer exists for the reservation tables yet.

Required disposable PostgreSQL race:
- create one valid active reservation;
- run two concurrent participant-composition changes against the same parent;
- prove one coherent four-player composition at commit and no lost OLD-parent validation;
- separately prove same physical Court and same Player races allow only one active reservation.

Current TurnCall-based runtime concurrency tests are green, including competing Sessions on the same physical Court and same physical Players, but those tests do not exercise the proposed reservation tables.

### 15.3 Exactly-four invariant

The deferred reservation trigger is logically intended to enforce:
- active parent → exactly four active reservation children;
- active child set equals current MatchParticipant set;
- released parent → zero active children.

However `Notify04ProposedV19DdlPostgresTest` does not insert reservation parent/child rows at all; it only checks those tables/constraints exist.

Before V19 approval Codex must execute direct negatives:
- active parent with 0, 3 or 5 children → commit REJECT;
- four children with one not in MatchParticipant → REJECT;
- four children matching current MatchParticipant set → ACCEPT;
- key-changing child/MatchParticipant UPDATE must preserve both OLD and NEW parent invariants.

### 15.4 Parent-child release consistency

Current trigger proves only active-count consistency. It does not prove release reason/timestamp semantics.

Required terminal policy:
- a parent released as STARTED/CANCELLED/COMPLETED must have no active children at commit;
- children that were current at the terminal transition must receive the approved corresponding terminal release reason in the same transaction;
- historical rows already released as REPLACED remain REPLACED;
- release timestamps must not precede reservation timestamps.

Team C/Codex must either enforce this at database level or explicitly document it as a transactional runtime invariant and test it under concurrent replacement/cancel/start.

### 15.5 Physical Court / Player conflicts across Sessions

**Schema direction accepted:**
- `uk_match_call_reservations_active_court` is on physical `court_id` WHERE parent is active;
- `uk_match_call_reservations_active_participant` is on physical `player_id` WHERE participant reservation is active;
- composite FKs bind those physical identities to SessionCourt/SessionParticipant records.

**Runtime boundary remains unresolved:** Java does not write these reservation tables, so these indexes currently protect only review-fixture rows, not actual CALLING runtime state.

### 15.6 Runtime / job database roles

**BLOCKED.** PR #107 contains no `GRANT`, `CREATE ROLE` or `SET ROLE` for the proposed objects. The source configuration exposes one Spring datasource and Flyway uses that datasource; no separate migration/runtime/notification-job principal is configured in source.

The DDL only revokes UPDATE/DELETE/TRUNCATE on `turn_call_acknowledgements` from PUBLIC. That is not a complete runtime/job privilege model.

Before executable migration approval provide one of:
- an approved single-principal model, explicitly stating that trigger enforcement is the security boundary; or
- separate migration-owner/runtime/job roles with least-privilege grants.

Codex should verify the chosen model in disposable PostgreSQL with role-specific positive/negative statements. Do not inspect production role membership for this task.

### 15.7 Append-only audit and retention

**Accepted improvements:**
- acknowledgement rows reject UPDATE, DELETE and TRUNCATE;
- notification attempts reject DELETE/TRUNCATE, immutable identity changes, replay to PENDING, and invalid terminal transitions;
- RESTRICT chains retain TurnCall-linked audit/history.

**Remaining decision:** generation metadata (`reason`, `actor_type`, `actor_ref`, `idempotency_key`) has no append-only mutation guard. If generation rows are an audit ledger, make those fields immutable or document the exact fields allowed to change and test the policy.

Retention also means parent deletion can be blocked by historical notification/audit rows. That should remain an explicit retention decision, not an accidental cascade workaround.

### 15.8 Atomic migration and populated legacy backfill

Codex independently observed that the proposed SQL succeeds when executed as one transaction and can fail under statement-by-statement autocommit because deferred generation cardinality fires before all three attempt rows exist.

**Required final migration contract:** V19 must execute atomically in one PostgreSQL transaction. No non-transactional statement may be introduced without redesigning the backfill/trigger ordering.

Add rollback proof on disposable PostgreSQL:
- inject a failure after schema creation but before backfill completion;
- verify the whole migration rolls back to a valid V18 schema/data state;
- re-run successfully from the same populated V18 fixture.

**Critical deployment-order blocker:** proposed backfill classifies every existing TurnCall as `LEGACY_CUTOVER` and clears `next_reminder_at`. That assumption is safe only if all TurnCalls present at migration time are truly legacy V18 post-PLAYING calls.

The new Team C runtime is V18-compatible and creates pre-start CALLING TurnCalls. If that runtime is deployed before V19 and a CALLING match exists at migration time, the current backfill would mark those active calls LEGACY and disable their reminders.

Conversely, applying V19 while runtime still uses only V18 TurnCall scheduler columns leaves the five new tables non-authoritative.

Therefore PM approval requires an explicit cutover protocol: feature flag/write freeze/deployment ordering or a backfill predicate that safely distinguishes active CALLING state. Mixed-version behavior must be tested.

### 15.9 Notification replay prevention

**Accepted for true legacy rows:**
- ARRIVED-without-ACK is normalized;
- three LEGACY marker attempts are created;
- existing non-NULL `next_reminder_at` values are cleared;
- attempt history cannot be recycled to PENDING;
- claim crash-recovery test consumes the same slot instead of creating a fourth attempt.

**Blocked for production cutover:** Java runtime still claims reminders from `turn_calls.next_reminder_at/reminder_count`; it does not claim from `turn_call_notification_attempts`. The new ledger cannot be considered the authoritative scheduler until runtime integration and mixed-version cutover are proven.

### 15.10 Actual Java usage of all five proposed tables

Independent PR #107 patch scan at e7daaf8 confirms these table names appear only in:
- `backend/src/test/resources/db/notify04/proposed-v19.sql`;
- `backend/src/test/java/com/sportssession/platform/notification/turncall/Notify04ProposedV19DdlPostgresTest.java`.

No production Java repository/service/job currently reads or writes:
1. `match_call_reservations`;
2. `match_call_reservation_participants`;
3. `turn_call_notification_generations`;
4. `turn_call_notification_attempts`;
5. `turn_call_acknowledgements`.

Current production-path Java still uses `sports_private.turn_calls` for CALLING reservation signals, reminder scheduling and ACK/ARRIVED state.

**This is the primary integration blocker for V19 approval.** Review-only schema correctness is not equivalent to runtime integration.

### 15.11 Concise acceptance checklist for Team C + Codex

- [ ] Reservation trigger either rejects Match identity changes or validates both OLD and NEW parents.
- [ ] Negative tests prove OLD-parent and NEW-parent integrity on key-changing reservation/MatchParticipant writes.
- [ ] Direct PostgreSQL tests prove active reservation commits with exactly four and rejects 0/3/5/mismatched children.
- [ ] Concurrent same-parent reservation composition test passes without lost invariant.
- [ ] Concurrent cross-Session same `court_id` test allows one active reservation only.
- [ ] Concurrent cross-Session same `player_id` test allows one active reservation only.
- [ ] Parent terminal release and child release reasons/timestamps follow one documented policy and race tests pass.
- [ ] Runtime/job/migration DB principal model is documented and role-specific grants are tested in disposable PostgreSQL.
- [ ] Acknowledgement and attempt append-only rules remain enforced; generation mutability policy is explicit.
- [ ] Executable V19, if later approved, is a single atomic PostgreSQL/Flyway transaction with rollback proof.
- [ ] Populated V18 migration test includes ARRIVED-without-ACK and active reminder rows.
- [ ] Cutover test covers an active CALLING TurnCall so it cannot be misclassified as LEGACY or silently lose reminders.
- [ ] Runtime creates/updates/releases `match_call_reservations` and `match_call_reservation_participants` transactionally.
- [ ] Runtime creates generation + exactly three attempt rows and scheduler claims from attempt rows after cutover.
- [ ] ACK/ARRIVED runtime appends `turn_call_acknowledgements` rows with idempotency.
- [ ] After cutover, no production scheduling logic depends on legacy `turn_calls.next_reminder_at/reminder_count`, except an explicitly bounded compatibility path.
- [ ] Exact-head backend + PostgreSQL disposable + frontend/PWA regression remain green.
- [ ] No executable V19, merge or deployment until PM explicitly approves.

### 15.12 Round 4 handover

**Accepted now:** exact-head Team C regression, corrected PL/pgSQL delimiters, predicate-qualified TurnCall ON CONFLICT, A→B→A fixture proof, physical Court/Player schema keys, append-only attempt/ack guards, populated V18 legacy proof.

**Unresolved blockers:** reservation OLD/NEW identity semantics, reservation-table concurrency evidence, exactly-four direct DB proof, terminal parent/child release semantics, DB role/grant model, generation mutability policy, atomic mixed-version cutover, and production Java integration of all five proposed tables.

No Team C source was modified. No executable migration, production DB access, EOP source inspection, EOP/IAM integration, merge or deployment was performed. PR #100 remains frozen.
---

## 16. FINAL BOUNDED REVIEW — frozen candidate 76858db1

**Team C frozen candidate:** `76858db132cd177711070541b59d9ce3e68b6fe8`

**PM directive:** Issue #104 comment `7398716115`

**Exact-head CI:** run `47249088757`

**Independent Team B recommendation:**
- **DDL design approval:** APPROVE, subject to evidence-only gates below.
- **Runtime integration approval:** APPROVE for the isolated durable integration profile; NOT YET production activation.
- **Executable migration readiness:** NOT READY.
- **Production prerequisites:** remain BLOCKED until explicit role/datasource, rollback, privilege-negative and release-fence evidence is completed.

Exact-head CI is green. Backend executed `Notify04DurableRuntimeIntegrationTest` and `Notify04ProposedV19DdlPostgresTest` on PostgreSQL 18.4 and finished 782 tests with 0 failures/errors/skips; frontend/PWA jobs also passed.

### 16.1 Final finding classification

| Area | Classification | Final finding |
|---|---|---|
| Actual five-table Java runtime integration | **CLOSED** | `DurableTurnCallLedger` has Java read/write paths for reservation parent/children, generation, attempt and acknowledgement tables; repository/service/match lifecycle/scheduler/push paths invoke them when durable mode is enabled. |
| OLD/NEW identity invariants | **CLOSED** | Reservation parent/child identities are immutable; MatchParticipant cannot move to another Match; child writes lock reservation parent. The former OLD-parent hole is removed by rejecting identity moves. |
| Reservation cardinality | **CLOSED** | Deferred invariant requires exactly four active children matching current MatchParticipants; exact-head integration proves valid four and rejects 0, 5, mismatch and incomplete-release-to-three cases. |
| Reservation concurrency | **CLOSED for integrity outcome** | Exact-head runtime test covers physical Court/Player races and concurrent incomplete child releases. FOR UPDATE locks exist. Low-level lock-duration instrumentation remains a production capacity prerequisite. |
| Parent-child release consistency | **CLOSED** | DDL enforces zero active children after terminal parent release and four current children sharing terminal reason/time, while retaining historical REPLACED rows. |
| Worker claim / suppression / crash recovery | **CLOSED** | Ledger slots drive claims; ACK/cancel suppress pending/claimed rows; expired uncertain claims become terminal FAILED `UNKNOWN_AFTER_CLAIM`; no replay to PENDING and no fourth attempt. |
| Active CALLING migration cutover | **CLOSED at design/test level** | DDL preflight rejects active CALLING rows before schema/backfill mutation; integration proves legacy reminder state remains unchanged on rejection. |
| Atomic migration transaction | **ACCEPTABLE design / CHANGES REQUIRED evidence** | Proposal is exercised in one explicit transaction, but D-DB-06 mid-DDL injected rollback proof is still absent. |
| Append-only history and retention | **CLOSED design / CHANGES REQUIRED privilege evidence** | ACK, attempt, generation and reservation history have mutation/delete/truncate guards and RESTRICT retention. D-DB-07 direct restricted-role reservation TRUNCATE evidence is missing. |
| Runtime/worker role separation | **ACCEPTABLE test design / BLOCKED production** | Test-only NOLOGIN runtime/worker roles prove bounded privileges via `SET LOCAL ROLE`; they are not production logins/grants. |
| Dedicated worker datasource/login | **BLOCKED production prerequisite** | Scheduler/worker still uses the application repository/JdbcTemplate; no dedicated production worker datasource/login exists. |

### 16.2 Actual five-table runtime integration

The earlier Round 4 blocker is closed for the isolated durable profile.

Production Java code now contains runtime paths for all five proposed tables:
1. `match_call_reservations`: reserve, Court conflict checks, parent locking, terminal release.
2. `match_call_reservation_participants`: four Player reservations, replacement, Player conflict checks, terminal release.
3. `turn_call_notification_generations`: generation 1 initialization for fresh TurnCalls.
4. `turn_call_notification_attempts`: T0/T+10/T+20 initialization, due selection, claim lease, outcome, crash recovery and suppression.
5. `turn_call_acknowledgements`: append-only Player ACK/ARRIVED audit with deterministic call/action idempotency.

`app.turn-call.durable-schema=true` is deliberately allowed only with profile `notify04-durable-test`; default V18 remains unchanged and missing durable schema fails closed. This is a safe integration proof, not production activation.

### 16.3 OLD/NEW identity invariants

The earlier concern is resolved by **immutability**, not dual-parent post-update validation.

DDL now:
- rejects reservation parent identity mutation;
- rejects reservation child identity mutation;
- rejects `MatchParticipant.match_id` mutation;
- locks reservation parent on child writes;
- locks Match and reservation parent on MatchParticipant membership writes;
- makes generation and attempt slot identity immutable.

Therefore a key-changing UPDATE cannot leave an unvalidated OLD parent because the identity move itself is prohibited.

**Classification: CLOSED.**

### 16.4 Reservation cardinality and concurrency

Direct exact-head integration evidence covers:
- actual API creates one active reservation parent and exactly four active children;
- zero-child active parent rejection;
- fifth child rejection;
- four-count/wrong-membership rejection;
- incomplete child release creating three active children rejection;
- valid four accepted;
- same physical Court across Sessions: one succeeds, one conflicts;
- same physical Players across Sessions: one succeeds, one conflicts;
- concurrent incomplete child releases both fail and final active count remains four.

Locking evidence includes reservation-parent `FOR UPDATE`, Match/reservation locking, explicit active-parent locking in Java, and deterministic physical Court/Player locking.

**Classification: CLOSED for database integrity.**

Representative lock wait/duration measurement on production-like cardinality remains a migration operations prerequisite.

### 16.5 Parent-child terminal release

The deferred invariant now distinguishes:
- active parent: exactly four active current children; only historical `REPLACED` releases may coexist;
- released parent: zero active children; exactly four current children must share the parent terminal reason/timestamp; earlier `REPLACED` rows remain historical.

Runtime releases children before parent in the same transaction. Exact-head integration proves STARTED, CANCELLED and rollback of corrupt terminal reason/time.

**Classification: CLOSED.**

### 16.6 Worker claims, suppression and crash recovery

Durable mode uses PENDING attempt rows as the authoritative due source.

Verified behavior:
- competing workers claim each slot at most once;
- TurnCall projection and ledger claim occur in one transaction;
- ACK/ARRIVED appends audit and suppresses pending/claimed slots;
- cancellation suppresses remaining slots;
- T0/T10/T20 are independent fixed slots;
- expired uncertain claim becomes FAILED with `UNKNOWN_AFTER_CLAIM` and is not retried;
- consumed slots cannot return to PENDING;
- exactly three attempt rows remain; no fourth automatic attempt.

**Classification: CLOSED.**

### 16.7 Active CALLING cutover and replay prevention

The proposal begins with an active-CALLING fence. If a non-cancelled TurnCall belongs to a CREATED Match, DDL raises before schema/backfill work.

Integration proves on that rejection:
- durable tables were not created;
- legacy `next_reminder_at` remained intact;
- ARRIVED→ACK repair did not partially execute.

After cancelling the offending row, populated V18 backfill succeeds, creates LEGACY markers, clears old due pointers and does not replay them.

**Classification: CLOSED at schema/test level.**

**Production prerequisite:** run behind an approved writer/scheduler fence so no new CALLING row appears during cutover.

### 16.8 Atomic migration and rollback

Current evidence:
- test helper executes proposal with `autoCommit=false`, one SQL statement, then commit;
- deferred constraints rely on this transaction boundary;
- active-CALLING preflight proves rollback before any DDL change when the first gate fails.

Missing evidence: there is no test that injects a failure **after some DDL has executed but before backfill completes** and then verifies the complete transaction rolled back.

This is Team D **D-DB-06**.

**Classification: CHANGES REQUIRED for executable migration readiness.**

Required evidence:
1. insert a deliberate failure after representative ALTER/CREATE operations and before backfill completion;
2. rollback;
3. verify V18 schema and data are unchanged and no durable object remains;
4. rerun the clean migration on the same populated fixture successfully.

### 16.9 Append-only retention and D-DB-07

DDL has acknowledgement, attempt, generation and reservation mutation/delete/truncate guards plus FK RESTRICT retention.

Role fixture grants neither runtime nor worker DELETE/TRUNCATE on reservation history.

Exact integration proves runtime cannot DELETE acknowledgement, worker cannot TRUNCATE attempts, and worker cannot UPDATE acknowledgement.

It does **not** directly execute `TRUNCATE match_call_reservations` or `TRUNCATE match_call_reservation_participants` under a restricted role.

This is Team D **D-DB-07**.

**Classification: CHANGES REQUIRED evidence-only.**

### 16.10 D-DB-05 — exact negative SQLSTATE

Critical negative tests still mostly assert Spring `DataAccessException` or exception message text. They do not consistently assert PostgreSQL SQLSTATE plus responsible constraint/trigger.

**Classification: CHANGES REQUIRED evidence-only.**

Before migration authorization capture exact SQLSTATE and constraint/trigger/message for at least:
- fifth reservation child / membership mismatch;
- identity mutation;
- terminal release mismatch;
- physical Court unique conflict;
- physical Player unique conflict;
- append-only mutation;
- restricted-role operation.

This prevents an unrelated database error from satisfying a negative test. No DDL redesign is required solely for D-DB-05.

### 16.11 D-DB-08 — concurrency lock evidence

Exact-head integration now has real PostgreSQL concurrency outcomes:
- same physical Court race;
- same physical Player race;
- two incomplete child releases;
- concurrent claim;
- concurrent fourth ACK.

Source also contains explicit `FOR UPDATE` locking on reservation parent, Match, physical Court and physical Players.

The tests do not record `pg_locks`, blocked PID timing or lock-wait duration, but final integrity outcomes are proven.

**Classification: ACCEPTABLE / CLOSED for integrity.**

Representative lock-duration measurement remains a production maintenance-window prerequisite, not a DDL redesign blocker.

### 16.12 Runtime/worker role separation and dedicated datasource

Test-only role model is materially improved:
- `notify04_runtime_test` and `notify04_worker_test` are NOLOGIN, non-owner, non-superuser roles;
- worker can SELECT/UPDATE only TurnCall/attempt plus generation SELECT;
- worker cannot mutate Match/Session, audit or reservation tables;
- runtime lacks historical DELETE/TRUNCATE rights;
- exact integration uses `SET LOCAL ROLE` to exercise selected positive/negative cases.

But this is not production separation:
- no dedicated worker datasource bean;
- no worker login/credential;
- scheduler/push worker uses the same `TurnCallService` / `TurnCallRepository` / application `JdbcTemplate`;
- production role inventory and grants are not verified.

**Classification:** role design **ACCEPTABLE**; production worker isolation **BLOCKED**.

Before production durable activation:
1. define migration-owner, app-runtime and notification-worker login roles;
2. provision dedicated worker datasource/credentials or another PM-approved equivalent isolation boundary;
3. ensure runtime cannot elevate into migration-owner/worker roles;
4. apply least-privilege production grants;
5. run role-positive/negative tests using actual login roles, not only `SET LOCAL ROLE`;
6. document credential rotation and failure behavior.

### 16.13 Final approval recommendation

#### DDL design approval

**APPROVE.**

No remaining structural integrity defect in the reviewed reservation/attempt/audit design requires another architecture redesign. Immutable identities, physical resource uniqueness, four-person composition, terminal release coherence, append-only history and cutover fencing are coherent.

Approval is **design only** and does not authorize Flyway V19.

#### Runtime integration approval

**APPROVE FOR ISOLATED TEST-PROFILE IMPLEMENTATION.**

All five tables are used by actual Java API/service/scheduler paths under the guarded durable profile, and exact-head CI is green.

**Production activation remains BLOCKED** because durable mode is intentionally test-only and no dedicated production worker datasource/login exists.

#### Executable migration readiness

**CHANGES REQUIRED / NOT READY.**

Required before PM may authorize executable migration:
1. D-DB-05 exact SQLSTATE/constraint evidence.
2. D-DB-06 injected mid-DDL rollback proof.
3. D-DB-07 direct restricted-role reservation parent/child TRUNCATE negatives.
4. Final production role/datasource plan and grants.
5. Representative non-production lock-duration/maintenance-window evidence.
6. Backup/restore and writer/scheduler release-fence procedure.
7. PM-approved migration version allocation and exact conversion of the reviewed fixture into Flyway form.

#### Remaining production prerequisites

**BLOCKED until supplied:**
- production DB role inventory and least-privilege grants;
- separate worker login/datasource;
- release fence that drains/blocks active CALLING writes and scheduler activity;
- backup restore drill and approved RPO;
- representative lock/cardinality measurement;
- production-compatible durable feature activation path;
- post-migration smoke/forward-recovery runbook.

No production DB access is authorized by this review.

### 16.14 Final Team D gap disposition

| Team D finding | Disposition | Impact |
|---|---|---|
| D-DB-05 exact negative SQLSTATE | **CHANGES REQUIRED** | Evidence precision gate; not a DDL redesign blocker. |
| D-DB-06 injected mid-DDL rollback | **CHANGES REQUIRED** | Migration safety blocker for executable V19 authorization. |
| D-DB-07 restricted-role reservation TRUNCATE | **CHANGES REQUIRED** | Security evidence gate; design already has trigger + privilege denial. |
| D-DB-08 concurrency lock evidence | **ACCEPTABLE / CLOSED for integrity** | Exact-head PostgreSQL race outcomes + explicit FOR UPDATE are sufficient for design; production lock-duration measurement remains prerequisite. |

### 16.15 Final bounded-review stop condition

Database architecture review can close at this checkpoint with:
- **DDL DESIGN: APPROVED**
- **DURABLE RUNTIME TEST-PROFILE INTEGRATION: APPROVED**
- **EXECUTABLE V19: NOT AUTHORIZED / NOT READY**
- **PRODUCTION DURABLE ACTIVATION: BLOCKED ON OPERATIONAL SECURITY + MIGRATION GATES**

No Team C source was edited. No executable migration was created. No production DB, EOP/IAM, merge or deployment action was performed.
