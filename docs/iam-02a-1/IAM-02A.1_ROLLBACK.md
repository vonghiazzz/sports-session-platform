# IAM-02A.1 — Migration Rollback, Recovery & Compatibility Plan

**Status:** PROPOSED / PM RPO AND DATA-LOSS APPROVAL REQUIRED  
**Classification:** DESIGN ONLY  
**Current Sports schema:** Flyway V18  
**Current V11 constraint:** Global partial unique phone index

## 1. Purpose

Define separate recovery strategies for:
1. Failure before tenant cutover.
2. Failure after tenant cutover and after new tenant data has been written.

A pre-cutover snapshot restore and a post-cutover recovery are not interchangeable.

## 2. Non-negotiable safety conditions

- Do not rewrite V1–V18.
- Do not create V19 in this task.
- Do not migrate production data without an owner-approved mapping.
- Do not remove the V11 global unique phone index before a duplicate-phone preflight and approved cutover plan.
- Do not assume an old application binary can safely run against a contracted tenant schema.
- Do not claim RPO 0 unless write freeze, backup consistency and delta reconciliation evidence prove it.
- Keep an immutable record of migration snapshot, mapping version, replay version and cutover time.

## 3. Pre-cutover protection

Before any production migration is separately authorized:

1. Identify the exact production database and current schema head.
2. Take a full consistent snapshot.
3. Record backup ID, timestamp, database/schema version and checksum.
4. Restore the snapshot into an isolated database.
5. Verify the restored database is at V18.
6. Validate Player, Session, Match, Finance, Rating and Audit row counts.
7. Reconcile key financial totals and Match result counts.
8. Validate the legacy ownership mapping against the restored copy.
9. Run the proposed Player partition and Rating replay only in the isolated copy.
10. Verify the old application can still operate against the pre-cutover snapshot.
11. Obtain explicit PM approval of recovery RPO, RTO and acceptable data loss.

No production snapshot or restore was performed by IAM-02A.1.

## 4. Pre-cutover snapshot restore

This applies before new tenant writes are accepted.

Trigger examples:
- Ownership mapping rejected.
- Backfill validation fails.
- Composite-key validation fails.
- Rating reconstruction is not trustworthy.
- Application compatibility gate fails before cutover.

Procedure:
1. Stop the migration.
2. Keep or return the application to the old compatible release.
3. Confirm no production writes occurred after the snapshot, or quantify them.
4. Restore the complete pre-cutover V18 snapshot.
5. Verify Flyway history and schema checksums.
6. Verify representative Player, Session, Match, Finance and Rating records.
7. Run read-only health and compatibility verification.
8. Obtain PM authorization before reopening writes.

If writes occurred after the snapshot, restoring it loses those writes unless they are reconciled from a verified delta. Do not silently discard them.

## 5. Post-cutover forward recovery

After tenant-aware application writes begin, restoring the pre-cutover snapshot may destroy:
- New Workspace records.
- Membership invitations and acceptances.
- Player profiles created after partitioning.
- New Sessions, Participants and Matches.
- Finance payments and settlement changes.
- New Rating events.
- Audit events.
- New Venue grants and custom Shuttle presets.

Therefore, the default post-cutover strategy is forward recovery, not blind snapshot restore.

Forward recovery:
1. Freeze the affected writes.
2. Preserve the current database and take a forensic snapshot.
3. Identify the failing migration/application operation.
4. Determine whether the failure is data, schema, authorization or application logic.
5. Prepare a reviewed, idempotent repair or forward migration.
6. Validate the repair on a restored copy.
7. Apply the repair under a controlled maintenance window.
8. Reconcile affected aggregates and audit records.
9. Re-run the relevant authorization and integrity acceptance suite.
10. Reopen writes only after explicit release approval.

Do not manually delete tenant data to make a migration pass.

## 6. Write freeze

Before cutover, freeze writes to:
- Workspace and Membership.
- Venue, Court and Venue grants.
- Player and PlayerSportProfile.
- Session and SessionParticipant.
- SessionCourt.
- Match and MatchParticipant.
- MatchPlan and MatchPlanParticipant.
- PlayerRating, RatingEvent and RatingAdjustment.
- SessionFinance and FinancePayment.
- TurnCall and PlayerPushSubscription.
- SessionAuditEvent.
- ShuttleCatalogPreset.

Operational controls:
- Put Host mutation endpoints into an approved maintenance/read-only mode.
- Drain in-flight transactions.
- Stop or pause Rating reconciliation workers.
- Stop or pause background TurnCall mutation workers.
- Stop queued imports and administrative bulk changes.
- Drain or close Host SSE mutation paths.
- Capture the final pre-cutover snapshot only after writes are quiescent.
- Record the exact freeze start/end and cutover timestamp.

Player read-only access may remain only if the approved plan proves it cannot create or mutate tenant-owned data. Otherwise, freeze it too.

## 7. Delta reconciliation

### 7.1. During freeze

No business writes should be accepted. Requests should be rejected with a controlled maintenance response or durably queued through a separately approved mechanism.

If writes are accepted accidentally:
- Capture request IDs and affected resource IDs.
- Do not continue cutover until the delta is reconciled.
- Reconcile each operation idempotently.
- Verify Finance and Match totals again.

### 7.2. After cutover

A recovery ledger should capture all post-cutover mutations with:
- Workspace ID.
- Resource type and ID.
- Operation ID/idempotency key.
- Actor membership.
- Before/after version.
- Timestamp.
- Reconciliation status.

If full snapshot restore is proposed after post-cutover writes:
1. Freeze writes again.
2. Export a consistent post-cutover delta.
3. Restore the pre-cutover snapshot into an isolated recovery database.
4. Apply the tenant mapping and delta through a reviewed, idempotent transformation.
5. Validate resource ownership and referential integrity.
6. Validate Finance balances, Match outcomes, Rating replay and audit attribution.
7. Obtain PM approval of any unrecoverable data loss.
8. Promote only after explicit release approval.

If the delta cannot be reconstructed reliably, use forward recovery rather than snapshot rollback.

## 8. Application/database compatibility

Use an expand/backfill/validate/enforce/contract sequence. Exact releases are not designed or authorized here.

| Application | Database state | Compatibility expectation |
|---|---|---|
| Existing V18 application | Original V18 schema | Current baseline |
| Existing application | Additive expanded schema with nullable new columns/tables | May remain compatible only if new constraints do not reject old writes; must be verified in a future task |
| Transitional tenant-aware application | Expanded schema and backfilled data | Required migration phase |
| Tenant-aware application | Enforced tenant constraints and non-unique phone semantics | Target runtime |
| Old application binary | Contracted tenant schema / duplicate phones present | NOT SAFE unless explicit compatibility is proven |

Important:
- Dropping the V11 global phone index allows duplicate phones that the old application may not expect.
- The old application may still run technically but would not enforce tenant isolation.
- Never route tenant production traffic to an old application binary after tenant isolation is enforced.
- Keep schema expansion additive until the tenant-aware application is ready.
- Contract old constraints only after the new application is active and verified.

## 9. V11 phone-index rollback limitation

V11 creates a global unique partial index for non-null phone_number.

Once duplicate phone values are admitted, recreating that index will fail.

Therefore:
- Do not treat dropping the V11 index as trivially reversible.
- Preserve a pre-cutover V18 snapshot.
- Record duplicate-phone inventory before and after cutover.
- Do not attempt to recreate global uniqueness without a reviewed duplicate resolution plan.
- Phone duplicate resolution must never merge Player profiles automatically.

## 10. RPO, RTO and data-loss approval

No RPO/RTO is assumed or claimed.

PM must approve:
- Target RPO for Session and Match data.
- Target RPO for Finance/payment data.
- Target RPO for Player/Rating history.
- Target RTO.
- Whether a post-cutover full snapshot restore is permitted.
- Whether any loss of writes after cutover is acceptable.
- Who may authorize data-loss acceptance.

Recommended policy:
- Finance/payment and completed Match results should have no unapproved data loss.
- If a recovery path cannot prove preservation, keep the system in maintenance mode and use forward recovery.
- Any non-zero RPO must be explicit, quantified and approved before production cutover.

## 11. Rollback decision matrix

| Failure point | Recovery |
|---|---|
| Before schema change | Abort; no database action |
| During isolated rehearsal | Restore disposable database |
| After additive schema, before production writes | Restore pre-cutover snapshot if required |
| During backfill under write freeze | Abort and restore pre-cutover snapshot after verification |
| After cutover but before new writes | Snapshot restore may be possible after compatibility review |
| After tenant writes begin | Prefer forward recovery; snapshot restore requires delta reconciliation |
| Duplicate phones exist | Do not recreate V11 global unique index blindly |
| Rating replay mismatch | Quarantine affected profiles and repair forward |
| Cross-tenant FK violation | Keep writes frozen; repair mapping/constraints forward |
| Finance discrepancy | Keep Finance mutations frozen; reconcile from authoritative evidence |

## 12. Decision register

| Decision | Status |
|---|---|
| Pre-cutover snapshot restore as recovery path | PROPOSED |
| Post-cutover forward recovery as default | PROPOSED |
| Mandatory write freeze for cutover | PROPOSED |
| Idempotent delta reconciliation ledger | PROPOSED |
| Expand/backfill/validate/enforce/contract | PROPOSED |
| No blind rollback to old app after duplicate phones exist | PROPOSED |
| RPO/RTO targets | BLOCKED / PM APPROVAL |
| Acceptable data loss | BLOCKED / PM APPROVAL |
| Production restore authorization | BLOCKED / SEPARATE APPROVAL |

## 13. Non-execution

No backup, restore, write freeze, migration, database change, application change, test or deployment was performed by IAM-02A.1.
