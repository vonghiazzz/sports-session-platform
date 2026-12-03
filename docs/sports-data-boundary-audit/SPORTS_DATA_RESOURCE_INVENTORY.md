# Sports Data Resource Inventory — TEAM B

**Task:** Issue #104 — SPORTS-EOP-PARALLEL-02 / TEAM B  
**Audit mode:** READ-ONLY source and migration inspection  
**Baseline:** main@d52adf6eafb76027a32e5c1238024e48305f452f  
**Schema:** Flyway V1–V18 (20 migration files; V9.1 and V10.1 included)  
**Status:** SOURCE INVENTORY COMPLETE / PRODUCTION OWNERSHIP UNKNOWN  
**Date:** 2026-12-03

## 1. Executive result

**VERIFIED:** The current Sports schema has no Workspace, tenant, Host owner, Venue owner or authenticated actor foreign key on any listed business root. The persistence model is global at the database level. UUID identifiers, PlayerCode, participant codes, phone number, Session ID and capability token are not Workspace ownership evidence.

**VERIFIED:** The 20 Flyway files V1–V18 create or alter 21 persistent tables across the public schema and sports_private.

**UNKNOWN:** Actual production row counts, real Player overlap across Sessions, actual Venue/Session ownership, duplicate phone population, unresolved orphan records and the number of Players with RatingAdjustments. Production database access was prohibited; no production queries were run.

**INFERRED:** A future partition could use confirmed Session ownership to partition Session children, but Player/Rating require special handling because Player and PlayerRating are currently global and one Player can be referenced by multiple Sessions.

## 2. Evidence labels

- **VERIFIED** — directly supported by current main source or Flyway SQL.
- **INFERRED** — architectural consequence of verified relationships, not a statement about production data.
- **UNKNOWN** — requires production data, external ownership evidence, runtime configuration or a decision not available in this audit.

## 3. Current migration inventory

| Version | Persistent change | Evidence / key boundary |
|---|---|---|
| V1 | players, player_sport_profiles, venues, courts | Global Player and Venue roots; Court belongs to Venue |
| V2 | sessions, session_participants, session_courts | Session belongs to Venue; participant links Session and Player; SessionCourt links Session and Court |
| V3 | matches, match_participants | Match references Session and SessionCourt independently; MatchParticipant references Match and SessionParticipant independently |
| V4 | player_ratings, rating_events | Rating is Player/Sport/Format global; RatingEvent references Rating and Match |
| V5 | match_plans, match_plan_participants | Adds composite Session consistency for MatchPlan and its participants |
| V6 | buddy_pair_id on session_participants | Buddy pair is a SessionParticipant attribute; partial Session index |
| V7 | participant_code | Unique within Session, not globally |
| V8 | personal_access_token | Raw UUID bearer, globally unique, no expiry/revocation columns |
| V9 | player_code | Global sequence and unique PlayerCode |
| V9.1 | rating_adjustments; expanded skill-level checks | Adjustment references PlayerRating only |
| V10 | sports_private.player_push_subscriptions | Private Push credentials keyed to SessionParticipant; endpoint globally unique |
| V10.1 | sports_private.turn_calls | Per-Match/participant operational call; independent FKs |
| V11 | phone_number and unique partial index | Non-null phone is globally unique |
| V12 | planned MatchPlan status | Adds PLANNED status to MatchPlan lifecycle |
| V13 | session_finances, session_finance_shuttle_items | Finance and shuttle expenses are Session-owned |
| V14 | partial-tube pricing fields | Shuttle usage/pricing snapshot |
| V15 | session_audit_events and triggers | Session-scoped audit for selected entity mutations |
| V16 | closed_at and session_finance_participant_payments | Composite Session/Participant FK for payment |
| V17 | shuttle_catalog_presets | Global mutable catalog; case-insensitive unique name |
| V18 | shuttle inventory snapshot fields | Opening/closing/used pieces constraints |

**VERIFIED migration files:** backend/src/main/resources/db/migration/V1__create_player_and_venue.sql through V18__add_shuttle_inventory_snapshot.sql, including V9_1__expand_badminton_skill_levels_and_rating_recalibration.sql and V10.1__create_turn_call_runtime.sql.

## 4. Entity-by-entity inventory

### 4.1 Player and PlayerSportProfile

| Item | Player | PlayerSportProfile |
|---|---|---|
| Table | players | player_sport_profiles |
| PK | id UUID | id UUID |
| FK | None | player_id -> players.id |
| Unique | V9 player_code; V11 partial unique non-null phone_number | player_id, sport_code |
| Relationship | One Player to zero/many SportProfiles; one Player may appear in many SessionParticipants | Exactly one profile per Player/Sport |
| Current owner | No Workspace/Host owner field | Inherits global Player; no Workspace |
| Main repository | PlayerRepository | PlayerSportProfileRepository |
| Key queries | findById; global all; name search; PlayerCode/name search | By Player; Player ID collection; Player/Sport |
| API | /api/players create/get/search/update identity/update skill/history | Nested in Player API |
| Lifecycle | Player identity mutable; no soft-delete field in entity | Skill level mutable |
| Partitionability | Candidate split key only after Session ownership is confirmed | Follows the partitioned Player profile |

**VERIFIED:** PlayerEntity maps id, PlayerCode, displayName, phoneNumber and timestamps (PlayerEntity.java:14-35). PlayerSportProfileEntity maps id, player_id, sport_code, skill_level and timestamps (PlayerSportProfileEntity.java:16-38).

**VERIFIED:** PlayerRepository exposes global findAllByOrderByCreatedAtAscIdAsc, name and PlayerCode/name queries without Workspace predicates (PlayerRepository.java:12-27). PlayerService uses those queries for search and loads profiles by Player IDs (PlayerService.java:88-135).

**VERIFIED:** PlayerController exposes create, get, search, identity update, skill update and Rating history under /api/players (PlayerController.java:27-109).

**VERIFIED:** V11 enforces global uniqueness for every non-null phone (V11__add_player_phone_number.sql:1-13). This conflicts with a future non-unique phone requirement. The index is a database constraint, not proof of person identity.

**VERIFIED:** V9 PlayerCode is generated from a global sequence and globally unique (V9__add_player_code.sql:1-35). PlayerCode is not a tenant key.

**UNKNOWN:** Which Workspace should own a Player who has no Session history, or whose Sessions later map to multiple Workspaces.

### 4.2 PlayerRating, RatingEvent and RatingAdjustment

| Item | PlayerRating | RatingEvent | RatingAdjustment |
|---|---|---|---|
| Table | player_ratings | rating_events | rating_adjustments |
| PK | id UUID | id UUID | id UUID |
| FK | player_id -> players.id | player_rating_id -> player_ratings.id; match_id -> matches.id | player_rating_id -> player_ratings.id |
| Unique | player_id, sport_code, match_format | match_id, result_version, player_rating_id | No business unique key |
| Relationship | One Player/Sport/Format current state | One event per Rating per Match result version | Adjustment history for one Rating |
| Current owner | Global Player; no Workspace | Inherits global Rating and Match | Inherits global Rating |
| Consumers | RatingProcessingService; matchmaking; Player management | Rating processing, reconciliation, history, ordering | Skill-level recalibration adapter |
| Partitionability | Requires local PlayerRating per confirmed Workspace Player profile | Rebuild/replay or re-associate only with verified Match/Player history | Cannot safely distribute without attribution evidence |

**VERIFIED:** V4 player_ratings references Player and is unique by player_id, sport_code, match_format; rating_events independently references PlayerRating and Match (V4__create_rating_runtime.sql:1-85).

**VERIFIED:** V9.1 rating_adjustments references PlayerRating only. It stores previous/new skill level, before/after rating and uncertainty, rated_matches, reason and created_at; no Session, Workspace or actor field exists (V9_1__expand_badminton_skill_levels_and_rating_recalibration.sql:45-90).

**VERIFIED:** PlayerRatingEntity contains current numeric state, initial skill, algorithm version and optimistic version (PlayerRatingEntity.java:20-62). RatingEventEntity stores Rating ID, Match ID, result version, outcome, before/after state, algorithm version and created_at (RatingEventEntity.java:17-53). AdjustmentEntity has no direct Player, Match or Session ID (PlayerRatingAdjustmentEntity.java:17-57).

**VERIFIED:** RatingProcessingService requires four distinct PlayerRatings and either zero or four RatingEvents for a completed Match result; it checks algorithm version and ordering (RatingProcessingService.java:61-174, 195-256). The reconciliation scheduler polls every five seconds (RatingReconciliationScheduler.java:17-31); pending discovery orders by Match completed_at then Match ID (PostgreSqlPendingCompletedMatchRatingLookup.java:19-68).

**VERIFIED:** Rating history is queried by Player/Sport/Format and joined to Match, not scoped by Workspace (PlayerManagementRatingHistoryReaderAdapter.java:20-42).

**INFERRED:** If a legacy Player has completed Matches in Sessions later assigned to different Workspaces, its single current PlayerRating and RatingAdjustment stream mixes those histories. Copying the global final Rating to each local profile would leak other-Workspace outcomes.

**UNKNOWN:** Actual cross-Workspace Player overlap, adjustment counts, adjustment authorship and historical baseline quality.

### 4.3 Venue and Court

| Item | Venue | Court |
|---|---|---|
| Table | venues | courts |
| PK | id UUID | id UUID |
| FK | None | venue_id -> venues.id |
| Unique | No unique Venue name constraint | venue_id, name |
| Relationship | One Venue to many Courts and Sessions | Belongs to one Venue |
| Current owner | No owner/Workspace field | Inherits Venue relationship only |
| Main repository | VenueRepository | CourtRepository |
| Key queries | global list, find by ID | list by Venue, find by ID, duplicate name in Venue |
| API | /api/venues | /api/venues/{venueId}/courts, /api/courts/{courtId} |
| Partitionability | Requires external owner confirmation | Follows confirmed Venue owner |

**VERIFIED:** VenueEntity has no owner field (VenueEntity.java:12-32). CourtEntity stores venue_id and sport/status fields (CourtEntity.java:15-39). V1 creates Court FK to Venue and unique venue_id/name (V1__create_player_and_venue.sql:35-59).

**VERIFIED:** VenueService creates Venue without an actor/owner parameter, lists all Venues globally, and creates Court under a Venue (VenueService.java:25-82). VenueController exposes global Venue list and Venue/Court CRUD routes (VenueController.java:23-74).

**VERIFIED:** SessionService validates that an allocated Court belongs to the Session's Venue and that both are active (SessionService.java:496-588). PostgreSQL V2 only has separate Session FK and Court FK on SessionCourt; it does not enforce that the Court's Venue equals the Session's Venue (V2__create_session_runtime.sql:120-142).

**UNKNOWN:** Legal/business owner of each Venue and whether any Venue is operated by more than one host.

### 4.4 Session, SessionParticipant and SessionCourt

| Item | Session | SessionParticipant | SessionCourt |
|---|---|---|---|
| Table | sessions | session_participants | session_courts |
| PK | id UUID | id UUID | id UUID |
| FK | venue_id -> venues.id | session_id -> sessions.id; player_id -> players.id | session_id -> sessions.id; court_id -> courts.id |
| Unique | None beyond PK | session_id/player_id; session_id/participant_code V7; token unique V8 | session_id/court_id; V5 candidate id/session_id |
| Relationship | One Venue to many Sessions | One Session to many participants; one Player may join many Sessions | One Session to many SessionCourts |
| Current owner | No Workspace/Host owner field | Inherits Session operational context and global Player | Inherits Session and Court |
| Main queries | global discovery; by ID | by Session; by ID+Session; by raw token | by Session; by ID+Session |
| Consumers | SessionService/API; Host SSE; Player snapshot | Match/MatchPlan, Finance, Rating, TurnCall, Push, Player PWA | Match/MatchPlan, matchmaking, TurnCall, Host/Player snapshots |
| Partitionability | Only after explicit owner confirmation | Follows Session; Player may need Workspace-local split | Follows Session plus Venue owner/grant path |

**VERIFIED:** SessionEntity stores venue_id, title, sport/format, planned times, status, started/completed/cancelled timestamps and version; no Workspace owner (SessionEntity.java:18-66). SessionParticipantEntity stores Session/Player IDs, participant code, raw personal access token, buddy pair and operational status (SessionParticipantEntity.java:16-68). SessionCourtEntity stores Session/Court IDs and status (SessionCourtEntity.java:16-44).

**VERIFIED:** SessionRepository findAllForDiscovery returns all Sessions ordered by status/planned time, without owner filter (SessionRepository.java:13-27). SessionService listSessions uses it; createSession stores only Venue ID (SessionService.java:90-132).

**VERIFIED:** SessionService.addParticipant verifies Player existence and duplicate Player within that Session, generates a new UUID capability token and saves participant (SessionService.java:194-259). The Player may be referenced in a different Session because uniqueness is session_id/player_id, not global Player uniqueness.

**VERIFIED:** SessionParticipantRepository supports global token lookup and Session-scoped participant listing (SessionParticipantRepository.java:14-64).

**VERIFIED:** SessionCourtRepository and V2 constrain Session/Court independently. Application service performs same-Venue validation, but database does not enforce the combined relationship (SessionCourtRepository.java:13-38; SessionService.java:496-588; V2 lines 120-142).

**UNKNOWN:** Which Host created or owns a Session; no Host ID, Workspace ID or owner membership is persisted in Session.

### 4.5 Match and MatchParticipant

| Item | Match | MatchParticipant |
|---|---|---|
| Table | matches | match_participants |
| PK | id UUID | id UUID |
| FK | session_id -> sessions.id; session_court_id -> session_courts.id | match_id -> matches.id; session_participant_id -> session_participants.id |
| Unique | Partial unique one PLAYING Match per SessionCourt | match_id/session_participant_id; match_id/team_side/team_slot |
| Relationship | One Session to many Matches; one SessionCourt can have historical Matches | Four participant assignments per Match by application rule |
| Current owner | Inherits Session only by application relationship | Inherits Match and SessionParticipant independently |
| Consumers | MatchService/API, Rating, TurnCall, SessionAudit, MatchPlan | MatchService, Rating evidence reader, SessionAudit |
| Partitionability | Follows confirmed Session | Requires same-Session participant validation; FK does not prove it |

**VERIFIED:** V3 Match has independent FKs to Session and SessionCourt; status is limited to CREATED/PLAYING/COMPLETED/CANCELLED. One PLAYING Match per SessionCourt is enforced by partial unique index (V3__create_match_runtime.sql:1-102).

**VERIFIED:** V3 MatchParticipant has independent FKs to Match and SessionParticipant; it has no composite same-Session FK (V3__create_match_runtime.sql:104-123).

**VERIFIED:** MatchService validates Session, SessionCourt and SessionParticipant Session IDs in service code before writes (MatchService.java:105-180, 230-332). This application validation is not a database ownership constraint.

### 4.6 MatchPlan and MatchPlanParticipant

**VERIFIED:** V5 adds candidate keys session_courts.id/session_id and session_participants.id/session_id, then uses composite FKs for MatchPlan SessionCourt and MatchPlanParticipant Session/participant consistency (V5__create_match_plan_queue.sql:1-89).

**VERIFIED:** MatchPlan has a unique id/session_id key, unique started_match_id and one queued position per SessionCourt (V5:7-62). MatchPlanParticipant is unique per plan/participant and team slot (V5:64-85).

**VERIFIED:** MatchPlanService enforces exactly four distinct participants and validates their Session, status and queued-plan conflicts in application code (MatchPlanService.java:80-150, 400-545, 570-630). It starts the Match through MatchService, which currently creates and transitions to PLAYING in one operation (MatchPlanService.java:400-435; MatchService.java:230-332).

**INFERRED:** MatchPlan is a strong existing Session-local relationship model, but it does not itself represent a CALLING reservation cycle or notification generation.

### 4.7 Finance, audit, TurnCall and Push

See the dedicated maps:
- SPORTS_FINANCE_AUDIT_MAP.md
- CROSS_TEAM_DEPENDENCIES.md

## 5. Persistent operational tables

| Table | Migration | PK / unique | Ownership relationship | Key risk |
|---|---|---|---|---|
| sports_private.player_push_subscriptions | V10 | id PK; endpoint UNIQUE | FK to SessionParticipant; ON DELETE CASCADE | Stores endpoint, p256dh and auth secrets; endpoint uniqueness is global |
| sports_private.turn_calls | V10.1 | id PK; UNIQUE match_id/session_participant_id | Independent FKs to Match, Session, SessionParticipant, Player, Court | No Workspace; no generation; independent FKs do not prove all IDs refer to same Match/Session participant |
| session_audit_events | V15 | id PK; Session/time index | FK to Session; ON DELETE CASCADE | Actor is free-text type/ref; audit coverage is partial |
| shuttle_catalog_presets | V17 | id PK; unique lower(name) | No Workspace/Session FK | Current global mutable catalog |

## 6. API and background consumer index

| Resource | API / method | Background or internal consumers |
|---|---|---|
| Player | PlayerController /api/players create/get/search/update identity/skill/history | PlayerService, PlayerRating readers, Matchmaking skill/rating readers |
| Venue/Court | VenueController /api/venues; CourtController /api/courts | VenueLookupAdapter, CourtLookupAdapter, SessionService |
| Session | SessionController /api/sessions create/get/list/start/complete/cancel | SessionService, MatchService, MatchPlanService, Finance, Audit, Host/Player SSE |
| Participant | SessionController participant endpoints; PlayerSessionAccessController token routes | Match, MatchPlan, Finance, Rating, TurnCall, Push, Player snapshot |
| Match | MatchController /api/matches and /api/sessions/{id}/matches | Rating evidence, TurnCall lifecycle, SessionAudit, MatchPlan |
| MatchPlan | MatchPlanController /api/match-plans and Session routes | MatchService, matchmaking queue, Player snapshot, SessionAudit |
| Finance | SessionFinanceController /api/sessions/{id}/finance | SessionFinanceService/Repository, SessionAudit triggers |
| Audit | SessionAuditController /api/sessions/{id}/audit-events | V15/V16 database triggers |
| TurnCall | TurnCallController Player token and Session routes | TurnCallLifecycleListener, TurnCallReminderScheduler, Push delivery, Player snapshot |
| Push | PlayerSessionAccessController token/push-subscriptions | PlayerPushSubscriptionService, PlayerTurnPushDeliveryService |
| Shuttle preset | ShuttleCatalogPresetController /api/shuttle-presets | SessionFinance UI/catalog consumer |

## 7. Current global lookup assumptions

**VERIFIED:**
- Player search and PlayerCode lookup are global.
- Player phone uniqueness is global.
- Venue list is global.
- Session discovery list is global.
- Shuttle catalog list/create/update is global.
- Rating repository queries by Player IDs/Sport/Format, not Workspace.
- TurnCall and Push are tied to SessionParticipant/token, not Workspace.
- Session-scoped APIs use Session UUID as route scope; no Workspace selector/owner context appears in these method signatures.

**UNKNOWN:** Whether any upstream gateway/proxy or deployment configuration supplies additional Host authorization. Backend pom.xml includes Spring Web, Actuator, Data JPA and Validation but no Spring Security starter (backend/pom.xml:55-72). This source audit does not claim an external perimeter is absent; it is not evidence of tenant authorization.

## 8. Deletion and history behavior

- Player has no soft-delete field in PlayerEntity.
- Venue and Court have active flags, not Workspace ownership.
- Session root has no deleted_at; dependent Session children use FK cascades where declared.
- V15 SessionAudit rows cascade on Session delete.
- Finance and shuttle children cascade from Session/Finance.
- Finance payment rows cascade with SessionFinance and SessionParticipant.
- Push subscriptions cascade with SessionParticipant.
- TurnCalls cascade with Match but reference Session/Participant/Player/Court independently.
- RatingEvents and RatingAdjustments do not cascade with Match/PlayerRating in the shown V4/V9.1 DDL; FK delete behavior defaults to NO ACTION.

**INFERRED:** Deleting or splitting a global Player cannot be treated as a simple row move: SessionParticipant references, Match history, Rating state/events/adjustments and capability-token associations must be preserved or explicitly remapped.

## 9. Audit limitations

- No production database read.
- No row counts, duplicate inventories, Player overlap counts or ownership assignment performed.
- No source changes.
- No Team A or Team C branch changes.
- No EOP access or changes.
- No V19, test suite, merge or deployment.
