# IAM-02A.1 — Workspace Membership, Invitation Lifecycle & RBAC

**Status:** PRIMARY ROLE + OVERRIDES ACCEPTED / DETAIL REFINEMENT SUBMITTED
**Classification:** DESIGN ONLY
**EOP dependency:** IAM-01R.1–1.4 BLOCKED

## 1. Accepted model

Exactly one Primary Role per active Workspace Membership plus explicit ALLOW/DENY permission overrides is APPROVED by PM.

v1 does not support multiple simultaneous role assignments. A member with multiple duties has one Primary Role and receives explicit additional permission overrides.

This is a fixed Sports domain authorization model, not a replacement IAM engine.

## 2. Fixed Primary Role catalog

**Status: ACCEPTED**

| Role | Purpose |
|---|---|
| WORKSPACE_OWNER | Workspace administration, ownership transfer and all permitted Workspace business actions |
| HOST_MANAGER | Session creation/operation, roster and Match management |
| OPERATIONS_STAFF | Check-in and limited operational tasks |
| FINANCE_MANAGER | Finance and settlement operations |
| READ_ONLY | Read-only access to permitted Workspace projections |

Exactly one role is active per membership. Multiple Workspace Owner memberships are allowed, but a Workspace must never have zero ACTIVE Owners.

## 3. Fixed permission catalog

**Status: PROPOSED CATALOG / EOP PROVISIONING BLOCKED**

Codes use the three-segment module.resource.action shape observed in the EOP IAM discovery. These names are proposed Sports permission identifiers; this document does not claim they already exist in EOP.

### Workspace and membership
- sports.workspace.read
- sports.member.read
- sports.member.invite
- sports.member.role_change
- sports.member.revoke
- sports.permission.grant
- sports.permission.revoke
- sports.workspace.transfer

### Venue and Court
- sports.venue.read
- sports.venue.manage
- sports.venue_grant.manage
- sports.court.read
- sports.court.manage
- sports.court.allocate

### Player and Rating
- sports.player.read
- sports.player.create
- sports.player_identity.manage
- sports.player_skill.manage
- sports.rating.read

### Session and operations
- sports.session.read
- sports.session.create
- sports.session.manage
- sports.session.lifecycle
- sports.participant.read
- sports.participant.manage
- sports.participant.checkin
- sports.match.read
- sports.match.manage
- sports.match_plan.read
- sports.match_plan.manage
- sports.matchmaking.run
- sports.audit.read

### Finance
- sports.finance.read
- sports.finance_summary.read
- sports.finance.edit
- sports.finance.payment_record
- sports.finance.close
- sports.finance.export

No custom permission codes or user-defined role builder are supported.

## 4. Role baseline matrix

**Status: PROPOSED ROLE-TO-PERMISSION BASELINE**

A = allowed by role baseline; D = denied by default; G = explicit ALLOW override required.

| Permission group | Owner | Host Manager | Operations Staff | Finance Manager | Read Only |
|---|---:|---:|---:|---:|---:|
| Workspace read | A | A | A | A | A |
| Member read | A | D | D | D | D |
| Invite/change/revoke members | A | D | D | D | D |
| Grant/revoke permission overrides | A | D | D | D | D |
| Workspace transfer | A | D | D | D | D |
| Venue/Court read | A | A | A | A | A |
| Venue/Court manage | A | D | D | D | D |
| Venue grant manage | A | D | D | D | D |
| Player read | A | A | A | D | A |
| Player create | A | A | D | D | D |
| Player identity/skill manage | A | A | D | D | D |
| Rating read | A | A | D | D | A |
| Session read | A | A | A | A | A |
| Session create/manage/lifecycle | A | A | D | D | D |
| Full participant read | A | A | D | D | D |
| Participant manage | A | A | D | D | D |
| Participant check-in projection/action | A | A | A | D | D |
| Match/MatchPlan read | A | A | C | D | A |
| Match/MatchPlan manage | A | A | D | D | D |
| Matchmaking | A | A | D | D | D |
| Audit read | A | D | D | D | D |
| Finance read | A | D | D | A | D |
| Finance settlement summary | A | D | D | A | D |
| Finance edit | A | D | D | A | D |
| Payment recording | A | D | D | A | D |
| Finance close | A | D | D | G | D |
| Finance export | A | D | D | A | D |

C means the exact limited projection is separately granted and does not include general Player or Finance access.

A HOST_MANAGER may receive explicit Finance ALLOW overrides for selected Finance permissions. This does not create a second role. FINANCE_MANAGER does not receive sports.participant.read, Player directory access or Rating access.

## 5. Permission override semantics

**Status: ACCEPTED**

At most one active override exists for each workspace_membership_id and permission_code.

| Action | Result |
|---|---|
| ALLOW | Grants one named permission beyond role baseline |
| DENY | Blocks one named permission even if role baseline allows it |
| RESET | Revokes the active override and returns to role baseline |

Rules:
1. Active DENY takes precedence over role baseline and local ALLOW for the same permission.
2. If no override exists, use Primary Role baseline.
3. If baseline denies and no ALLOW exists, deny.
4. Grant/revoke/reset requires actor, timestamp and reason.
5. Expiry is authoritative by timestamp; a background job is not required for authorization.
6. If IAM-01R later proves an authoritative EOP DENY applies, a Sports ALLOW must not override it. Cross-system precedence is BLOCKED until evidence exists.

## 6. Owner-only permission delegation and last-Owner lockout

**Status: OWNER-ONLY REQUIREMENT ACCEPTED / TRANSACTION DESIGN PROPOSED**

### 6.1. Non-delegable permission set

The following permissions are protected Owner-only permissions:

- sports.member.invite
- sports.member.role_change
- sports.member.revoke
- sports.permission.grant
- sports.permission.revoke
- sports.workspace.transfer
- sports.venue_grant.manage for a Venue owned by that Workspace

They are never grantable to non-Owners through ALLOW override. They are not removable from WORKSPACE_OWNER through DENY override or RESET.

A Workspace Owner may delegate ordinary operational or Finance permissions, but cannot delegate the ability to administer Workspace membership, change Primary Roles, grant/revoke permissions, transfer Workspace ownership or administer Venue grants.

A non-Owner request to ALLOW any protected permission is rejected. A DENY override targeting a protected Owner permission is rejected.

### 6.2. Last active Owner invariant

A Workspace must retain at least one membership with:
- status ACTIVE; and
- primary_role_code WORKSPACE_OWNER.

The invariant applies to:
- Role change/demotion.
- Membership suspension.
- Membership revocation.
- Identity-link correction that disables the last usable Owner binding.

A transaction that would leave zero active Owners is rejected.

### 6.3. Transfer protocol

Proposed transaction:
1. Lock the Workspace row FOR UPDATE.
2. Lock the current Owner Membership rows in stable ID order.
3. Validate the acting Owner is active and authorized.
4. Promote the accepted successor to WORKSPACE_OWNER.
5. Increment the successor membership_version.
6. Verify at least one ACTIVE Owner exists.
7. Demote/revoke the previous Owner if requested.
8. Recheck the invariant.
9. Write audit and authorization outbox events.
10. Commit atomically.

The previous Owner cannot be demoted before the successor promotion is committed in the same transaction.

If an Owner is the last active Owner, role change, suspension and revocation are denied. A recovery case involving a disabled/lost EOP identity requires a separately audited platform recovery process; no global EOP IAM permission is granted to the Workspace.

## 7. Invitation lifecycle

**Status: SINGLE-USE / 7-DAY POLICY ACCEPTED; RECIPIENT PROOF CONDITIONAL**

### 7.1. Invitation record

Logical fields:
- invitation_id
- workspace_id
- normalized_invitee_email (delivery address only, not identity key)
- invited_primary_role
- invitation_token_hash
- status
- invited_by_membership_id
- created_at
- expires_at
- accepted_at
- accepted_membership_id
- revoked_at
- revoked_by_membership_id

### 7.2. Creation

1. Inviter must be an active WORKSPACE_OWNER.
2. Invitation must be for one of the five fixed roles.
3. Owner-role invitation requires explicit Owner confirmation.
4. Generate a cryptographically random single-use token.
5. Store only its hash.
6. Set PENDING and expires_at = created_at + 7 days.
7. PENDING invitation grants no access.
8. A new invitation is required after expiry; do not extend the old token.

### 7.3. Acceptance

Acceptance requires:
- Authenticated EOP subject.
- Valid, unexpired, unrevoked invitation token.
- Explicit acceptance.
- Verified recipient proof binding the authenticated subject to the intended recipient.

The exact proof claim/method is BLOCKED pending IAM-01R.1–1.4. Do not assume email or phone is a JWT claim. If EOP does not provide an authoritative verified claim, a separately approved challenge is required.

Transactional acceptance:
1. Lock invitation row.
2. Recheck PENDING and current time < expires_at.
3. Verify token hash and recipient proof.
4. Insert ACTIVE Workspace Membership with invited Primary Role.
5. Mark invitation ACCEPTED and bind accepted_membership_id.
6. Initialize membership_version.
7. Write audit/outbox event.
8. Commit.

Acceptance is idempotent only for the same already-accepted membership. A different subject cannot reuse the invitation.

### 7.4. Expiry and revocation

- expires_at is authoritative even if status has not yet been updated by a job.
- At now >= expires_at, acceptance is denied.
- Owner may revoke a PENDING invitation.
- Revocation is soft-state and audited.
- Accepted invitation is historical; revoke the resulting membership separately.

## 8. Membership revocation and version validation

**Status: SOFT REVOCATION + MONOTONIC VERSION ACCEPTED; CROSS-INSTANCE DELIVERY DESIGN PROPOSED**

### 8.1. Version increments

workspace_memberships.membership_version is authoritative and monotonically increases on:
- Primary Role change.
- Permission ALLOW/DENY/RESET.
- Membership ACTIVE/SUSPENDED/REVOKED transition.
- Approved identity binding correction.

Workspace-wide suspension/security changes may additionally increment sports_workspaces.authorization_version.

### 8.2. Sensitive mutation validation

Every sensitive mutation must:
1. Resolve the verified EOP identity through the contract eventually approved by IAM-01R.
2. Begin the Sports mutation transaction.
3. Read the current Workspace row and Membership row from the authoritative Sports database.
4. Lock Membership FOR SHARE and read its current status, Primary Role, membership_version and active overrides in the same transaction.
5. Reject if Membership is not ACTIVE.
6. Resolve effective permission from current role baseline and overrides.
7. Check resource ownership/grant.
8. Execute the mutation before releasing the lock.
9. Fail closed if the authoritative read/lock is unavailable.

Permission grant/revoke and role changes lock the same Membership FOR UPDATE, update the permission/role/status, increment membership_version and write the outbox event in the same transaction. This serializes authorization changes against sensitive mutations.

A local cache entry keyed by membership_version is not sufficient by itself. The current authoritative version must be checked for every sensitive mutation.

### 8.3. Cross-instance invalidation

Proposed:
- Transactional outbox row is written atomically with each version change.
- Every application instance has a durable consumer cursor and consumes every authorization event.
- PostgreSQL notification may wake consumers, but the outbox/cursor is the durable source.
- Event contains Workspace ID, Membership ID, new membership_version and change type; it contains no token or unnecessary PII.
- Each instance invalidates cached entries with lower versions.
- Each instance terminates Host SSE subscriptions for the changed Membership.
- Each instance catches up from its last durable cursor after restart/disconnect.
- Sensitive mutations still query authoritative version; outbox delivery is not the authorization source.

### 8.4. SSE and frontend cache

- Host SSE connection is bound to Workspace ID, Membership ID and the version at subscription.
- On invalidation event, close that Membership's Host SSE streams.
- On heartbeat and before sending a privileged Host event, recheck current Membership status/version; close on mismatch.
- Frontend clears Workspace-scoped query cache, selected Workspace state and local pending mutations after membership revocation/version change, Workspace switch or 401/403.
- Browser BroadcastChannel may coordinate tabs, but is not a security authority.

Read cache TTL and outbox transport tuning remain implementation decisions. No EOP or Redis behavior is assumed.

## 9. Finance Manager Session projection

**Status: PROPOSED SECURITY PROJECTION REQUIRED BY PM REVIEW**

FINANCE_MANAGER has sports.session.read and Finance permissions but does not receive sports.participant.read.

Therefore, sports.session.read must not return the generic full Session/roster projection to Finance Manager.

Proposed separate FinanceSessionProjection:
- sessionId
- title
- plannedStartAt / plannedEndAt
- Session status
- Venue display label and allocated Court labels only when the Finance view is authorized to read those labels
- Finance totals needed for settlement

Its participant settlement rows contain only:
- sessionParticipantId (reference needed for payment recording)
- participantCode
- displayName
- amountOwed
- amountPaid
- settlement status

The existing SessionFinanceResponse.ParticipantPaymentResponse already contains these settlement fields. The new authorization boundary must expose them only through the Finance projection.

Never include:
- Player ID or PlayerCode
- Phone or phoneLast4
- SkillLevel or Rating
- Match history
- Buddy pair
- Check-in, pause, waiting or leave history
- Personal access token
- Push endpoint or keys
- Host notes or unrelated Player fields

Generic Session reads for Finance Manager return only the safe Session shell. Full roster requires sports.participant.read, which FINANCE_MANAGER does not have by default. Finance summary permission does not imply general participant read.

## 10. Decision register

| Decision | Status |
|---|---|
| Exactly one Primary Role per Membership | ACCEPTED |
| Five fixed Primary Roles | ACCEPTED |
| Explicit ALLOW/DENY overrides | ACCEPTED |
| No multiple-role composition in v1 | ACCEPTED |
| Protected Owner-only delegation permissions | ACCEPTED REQUIREMENT |
| Last active Owner cannot be demoted/revoked/suspended | ACCEPTED REQUIREMENT |
| Workspace-row locking for owner transfer | PROPOSED |
| Single-use hash-stored invitation | ACCEPTED |
| 7-day default invitation expiry | ACCEPTED |
| Verified recipient proof on acceptance | ACCEPTED CONDITION / METHOD BLOCKED |
| Soft Membership revocation | ACCEPTED |
| Monotonic membership_version | ACCEPTED |
| Authoritative current-version check for sensitive mutations | ACCEPTED |
| Transactional outbox/per-instance cursor | PROPOSED |
| Host SSE termination and frontend cache invalidation | ACCEPTED REQUIREMENT / DELIVERY DESIGN PROPOSED |
| Finance-specific Session projection | PROPOSED |
| EOP cross-system DENY precedence | BLOCKED |
| EOP permission provisioning/response DTO | BLOCKED |

## 11. Cross-document references

- ADR and status register: [IAM-02A.1_ADR_RECONCILIATION.md](./IAM-02A.1_ADR_RECONCILIATION.md)
- Candidate keys/FKs: [IAM-02A.1_TENANT_ERD.md](./IAM-02A.1_TENANT_ERD.md)
- Venue grant concurrency: [IAM-02A.1_VENUE_GRANTS.md](./IAM-02A.1_VENUE_GRANTS.md)
