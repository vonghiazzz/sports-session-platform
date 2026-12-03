# IAM-02A.1 — Multi-Tenant Logical ERD & Database Integrity

**Status:** DESIGN ONLY / PM APPROVAL REQUIRED  
**Sports baseline:** d52adf6eafb76027a32e5c1238024e48305f452f / Flyway V18  
**Purpose:** Define tenant_id placement, logical keys, composite foreign keys and transactional authorization boundaries.

## 1. Design rules

1. Every tenant-owned root resource has a non-null workspace_id.
2. Child rows that connect two or more tenant-owned aggregates carry workspace_id and the relevant parent IDs so the database can enforce same-tenant relationships.
3. A composite foreign key is preferred where it can express a stable ownership relationship.
4. Time-dependent Venue grant validity cannot be expressed by an ordinary foreign key. It requires transactionally locked authorization checks.
5. EOP identities are external references. No cross-database foreign keys to EOP are permitted.
6. Do not trust request-supplied workspace_id. Resolve the active Workspace Membership on the server.
7. A Venue grant does not change Venue ownership or Session ownership.

## 2. Logical ERD

    EOP identity (external issuer + subject; contract BLOCKED)
                     |
                     | authenticated subject
                     v
    SPORTS_WORKSPACE ---- WORKSPACE_MEMBERSHIP
          |                    |
          |                    +-- membership invitations
          |                    +-- permission overrides
          |
          +---- PLAYER ---- PLAYER_SPORT_PROFILE
          |       |
          |       +--------- PLAYER_RATING ---- RATING_EVENT
          |                              |
          |                              +----- RATING_ADJUSTMENT
          |
          +---- VENUE ---- COURT
          |       |
          |       +---- VENUE_ACCESS_GRANT ---- GRANT_PERMISSION
          |                    |
          |                    +--------------- GRANT_COURT
          |
          +---- SESSION ---- SESSION_PARTICIPANT ---- PLAYER
                   |
                   +---- SESSION_COURT ------------ COURT / GRANT_COURT
                   |
                   +---- MATCH ---- MATCH_PARTICIPANT
                   |
                   +---- MATCH_PLAN ---- MATCH_PLAN_PARTICIPANT
                   |
                   +---- SESSION_FINANCE ---- FINANCE_PAYMENT
                   |
                   +---- SESSION_AUDIT_EVENT
                   |
                   +---- TURN_CALL
                   |
                   +---- PLAYER_PUSH_SUBSCRIPTION (through participant)

## 3. Tenant ID placement

| Table/entity | workspace_id placement | Reason |
|---|---|---|
| sports_workspaces | Primary key | Tenant root |
| workspace_memberships | Direct | Membership belongs to one Workspace |
| workspace_invitations | Direct | Invitation belongs to one Workspace |
| permission_overrides | Direct | Override belongs to one Workspace membership |
| players | Direct | Player profile is tenant-local |
| player_sport_profiles | Direct and player_id | Composite FK prevents cross-Workspace profile |
| player_ratings | Direct and player_id | Rating is tenant-local |
| rating_events | Direct plus Session/Match/Participant/Rating IDs | Enforces same-Workspace Match and Player |
| rating_adjustments | Direct plus PlayerRating ID | Inherits Player ownership |
| venues | Direct owner Workspace | Exactly one owner |
| courts | venue_workspace_id plus venue_id | Inherits Venue owner |
| venue_access_grants | owner_workspace_id and grantee_workspace_id | Separates owner from permitted user |
| venue_access_grant_courts | grantee_workspace_id, venue_id, grant_id, court_id | Enforces selected Court membership |
| sessions | Direct plus venue_id and grant reference | Session owner may differ from Venue owner |
| session_participants | Direct plus session_id and player_id | Both Session and Player must belong to Workspace |
| session_courts | Direct plus session_id, venue_id, grant_id, court_id | Same Session, Venue and grant |
| matches | Direct plus session_id and session_court_id | Inherits Session tenant |
| match_participants | Direct plus session_id, match_id, participant_id, player_id | Participant and Match must belong to same Session |
| match_plans | Direct plus session_id and session_court_id | Inherits Session tenant |
| match_plan_participants | Direct plus plan/session/participant IDs | Same Session consistency |
| session_finances | Direct plus session_id | Inherits Session tenant |
| finance payments | Direct plus session_id and participant ID | Payment participant must be in same Session |
| turn_calls | Direct plus session/match/participant/player IDs | Same Match and participant |
| session_audit_events | Direct plus session_id | Audit inherits Session tenant |
| player_push_subscriptions | Direct plus session_id and participant ID | Subscription follows participant capability |
| custom shuttle presets | Direct | Workspace-owned |
| system shuttle presets | NULL workspace_id with SYSTEM scope | Global read-only catalog |

## 4. Logical keys and constraints

The definitions below are logical design requirements, not executable migration SQL.

### 4.1. Workspace and membership

**sports_workspaces**
- PK: id
- UNIQUE: workspace_code
- CHECK: status in ACTIVE, SUSPENDED, CLOSED
- UNIQUE reference key: (id)

**workspace_memberships**
- PK: id
- FK: workspace_id → sports_workspaces.id
- UNIQUE: (workspace_id, id)
- UNIQUE: (workspace_id, eop_issuer, eop_subject)
- CHECK: primary_role_code in WORKSPACE_OWNER, HOST_MANAGER, OPERATIONS_STAFF, FINANCE_MANAGER, READ_ONLY
- CHECK: membership_version > 0
- Soft status: INVITED is not an active membership; ACTIVE, SUSPENDED and REVOKED are explicit states.

The issuer/subject pair is provisional and BLOCKED until IAM-01R verifies the stable subject semantics. It must not be replaced by phone or email.

**workspace_invitations**
- PK: id
- FK: (workspace_id, invited_by_membership_id) → workspace_memberships(workspace_id, id)
- UNIQUE: token_hash
- Partial unique: one PENDING invitation per (workspace_id, normalized_email)
- CHECK: expires_at > created_at
- Status: PENDING, ACCEPTED, EXPIRED, REVOKED, DECLINED
- Acceptance stores the resulting membership ID and verified EOP identity reference.
- Invitation tokens are random, single-use and stored only as hashes.

**workspace_membership_permission_overrides**
- PK: id
- FK: (workspace_id, membership_id) → workspace_memberships(workspace_id, id)
- UNIQUE active override: (workspace_id, membership_id, permission_code) WHERE status = ACTIVE
- CHECK: effect in ALLOW, DENY
- CHECK: expires_at IS NULL OR expires_at > valid_from
- Actor membership references the same Workspace.
- Append-only change history records grant, revoke, reset, expiry and reason.

### 4.2. Player and Rating

Optional future linking, not enabled in v1:

**player_identity_links**
- Carries workspace_id and player_id.
- Stores external issuer/subject reference only after IAM-01R confirms semantics.
- Stores link_status, proof_method, proof_reference, consent_version, consent_at, linked_at and revoked_at.
- FK: (workspace_id, player_id) → players(workspace_id, id)
- At most one active link per (workspace_id, player_id).
- At most one active Player link for a given (workspace_id, eop_issuer, eop_subject), while the same EOP subject may link a different local profile in another Workspace.
- No unique constraint on eop_subject globally.
- No Player search endpoint is created from this table.



**players**
- PK: id
- FK: workspace_id → sports_workspaces.id
- UNIQUE: (workspace_id, id)
- Phone is nullable and non-unique.
- Any phone lookup must include workspace_id.

**player_sport_profiles**
- FK: (workspace_id, player_id) → players(workspace_id, id)
- UNIQUE: (workspace_id, player_id, sport_code)

**player_ratings**
- FK: (workspace_id, player_id) → players(workspace_id, id)
- UNIQUE: (workspace_id, player_id, sport_code, match_format)
- Additional unique reference key: (workspace_id, player_id, sport_code, match_format, id)

**rating_adjustments**
- FK: (workspace_id, player_rating_id) → player_ratings(workspace_id, id)
- No cross-Workspace adjustment history.

### 4.3. Venue, Court and grants

**venues**
- PK: id
- FK: workspace_id → sports_workspaces.id
- UNIQUE: (workspace_id, id)

**courts**
- PK: id
- FK: (venue_workspace_id, venue_id) → venues(workspace_id, id)
- UNIQUE: (venue_id, id)
- Court ownership is inherited from Venue; no independent Workspace transfer.

**venue_access_grants**
- PK: id
- FK: (owner_workspace_id, venue_id) → venues(workspace_id, id)
- FK: grantee_workspace_id → sports_workspaces.id
- UNIQUE: (grantee_workspace_id, venue_id, id)
- Fields include scope_kind, status, valid_from, valid_until, revoked_at, version and audit actor references.
- CHECK: scope_kind in VENUE_WIDE, SELECTED_COURTS
- CHECK: valid_until > valid_from
- Grant rows are retained after revocation; never hard-delete rows referenced by historical Sessions.

**venue_access_grant_permissions**
- FK: (grantee_workspace_id, venue_id, grant_id) → venue_access_grants(grantee_workspace_id, venue_id, id)
- UNIQUE: (grant_id, permission_code)
- Permission codes are a fixed catalog: VENUE_READ, COURT_READ, SESSION_CREATE, COURT_ALLOCATE.

**venue_access_grant_courts**
- FK: (grantee_workspace_id, venue_id, grant_id) → venue_access_grants
- FK: (venue_id, court_id) → courts(venue_id, id)
- UNIQUE: (grantee_workspace_id, venue_id, grant_id, court_id)
- Venue-wide grants have one access row for every current Court and receive rows for newly created Courts while the grant is active.
- Selected-Court grants contain only explicitly selected Court IDs.

### 4.4. Session and participants

**sessions**
- PK: id
- FK: workspace_id → sports_workspaces.id
- UNIQUE: (workspace_id, id)
- FK: (workspace_id, venue_id, venue_access_grant_id) → venue_access_grants(grantee_workspace_id, venue_id, id)
- UNIQUE reference key: (workspace_id, id, venue_id, venue_access_grant_id)

The referenced grant row records the Venue access basis used when the Session was created. Its current time validity is checked transactionally, not by the FK.

**session_participants**
- FK: (workspace_id, session_id) → sessions(workspace_id, id)
- FK: (workspace_id, player_id) → players(workspace_id, id)
- UNIQUE: (workspace_id, session_id, id, player_id)
- UNIQUE: (workspace_id, session_id, player_id)
- Preserve participant IDs and personal access tokens during migration.

This prevents a Session in Workspace A from adding a Player profile owned by Workspace B.

**session_courts**
- FK: (workspace_id, session_id, venue_id, venue_access_grant_id) → sessions(workspace_id, id, venue_id, venue_access_grant_id)
- FK: (venue_id, court_id) → courts(venue_id, id)
- FK: (workspace_id, venue_id, venue_access_grant_id, court_id) → venue_access_grant_courts(grantee_workspace_id, venue_id, grant_id, court_id)
- UNIQUE: (workspace_id, session_id, id)
- UNIQUE: (workspace_id, session_id, court_id)

This enforces same Session, same Venue and Court availability under the recorded grant. Current grant status and permission are still checked in the write transaction.

### 4.5. Match and MatchPlan

**matches**
- FK: (workspace_id, session_id) → sessions(workspace_id, id)
- FK: (workspace_id, session_id, session_court_id) → session_courts(workspace_id, session_id, id)
- UNIQUE: (workspace_id, session_id, id, session_court_id)

**match_participants**
- Carries workspace_id, session_id, match_id, session_participant_id and player_id.
- FK: (workspace_id, session_id, match_id) → matches(workspace_id, session_id, id)
- FK: (workspace_id, session_id, session_participant_id, player_id) → session_participants(workspace_id, session_id, id, player_id)
- UNIQUE: (workspace_id, session_id, match_id, session_participant_id)
- UNIQUE: (workspace_id, session_id, match_id, team_side, team_slot)

The player_id copy is deliberate denormalization to make the MatchParticipant-to-Player consistency enforceable by a composite FK. The write service must populate it from the referenced SessionParticipant, never from the request body.

**match_plans**
- FK: (workspace_id, session_id) → sessions
- FK: (workspace_id, session_id, session_court_id) → session_courts
- FK: (workspace_id, session_id, started_match_id) → matches where started_match_id is not null
- UNIQUE: (workspace_id, session_id, id)

**match_plan_participants**
- FK: (workspace_id, session_id, match_plan_id) → match_plans
- FK: (workspace_id, session_id, session_participant_id) → session_participants
- UNIQUE: (workspace_id, session_id, match_plan_id, session_participant_id)
- UNIQUE: (workspace_id, session_id, match_plan_id, team_side, team_slot)

### 4.6. RatingEvent / PlayerRating / Match

**rating_events** carries:
- workspace_id
- session_id
- match_id
- match_participant reference
- session_participant_id
- player_id
- player_rating_id
- sport_code
- match_format
- result_version
- before/after values and algorithm_version

Required FKs:
- (workspace_id, player_id, sport_code, match_format, player_rating_id) → player_ratings(workspace_id, player_id, sport_code, match_format, id)
- (workspace_id, session_id, match_id, session_participant_id, player_id) → match_participants(workspace_id, session_id, match_id, session_participant_id, player_id)

This proves that the RatingEvent Player is the Player who participated in the same Workspace Match, and that the referenced PlayerRating belongs to that Player in that Workspace.

Required uniqueness:
- (workspace_id, match_id, result_version, player_rating_id)

A RatingEvent must not connect a Workspace A PlayerRating to a Workspace B Match.

### 4.7. FinancePayment / SessionParticipant

**session_finances**
- PK or unique key: (workspace_id, session_id)
- FK: (workspace_id, session_id) → sessions(workspace_id, id)

**session_finance_participant_payments**
- PK: (workspace_id, session_id, session_participant_id)
- FK: (workspace_id, session_id) → session_finances
- FK: (workspace_id, session_id, session_participant_id) → session_participants
- Existing amount constraints remain: amount_owed >= 0, amount_paid >= 0, amount_paid <= amount_owed.

### 4.8. TurnCall / Player / SessionParticipant

Proposed TurnCall tenant columns:
- workspace_id
- session_id
- match_id
- session_participant_id
- player_id
- session_court_id

Required FKs:
- (workspace_id, session_id, match_id, session_court_id) → matches(workspace_id, session_id, id, session_court_id)
- (workspace_id, session_id, match_id, session_participant_id, player_id) → match_participants
- (workspace_id, session_id, session_participant_id, player_id) → session_participants
- If the existing court_id snapshot remains, validate it against the Court reached through session_court_id. Prefer deriving it rather than accepting independent input.

This closes the current V10.1 gap where Match, Session, Participant, Player and Court are separate independent FKs and their combined relationship is not enforced.

### 4.9. SessionAuditEvent

**session_audit_events**
- Carries workspace_id and session_id.
- FK: (workspace_id, session_id) → sessions(workspace_id, id)
- Optional actor_membership_id FK: (workspace_id, actor_membership_id) → workspace_memberships(workspace_id, id)
- System and legacy events may have a null membership reference and an explicit actor_type.
- Preserve an immutable actor snapshot/reference for historical attribution.
- Never store raw JWT, refresh token or Player capability token.

### 4.10. PlayerPushSubscription

**sports_private.player_push_subscriptions**
- Carries workspace_id, session_id and session_participant_id.
- FK: (workspace_id, session_id, session_participant_id) → session_participants
- Existing endpoint uniqueness remains a transport-level constraint; it is not an identity key.
- A subscription cannot be reassigned to a different Workspace participant by request input.

## 5. Constraints that require transaction-level authorization

A foreign key proves a stable relationship; it cannot prove that a grant is active at the current instant.

For Session creation and Court allocation, the service transaction must:

1. Resolve the authenticated Workspace Membership.
2. Load the persisted Venue and owner Workspace.
3. Load the exact VenueAccessGrant for the grantee Workspace.
4. Lock the grant row using SELECT FOR UPDATE or an equivalent serialization strategy.
5. Verify status ACTIVE, valid_from <= transaction time < valid_until, not revoked, and required permission.
6. Verify the grant scope includes the requested Court.
7. Verify the Session planned interval is within the permitted grant interval.
8. Create Session or SessionCourt using the grant ID snapshot.
9. Commit the operation atomically.

Grant revocation must lock the same grant row before changing status. This serializes grant revocation against Session creation and Court allocation.

The FK remains valid after revocation because the grant row is retained. New writes are denied by the transactional time/status check.

## 6. Source evidence

Sports migration references:
- V1: Player, PlayerSportProfile, Venue and Court.
- V2: Session, SessionParticipant and SessionCourt.
- V3: Match and MatchParticipant.
- V4: PlayerRating and RatingEvent.
- V5: MatchPlan and MatchPlanParticipant composite Session FKs.
- V10: private PlayerPushSubscription.
- V10.1: TurnCall.
- V11: global partial unique phone index.
- V13: SessionFinance.
- V15: SessionAuditEvent.
- V16: composite Session/Participant FinancePayment FK.
- V17: global ShuttleCatalogPreset.
- V18: shuttle inventory snapshot.

Relevant source classes include PlayerEntity, PlayerSportProfileEntity, SessionParticipantEntity, SessionCourtEntity, MatchParticipantEntity, MatchPlanParticipantEntity, PlayerRatingEntity, RatingEventEntity, PlayerRatingAdjustmentEntity, CompletedMatchRatingEvidenceReaderAdapter and RatingProcessingService.

## 7. Status and non-execution

All schema names, keys and constraints in this document are logical proposals. No migration SQL has been created or applied. No database was queried or modified. V19 does not exist as a result of this task.
