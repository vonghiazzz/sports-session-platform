# IAM-02A.1 — ADR Reconciliation & Architecture Refinement

**Team:** TEAM B — Sports EOP Integration & Multi-Tenant  
**Task:** IAM-02A.1  
**Status:** DESIGN REFINEMENT COMPLETE / INDEPENDENT PM APPROVAL REQUIRED  
**Classification:** DESIGN ONLY  
**Date:** 2026-12-03  
**Sports baseline:** main / d52adf6eafb76027a32e5c1238024e48305f452f  
**EOP discovery baseline:** develop / 877acbb30076639ea62b8f6134e0ec0152973ddf

## 1. Document control

This is a revised architecture version. It supplements IAM-02A and does not overwrite, delete, or retroactively change its historical decisions.

- IAM-02A remains the original architecture reconciliation record.
- IAM-02A.1 refines membership/RBAC, integrity, Venue grants, Player linking, Rating migration and rollback.
- PM-accepted architecture decisions are carried forward as ACCEPTED.
- New implementation details remain PROPOSED unless this document explicitly records them as accepted by PM.
- EOP integration details that depend on Codex IAM-01R.1–1.4 remain BLOCKED.
- No source, database, migration, test, deployment or EOP changes are part of this task.

## 2. Decision status vocabulary

| Status | Meaning |
|---|---|
| ACCEPTED | Explicitly accepted by PM |
| PROPOSED | TEAM B design recommendation awaiting PM approval |
| REJECTED | Conflicts with an accepted decision or violates a stated boundary |
| BLOCKED | Cannot be finalized without missing evidence or a separate decision |

## 3. Architecture baseline

### 3.1. Accepted architecture

| ID | Decision | Status |
|---|---|---|
| A01 | Sports Workspace is the tenant and data-isolation boundary | ACCEPTED |
| A02 | EOP owns authenticated identity and credential/session lifecycle | ACCEPTED |
| A03 | Sports owns Workspace membership and Sports resource authorization, subject to IAM-01R evidence | ACCEPTED |
| A04 | Player profiles are Workspace-local | ACCEPTED |
| A05 | Rating state and history are Workspace-local | ACCEPTED |
| A06 | Phone is non-unique contact data and never an automatic merge key | ACCEPTED |
| A07 | Venue has exactly one owner Workspace | ACCEPTED |
| A08 | Cross-Workspace Venue use requires an explicit grant | ACCEPTED |
| A09 | Session has exactly one owning Workspace | ACCEPTED |
| A10 | Cross-Workspace Session sharing is excluded from v1 | ACCEPTED |
| A11 | Roster and Finance visibility across Workspaces is denied | ACCEPTED |
| A12 | Finance permissions are granular and separate from generic Host access | ACCEPTED |
| A13 | Legacy ownership is unresolved; no blind migration | ACCEPTED |
| A14 | Rating reconstruction follows Option B | ACCEPTED |
| A15 | System Shuttle presets are read-only; custom presets are Workspace-owned | ACCEPTED |

### 3.2. Explicitly rejected legacy alternatives

| ID | Alternative | Status | Reason |
|---|---|---|---|
| R01 | Automatically equate EOP Company/Organization with Sports Workspace | REJECTED | PM explicitly rejected automatic equivalence |
| R02 | Global Player plus unrestricted cross-Workspace membership visibility | REJECTED | Violates Workspace-local Player profiles |
| R03 | One global Rating reused by all Workspace profiles | REJECTED | Leaks match outcomes and skill data across tenants |
| R04 | Unique phone as Player identity | REJECTED | Phone may be shared by people and profiles |
| R05 | Automatic Player merge by phone, name or code | REJECTED | No verified person-equivalence evidence |
| R06 | Cross-Workspace Session sharing in v1 | REJECTED | Explicitly deferred |
| R07 | Venue grant implies access to owner Sessions, roster, Rating or Finance | REJECTED | Venue usage is not data tenancy |
| R08 | Workspace Owner receives global EOP IAM administration permissions | REJECTED | Creates privilege escalation and crosses bounded contexts |
| R09 | JWT roles or permissions are assumed to exist as claims | REJECTED | Codex IAM-01 says roles and permissions are loaded outside the JWT |
| R10 | Copy the legacy global Rating snapshot into every Workspace profile | REJECTED | Carries mixed-tenant match history into isolated profiles |

## 4. ADR refinements

### ADR-01 — Workspace is the tenant boundary

**Status: ACCEPTED**

Each tenant-owned Sports resource resolves to one Sports Workspace. EOP Organization, Company, Department and Branch are not Workspace aliases unless a separately approved mapping is established after IAM-01R.

A user may have active memberships in multiple Workspaces. Each request operates in one resolved Workspace context. A client-provided Workspace ID is a selector only and is never proof of membership or authority.

### ADR-02 — Identity and authorization boundary

**Status: ACCEPTED PRINCIPLE / INTEGRATION CONTRACT BLOCKED**

EOP authenticates the person and owns credentials, access-token signing, refresh lifecycle, Auth Session validity, account disablement and revocation.

Sports resolves the authenticated subject to an active Workspace Membership and enforces Sports resource ownership and domain permissions.

The exact external subject key, runtime validation contract, client binding and permission exchange remain BLOCKED pending IAM-01R.1–1.4. The pair issuer/subject is a candidate identity reference, not yet a frozen contract.

### ADR-03 — Membership role model

**Status: PROPOSED**

Select one Primary Role per active Workspace Membership, plus explicit per-permission ALLOW/DENY overrides.

Do not compose multiple primary roles on one membership in v1.

Supported primary roles:

- WORKSPACE_OWNER
- HOST_MANAGER
- OPERATIONS_STAFF
- FINANCE_MANAGER
- READ_ONLY

A Host Manager who needs Finance access receives explicit Finance permissions without receiving a second role. A Finance Manager who needs a limited operational action receives only that action as an explicit grant.

Permission codes and role defaults are a fixed Sports application catalog. No user-defined role builder, nested role inheritance, policy DSL or general-purpose IAM engine is proposed.

### ADR-04 — Override semantics

**Status: PROPOSED**

For a membership and permission code, at most one active override exists.

- ALLOW grants the named permission beyond the primary role baseline.
- DENY explicitly blocks the named permission even if the primary role normally allows it.
- RESET closes the active override and restores the primary role baseline.
- No role baseline and no ALLOW means default deny.
- If IAM-01R later establishes an authoritative EOP DENY applicable to Sports, Sports must not override it with a local ALLOW.

Grant, revoke and reset actions are separately audited. A revocation of a permission is represented by a DENY override; reset is a distinct operation.

### ADR-05 — Membership lifecycle

**Status: PROPOSED**

Membership is created only after an invitation is accepted by an authenticated EOP subject and the invitation recipient proof is verified.

Pending invitations confer no access.

Membership revocation is soft-state, increments membership_version and takes effect on subsequent authorization checks. Historical membership and audit records remain.

### ADR-06 — Venue access grant

**Status: ACCEPTED PRINCIPLE / DETAILED POLICY PROPOSED**

Venue has one owner Workspace. A grantee Workspace receives only the explicit Venue/Court permissions listed on the grant. It does not receive access to owner Sessions, Player roster, Rating, Finance or audit records.

Venue-wide and selected-Court grant scopes are supported in the proposed model.

### ADR-07 — Session ownership and revocation

**Status: ACCEPTED SESSION OWNERSHIP / ACTIVE-SESSION RULE PROPOSED**

A Session is owned by the Workspace that created it. A borrowed Venue does not change Session ownership.

Cross-Workspace Session sharing is not available in v1.

Proposed revocation behavior:
- New Session creation and new Court allocations stop immediately.
- A PLANNED Session that has not started cannot start after its required Venue grant is revoked or expired.
- An IN_PROGRESS Session may finish using Courts already allocated before revocation.
- No new Court can be added to that IN_PROGRESS Session after revocation.
- The grantee retains access to its own Session, roster, Matches and Finance; the Venue owner does not gain that data.

### ADR-08 — Player and Rating ownership

**Status: ACCEPTED**

Each Player profile, PlayerSportProfile, PlayerRating, RatingEvent and RatingAdjustment belongs to one Workspace-local Player profile. No cross-Workspace Player search or Rating aggregation exists in v1.

### ADR-09 — Optional Player identity linking

**Status: PROPOSED / FUTURE ONLY**

An EOP account is not automatically a Player. Linking requires explicit verified claim and consent. One EOP account may link multiple Workspace-local Player profiles. Linking does not merge profiles or synchronize display names, skill, Rating, Match history, notes or Finance.

No linking implementation is authorized by IAM-02A.1.

### ADR-09A — Optional EOP account to Player profile linking

**Status: PROPOSED / FUTURE ONLY**

An EOP account is not automatically a Player. A Player profile remains a Workspace-local business record even when it is linked to an authenticated EOP account.

Proposed link lifecycle:
1. The person authenticates through the approved EOP identity contract.
2. The person explicitly selects a Player profile within a Workspace they are authorized to access; no global Player search is offered.
3. The person completes a separately approved claim proof for that exact profile.
4. The UI presents the profile and linking consequences and obtains explicit consent.
5. Sports records the verified link, proof method/reference, consent version and timestamp.
6. The person may revoke the link; revocation removes the association, not the Player profile or its business history.

Proposed logical link key:
- One active EOP identity may link to multiple Player profiles across different Workspaces.
- One Player profile may have at most one active EOP identity link.
- Uniqueness is Workspace-local; there is no global Player identity directory.
- The external identity pair is not frozen until IAM-01R confirms issuer/subject stability.

Verification constraints:
- A phone OTP alone proves control of a phone number, not that two Player profiles represent the same person.
- A Player capability token may prove control of a particular SessionParticipant context, but is not by itself proof of civil identity.
- A Host-assisted claim requires an auditable confirmation process.
- The exact accepted proof methods are BLOCKED pending a separate security/product decision.

Linking never:
- Merges Player profiles.
- Synchronizes display name, phone, skill level or notes.
- Copies Rating, RatingEvents, Match history or Finance.
- Grants access to another Workspace.
- Changes Workspace ownership.

### ADR-10 — Rating reconstruction

**Status: ACCEPTED OPTION B / EXECUTION BLOCKED**

Use an owner-confirmed baseline for each Workspace-local Player profile and replay only that Workspace's eligible completed Matches. Do not fan out historical global RatingAdjustments. Do not copy a global Rating snapshot. Profiles without a trustworthy baseline remain UNVERIFIED and have no published numeric Rating.

### ADR-11 — Legacy ownership and migration

**Status: ACCEPTED NO-BLIND-MIGRATION**

No legacy Venue, Session or Player is assigned to a Workspace using phone, display name, UUID, sequence number, creation time or assumed Host ownership. Unresolved records remain quarantined.

### ADR-12 — EOP integration details

**Status: BLOCKED**

Do not finalize OIDC, runtime context API, audience, SPORTS_WEB, permission response DTO, service authentication, or key rotation behavior until Codex supplies verified IAM-01R.1–1.4 evidence.

## 5. Existing source conflicts and reconciliation

The historical Sports architecture proposal in docs/02_SYSTEM_ARCHITECTURE.md describes a global Player plus organization membership and a global Player Rating. Those recommendations are REJECTED for the accepted v1 model.

The historical COMPANY-to-Workspace and BRANCH-to-Venue mapping is not accepted as a default. A future mapping may be considered only if IAM-01R evidence and a separate PM decision establish a safe relationship.

Sports source baseline is V1–V18. Existing migrations must not be rewritten. Any future schema change must be forward-only and separately approved.

## 6. Dependencies and gates

| Dependency | Status |
|---|---|
| Codex IAM-01R.1 subject/issuer semantics | BLOCKED |
| Codex IAM-01R.2 token validation/runtime contract | BLOCKED |
| Codex IAM-01R.3 audience/client binding | BLOCKED |
| Codex IAM-01R.4 permissions/scopes/key lifecycle evidence | BLOCKED |
| Legacy Venue/Session ownership evidence | BLOCKED |
| Legacy Player multi-Workspace population | BLOCKED |
| Rating baseline attestation | BLOCKED |
| Historical RatingAdjustment attribution | BLOCKED |

## 7. Approval request

PM approval is requested for the PROPOSED membership model, invitation lifecycle, permission override semantics, detailed Venue grant behavior, Player identity-linking policy and Rating reconstruction execution rules.

ACCEPTED decisions above are carried forward and are not reopened by this refinement.

## 8. Execution boundary

- Source code changes: NONE
- EOP changes: NONE
- Flyway V19: NOT CREATED
- Database changes: NONE
- Tests: NOT RUN, as prohibited by task
- Deployment: NONE
- Existing IAM-02A report: PRESERVED
- Historical PR #98: NOT MODIFIED BY THIS DOCUMENT PACKAGE
