# IAM-02A.1 — Workspace Membership, Invitation Lifecycle & RBAC

**Status:** PROPOSED DESIGN / PM APPROVAL REQUIRED  
**Classification:** DESIGN ONLY  
**EOP dependency:** IAM-01R.1–1.4 BLOCKED

## 1. Decision

Select one Primary Role per Workspace Membership, combined with explicit permission overrides.

Do not support multiple simultaneous primary role assignments in v1.

This keeps the authorization state auditable and prevents accidental permission unions. A member who performs more than one function receives one primary role and explicit additional permissions.

This is a limited Sports domain authorization model, not a replacement IAM engine.

## 2. Comparison

| Criterion | One primary role + overrides | Multiple role assignments |
|---|---|---|
| Effective role state | One clear role | Union of multiple roles |
| Auditability | One role change plus explicit permission events | Must explain which role supplied each permission |
| Revocation | Revoke/deny one permission or change primary role | Remove one role but permission may remain from another |
| Host + Finance combination | Explicit Finance grant | Assign Host and Finance roles |
| Conflict risk | Explicit DENY can override role baseline | Overlapping roles create implicit unions |
| Implementation | Smaller fixed catalog | More assignment lifecycle and precedence logic |
| Customization | Sparse exceptions only | Role composition and role assignment complexity |
| v1 recommendation | SELECT | NOT SELECTED |

**Selected model: one primary role plus per-permission overrides. Status: PROPOSED.**

## 3. Role catalog

Exactly one active primary role is stored on each active Workspace Membership.

| Role code | Intended use |
|---|---|
| WORKSPACE_OWNER | Owns Workspace administration and all permitted Workspace business actions |
| HOST_MANAGER | Creates and operates Sessions, manages roster and Matches |
| OPERATIONS_STAFF | Check-in and limited Session operations |
| FINANCE_MANAGER | Finance and settlement actions |
| READ_ONLY | Read-only access to permitted Workspace business information |

No platform support role is included in the Workspace role catalog. Any platform support access is a separate, audited break-glass process and is not inherited from EOP global administration.

## 4. Permission catalog

The following is a proposed fixed Sports permission catalog. Codes use the three-segment module.resource.action shape observed in the EOP IAM-01 report, but their provisioning and effective permission contract remain BLOCKED until IAM-01R.3–1.4. These are not claims that the codes already exist in EOP. The catalog is not a user-editable permission engine.

### Workspace and membership

- sports.workspace.read
- sports.member.read
- sports.member.invite
- sports.member.role_change
- sports.member.revoke
- sports.permission.grant
- sports.permission.revoke

### Venue and Court

- sports.venue.read
- sports.venue.manage
- sports.venue.grant.manage
- sports.court.read
- sports.court.manage
- sports.court.allocate

### Player and Rating

- sports.player.read
- sports.player.create
- sports.player.identity.manage
- sports.player.skill.manage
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
- sports.finance.participant_summary.read
- sports.finance.edit
- sports.finance.payment.record
- sports.finance.close
- sports.finance.export

Finance permissions are separate. No generic Host permission implicitly grants Finance access.

## 5. Role baseline matrix

A = allowed by role baseline; D = denied by default; G = requires explicit ALLOW override.

| Permission group | Owner | Host Manager | Operations Staff | Finance Manager | Read Only |
|---|---:|---:|---:|---:|---:|
| Workspace read | A | A | A | A | A |
| Membership read | A | D | D | D | D |
| Invite/change/revoke members | A | D | D | D | D |
| Grant/revoke permission overrides | A | D | D | D | D |
| Venue/Court read | A | A | A | A | A |
| Venue/Court manage | A | D | D | D | D |
| Venue grant manage | A | D | D | D | D |
| Player read | A | A | A | D | A |
| Player create | A | A | D | D | D |
| Player identity/skill manage | A | A | D | D | D |
| Rating read | A | A | D | D | A |
| Session read | A | A | A | A | A |
| Session create/manage/lifecycle | A | A | D | D | D |
| Participant read | A | A | A | D | A |
| Participant manage | A | A | D | D | D |
| Participant check-in | A | A | A | D | D |
| Match/MatchPlan read | A | A | A | D | A |
| Match/MatchPlan manage | A | A | D | D | D |
| Matchmaking run | A | A | D | D | D |
| Audit read | A | D | D | D | D |
| Finance read | A | D | D | A | D |
| Finance participant summary | A | D | D | A | D |
| Finance edit | A | D | D | A | D |
| Finance payment record | A | D | D | A | D |
| Finance close | A | D | D | G | D |
| Finance export | A | D | D | A | D |

Finance Manager receives no Player directory, Rating or full roster permission. The Finance participant summary is a deliberately narrow view of names and settlement amounts for participants in the Finance Manager's own Workspace Session. It must not expose phone, skill, Rating or another Workspace's roster.

A Host Manager may receive an explicit Finance grant if the Workspace Owner chooses to delegate it. The grant is visible and auditable; it is not implied by HOST_MANAGER.

## 6. Override model

One active override per (workspace_membership_id, permission_code).

Fields:
- workspace_id
- membership_id
- permission_code
- effect: ALLOW or DENY
- status: ACTIVE, REVOKED or EXPIRED
- valid_from
- expires_at, optional
- granted_by_membership_id
- revoked_by_membership_id
- reason
- created_at
- revoked_at
- version

### Semantics

1. An active DENY overrides the primary role baseline.
2. An active ALLOW grants the permission when no active DENY exists.
3. With no active override, the primary role baseline applies.
4. If the role baseline denies and no ALLOW exists, access is denied.
5. RESET revokes the active override and returns the membership to its role baseline.
6. A grant or revoke action never changes the membership's primary role.
7. The fixed permission catalog cannot be expanded by Workspace members.

If IAM-01R proves that EOP supplies an authoritative applicable DENY, that denial must not be overridden by a Sports-local ALLOW. The exact cross-system precedence remains BLOCKED until the EOP contract is verified.

## 7. Permission administration safeguards

- Only WORKSPACE_OWNER may invite members, change primary roles, grant/revoke overrides and revoke memberships.
- A Workspace Owner cannot grant EOP global IAM administration permissions.
- A Workspace Owner cannot create a role or permission code.
- Owner cannot grant platform support or global administration.
- At least one ACTIVE WORKSPACE_OWNER must remain in each ACTIVE Workspace.
- Revoking or demoting the last active Owner is rejected.
- Ownership transfer requires promoting another accepted member to WORKSPACE_OWNER before the previous Owner can be demoted or revoked.
- Role and override changes require an audit reason.
- Finance close is a separately controlled permission even for Finance Manager.
- No request-supplied role or permission list is trusted.

## 8. Invitation lifecycle

### 8.1. Invitation record

Logical fields:
- invitation_id
- workspace_id
- normalized_invitee_email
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
- decline_reason, if supplied

### 8.2. Create invitation

1. Inviter must have sports.member.invite.
2. Inviter must be an active Workspace Owner in the target Workspace.
3. Role must be one of the five supported primary roles.
4. Owner role invitations require explicit Owner confirmation.
5. Create a cryptographically random, single-use token.
6. Store only the token hash.
7. Set status PENDING.
8. Proposed default expiry: 7 days.
9. A new invitation is required after expiry; extending an old bearer token is not recommended.
10. Do not expose pending invitations as memberships or grant access.

Invitation delivery transport is not specified here. It must use an approved delivery mechanism; no provider or EOP endpoint is assumed.

### 8.3. Acceptance

Acceptance requires:
- An authenticated EOP subject.
- A valid, unexpired, unrevoked invitation token.
- Explicit acceptance by the invitee.
- Proof that the authenticated subject is entitled to accept the intended invitation.

The final proof method is BLOCKED until IAM-01R confirms whether EOP provides an authoritative verified-email or equivalent identity claim. Do not assume that email or phone is a JWT claim. If no supported verified claim exists, a separately approved challenge is required.

Acceptance is transactional:
1. Lock the invitation row.
2. Recheck PENDING and expires_at.
3. Verify invitation token hash.
4. Verify invitee identity and recipient proof.
5. Insert Workspace Membership with the invited role and status ACTIVE.
6. Mark invitation ACCEPTED and bind accepted_membership_id.
7. Increment Workspace authorization version.
8. Commit.
9. Repeated acceptance is idempotent only for the same accepted membership; a different subject is denied.

### 8.4. Expiry

- expires_at is authoritative even if a background job has not updated status.
- Once now >= expires_at, invitation cannot be accepted.
- A background process may mark it EXPIRED for reporting, but authorization does not depend on that process.
- Expiry creates an audit event.

### 8.5. Revocation

- Owner may revoke a PENDING invitation.
- Revocation locks the invitation row and sets REVOKED, revoked_at and revoked_by.
- A revoked token can never be accepted.
- Accepted invitations cannot be revoked as invitations; the resulting membership must be revoked separately.

### 8.6. Membership revocation

- Owner sets membership status REVOKED; no hard delete.
- membership_version increments.
- Current requests re-resolve membership and deny subsequent operations.
- Host SSE subscriptions for that membership are closed.
- Frontend Workspace cache and drafts are invalidated on membership revocation or Workspace switch.
- Historical actor references remain resolvable in audit.
- The last active Owner cannot be revoked.

## 9. Membership version and cache invalidation

membership_version increments on:
- Invitation acceptance/activation.
- Primary role change.
- Permission ALLOW/DENY/RESET.
- Membership suspension/reactivation.
- Membership revocation.
- Any identity binding correction approved by the identity contract.

workspace_authorization_version increments on Workspace-wide suspension or security policy changes.

Cache entries must include Workspace ID, membership ID, EOP issuer/subject reference, membership_version and relevant EOP authorization/policy version after IAM-01R defines them. A cache keyed only by EOP user ID is insufficient.

Membership revocation or version change must invalidate:
- Request authorization context.
- Host SSE subscriptions.
- Workspace-specific frontend query caches.
- Local selected Workspace state.
- Any pending mutation authorization snapshot.

No stale cache may authorize a mutation.

## 10. EOP boundary

EOP remains the authentication and credential authority. Sports membership does not create EOP users, passwords, refresh tokens or a general EOP role system.

The exact EOP application entitlement and permission-context integration remains BLOCKED pending IAM-01R.1–1.4. No OIDC contract, audience, SPORTS_WEB client, API DTO or key rotation behavior is defined by this document.

## 11. Decision register

| Decision | Status |
|---|---|
| One primary role per Workspace Membership | PROPOSED |
| Five fixed primary roles | PROPOSED |
| ALLOW/DENY permission overrides | PROPOSED |
| No multi-role composition in v1 | PROPOSED |
| Pending invitation grants no access | PROPOSED |
| Seven-day invitation expiry | PROPOSED |
| Authenticated acceptance plus recipient proof | PROPOSED / EOP PROOF BLOCKED |
| Soft membership revocation | PROPOSED |
| Monotonic membership_version | PROPOSED |
| Last active Owner protection | PROPOSED |
| EOP cross-system DENY precedence | BLOCKED |
