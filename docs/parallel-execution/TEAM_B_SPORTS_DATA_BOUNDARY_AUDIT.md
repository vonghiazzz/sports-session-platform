# TEAM B — SPORTS DATA BOUNDARY & LEGACY OWNERSHIP PREFLIGHT

**Canonical plan:** [SPORTS_EOP_PARALLEL_EXECUTION_PLAN.md](./SPORTS_EOP_PARALLEL_EXECUTION_PLAN.md)  
**GitHub task:** [Issue #104](https://github.com/vonghiazzz/sports-session-platform/issues/104)  
**Existing PR #100:** FROZEN / UNMERGED due EOP repository ownership decision.  
**Owner:** Team B — Sports Data Architecture Audit  
**Mode:** READ-ONLY Sports source/migration audit. EOP-independent.

## Mission

Prepare a source-evidence-based inventory of Sports data relationships and possible ownership boundaries. This work is preparation only. It must not create a replacement IAM, Workspace implementation or tenant migration.

## Work packages

### B-01 — Resource inventory
Inspect source and migrations for:
- Player / PlayerSportProfile.
- PlayerRating / RatingEvent / RatingAdjustment.
- Venue / Court.
- Session / SessionParticipant / SessionCourt.
- Match / MatchParticipant.
- MatchPlan / MatchPlanParticipant.
- SessionFinance / payments / shuttle items.
- SessionAudit.
- TurnCall.
- PlayerPushSubscription.
- Participant personal access tokens.
- Notifications and operational records referencing those resources.

For every resource document:
- PK/FK and unique constraints.
- Relationship/cardinality.
- Parent/source of truth.
- Lifecycle and deletion behavior.
- API/background-job consumers.
- Global lookup assumptions.
- Candidate ownership boundary as hypothesis only.
- Unresolved/ambiguous cases.
- Exact source path, method and migration version.

### B-02 — Player/Rating history
- Map Player to SessionParticipant and MatchParticipant.
- Identify Players appearing in multiple historical Sessions.
- Map RatingEvent/RatingAdjustment dependencies.
- Identify whether history can be partitioned without changing completed Match results.
- Identify unowned adjustments and ambiguous histories.
- No Rating replay, reassignment or production data access.

### B-03 — Finance and audit
- Map finance totals, participant payments and shuttle expenses to Session.
- Identify any global query/export assumptions.
- Identify missing actor attribution in SessionAudit.
- Document data exposure risk as source-level evidence, not a claim of a production breach.
- No changes to Finance behavior.

### B-04 — Venue/Court
- Map Venue/Court to SessionCourt and Match.
- Identify existing owner assumptions.
- Describe future own-Venue vs borrowed-Venue implications only as proposals.
- Do not implement grants or alter schema.

### B-05 — Team C dependency
- Inventory current Match/TurnCall relationships.
- List constraints affected by the new CALLING/ACK lifecycle.
- Mark Team C's proposed schema as pending PM approval.
- Do not edit Team C files or branch.

### B-06 — Capability token safety
- Determine where participant capability tokens are stored, returned and consumed.
- Record scope, expiry/revocation properties from source/migrations.
- Never copy raw bearer values into reports, logs or fixtures.
- Do not rotate or modify tokens.

## Deliverables
1. SPORTS_DATA_RESOURCE_INVENTORY.md
2. SPORTS_PLAYER_RATING_HISTORY_MAP.md
3. SPORTS_FINANCE_AUDIT_MAP.md
4. SPORTS_VENUE_COURT_RELATIONSHIP_MAP.md
5. SPORTS_TENANT_BOUNDARY_RISKS.md
6. CROSS_TEAM_DEPENDENCIES.md

Each statement must be tagged VERIFIED / INFERRED / UNKNOWN. Include source paths, methods, migration versions and line references.

## Restrictions
- READ ONLY.
- No EOP source access or modifications.
- PR #100 remains frozen; no commits.
- No IAM replacement or login system in Sports.
- No tenant_id, Workspace schema or V19.
- No production DB access.
- No merge or deployment.
- Do not edit Team A/Team C files.

## Acceptance
- All listed resources inventoried.
- Player/Rating history mapped.
- Finance and Venue relationships documented.
- Team C dependency identified.
- No guessed ownership.
- Complete evidence and limitations.

Post progress in Issue #104. If documentation needs a Git commit, use a dedicated audit branch and one PR only after checking no shared-file conflict. PM approval required before any source/schema change.
