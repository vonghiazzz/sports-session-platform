# Sports Player & Rating History Map — TEAM B

**Baseline:** main@d52adf6eafb76027a32e5c1238024e48305f452f  
**Mode:** READ-ONLY source audit; no Rating replay or production data access.

## 1. Finding summary

- **VERIFIED:** Player is global; PlayerSportProfile is one row per Player/Sport.
- **VERIFIED:** PlayerRating is one global row per Player/Sport/MatchFormat.
- **VERIFIED:** RatingEvent links PlayerRating to Match, not directly to Player or Session.
- **VERIFIED:** RatingAdjustment links only to PlayerRating; no Workspace, Session or actor field.
- **INFERRED:** A legacy Player who played in Sessions later assigned to different Workspaces has a mixed-Workspace Rating stream.
- **UNKNOWN:** Whether this scenario occurs in production, how many Players are involved, and which historical RatingAdjustments can be attributed to a future Workspace.

No historical skill level, Player ownership or Rating baseline is inferred by this audit.

## 2. Current relationship graph

    players (global Player)
       |
       +-- player_sport_profiles (one per Player/Sport)
       |
       +-- session_participants (many Sessions may reference same Player)
       |       |
       |       +-- match_participants
       |               |
       |               +-- matches
       |                       |
       |                       +-- sessions
       |
       +-- player_ratings (one per Player/Sport/Format)
               |
               +-- rating_events (Match result versions)
               |
               +-- rating_adjustments (manual skill recalibration history)

**VERIFIED source relationships:**
- V1: player_sport_profiles.player_id -> players.id, unique player_id/sport_code (V1__create_player_and_venue.sql:9-30).
- V2: session_participants.session_id -> sessions.id and player_id -> players.id, unique session_id/player_id (V2__create_session_runtime.sql:52-113).
- V3: match_participants.match_id -> matches.id and session_participant_id -> session_participants.id, independent FKs (V3__create_match_runtime.sql:104-123).
- V4: player_ratings.player_id -> players.id, unique player_id/sport_code/match_format; RatingEvent references PlayerRating and Match (V4__create_rating_runtime.sql:1-85).
- V9.1: RatingAdjustment references PlayerRating only (V9_1__expand_badminton_skill_levels_and_rating_recalibration.sql:45-90).

## 3. Important identity semantics

### 3.1 Player identity

**VERIFIED:** PlayerEntity has UUID id, PlayerCode, displayName, phoneNumber, createdAt and updatedAt (PlayerEntity.java:14-35).

**VERIFIED:** PlayerCode is globally sequenced and globally unique (V9__add_player_code.sql:1-35). It is a lookup/display code, not an owner key.

**VERIFIED:** Phone is optional and normalized in PlayerService, but V11 adds a global partial unique index on all non-null phone values (PlayerService.java:185-235; V11__add_player_phone_number.sql:1-13).

**VERIFIED:** SessionParticipant uniqueness is per session_id/player_id, so the same Player may appear in multiple Sessions (V2:52-113).

**UNKNOWN:** Whether the same real person is represented by multiple Player IDs, or one Player ID spans future Workspace boundaries. No phone/name/code merge is justified.

### 3.2 PlayerSportProfile

PlayerSportProfile stores one skill level per Player/Sport. Updating skill may trigger Rating recalibration for DOUBLES (PlayerService.java:137-183). The profile has no owner field; it inherits the global Player relationship.

## 4. Rating state and history

### 4.1 PlayerRating

PlayerRatingEntity stores:
- player_id
- sport_code
- match_format
- rating_value / uncertainty
- rated_matches
- initial_skill_level
- algorithm_version
- optimistic version
- timestamps

Evidence: PlayerRatingEntity.java:20-62.

V4 unique key: player_id, sport_code, match_format (V4:14-17).

### 4.2 RatingEvent

RatingEventEntity stores:
- player_rating_id
- match_id
- result_version
- outcome
- before/after rating and uncertainty
- algorithm_version
- created_at

Evidence: RatingEventEntity.java:17-53.

V4 unique key: match_id, result_version, player_rating_id (V4:45-77).

**VERIFIED:** RatingEvent does not contain player_id, session_id or workspace_id. Player and Session are derived by joining Rating -> Player and Match -> Session. Those two paths are not joined by a database composite FK proving they identify the same participant.

### 4.3 RatingAdjustment

PlayerRatingAdjustmentEntity stores previous/new skill level, before/after rating and uncertainty, rated_matches, reason and timestamp (PlayerRatingAdjustmentEntity.java:17-57).

V9.1 FK is only player_rating_id -> player_ratings.id (V9_1:45-90).

**VERIFIED:** PlayerRatingRecalibrationAdapter locks the PlayerRating, recalibrates it from the new SkillLevel and inserts an adjustment (PlayerRatingRecalibrationAdapter.java:30-70). The adjustment creation API has no actor, Workspace or Session argument.

**UNKNOWN:** Who authorized each historical recalibration and which future Workspace should receive it.

## 5. Rating processing and consumers

| Consumer | Evidence | Behavior |
|---|---|---|
| Match completion evidence | CompletedMatchRatingEvidenceReaderAdapter.java:27-49 | Joins Match -> Session and MatchParticipant -> SessionParticipant -> Player |
| Rating processing | RatingProcessingService.java:61-174 | Locks four PlayerRatings; applies exactly four updates; persists four RatingEvents |
| Event integrity | RatingProcessingService.java:195-256 | Accepts zero or four events; requires four distinct Rating IDs and identity consistency |
| Rating order | RatingEventRepository.java:20-39 | Detects later applied Match by completed_at and Match ID |
| Pending discovery | PostgreSqlPendingCompletedMatchRatingLookup.java:19-68 | Finds earliest unresolved completed Match ordered by completed_at, id |
| Background reconciliation | RatingReconciliationScheduler.java:17-31 | Runs every 5 seconds |
| Matchmaking | MatchmakingRatingReaderAdapter.java:44-118 | Loads Rating by Player IDs/Sport/Format |
| Player management | PlayerManagementRatingReaderAdapter.java:39-159 | Loads effective Rating for PlayerSportProfiles |
| Player history API | PlayerManagementRatingHistoryReaderAdapter.java:20-42; PlayerController.java:94-109 | Reads completed Match RatingEvents by Player/Sport/Format |

**VERIFIED:** The current engine source version is weng-lin-pl-v1 (WengLinPlackettLuceRatingEngine.java:7-10). It is source evidence, not proof that a historical replay is complete or deterministic across every runtime.

## 6. Multi-Workspace Player scenario

Example only — **INFERRED**, not a claim about production:

    Legacy Player P
      Session A1 (future Workspace A)
      Session B1 (future Workspace B)
      Session A2 (future Workspace A)

The one global PlayerRating for P currently represents results from A1 + B1 + A2. If copied to both local profiles, Workspace A would receive B1's rating effect and Workspace B would receive A1/A2's effect.

A safe future partition would require:
1. Independently confirmed owner for every Session.
2. One Workspace-local Player profile for each (legacy_player_id, confirmed_workspace_id) pair.
3. Rewire each SessionParticipant to the Player profile for that Session's confirmed Workspace.
4. Preserve SessionParticipant IDs and Match/MatchParticipant IDs where the relationship remains valid.
5. Create/reconstruct a Workspace-local PlayerRating stream from only that Workspace's eligible completed Matches.
6. Quarantine ambiguous baselines, partial RatingEvents and unattributed adjustments.
7. Never fan out the global final Rating or adjustment rows to every local profile.

This is a future proposal only; no migration or replay was run.

## 7. History preservation and risk matrix

| Data | Partition basis | Main risk | Audit status |
|---|---|---|---|
| Player profile | Confirmed Session ownership across all SessionParticipants | Player may span multiple future Workspaces | UNKNOWN actual overlap |
| PlayerSportProfile | Local Player profile | Global skill may not be a valid baseline in every Workspace | VERIFIED global today |
| PlayerRating | Local Player/Sport/Format | Global current state includes all historical Matches | VERIFIED global today |
| RatingEvent | Match's confirmed Session Workspace plus local PlayerRating | Event has no direct Player/Workspace key | VERIFIED schema gap |
| RatingAdjustment | PlayerRating only today | No Session/Workspace/actor attribution | VERIFIED schema gap |
| MatchParticipant | Match Session plus participant Session | Independent FKs allow cross-Session mismatch at DB level | VERIFIED schema gap |
| SessionParticipant | Session ownership | Player link may need local profile split | VERIFIED relationship |
| Player with no Session | No reliable partition key | No ownership evidence | UNKNOWN |

## 8. Required future preflight evidence

Do not access production under this task. A separately authorized read-only data preflight should later produce:
- Player counts and PlayerCode range.
- Player -> distinct Session count distribution.
- Players referenced by Sessions with different confirmed owners.
- Unreferenced Players.
- PlayerSportProfile and PlayerRating counts by Player/Sport/Format.
- RatingEvent completeness per completed Match/result_version.
- RatingAdjustment counts and chronology per PlayerRating.
- Earliest invalid Match dependency chains.
- Owner-attested baseline coverage.

Do not use phone number, display name, PlayerCode, UUID, creation date or current skill level as an automatic Workspace owner/merge key.

## 9. Restrictions honored

No Player/Rating rows were read from production, changed, merged, replayed or recalibrated. No source, migration, database, test, EOP or deployment changes were made.
