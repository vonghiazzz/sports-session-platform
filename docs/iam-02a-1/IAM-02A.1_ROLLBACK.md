# IAM-02A.1 — Migration Rollback, Recovery & Compatibility Plan

**Status:** DATA-PRESERVATION POLICY ACCEPTED / RECOVERY DESIGN PROPOSED  
**Classification:** DESIGN ONLY  
**Current Sports schema:** Flyway V18  
**Current V11 constraint:** Global partial unique phone index

## 1. Purpose

Separate:
1. Pre-cutover snapshot restore, before tenant-aware production writes begin.
2. Post-cutover forward recovery, after new Workspace/tenant data has been written.

They are not interchangeable.

## 2. Accepted safety policy

- No unapproved loss of Finance/payment records.
- No unapproved loss of completed Match results.
- No blind migration of unresolved Workspace ownership.
- No rewrite of V1–V18.
- No V19 in this task.
- No production data migration without separate approval.
- No numeric RPO/RTO or data-loss allowance is assumed.
- A pre-cutover snapshot restore must not silently reactivate revoked Player capability tokens.

## 3. Pre-cutover protection

Before a separately approved production migration:
1. Identify the exact production database and schema head.
2. Take a consistent full snapshot.
3. Record backup ID, timestamp, schema version and checksum.
4. Restore into an isolated database.
5. Verify V18 migration history/checksums.
6. Validate Player, Session, Match, Finance, Rating, Audit and Push row counts.
7. Reconcile Finance totals and completed Match results.
8. Validate approved Venue/Session/Player ownership mapping.
9. Run Player partition and Rating replay only in the isolated copy.
10. Validate application/database compatibility.
11. Verify the capability-token rotation/rebind plan.
12. Obtain PM approval for RPO, RTO and recovery/data-loss policy.

No production snapshot or restore was performed by IAM-02A.1.

## 4. Pre-cutover snapshot restore

Applies before tenant-aware production writes are accepted.

Triggers:
- Ownership mapping rejected.
- Backfill validation fails.
- Composite-key validation fails.
- Rating replay is not trustworthy.
- Application compatibility fails before cutover.

Procedure:
1. Stop migration and keep writes frozen.
2. Confirm whether any production writes occurred after the snapshot.
3. If none, restore the complete pre-cutover V18 snapshot.
4. Verify Flyway history and checksums.
5. Verify representative Player, Session, Match, Finance and Rating records.
6. Verify capability token state and QR/PWA rebind decision.
7. Obtain PM authorization before reopening writes.

If post-snapshot writes occurred, quantify and reconcile them before restore. Do not silently discard them.

## 5. Participant capability token rollback safety

Verified V8 source stores the raw UUID bearer token in session_participants.personal_access_token; there is no expiry/revocation column. Tenant cutover therefore rotates all participant tokens and invalidates old links.

A rollback to a pre-cutover V18 snapshot would otherwise restore the old raw tokens and could reactivate them.

Required rollback step:
1. Restore the V18 snapshot into the recovery database.
2. Before reopening the old V18 application or Player access routes, rotate every session_participants.personal_access_token to a fresh UUID in the restored V18 schema.
3. Confirm old tokens no longer resolve.
4. Reissue QR links and require Player PWA rebind/rescan.
5. Do not export old/new raw tokens into the recovery ledger or logs.
6. Re-register Push subscriptions if their private subscription material cannot be safely retained.

This token rotation is required even when restoring the old schema/application. It preserves SessionParticipant IDs but intentionally invalidates old bearer links.

## 6. Post-cutover forward recovery

After tenant-aware application writes begin, restoring the pre-cutover snapshot may destroy:
- Workspaces and Memberships.
- Invitations and permission overrides.
- Venue grants and custom Shuttle presets.
- Workspace-local Player profiles.
- New Sessions, Participants, Matches and MatchPlans.
- Finance payments and settlement changes.
- Rating events and new baselines.
- Audit events.
- New Push subscriptions and capability token state.

Therefore the default post-cutover strategy is forward recovery, not blind snapshot restore.

Procedure:
1. Freeze affected writes.
2. Preserve the current database in a forensic snapshot.
3. Identify whether failure is data, schema, authorization or application logic.
4. Prepare an idempotent repair/forward migration.
5. Validate on an isolated restored copy.
6. Apply under controlled maintenance.
7. Reconcile ownership, Match, Finance, Rating and audit state.
8. Re-run the future acceptance suite.
9. Reopen writes only after explicit release approval.

Do not delete tenant data to make a migration pass.

## 7. Write freeze

Before cutover, freeze writes to:
- Workspace/Membership/Invitation/Permission Override.
- Venue/Court/Venue Grant.
- Player/PlayerSportProfile.
- Session/SessionParticipant/SessionCourt.
- Match/MatchParticipant/MatchPlan.
- PlayerRating/RatingEvent/RatingAdjustment.
- SessionFinance/FinancePayment.
- TurnCall/PlayerPushSubscription.
- SessionAuditEvent.
- ShuttleCatalogPreset.

Operational controls:
- Put Host mutation endpoints into approved maintenance/read-only mode.
- Drain in-flight transactions.
- Pause Rating processing/reconciliation.
- Pause TurnCall mutation/reminder workers where required.
- Stop bulk imports and administrative changes.
- Drain/close Host SSE mutation paths.
- Capture the final snapshot only after writes are quiescent.
- Record freeze start/end and cutover timestamp.

Player read-only access may remain only if proven not to create/mutate tenant-owned data. Otherwise freeze it too.

## 8. Delta reconciliation

A recovery ledger records:
- Workspace ID.
- Resource type and ID.
- Operation/idempotency key.
- Actor Membership ID.
- Before/after version.
- Timestamp.
- Reconciliation status.

During a freeze, business writes must be rejected with a controlled maintenance response or durably queued only through a separately approved mechanism.

If a write is accepted accidentally:
- Capture request and resource IDs.
- Stop cutover.
- Reconcile idempotently.
- Recheck Finance totals and Match results.

If post-cutover snapshot restore is proposed:
1. Freeze writes.
2. Export a consistent delta excluding raw bearer tokens and other secrets.
3. Restore pre-cutover snapshot into an isolated recovery database.
4. Apply approved tenant mapping and delta through reviewed idempotent transformations.
5. Rotate participant capability tokens as described in Section 5.
6. Validate ownership, FKs, Finance totals, Match outcomes, Rating replay and audit attribution.
7. Obtain PM approval of any unrecoverable data loss.
8. Promote only after explicit release approval.

If delta cannot be reconstructed reliably, use forward recovery rather than snapshot rollback.

## 9. Application/database compatibility

Use expand/backfill/validate/enforce/contract. Exact releases are not designed or authorized here.

| Application | Database | Compatibility |
|---|---|---|
| Existing V18 application | Original V18 schema | Current baseline |
| Existing application | Additive nullable tenant columns/tables | May remain compatible only if new constraints do not reject old writes; must be proven |
| Transitional tenant-aware application | Expanded schema + mapped/backfilled data | Required migration phase |
| Tenant-aware application | Enforced tenant constraints + non-unique phone semantics | Target runtime |
| Old application binary | Contracted tenant schema / duplicate phone data | NOT SAFE unless explicitly proven |

Important:
- Dropping V11 global phone uniqueness allows duplicate phones the old application may not expect.
- Old application may execute technically but does not enforce tenant isolation.
- Never route tenant traffic to an old application binary after tenant constraints are enforced.
- Keep schema expansion additive until the tenant-aware application is ready.
- Contract old constraints only after the tenant-aware release is active and verified.

## 10. V11 phone-index rollback limitation

V11 creates a global unique partial index on non-null phone_number.

After duplicate phone values are admitted, recreating the old index may fail.

Therefore:
- Do not treat dropping V11 uniqueness as trivially reversible.
- Preserve pre-cutover V18 snapshot.
- Record duplicate-phone inventory before/after.
- Do not recreate global uniqueness without a separately reviewed duplicate policy.
- Never merge Player profiles to satisfy the old index.

## 11. RPO, RTO and data-loss approval

**Status: BLOCKED**

No numeric RPO/RTO or data-loss allowance is approved.

PM must separately approve:
- Target RPO for Session/Match.
- Target RPO for Finance/payment.
- Target RPO for Player/Rating history.
- Target RTO.
- Whether post-cutover full snapshot restore is permitted.
- Whether any non-zero data loss is acceptable.
- Who may authorize data-loss acceptance.

Accepted policy: no unapproved loss of Finance/payment records or completed Match results. If preservation cannot be proven, keep the system in maintenance mode and use forward recovery.

## 12. Recovery decision matrix

| Failure point | Recovery |
|---|---|
| Before schema change | Abort; no DB action |
| Isolated rehearsal | Restore disposable DB |
| Additive schema before production writes | Restore pre-cutover snapshot if needed |
| Backfill under write freeze | Abort/restore after delta check |
| Cutover before tenant writes | Snapshot restore may be possible after compatibility review; rotate participant tokens before reopen |
| Tenant writes have begun | Prefer forward recovery; snapshot restore requires delta reconciliation |
| Duplicate phones exist | Do not recreate V11 global unique index blindly |
| Rating replay mismatch | Quarantine affected profiles and repair forward |
| Cross-tenant FK violation | Keep writes frozen and repair mapping/constraints |
| Finance discrepancy | Keep Finance mutations frozen and reconcile from authoritative evidence |
| Old capability tokens in restored snapshot | Rotate all before reopening Player access |

## 13. Decision register

| Decision | Status |
|---|---|
| No unapproved loss of Finance/payment or completed Match results | ACCEPTED |
| Pre-cutover snapshot restore as recovery path | PROPOSED |
| Post-cutover forward recovery as default | PROPOSED |
| Mandatory write freeze for cutover | PROPOSED |
| Idempotent delta reconciliation ledger | PROPOSED |
| Expand/backfill/validate/enforce/contract | PROPOSED |
| Rotate participant tokens after V18 snapshot restore | ACCEPTED SECURITY REQUIREMENT |
| Numeric RPO/RTO | BLOCKED |
| Acceptable data-loss allowance | BLOCKED |
| Production restore authorization | BLOCKED / separate PM approval |

## 14. Non-execution

No backup, restore, write freeze, migration, database change, application change, test or deployment was performed by IAM-02A.1.
