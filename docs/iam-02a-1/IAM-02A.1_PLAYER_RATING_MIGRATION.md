# IAM-02A.1 — Player Identity, Capability Tokens & Rating Migration

**Status:** OPTION B ACCEPTED / DATA PREFLIGHT AND CUTOVER BLOCKED  
**Classification:** DESIGN ONLY  
**Sports baseline:** Flyway V18 / d52adf6eafb76027a32e5c1238024e48305f452f

## 1. Purpose and accepted decisions

- Player profiles are Workspace-local.
- Rating state/history is Workspace-local.
- Phone is nullable, non-unique contact data.
- No automatic Player merge by phone, name or PlayerCode.
- Optional EOP account-to-Player linking is future-only, explicit and consent-based.
- Rating migration follows Option B.
- No production data was queried or changed by this task.

## 2. Verified legacy Player/Rating model

Current migration/source evidence:

- V1 creates players and player_sport_profiles.
- V2 creates sessions and session_participants; each participant references a Player.
- V3 creates matches and match_participants.
- V4 creates player_ratings and rating_events.
- V9 adds PlayerCode.
- V9.1 expands skill levels and Rating recalibration.
- V11 creates a global partial unique phone index.
- Current schema head is V18.

Current uniqueness:
- player_sport_profiles: (player_id, sport_code).
- player_ratings: (player_id, sport_code, match_format).

Current Rating is one global stream per Player/Sport/MatchFormat. Match belongs to Session; MatchParticipant references SessionParticipant; SessionParticipant references global Player. Therefore, a legacy Player who participated in Sessions that later belong to different Workspaces has a mixed-Workspace Rating stream.

## 3. Cross-Workspace history scenario

Legacy Player P:
- Session A1 → future Workspace A.
- Session B1 → future Workspace B.
- Session A2 → future Workspace A.

The legacy global Rating contains A1 + B1 + A2. Copying that final snapshot to both Workspaces would disclose outcomes from the other Workspace.

This is REJECTED.

The target creates one tenant-local Player profile per distinct pair:

    (legacy_player_id, confirmed_workspace_id)

Example:

    Legacy Player P
      Workspace A -> Player PA -> Rating stream A
      Workspace B -> Player PB -> Rating stream B

The legacy mapping is restricted migration evidence and is never exposed to tenant APIs.

## 4. Ownership mapping prerequisites

Before partitioning:
1. Every Venue has one owner Workspace confirmed by an authorized business owner.
2. Every Session has exactly one owner Workspace confirmed.
3. Every borrowed-Venue Session has a verified grant/usage basis where evidence exists.
4. Every SessionParticipant maps to the Player profile for that Session Workspace.
5. Unreferenced Players are explicitly assigned or quarantined.
6. No mapping is inferred from phone, display name, PlayerCode, UUID, sequence, date or assumed Host ownership.

Logical migration artifacts (not created):
- legacy_venue_workspace_map
- legacy_session_workspace_map
- legacy_player_workspace_map
- legacy_rating_replay_baseline
- legacy_rating_replay_exceptions

## 5. Player profile partitioning

For each legacy Player:
1. Collect all SessionParticipant rows.
2. Resolve each Session's owner Workspace from the approved mapping.
3. Derive the distinct Workspace set for that legacy Player.
4. Create one tenant-local Player profile per Workspace.
5. Preserve the original Player UUID only if there is exactly one unambiguous resulting Workspace profile and PM approves the mapping.
6. If the Player spans multiple Workspaces, allocate distinct new Player IDs. Keep the old ID only in the restricted migration ledger; do not choose a primary Workspace automatically.
7. Create one PlayerSportProfile per local profile from an owner-confirmed baseline.
8. Rewire each SessionParticipant.player_id to the profile for its Session Workspace.
9. Preserve SessionParticipant IDs and participant codes.
10. Reconcile denormalized TurnCall Player references from the final SessionParticipant mapping.
11. Never merge profiles because phone/name/code matches.

PlayerSportProfile.skill_level is global in the legacy schema. It must not be copied into every Workspace profile without owner attestation.

## 6. Preserve Match history

A Match belongs to one Session, and a Session belongs to exactly one Workspace. The Session is the history partition boundary.

Preserve:
- Session IDs.
- Match IDs.
- Match result version.
- Winner and scores.
- completed_at.
- MatchParticipant IDs and team slots.
- SessionParticipant IDs and participant codes.
- Finance/payment rows through Session ownership.
- Audit rows through Session ownership.

After rewiring, every MatchParticipant must resolve to Player profiles from the Match's Session Workspace. The Match is not duplicated across Workspaces.

## 7. Approved Rating migration direction — Option B

**Status: ACCEPTED**

- Owner-confirmed baseline per Workspace-local Player profile.
- Replay only eligible completed Matches belonging to that Workspace.
- Do not copy legacy global Rating snapshots.
- Do not automatically fan out historical RatingAdjustments.
- Preserve ambiguous global adjustments in a restricted legacy archive.
- Mark profiles UNVERIFIED when baseline/evidence cannot be trusted.
- No numeric Rating is published for an UNVERIFIED profile.

### 7.1. Baseline modes

Each baseline records:
- Workspace ID.
- Tenant-local Player profile ID.
- Owner-confirmed SkillLevel.
- Effective timestamp.
- Baseline mode.
- Approving Workspace Owner Membership.
- Attestation timestamp and reason.

REPLAY_FROM_HISTORY:
- Owner attests the skill level effective before the first included Match.
- Replay starts at the first eligible completed Match after the attested baseline.
- Current global skill is not proof of historical starting skill.

CUTOVER_ONLY:
- Owner attests the profile's skill at cutover.
- Historical Matches remain visible in that Workspace's Match history but are excluded from the new Rating calculation.
- Rating starts at zero rated matches from the cutover baseline and progresses only with new eligible results.

If neither baseline is trustworthy, profile remains UNVERIFIED.

## 8. Deterministic Rating replay

Verified source candidate:
- WengLinPlackettLuceRatingEngine.ALGORITHM_VERSION = weng-lin-pl-v1.
- RatingInitializer maps SkillLevel to the initial state.
- RatingNumericNormalizer normalizes values to decimal scale 9.
- RatingProcessingService currently supports result version 1, BADMINTON and DOUBLES.
- A completed doubles Match expects either zero or exactly four RatingEvents; four distinct PlayerRatings are required.

weng-lin-pl-v1 is a candidate, not yet approved as the migration algorithm. Exact source/version compatibility and deterministic replay must be verified in a later isolated rehearsal.

Replay order:
1. completed_at ascending.
2. match_id ascending as deterministic tie-breaker.
3. Use the authoritative final result_version for each Match; do not replay corrected historical versions as separate Matches.

Input requirements:
- Completed Match only.
- Confirmed Session Workspace.
- Exactly four distinct valid participants for doubles.
- Supported result version and Match format.
- Valid winner/result evidence.
- Every participant maps to a Player profile in that Workspace.
- Owner-confirmed baseline exists for every affected PlayerRating.

## 9. Missing/partial RatingEvents and dependency quarantine

| Legacy evidence | Proposed handling |
|---|---|
| Zero RatingEvents, complete valid Match evidence | Eligible for replay from approved baseline |
| Exactly four consistent RatingEvents | Preserve as comparison evidence; rebuild from approved baseline and Match evidence |
| One to three RatingEvents | Quarantine Match and affected Rating streams |
| Four events with duplicate PlayerRating IDs | Quarantine |
| Event references wrong Player/Match | Quarantine |
| Missing MatchParticipant/SessionParticipant | Quarantine |
| Unsupported result version/format/algorithm | Quarantine pending explicit compatibility decision |
| Missing completed_at or invalid result | Quarantine |

Rating is sequential. An invalid Match can affect all four Player streams and later Matches involving those streams.

Quarantine procedure:
1. Find the earliest invalid Match in each Workspace.
2. Mark its four affected Player streams UNVERIFIED from that point.
3. Propagate the affected set through later chronological Matches involving any affected Player.
4. Quarantine any later Match whose Rating input depends on an affected stream.
5. Continue only independent Player/Match components with no dependency on quarantined streams.
6. Do not publish partial Rating as complete.
7. Re-enable a stream only after evidence-backed reconciliation and a new replay report.

## 10. Historical RatingAdjustments

Current RatingAdjustment records do not contain sufficient Workspace, Session or authenticated actor attribution to distribute them safely.

Option B therefore:
- Does not automatically apply historical global adjustments to all local profiles.
- Keeps original adjustment records in a restricted legacy archive.
- Does not expose unattributed global adjustments in tenant-facing history.
- Does not infer adjustment ownership from timestamp, current skill, phone or Player name.
- Allows an Owner to attest a new baseline, but this is a new attestation, not an imported historical adjustment.
- Uses UNVERIFIED or CUTOVER_ONLY if a reliable historical baseline cannot be established.

No historical skill level may be fabricated.

## 11. Unverified profile behavior

A Player profile with no approved baseline or unresolved Rating dependency:
- Remains a valid Player profile.
- Can join Sessions and appear in operational rosters.
- May participate in manually arranged Matches.
- Shows UNVERIFIED / UNRATED.
- Does not display a fabricated numeric Rating.
- Is excluded from Rating-dependent automatic matchmaking unless a separately approved unrated/manual fallback is used.

## 12. Participant capability token security review

### 12.1. Verified current storage and scope

Source evidence:
- V8 adds session_participants.personal_access_token UUID NOT NULL and a global UNIQUE constraint.
- V8 backfills tokens with gen_random_uuid().
- SessionService.addParticipant generates UUID.randomUUID().
- SessionParticipantEntity maps the UUID directly to the database column.
- SessionParticipantPersonalAccessResponse returns the raw UUID to the Host.
- PlayerSessionAccessController resolves the token and exposes Player access, snapshot, SSE, phone-number update and Push registration routes.
- TurnCallRepository uses the same token to list/acknowledge participant TurnCalls.
- V8 has no expires_at, revoked_at or token version column.

The token is scoped to one SessionParticipant, but it is a bearer capability that grants more than read-only access. Current storage is the raw token UUID, not a digest. It has no database expiry or revocation state.

### 12.2. Migration decision

**Status: ACCEPTED SECURITY REQUIREMENT / CUTOVER EXECUTION BLOCKED**

- Preserve SessionParticipant IDs and participant codes.
- Do not preserve/copy raw personal_access_token values into migration artifacts, logs, reports or exports.
- Rotate every participant capability token at tenant cutover and invalidate the old token.
- Reissue QR links.
- Installed Player PWA clients using old token bindings must re-scan/rebind.
- Never use Player phone as a token recovery key.
- Future token storage should be hash-only, with explicit issued/expiry/revocation metadata. Exact TTL and token format require a separate security decision.
- Existing Push subscriptions are separate secrets. They remain in the private schema only if participant association and secure handling are verified; otherwise require re-registration.

This is a deliberate compatibility change: old QR/PWA bearer links stop working after rotation. Player IDs remain stable. The user-facing rebind plan must be approved before cutover.

## 13. Comparison report and tolerance

Every isolated rehearsal produces:

### Ownership
- Legacy Player count.
- Distinct Workspace count per Player.
- Local profiles created per Workspace.
- Sessions/Venues confirmed and unresolved.
- Unreferenced Players.
- Duplicate phone groups (report only; no merge).

### Match history
- Completed Match count by Workspace.
- Match count per local Player.
- Participant/result-version/timestamp coverage.
- SessionParticipant rewiring count.
- TurnCall Player reference reconciliation count.

### Rating
- Baseline mode and attestation.
- Candidate algorithm version and source commit.
- Replay input hash.
- Eligible Match count.
- Expected four RatingEvents per eligible doubles Match.
- Quarantined Match count/reason.
- Final mu, sigma and rated_matches per local profile.
- Event-by-event before/after comparison.
- Legacy global Rating comparison classification.

### Acceptance comparison
- Match counts, participant counts, results, result versions and rated_matches must match exactly.
- With identical baseline and ordered input under the same verified algorithm/source/runtime, normalized mu/sigma should match exactly at scale 9.
- Cross-runtime comparison may use a proposed absolute tolerance <= 0.000000001 for mu and sigma, subject to PM approval.
- Legacy global Rating is not an expected target for Players with cross-Workspace history.
- Differences from excluding other Workspace Matches or unattributed adjustments are expected and must be explained.

## 14. Decision register

| Decision | Status |
|---|---|
| One Player profile per (legacy Player, Workspace) | ACCEPTED |
| Match history partitioned by confirmed Session Workspace | PROPOSED |
| Preserve original Player UUID only for one unambiguous profile | PROPOSED |
| Allocate new IDs for multi-Workspace split profiles | PROPOSED |
| Preserve SessionParticipant IDs/codes | ACCEPTED REQUIREMENT |
| Rotate/revoke raw participant capability tokens at cutover | ACCEPTED SECURITY REQUIREMENT |
| Option B independent Rating replay | ACCEPTED |
| Owner-confirmed baseline per Workspace profile | ACCEPTED REQUIREMENT |
| REPLAY_FROM_HISTORY / CUTOVER_ONLY modes | PROPOSED |
| No automatic RatingAdjustment fan-out | ACCEPTED |
| Quarantine incomplete evidence/dependency chains | ACCEPTED REQUIREMENT |
| UNVERIFIED profile has no numeric Rating | ACCEPTED REQUIREMENT |
| weng-lin-pl-v1 as final migration engine | BLOCKED pending deterministic replay verification |
| Actual multi-Workspace Player counts | BLOCKED |
| Owner baseline attestations | BLOCKED |
| Legacy adjustment ownership | BLOCKED |
| Token TTL/hash format and rebind schedule | BLOCKED |

## 15. Non-execution

No production data was read, exported or changed. No Player partition, Rating replay, token rotation, migration, test or deployment was performed.
