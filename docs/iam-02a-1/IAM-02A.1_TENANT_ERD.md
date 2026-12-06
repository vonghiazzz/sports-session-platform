# IAM-02A.1 — Multi-Tenant Logical ERD & PostgreSQL Integrity

**Status:** LOGICAL DESIGN REFINED / PM FINAL REVIEW REQUIRED
**Classification:** DESIGN ONLY — NOT EXECUTABLE SQL
**Sports baseline:** d52adf6eafb76027a32e5c1238024e48305f452f / Flyway V18

## 1. Design rules

1. Every tenant-owned root has a non-null workspace_id.
2. Child rows connecting tenant-owned aggregates carry workspace_id and the parent IDs required to enforce same-tenant references.
3. Every composite FK must reference an exact PRIMARY KEY or UNIQUE candidate-key tuple in the exact same column order. A superset or subset is not sufficient.
4. Venue ownership is distinct from Session ownership. A Session uses either its own Workspace Venue or a borrowed Venue under a grant.
5. A Venue grant does not transfer Venue ownership or expose the Venue owner's Session data.
6. Time-dependent grant validity is enforced transactionally; a foreign key cannot prove a grant is currently active.
7. EOP identity references are external. No cross-database foreign keys to EOP.
8. Request-supplied Workspace IDs, Venue IDs, Court IDs or grant IDs are selectors only, never authorization evidence.

## 2. Logical ERD

    EOP identity (issuer/subject contract BLOCKED)
                    |
                    v
    SPORTS_WORKSPACE ---- WORKSPACE_MEMBERSHIP
          |                    |
          |                    +-- INVITATION
          |                    +-- PERMISSION_OVERRIDE
          |
          +-- PLAYER ---- PLAYER_SPORT_PROFILE
          |      |
          |      +------ PLAYER_RATING ---- RATING_EVENT
          |                         |
          |                         +------- RATING_ADJUSTMENT
          |
          +-- VENUE ---- COURT
          |      |
          |      +---- VENUE_ACCESS_GRANT
          |                 +-- GRANT_PERMISSION
          |                 +-- GRANT_COURT
          |
          +-- SESSION (one owning Workspace)
                 +-- SESSION_PARTICIPANT ---- PLAYER (same Workspace)
                 +-- SESSION_COURT --------- COURT (own or granted)
                 +-- MATCH ---- MATCH_PARTICIPANT
                 +-- MATCH_PLAN ---- MATCH_PLAN_PARTICIPANT
                 +-- SESSION_FINANCE ---- FINANCE_PAYMENT
                 +-- RATING_EVENT (through Match participant)
                 +-- TURN_CALL
                 +-- SESSION_AUDIT_EVENT
                 +-- PLAYER_PUSH_SUBSCRIPTION (through participant)

## 3. Tenant ID placement

| Entity/table | Tenant placement | Rule |
|---|---|---|
| sports_workspaces | Primary key | Tenant root |
| workspace_memberships | workspace_id | Membership is local |
| workspace_invitations | workspace_id | Invitation is local |
| permission_overrides | workspace_id | Membership-local override |
| players | workspace_id | One profile per Workspace |
| player_identity_links | workspace_id + player_id | Optional future link to verified EOP identity; no global Player identity |
| player_sport_profiles | workspace_id + player_id | Same Workspace Player |
| player_ratings | workspace_id + player_id | Workspace-local Rating |
| rating_events | workspace_id + Session/Match/Participant/Rating IDs | Same Workspace evidence |
| rating_adjustments | workspace_id + player_rating_id | Inherits Rating owner |
| venues | workspace_id | Exactly one owner |
| courts | venue_workspace_id + venue_id | Inherits Venue owner |
| venue_access_grants | owner_workspace_id + grantee_workspace_id + venue_id | Explicit cross-Workspace use |
| grant permissions/courts | grantee + owner + Venue + grant | Grant-local scope |
| sessions | workspace_id + venue owner + optional grant | Session owner may differ from Venue owner |
| session_participants | workspace_id + session_id + player_id | Session and Player same Workspace |
| session_courts | workspace_id + session + Venue + optional grant + Court | Own or borrowed Venue path |
| matches | workspace_id + session_id | Inherits Session |
| match_participants | workspace_id + session + match + participant + player | Same Match/Session/Player |
| match_plans | workspace_id + session_id | Inherits Session |
| match_plan_participants | workspace_id + plan + session participant | Same Session |
| session_finances | workspace_id + session_id | Inherits Session |
| session_finance_participant_payments | workspace_id + session + participant | Same Session |
| session_finance_shuttle_items | workspace_id + session_id | Inherits Finance Session |
| turn_calls | workspace_id + session + match + participant + player + session_court | Same Match/Participant |
| session_audit_events | workspace_id + session_id | Inherits Session |
| player_push_subscriptions | workspace_id + session + participant | Inherits participant |
| system shuttle presets | scope_type=SYSTEM, workspace_id NULL | Global read-only |
| custom shuttle presets | scope_type=WORKSPACE, workspace_id NOT NULL | Workspace-owned |

## 4. Exact candidate keys

The following candidate keys are required before the corresponding composite FKs are declared. A referenced tuple below must match one listed candidate key exactly, including order.

| Parent relation | Exact PRIMARY KEY / UNIQUE candidate key |
|---|---|
| sports_workspaces | PK (id) |
| workspace_memberships | PK (id); UNIQUE (workspace_id, id) |
| players | PK (id); UNIQUE (workspace_id, id) |
| player_identity_links | PK (id); partial UNIQUE active (workspace_id, player_id); no uniqueness on EOP subject |
| player_sport_profiles | PK (id); UNIQUE (workspace_id, player_id, sport_code) |
| player_ratings | PK (id); UNIQUE (workspace_id, id); UNIQUE (workspace_id, player_id, sport_code, match_format); UNIQUE (workspace_id, player_id, sport_code, match_format, id) |
| venues | PK (id); UNIQUE (workspace_id, id) |
| courts | PK (id); UNIQUE (venue_workspace_id, venue_id, id) |
| venue_access_grants | PK (id); UNIQUE (grantee_workspace_id, owner_workspace_id, venue_id, id) |
| venue_access_grant_courts | PK (id); UNIQUE (grantee_workspace_id, owner_workspace_id, venue_id, grant_id, court_id) |
| sessions | PK (id); UNIQUE (workspace_id, id); UNIQUE (workspace_id, id, venue_id, venue_owner_workspace_id); UNIQUE (workspace_id, id, venue_access_grant_id); UNIQUE (workspace_id, id, venue_id, venue_owner_workspace_id, venue_access_grant_id) |
| session_participants | PK (id); UNIQUE (workspace_id, session_id, id); UNIQUE (workspace_id, session_id, id, player_id); UNIQUE (workspace_id, session_id, player_id) |
| session_courts | PK (id); UNIQUE (workspace_id, session_id, id); UNIQUE (workspace_id, session_id, court_id) |
| matches | PK (id); UNIQUE (workspace_id, session_id, id); UNIQUE (workspace_id, session_id, id, session_court_id) |
| match_participants | PK (id); UNIQUE (workspace_id, session_id, match_id, session_participant_id); UNIQUE (workspace_id, session_id, match_id, session_participant_id, player_id); UNIQUE (workspace_id, session_id, match_id, team_side, team_slot) |
| match_plans | PK (id); UNIQUE (workspace_id, session_id, id) |
| session_finances | PK (workspace_id, session_id) |
| session_finance_participant_payments | PK (workspace_id, session_id, session_participant_id) |
| session_finance_shuttle_items | PK (id); UNIQUE (workspace_id, session_id, id) |
| rating_events | PK (id); UNIQUE (workspace_id, match_id, result_version, player_rating_id) |
| session_audit_events | PK (id) |
| sports_private.player_push_subscriptions | PK (id); endpoint uniqueness remains a transport constraint |
| sports_private.turn_calls | PK (id) |

The candidate keys on session_participants, matches, match_participants and player_ratings intentionally include the exact tuples used by downstream FKs. They are not interchangeable with a different tuple containing more or fewer columns.

## 5. Exact FK validation matrix

Each child tuple below references the exact parent candidate key shown in Section 4.

| Child relation / FK columns | Parent relation / referenced tuple | Parent candidate key |
|---|---|---|
| workspace_memberships (workspace_id) | sports_workspaces (id) | PK (id) |
| workspace_invitations (workspace_id, invited_by_membership_id) | workspace_memberships (workspace_id, id) | UNIQUE exact |
| permission_overrides (workspace_id, membership_id) | workspace_memberships (workspace_id, id) | UNIQUE exact |
| players (workspace_id) | sports_workspaces (id) | PK exact |
| player_sport_profiles (workspace_id, player_id) | players (workspace_id, id) | UNIQUE exact |
| player_ratings (workspace_id, player_id) | players (workspace_id, id) | UNIQUE exact |
| rating_adjustments (workspace_id, player_rating_id) | player_ratings (workspace_id, id) | UNIQUE exact |
| player_identity_links (workspace_id, player_id) | players (workspace_id, id) | UNIQUE exact |
| venues (workspace_id) | sports_workspaces (id) | PK exact |
| courts (venue_workspace_id, venue_id) | venues (workspace_id, id) | UNIQUE exact |
| venue_access_grants (owner_workspace_id, venue_id) | venues (workspace_id, id) | UNIQUE exact |
| venue_access_grants (grantee_workspace_id) | sports_workspaces (id) | PK exact |
| grant_permissions (grantee_workspace_id, owner_workspace_id, venue_id, grant_id) | venue_access_grants (grantee_workspace_id, owner_workspace_id, venue_id, id) | UNIQUE exact |
| grant_courts (grantee_workspace_id, owner_workspace_id, venue_id, grant_id) | venue_access_grants (grantee_workspace_id, owner_workspace_id, venue_id, id) | UNIQUE exact |
| grant_courts (owner_workspace_id, venue_id, court_id) | courts (venue_workspace_id, venue_id, id) | UNIQUE exact |
| sessions (workspace_id) | sports_workspaces (id) | PK exact |
| sessions (venue_owner_workspace_id, venue_id) | venues (workspace_id, id) | UNIQUE exact |
| sessions (workspace_id, venue_owner_workspace_id, venue_id, venue_access_grant_id) | venue_access_grants (grantee_workspace_id, owner_workspace_id, venue_id, id) | UNIQUE exact; applies to borrowed path when grant ID is non-NULL |
| session_participants (workspace_id, session_id) | sessions (workspace_id, id) | UNIQUE exact |
| session_participants (workspace_id, player_id) | players (workspace_id, id) | UNIQUE exact |
| session_courts (workspace_id, session_id, venue_id, venue_owner_workspace_id) | sessions (workspace_id, id, venue_id, venue_owner_workspace_id) | UNIQUE exact; always applies to own and borrowed paths |
| session_courts (workspace_id, session_id, venue_access_grant_id) | sessions (workspace_id, id, venue_access_grant_id) | UNIQUE exact; borrowed path only when grant ID is non-NULL |
| session_courts (venue_owner_workspace_id, venue_id, court_id) | courts (venue_workspace_id, venue_id, id) | UNIQUE exact |
| session_courts (workspace_id, venue_owner_workspace_id, venue_id, venue_access_grant_id, court_id) | grant_courts (grantee_workspace_id, owner_workspace_id, venue_id, grant_id, court_id) | UNIQUE exact; applies to borrowed path when grant ID is non-NULL |
| matches (workspace_id, session_id) | sessions (workspace_id, id) | UNIQUE exact |
| matches (workspace_id, session_id, session_court_id) | session_courts (workspace_id, session_id, id) | UNIQUE exact |
| match_participants (workspace_id, session_id, match_id) | matches (workspace_id, session_id, id) | UNIQUE exact |
| match_participants (workspace_id, session_id, session_participant_id, player_id) | session_participants (workspace_id, session_id, id, player_id) | UNIQUE exact |
| match_plans (workspace_id, session_id) | sessions (workspace_id, id) | UNIQUE exact |
| match_plans (workspace_id, session_id, session_court_id) | session_courts (workspace_id, session_id, id) | UNIQUE exact |
| match_plans (workspace_id, session_id, started_match_id) | matches (workspace_id, session_id, id) | UNIQUE exact; nullable when no Match started |
| match_plan_participants (workspace_id, session_id, match_plan_id) | match_plans (workspace_id, session_id, id) | UNIQUE exact |
| match_plan_participants (workspace_id, session_id, session_participant_id) | session_participants (workspace_id, session_id, id) | UNIQUE exact |
| rating_events (workspace_id, player_id, sport_code, match_format, player_rating_id) | player_ratings (workspace_id, player_id, sport_code, match_format, id) | UNIQUE exact |
| rating_events (workspace_id, session_id, match_id, session_participant_id, player_id) | match_participants (workspace_id, session_id, match_id, session_participant_id, player_id) | UNIQUE exact |
| session_finances (workspace_id, session_id) | sessions (workspace_id, id) | UNIQUE exact |
| finance_payments (workspace_id, session_id) | session_finances (workspace_id, session_id) | PK exact |
| session_finance_shuttle_items (workspace_id, session_id) | session_finances (workspace_id, session_id) | PK exact |
| finance_payments (workspace_id, session_id, session_participant_id) | session_participants (workspace_id, session_id, id) | UNIQUE exact / payment PK exact |
| turn_calls (workspace_id, session_id, match_id) | matches (workspace_id, session_id, id) | UNIQUE exact |
| turn_calls (workspace_id, session_id, match_id, session_court_id) | matches (workspace_id, session_id, id, session_court_id) | UNIQUE exact |
| turn_calls (workspace_id, session_id, match_id, session_participant_id, player_id) | match_participants (workspace_id, session_id, match_id, session_participant_id, player_id) | UNIQUE exact |
| turn_calls (workspace_id, session_id, session_participant_id, player_id) | session_participants (workspace_id, session_id, id, player_id) | UNIQUE exact |
| session_audit_events (workspace_id, session_id) | sessions (workspace_id, id) | UNIQUE exact |
| session_audit_events (workspace_id, actor_membership_id) | workspace_memberships (workspace_id, id) | UNIQUE exact; nullable for legacy/system actors |
| player_push_subscriptions (workspace_id, session_id, session_participant_id) | session_participants (workspace_id, session_id, id) | UNIQUE exact |
| custom_shuttle_presets (workspace_id) | sports_workspaces (id) | PK exact |

This table is the FK/candidate-key reconciliation checklist. Any future schema proposal that changes a child tuple must update the exact parent candidate key and this matrix together.

## 6. Own-Venue and borrowed-Venue Session paths

### 6.1. Session ownership fields

Logical sessions fields:
- workspace_id — Session owner.
- venue_id.
- venue_owner_workspace_id.
- venue_access_grant_id — nullable.
- Existing Session business fields.

The Venue owner is always resolved from the persisted Venue. It is not accepted from the request.

### 6.2. Exactly-one-path invariant

A Session must satisfy exactly one of these paths:

| Path | Required relationship | Grant |
|---|---|---|
| Own Venue | sessions.workspace_id = sessions.venue_owner_workspace_id | venue_access_grant_id IS NULL |
| Borrowed Venue | sessions.workspace_id <> sessions.venue_owner_workspace_id | venue_access_grant_id IS NOT NULL, and the grant's grantee is Session Workspace and owner is Venue owner |

Logical CHECK invariant:

    (workspace_id = venue_owner_workspace_id AND venue_access_grant_id IS NULL)
    OR
    (workspace_id <> venue_owner_workspace_id AND venue_access_grant_id IS NOT NULL)

The Venue FK (venue_owner_workspace_id, venue_id) always applies. The grant FK applies to the borrowed path; PostgreSQL MATCH SIMPLE skips the composite FK when the nullable grant ID is NULL. The CHECK prevents using NULL on a borrowed path or a grant on an own-Venue path.

### 6.3. SessionCourt repeats the path

session_courts carries:
- workspace_id
- session_id
- venue_id
- venue_owner_workspace_id
- venue_access_grant_id
- court_id

It uses two Session FKs: a non-null owner/Venue FK that always applies, and a nullable grant-ID FK that applies only to borrowed use. It also references the Court candidate key and, for borrowed use, the exact grant-Court candidate key. This avoids PostgreSQL MATCH SIMPLE skipping the only Session FK when grant_id is NULL on the own-Venue path.

The same exactly-one-path CHECK applies. This ensures a SessionCourt cannot silently switch to another Venue, owner or grant.

### 6.4. Permission checks

Own Venue:
- Caller must have Workspace permission to create/manage Session.
- Venue and Court must belong to the same Workspace.
- No VenueAccessGrant is created or required.

Borrowed Venue:
- Active grant must contain SESSION_CREATE before Session creation.
- Active grant must contain COURT_ALLOCATE before Court allocation.
- VENUE_READ and COURT_READ are independent and do not imply creation/allocation.
- Session is owned by the grantee Workspace.
- Owner Workspace Sessions, roster, Rating and Finance remain invisible.

## 7. RatingEvent, Finance, TurnCall and Audit consistency

### 7.1. RatingEvent

rating_events must carry Workspace, Session, Match, SessionParticipant, Player, PlayerRating, Sport and MatchFormat references.

The exact FKs in Section 5 prove:
- The PlayerRating belongs to the same Workspace-local Player.
- The MatchParticipant belongs to the same Workspace Match.
- The participant Player equals the Rating Player.

### 7.2. FinancePayment

session_finances uses composite key (workspace_id, session_id). session_finance_participant_payments uses composite primary key (workspace_id, session_id, session_participant_id). session_finance_shuttle_items also carries workspace_id and session_id and references the exact session_finances candidate key.

This preserves the V16 relationship that a payment belongs to a participant in the same Session, while adding Workspace consistency.

### 7.3. TurnCall

The existing V10.1 schema independently references Match, Session, Participant, Player and Court. The future logical model adds Workspace and SessionCourt references so the same Match, SessionParticipant and Player are enforced together.

Prefer session_court_id and derive Court through SessionCourt. If a denormalized Court snapshot is retained for delivery, it must be validated against the referenced SessionCourt; it is not an independent authority.

### 7.4. SessionAuditEvent

Audit inherits Workspace from Session. An authenticated actor membership, when present, must belong to the same Workspace. Legacy/system events may have no membership and must retain an explicit actor type. Never store raw JWT, refresh token or Player capability token.

### 7.5. PlayerPushSubscription

Push subscription inherits ownership through SessionParticipant. Preserve participant association only after secret-handling review. Endpoint, p256dh and auth are private subscription material, not Player identity.

## 8. Venue-wide Court creation and revocation concurrency

A normal FK cannot serialize a Venue-wide grant against Court creation or grant revocation.

Proposed universal lock order for operations touching Venue scope:
1. Lock the Venue row.
2. Lock relevant VenueAccessGrant rows in ascending grant ID.
3. Lock the Session row if the operation also changes Session state.
4. Insert/update SessionCourt or Court rows.

All of the following must use the same order:
- Create Court.
- Create/activate/update/revoke Venue grant.
- Add/remove Court from Selected-Court grant.
- Allocate Court to Session.
- Start a borrowed-Venue PLANNED Session.

Court creation transaction:
1. Lock Venue.
2. Verify Venue owner and permission.
3. Insert Court.
4. Select ACTIVE Venue-wide grants under the locked Venue, ordered by grant ID.
5. Lock those grant rows in the same order.
6. Insert the new Court into each active Venue-wide grant's grant-Court set.
7. Commit Court and grant-Court rows atomically.

Grant activation transaction:
1. Lock Venue.
2. Lock grant row.
3. Populate grant-Court rows for all current Courts if Venue-wide.
4. Activate grant and increment grant_version.
5. Commit atomically.

Grant revocation transaction:
1. Lock Venue.
2. Lock grant row.
3. Set REVOKED, record actor/time/reason and increment grant_version.
4. Commit.

Because every grant lifecycle operation and Court creation serializes on the Venue row, no new Venue-wide grant can appear unnoticed while Court creation enumerates active grants. If Court creation wins, it adds the Court before revocation; if revocation wins, the Court is not added to the revoked grant.

Court allocation locks Venue, then grant, then Session and verifies the current grant version/permission. SessionCourt stores grant ID and grant_version_at_allocation as historical evidence.

## 9. Time-dependent authorization boundary

A composite FK proves stable ownership relationships, not current grant validity.

For borrowed Session creation, Court allocation and Session start:
- Lock Venue first.
- Lock exact grant row.
- Check status ACTIVE.
- Check valid_from <= now < valid_until.
- Check revoked_at IS NULL.
- Check the required independent permission.
- Check Court scope.
- Check the planned Session interval does not exceed grant validity.
- Persist grant reference/version with Session/SessionCourt.
- Commit atomically.

Revocation uses the same lock order. This prevents a grant from being revoked concurrently between authorization and resource creation.

## 10. Source evidence

Verified current Sports source/migration evidence:
- V1: Player, PlayerSportProfile, Venue, Court.
- V2: Session, SessionParticipant, SessionCourt.
- V3: Match, MatchParticipant.
- V4: PlayerRating, RatingEvent.
- V5: MatchPlan and MatchPlanParticipant composite Session keys.
- V8: raw Participant personal access token.
- V10: private Player Push Subscription.
- V10.1: TurnCall with independent FKs.
- V11: global partial unique phone index.
- V13: SessionFinance.
- V15: SessionAuditEvent.
- V16: SessionFinanceParticipantPayment with (session_id, session_participant_id) PK/FK.
- V17: ShuttleCatalogPreset.
- V18: shuttle inventory snapshot.

Relevant source classes:
- SessionParticipantEntity
- SessionCourtEntity
- MatchEntity
- MatchParticipantEntity
- MatchPlanParticipantEntity
- PlayerRatingEntity
- RatingEventEntity
- PlayerRatingAdjustmentEntity
- TurnCallRepository
- SessionFinanceRepository
- SessionFinanceResponse

## 11. Decision status

| Decision | Status |
|---|---|
| Tenant_id on every tenant-owned root/child needed for integrity | PROPOSED |
| Exact candidate keys in Section 4 | PROPOSED |
| Exact FK matrix in Section 5 | PROPOSED |
| Own-Venue path with no grant | ACCEPTED POLICY / KEY DESIGN PROPOSED |
| Borrowed-Venue path with explicit grant | ACCEPTED POLICY / KEY DESIGN PROPOSED |
| Exactly-one-path invariant | PROPOSED |
| Composite FK plus transaction-level time checks | PROPOSED |
| Venue-first lock ordering | PROPOSED |
| MatchParticipant player_id denormalization for exact FK | PROPOSED |
| TurnCall session_court_id instead of independent Court authority | PROPOSED |
| Player/Rating isolation | ACCEPTED |
| No cross-Workspace Session sharing | ACCEPTED |

## 12. Non-execution

All names, keys and FKs are logical design requirements, not executable SQL. No V19 SQL was created, no database was queried or changed, and no migration was run.
