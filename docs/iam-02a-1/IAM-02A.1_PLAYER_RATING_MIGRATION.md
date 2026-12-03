# IAM-02A.1 — Player Identity & Rating Migration

**Status:** OPTION B ACCEPTED / DATA PREFLIGHT BLOCKED  
**Classification:** DESIGN ONLY  
**Sports baseline:** Flyway V18 / d52adf6eafb76027a32e5c1238024e48305f452f

## 1. Purpose

Define how existing global Player and Rating data can be partitioned into Workspace-local Player profiles without cross-Workspace history leakage or fabricated skill levels.

No production database was queried for this design. Actual counts, overlap and data quality remain unknown.

## 2. Verified legacy model

Current schema evidence:

- V1 creates players and player_sport_profiles.
- V2 creates sessions and session_participants; each participant references a Player.
- V3 creates matches and match_participants.
- V4 creates player_ratings and rating_events.
- V9 adds globally generated PlayerCode.
- V9.1 expands skill levels and Rating recalibration.
- V11 adds a global partial unique phone index.
- V15 records Session audit events.
- Current migration path is V18.

Current constraints:
- player_sport_profiles is unique by (player_id, sport_code).
- player_ratings is unique by (player_id, sport_code, match_format).
- rating_events references player_rating_id and match_id.
- A Match belongs to one Session.
- A MatchParticipant references a SessionParticipant.
- A SessionParticipant references a global Player.

Current Rating is therefore one global Player/Sport/MatchFormat stream, not a Workspace-local stream.

## 3. Critical cross-Workspace scenario

Legacy Player P may have played:
- Session A1 owned by future Workspace A.
- Session B1 owned by future Workspace B.
- Session A2 owned by future Workspace A.

The legacy Rating for P contains outcomes from A1, B1 and A2 in one ordered state.

It is invalid to copy that final state into both A and B. Doing so would expose B's match outcomes in A's Rating and A's outcomes in B's Rating.

The accepted model creates one Player profile per distinct pair:

    (legacy_player_id, confirmed_workspace_id)

Example:

    Legacy Player P
      Workspace A -> Player PA -> Rating stream A
      Workspace B -> Player PB -> Rating stream B

The restricted migration mapping is not exposed to tenant APIs.

## 4. Ownership mapping prerequisites

Before partitioning:

1. Every Venue must have one owner Workspace confirmed by an authorized business owner.
2. Every Session must have one owner Workspace confirmed.
3. Every Session must reference a Venue it was authorized to use under the approved legacy mapping.
4. Every SessionParticipant must resolve to the Player profile for that Session Workspace.
5. Unreferenced Players must be explicitly assigned or quarantined.
6. No mapping may be inferred from phone, display name, PlayerCode, UUID, date or presumed Host ownership.

Logical migration artifacts:
- legacy_venue_workspace_map
- legacy_session_workspace_map
- legacy_player_workspace_map
- legacy_rating_replay_baseline
- legacy_rating_replay_exceptions

These are design artifacts, not created tables.

## 5. Player profile partitioning

For each legacy Player:

1. Collect all SessionParticipant rows.
2. Resolve each participant's Session Workspace from the owner-approved Session map.
3. Derive the distinct Workspace set for the legacy Player.
4. Create one tenant-local Player profile per Workspace.
5. Preserve Player UUID only where the owner-approved mapping is unambiguous and there is exactly one resulting profile.
6. If a legacy Player spans multiple Workspaces, allocate new Player UUIDs for each tenant-local profile. Keep the old ID only in the restricted migration mapping; do not choose a primary Workspace automatically.
7. Create one PlayerSportProfile per tenant-local Player using an owner-confirmed baseline.
8. Rewire SessionParticipant.player_id to the profile belonging to that Session's Workspace.
9. Preserve SessionParticipant IDs, participant codes and personal access tokens.
10. Reconcile denormalized TurnCall.player_id from the referenced SessionParticipant after rewiring.
11. Do not merge Players because their phone numbers or names match.

PlayerSportProfile.skill_level is currently global. It must not be copied into every Workspace profile without owner confirmation.

## 6. Preserve Match history

A Match belongs to a Session and a Session has exactly one Workspace. This provides the authoritative partition boundary for Match history.

Preserve:
- Session IDs.
- Match IDs.
- Match result version.
- Winner and scores.
- Match completed timestamp.
- MatchParticipant IDs and team slots.
- SessionParticipant IDs.
- Participant capability tokens.

For each Match, its four participants must resolve to Player profiles in the Match's Session Workspace. The Match record is not duplicated across Workspaces because Session sharing is excluded in v1.

A multi-Workspace legacy Player appears as different local Player IDs in different Sessions after the participant rewiring. The Match history remains attached to its original Session and does not move between Workspaces.

## 7. Approved Rating migration direction — Option B

Option B is the accepted direction:

- Owner-confirmed baseline per Workspace-local Player profile.
- Rebuild Rating independently using only that Workspace's eligible completed Matches.
- Do not copy the global legacy Rating snapshot.
- Do not automatically fan out historical RatingAdjustments.
- Preserve legacy adjustment records in a restricted archive.
- Mark profiles UNVERIFIED where no trustworthy baseline can be attested.

### 7.1. Baseline modes

A baseline must include:
- Workspace ID.
- Tenant-local Player profile ID.
- Owner-confirmed SkillLevel.
- Effective baseline timestamp.
- Baseline mode.
- Approving Workspace Owner membership.
- Attestation timestamp and reason.

Two supported proposed modes:

**REPLAY_FROM_HISTORY**
- Owner attests the initial skill level effective before the first included Match.
- Replay begins at the first eligible completed Match after that baseline.
- The attestation must not be inferred from the current global skill level.

**CUTOVER_ONLY**
- Owner attests a starting skill level at the migration cutover.
- Historical Matches remain visible in the Workspace's history but are not included in the new Rating calculation.
- The Rating starts with zero rated matches at cutover and progresses only from new eligible results.

If neither baseline can be attested, status is UNVERIFIED and no numeric Rating is published.

## 8. Deterministic replay

Candidate existing algorithm:
- algorithm_version: weng-lin-pl-v1
- Engine: WengLinPlackettLuceRatingEngine
- Initial state: RatingInitializer using the owner-confirmed SkillLevel.
- Numeric normalization: existing decimal normalization to scale 9.

Replay input:
- Completed Match only.
- Match belongs to the target Workspace Session.
- Exactly four distinct, valid MatchParticipants for doubles.
- Current authoritative final result version.
- Valid winner/result evidence.
- Every participant maps to one Player profile in the target Workspace.

Ordering:
1. completed_at ascending.
2. match_id ascending as deterministic tie-breaker.
3. result_version is the selected authoritative version for that Match, not a second chronological event stream.

Do not replay multiple historical result versions as separate Matches. If a Match has been corrected, the approved final result version is the input; earlier versions remain in the restricted legacy evidence archive.

A future algorithm change requires a new algorithm version and a separately approved replay plan. Do not silently use a newer algorithm for old history.

## 9. RatingEvent handling

The existing RatingProcessingService expects either zero or four RatingEvents for a completed doubles result and validates four distinct PlayerRating identities.

Migration handling:

| Legacy state | Proposed action |
|---|---|
| Zero RatingEvents, complete valid Match evidence | Rebuild from Match evidence |
| Exactly four consistent RatingEvents | Preserve as comparison evidence; rebuild tenant-local events from approved baseline and Match evidence |
| One to three RatingEvents | Quarantine the Match and affected Rating streams |
| Four events but duplicate PlayerRating IDs | Quarantine |
| Events refer to wrong Players or Match | Quarantine |
| Missing MatchParticipant or unresolved SessionParticipant | Quarantine |
| Unsupported result version or algorithm | Quarantine pending explicit compatibility decision |
| Missing completed_at or invalid result | Quarantine |

### 9.1. Downstream dependency propagation

Rating is sequential. If a Player's Rating state becomes uncertain at one Match, later Matches involving that Player may affect the Rating state of the other participants too.

Therefore:
- Identify the earliest invalid Match in each Workspace.
- Mark the four affected Player streams UNVERIFIED from that point.
- Propagate the affected set through later chronological Matches involving any affected Player.
- Any later Match whose Rating inputs depend on an affected stream is also quarantined for Rating replay.
- Continue only for independent Player/Match components with no dependency on the quarantined streams.
- Do not publish a partial numerical Rating as if it were complete.

An owner-approved manual reconciliation may restore a stream only with documented evidence and a new replay report.

## 10. Historical RatingAdjustments

Current RatingAdjustment rows do not contain Workspace ownership, Session attribution or authenticated actor attribution sufficient to distribute them safely.

Option B therefore does not automatically apply them to all derived profiles.

Rules:
- Keep original adjustment records in a restricted legacy archive.
- Do not expose unattributed global adjustments in tenant-facing history.
- Do not infer which Workspace owns an adjustment from timestamp, current Player skill or phone.
- An Owner may attest a baseline that already reflects a known skill level, but this is a new baseline attestation, not an imported historical adjustment.
- If no reliable baseline exists, mark UNVERIFIED or use CUTOVER_ONLY.

No historical skill level may be fabricated.

## 11. Unverified profile behavior

A profile with no approved baseline or unresolved Rating dependency:
- Remains a valid Player profile.
- Can join Sessions and appear in operational rosters.
- May participate in manually arranged Matches.
- Shows Rating status UNVERIFIED / UNRATED.
- Does not display a fabricated numeric Rating.
- Is excluded from Rating-dependent automated matchmaking unless the product explicitly supports a safe unrated/manual fallback.
- Becomes eligible for Rating replay only after baseline attestation and evidence reconciliation.

No neutral/default Rating value is invented to make the profile appear rated.

## 12. Comparison report

Each isolated rehearsal must produce a report with:

### Ownership
- Legacy Player count.
- Distinct Workspace count per legacy Player.
- Player profiles created per Workspace.
- Sessions with confirmed/unresolved owner.
- Unreferenced Players.
- Duplicate phone groups (report only; no merge).

### Match history
- Completed Match count by Workspace.
- Match count per tenant-local Player.
- Four-participant evidence validity.
- Match result version and timestamp coverage.
- SessionParticipant rewiring count.
- TurnCall player reference reconciliation count.

### Rating
- Baseline mode and attestation reference.
- Algorithm version.
- Replay input hash.
- Eligible Match count.
- Expected RatingEvent count: four per eligible doubles Match.
- Quarantined Match count and reason.
- Final mu, sigma and rated_matches per profile.
- Event-by-event before/after comparison.
- Old global Rating comparison classification.

### Comparison tolerance
- Match counts, participant counts, outcomes, result versions and rated_matches must match exactly.
- With identical baseline and ordered input under the same algorithm version, normalized mu/sigma should match exactly after scale-9 normalization.
- If comparison is performed across different runtime/normalization contexts, proposed numeric tolerance is absolute error <= 0.000000001 for mu and sigma.
- The legacy global Rating is not an expected target for a Player whose Match history spans multiple Workspaces.
- Differences caused by excluding other Workspace Matches or unattributed adjustments are expected and must be explained, not hidden.

## 13. Migration artifacts and auditability

Proposed restricted records:
- legacy_player_workspace_map
- rating_replay_baselines
- rating_replay_runs
- rating_replay_exceptions
- legacy_rating_adjustment_archive_reference

Record source snapshot ID, algorithm version, baseline attestation, input hash, replay timestamp, result counts and operator identity. Do not store secrets or expose migration mappings to Workspace users.

## 14. Decision register

| Decision | Status |
|---|---|
| Player profile per (legacy Player, Workspace) | ACCEPTED |
| Match history partition by confirmed Session Workspace | PROPOSED |
| Preserve Player UUID where only one unambiguous profile exists | PROPOSED |
| Allocate new UUIDs for multi-Workspace split profiles | PROPOSED |
| Preserve SessionParticipant IDs and capability tokens | PROPOSED |
| Option B independent Rating replay | ACCEPTED |
| Owner-confirmed baseline per Workspace profile | PROPOSED |
| REPLAY_FROM_HISTORY and CUTOVER_ONLY modes | PROPOSED |
| No automatic historical RatingAdjustment fan-out | PROPOSED |
| Quarantine incomplete Rating evidence | PROPOSED |
| UNVERIFIED profile has no numeric Rating | PROPOSED |
| Exact production profile counts and overlaps | BLOCKED |
| Baseline attestation population | BLOCKED |
| Legacy adjustment ownership | BLOCKED |

## 15. Non-execution

No production data was read, changed or exported. No migration, test, replay or deployment was performed. This is a design specification only.
