# Sports Venue & Court Relationship Map — TEAM B

**Baseline:** main@d52adf6eafb76027a32e5c1238024e48305f452f  
**Mode:** READ-ONLY source/migration inspection.

## 1. Finding summary

- **VERIFIED:** Venue is a global root with no Workspace, Host or owner reference.
- **VERIFIED:** Court belongs to Venue through courts.venue_id; Court name is unique only within Venue.
- **VERIFIED:** Session belongs to Venue through sessions.venue_id; SessionCourt links Session and Court through independent FKs.
- **VERIFIED:** Application code validates SessionCourt Court belongs to the Session's Venue.
- **VERIFIED:** Database constraints do not enforce the combined Session -> Venue -> Court relationship.
- **UNKNOWN:** Real Venue owner, Session operator/owner, Venue sharing agreements and historical borrowed-Venue use.

## 2. Current relationship graph

    venues
       |
       +-- courts
       |
       +-- sessions
              |
              +-- session_courts ---- courts
                     |
                     +-- matches
                     |      +-- match_participants
                     |
                     +-- match_plans
                            +-- match_plan_participants

A Venue can have many Courts and many Sessions. A Session can allocate multiple SessionCourts. A Match and MatchPlan reference SessionCourt.

## 3. Schema constraints

### 3.1 Venue and Court

V1:
- venues.id PK.
- No owner/Workspace FK.
- courts.id PK.
- courts.venue_id -> venues.id.
- Unique venue_id/name.
- No global Venue-name unique constraint.

Evidence: V1__create_player_and_venue.sql:35-59.

VenueEntity has id/name/locationText/active/timestamps only (VenueEntity.java:12-32). CourtEntity has id/venueId/name/sportCode/active/timestamps (CourtEntity.java:15-39).

### 3.2 Session and SessionCourt

V2:
- sessions.id PK; venue_id -> venues.id.
- session_courts.id PK; session_id -> sessions.id; court_id -> courts.id.
- Unique session_id/court_id.

Evidence: V2__create_session_runtime.sql:1-48, 120-142.

V5 adds unique candidate session_courts.id/session_id for MatchPlan composite FK (V5__create_match_plan_queue.sql:1-5).

### 3.3 Match

V3:
- matches.session_id -> sessions.id.
- matches.session_court_id -> session_courts.id.
- These are independent FKs; no composite FK verifies that the SessionCourt belongs to the same Session.
- Partial unique index allows one Match with status PLAYING per SessionCourt.

Evidence: V3__create_match_runtime.sql:1-23, 98-102.

### 3.4 MatchPlan

V5:
- MatchPlan references SessionCourt through composite session_court_id/session_id -> session_courts(id, session_id).
- MatchPlanParticipant references MatchPlan and SessionParticipant through composite Session keys.

Evidence: V5__create_match_plan_queue.sql:20-27, 64-85.

**VERIFIED:** MatchPlan has stronger same-Session Court/participant integrity than the original SessionCourt and Match relationships.

## 4. Current application validation

VenueService:
- Creates Venue without owner/actor ID.
- Lists all Venues globally.
- Creates Court under a Venue.
- Lists Courts by Venue.
Evidence: VenueService.java:25-82.

SessionService.createSession:
- Loads Venue by ID.
- Checks active flag.
- Creates Session with Venue ID and Session details.
- No owner/Workspace is persisted.
Evidence: SessionService.java:90-120.

SessionService.addCourt:
- Loads Session, Court and Venue.
- Checks Venue and Court active.
- Checks court.venueId == session.venueId.
- Saves SessionCourt.
Evidence: SessionService.java:496-588.

VenueLookupAdapter.requireVenue and CourtLookupAdapter.requireCourt load by UUID without owner context (VenueLookupAdapter.java:10-28; CourtLookupAdapter.java:10-30).

## 5. Ownership and sharing

**VERIFIED:** Source and migrations do not identify who owns a Venue or who owns a Session. The Venue ID in Session does not prove that Session owner and Venue owner are the same person or organization.

**UNKNOWN:** Which existing Sessions were created by the Venue operator, by a Host renting the Venue, or under an informal arrangement.

**INFERRED:** Venue ownership and Session ownership must be treated as separate future concepts. A future borrowed-Venue model must preserve one Session owner while recording a separate Venue owner and explicit grant evidence. This is a proposal, not a current capability.

## 6. Future own-Venue vs borrowed-Venue paths (proposal only)

| Path | Future ownership evidence required | Current support |
|---|---|---|
| Own Venue | Session Workspace equals confirmed Venue owner Workspace | No Workspace fields today |
| Borrowed Venue | Session Workspace differs from Venue owner; explicit grant authorizes Venue/Court use | No grant table/API today |

Do not derive Venue owner from:
- Session creator assumptions.
- Venue name/location.
- Session title.
- Player phone/name/PlayerCode.
- UUID or creation timestamp.
- A Host URL or browser tab.

Do not infer historical grant from a Court being allocated to a Session.

## 7. Venue/Court data loss and integrity risks

1. Owner unknown: no direct Venue owner field.
2. Session owner unknown: no Host/Workspace reference in Session.
3. Court ownership inherited: Court cannot be assigned independently from Venue without changing the model.
4. Composite integrity gap: SessionCourt FKs do not enforce Court Venue equals Session Venue at database level.
5. Match integrity gap: Match FKs do not enforce SessionCourt belongs to Match Session.
6. Legacy ambiguity: a Venue may be used by Sessions created by multiple operators; actual population is unknown.
7. Audit gap: Venue/Court create/update operations are not included in V15 SessionAudit triggers.

## 8. Required future preflight

With separately approved read-only data access:
- Venue and Court counts.
- Sessions per Venue.
- Venue with no Session.
- SessionCourt whose Court Venue differs from Session Venue.
- Match whose SessionCourt belongs to another Session.
- Venue/Court active/inactive status.
- External owner attestation for each Venue.
- External operator/owner attestation for each Session.
- Evidence of historical cross-operator use.

No ownership migration, grant, schema or application behavior was created in this task.
