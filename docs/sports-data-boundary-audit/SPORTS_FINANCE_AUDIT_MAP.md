# Sports Finance & Session Audit Map — TEAM B

**Baseline:** main@d52adf6eafb76027a32e5c1238024e48305f452f  
**Mode:** READ-ONLY source/migration inspection; no production Finance data read.

## 1. Finding summary

- **VERIFIED:** Finance is rooted one-to-one in Session through session_finances.session_id.
- **VERIFIED:** Shuttle line items are children of SessionFinance; participant payment rows reference SessionParticipant through a composite session_id/session_participant_id FK.
- **VERIFIED:** Finance participant projection joins SessionParticipant to Player and exposes participantCode/displayName/amounts.
- **VERIFIED:** SessionAudit is Session-scoped and stores before/after JSON plus actor_type/actor_ref strings.
- **VERIFIED:** V15 audit coverage includes selected Session, Participant, Court, Match, MatchParticipant, MatchPlan, Finance and shuttle mutations; V16 adds participant payment changes.
- **VERIFIED:** SessionAudit does not currently audit Player identity/skill, PlayerRating, RatingEvent, RatingAdjustment, Venue, Court configuration, TurnCall or Push subscription changes.
- **UNKNOWN:** Actual financial totals, payment completeness, historical settlement ownership and any unrecorded cash reconciliation.

## 2. Finance relationship graph

    sessions
       |
       +-- session_finances (session_id PK/FK, one per Session)
              |
              +-- session_finance_shuttle_items (id PK, session_id FK)
              |
              +-- session_finance_participant_payments
                     (session_id, session_participant_id) composite PK/FK
                     |
                     +-- session_participants
                            |
                            +-- players (display_name in Finance read projection)

### 2.1 Schema evidence

| Table | PK | FK / unique | Migration |
|---|---|---|---|
| session_finances | session_id | FK to sessions(id), ON DELETE CASCADE | V13 |
| session_finance_shuttle_items | id | FK session_id -> session_finances(session_id), ON DELETE CASCADE; index session_id/sort_order/id | V13 |
| session_finance_participant_payments | session_id/session_participant_id | FK session_id -> session_finances; composite FK session_id/session_participant_id -> session_participants(session_id,id), ON DELETE CASCADE | V16 |
| session_audit_events | id | FK session_id -> sessions(id), ON DELETE CASCADE | V15 |

Evidence:
- V13__create_session_finance.sql:1-25
- V14__add_partial_shuttle_tube_pricing.sql:1-15
- V16__add_session_finance_settlement.sql:1-24
- V18__add_shuttle_inventory_snapshot.sql:1-20

## 3. Finance field and consumer map

### 3.1 SessionFinance

SessionFinance contains:
- sessionId
- male/female counts and per-person fees
- court count, court hours and hourly rate
- shuttle items
- participant payments
- closedAt, createdAt and updatedAt

Evidence: SessionFinance.java:10-44.

The aggregate calculates participant revenue, court cost, shuttle cost, net amount, total owed, total paid and outstanding amount (SessionFinance.java:75-131).

### 3.2 Shuttle items

SessionFinanceShuttleItem stores name, quantity, unitPrice, usedPieces, piecesPerTube, openingPieces and closingPieces (SessionFinanceShuttleItem.java:8-31, 95-110).

- V14 permits optional partial-tube pricing with used_pieces and pieces_per_tube.
- V18 permits optional inventory snapshot and enforces used_pieces = opening_pieces - closing_pieces, with closing <= opening.
- Shuttle line items are snapshots; V13 does not create an FK to the shuttle preset catalog.

**INFERRED:** Historical Session expense values can be preserved without retaining a live dependency on the current global preset name/price. The source stores the values on the Session finance item.

### 3.3 Participant payments

SessionFinanceParticipantPayment stores sessionParticipantId, participantCode, displayName, amountOwed and amountPaid (SessionFinanceParticipantPayment.java:6-27).

V16 enforces:
- One row per Session/SessionParticipant.
- Participant must belong to the same Session.
- amount_owed and amount_paid are non-negative.
- amount_paid <= amount_owed.

Evidence: V16__add_session_finance_settlement.sql:8-24.

### 3.4 Repository projection and writes

SessionFinanceRepository.findBySessionId:
- Reads finance aggregate by Session ID.
- Reads shuttle line items by Session ID.
- Reads payments by Session ID and joins participant and Player to project participant_code and display_name.

Evidence: SessionFinanceRepository.java:26-104.

save upserts the Session finance row, deletes/reinserts shuttle items, and when participantPayments is non-null deletes/reinserts all payment rows for that Session (SessionFinanceRepository.java:123-207).

SessionFinanceService locks the Session before saving/closing, rejects closed Finance and validates that every payment participant belongs to that Session (SessionFinanceService.java:40-104).

Controller routes:
- GET /api/sessions/{sessionId}/finance
- PUT /api/sessions/{sessionId}/finance
- POST /api/sessions/{sessionId}/finance/close

Evidence: SessionFinanceController.java:15-76.

Response projection includes Finance totals, shuttle item details and participant payment details (SessionFinanceResponse.java:12-89).

## 4. Finance ownership and isolation

**VERIFIED:** Finance has no Workspace/tenant field. Its current ownership chain is Session ID only.

**INFERRED:** If a Session is assigned to a confirmed Workspace, its finance aggregate, payment rows and shuttle items can follow that Session owner. The Venue owner must not receive finance merely because the Venue was used.

**UNKNOWN:** Which real Host/business owner controls each existing Session's settlement data. No Host ID or Workspace ID is stored in SessionFinance.

**VERIFIED exposure surface:** Finance read response contains participantCode and displayName alongside amount owed/paid. It does not include Player ID or phone in this response, but it reveals participant names and settlement amounts. Any future Finance-only role must be authorized against the owning Workspace and a narrow Finance projection; Session UUID alone is not tenant proof.

## 5. SessionAudit schema and trigger behavior

### 5.1 Table

V15 creates:
- id
- session_id
- action
- entity_type
- entity_id
- actor_type
- actor_ref
- before_state JSONB
- after_state JSONB
- occurred_at

FK: session_id -> sessions.id ON DELETE CASCADE.

Evidence: V15__create_session_audit_log.sql:1-16.

### 5.2 Trigger coverage

V15 trigger write_session_audit_event handles:
- Session status updates.
- SessionParticipant status updates.
- SessionCourt insert/status updates.
- Match status or SessionCourt changes.
- MatchParticipant replacement.
- MatchPlan insert/status/court/queue changes.
- SessionFinance insert/update.
- Shuttle item insert/update/delete.

Evidence: V15__create_session_audit_log.sql:17-184, trigger declarations 227-258.

V16 adds an audit trigger for participant payment insert/update/delete (V16__add_session_finance_settlement.sql:26-72).

**VERIFIED secret handling:** V15 removes personal_access_token from SessionParticipant before/after JSON (V15:34-37).

### 5.3 Actor attribution

Trigger reads:
- current_setting('app.audit_actor_type', TRUE), defaulting to HOST_RUNTIME.
- current_setting('app.audit_actor_ref', TRUE), nullable.

Evidence: V15__create_session_audit_log.sql:190-220.

**UNKNOWN:** Whether all runtime mutation paths reliably set those PostgreSQL session settings to a verified authenticated actor. The audit table itself stores free-text actor_ref, not a foreign key to a Host/Workspace membership. No production actor coverage query was run.

### 5.4 Missing audit coverage

**VERIFIED from the trigger branches and trigger declarations:** No V15/V16 trigger is declared for:
- Player creation/identity update/phone update.
- PlayerSportProfile skill change.
- PlayerRating update.
- RatingEvent insert.
- RatingAdjustment insert.
- Venue/Court creation or configuration update.
- TurnCall insert/acknowledge/arrive/cancel/reminder claim.
- PlayerPushSubscription registration/deletion.
- Capability token rotation/change.

This is an auditability gap for future ownership transfer and historical attribution. It is not evidence of a production breach.

### 5.5 Read path

SessionAuditRepository.findRecent reads by Session ID, ordered by occurred_at and ID, with a limit (SessionAuditRepository.java:26-42). SessionAuditService verifies Session exists and limits to 1–200 events (SessionAuditService.java:30-42). API: /api/sessions/{sessionId}/audit-events (SessionAuditController.java:13-31).

## 6. Deletion and preservation risk

- Deleting Session cascades SessionFinance and SessionAudit.
- Deleting SessionFinance cascades shuttle items and participant payments.
- Deleting SessionParticipant cascades payment rows and Push subscriptions.
- Match/participant/session history is connected through Session.
- Finance payment identity is SessionParticipant ID, not Player ID.
- Finance response name is joined from current Player.display_name; if a Player profile is split/rewired, historical display output may change unless a snapshot is explicitly preserved.

**INFERRED:** A Player split must preserve SessionParticipant IDs and Finance payment rows; a new Workspace-local Player ID can be referenced by each SessionParticipant while the payment remains attached to the SessionParticipant.

**UNKNOWN:** Whether historic Finance rows and audit snapshots are complete enough to reconcile real cash settlement.

## 7. Required future data preflight

Only after separate authorization and using a read-only snapshot:
- Finance row count by Session.
- Payment row count and total owed/paid by Session.
- Shuttle line count, total expense and partial usage consistency.
- Closed Session finance and outstanding amount anomalies.
- SessionAudit coverage by action/entity/actor_type/actor_ref.
- Audit rows with null actor_ref.
- Finance/payment rows that reference participants with missing Player/Session relationships.
- Compare SessionFinance totals against payment rows and business evidence.

Do not infer Finance ownership from Venue owner or Player phone.

## 8. Restrictions honored

No production Finance/Audit rows were read. No Finance behavior, audit trigger, migration, database, source, EOP, test, merge or deployment was changed.
