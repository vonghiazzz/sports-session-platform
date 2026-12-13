# IAM-02A.1 — ADR Reconciliation & Architecture Refinement

**Team:** TEAM B — Sports EOP Integration & Multi-Tenant
**Task:** IAM-02A.1
**Status:** REVISED DESIGN PACKAGE / FINAL PM REVIEW REQUIRED
**Classification:** DESIGN ONLY
**Date:** 2026-12-03
**Sports baseline:** main / d52adf6eafb76027a32e5c1238024e48305f452f
**EOP discovery baseline:** develop / 877acbb30076639ea62b8f6134e0ec0152973ddf
**PM review addressed:** PR #100 comment 7382528062

## 1. Document control

This is a revised version of IAM-02A.1. It supplements IAM-02A and the earlier IAM-02A.1 submission. It does not overwrite the historical IAM-02A report or erase earlier decision history.

- Original IAM-02A is preserved.
- PR #100 remains the review vehicle.
- This revision addresses PM comment 7382528062.
- No source, EOP, database, Flyway, test or deployment changes are included.
- All EOP integration contract details not verified by IAM-01R.1–1.4 remain BLOCKED.

## 2. Decision status vocabulary

| Status | Meaning |
|---|---|
| ACCEPTED | Explicitly accepted by PM |
| PROPOSED | TEAM B design detail awaiting PM approval |
| REJECTED | Conflicts with an accepted decision or violates a security boundary |
| BLOCKED | Cannot be finalized without missing evidence or a separate decision |

## 3. Accepted architecture and PM decisions

| ID | Decision | Status |
|---|---|---|
| A01 | Sports Workspace is the tenant and data-isolation boundary; not automatically an EOP Organization | ACCEPTED |
| A02 | EOP owns authenticated identity, credentials, token signing and Auth Session lifecycle | ACCEPTED |
| A03 | Sports owns Workspace membership and Sports resource authorization, subject to IAM-01R contract evidence | ACCEPTED |
| A04 | One Primary Role per active Workspace Membership plus explicit ALLOW/DENY permission overrides | ACCEPTED |
| A05 | Fixed roles: WORKSPACE_OWNER, HOST_MANAGER, OPERATIONS_STAFF, FINANCE_MANAGER, READ_ONLY | ACCEPTED |
| A06 | Player profiles and Rating state/history are Workspace-local | ACCEPTED |
| A07 | Phone is non-unique contact data; no automatic merge | ACCEPTED |
| A08 | Venue has exactly one owner Workspace; cross-Workspace use requires explicit grant | ACCEPTED |
| A09 | Session has exactly one owning Workspace; cross-Workspace Session sharing is excluded from v1 | ACCEPTED |
| A10 | Roster and Finance visibility across Workspaces is denied | ACCEPTED |
| A11 | Finance permissions are granular and separate from generic Host permissions | ACCEPTED |
| A12 | System Shuttle presets are read-only; custom presets are Workspace-owned | ACCEPTED |
| A13 | No blind legacy ownership migration | ACCEPTED |
| A14 | Rating migration follows Option B | ACCEPTED |
| A15 | Invitations are single-use, random, hash-stored, with a 7-day default expiry and no access while pending | ACCEPTED WITH CONDITIONS |
| A16 | Soft membership revocation and monotonic membership_version | ACCEPTED |
| A17 | Sensitive mutations must validate current membership/permission version against authoritative Sports storage and fail closed if unavailable | ACCEPTED |
| A18 | Venue grant default validity 90 days; maximum validity 365 days | ACCEPTED |
| A19 | On Venue grant revocation, PLANNED Session cannot start; IN_PROGRESS may finish on already allocated Courts, with no new allocation or extension beyond the previously authorized interval | ACCEPTED |
| A20 | Optional EOP identity-to-Player linking is future-only, consent/proof-based, with no profile merge or data synchronization | ACCEPTED WITH CONDITIONS |
| A21 | No unapproved loss of Finance/payment records or completed Match results | ACCEPTED POLICY |
| A22 | Numeric RPO/RTO and data-loss allowance | BLOCKED |

## 4. Canonical ADRs

### ADR-01 — Sports Workspace is the tenant boundary

**Status: ACCEPTED**

Each tenant-owned Sports resource resolves to one Sports Workspace. EOP Organization, Company, Department and Branch are not Workspace aliases. Any future mapping requires separate evidence and approval.

A user may have active memberships in multiple Workspaces. Each request operates in one resolved Workspace context. A client-provided Workspace ID is a selector only, never proof of membership or authority.

### ADR-02 — EOP identity and Sports authorization boundary

**Status: ACCEPTED PRINCIPLE / EOP CONTRACT BLOCKED**

EOP owns authenticated identity and account/session lifecycle. Sports resolves the verified subject to a Workspace Membership and enforces Sports resource ownership and domain permissions.

The exact subject key, issuer semantics, runtime validation contract, client binding, audience and permission exchange remain BLOCKED pending Codex IAM-01R.1–1.4. No OIDC, audience, SPORTS_WEB, runtime API or permission DTO is assumed by this ADR.

### ADR-03 — One Primary Role plus permission overrides

**Status: ACCEPTED**

Each active Workspace Membership has exactly one Primary Role. v1 does not compose multiple simultaneous roles.

The five fixed roles are:
- WORKSPACE_OWNER
- HOST_MANAGER
- OPERATIONS_STAFF
- FINANCE_MANAGER
- READ_ONLY

Additional duties are delegated through explicit permission overrides. For example, a HOST_MANAGER may receive selected Finance permissions without being assigned a second role.

### ADR-04 — ALLOW/DENY override semantics

**Status: ACCEPTED**

- ALLOW grants one named permission beyond the role baseline.
- DENY blocks one named permission even when the role baseline allows it.
- RESET revokes the active override and returns to the role baseline.
- No baseline and no ALLOW means default deny.
- One active override exists per membership and permission code.
- All changes require an actor and audit reason.

Owner-only administration permissions are non-delegable and protected from DENY override. A local ALLOW cannot override an authoritative EOP DENY if IAM-01R later proves such a denial applies to the Sports request. Exact cross-system precedence remains BLOCKED until the EOP contract is verified.

### ADR-05 — Invitation and Membership lifecycle

**Status: ACCEPTED WITH CONDITIONS**

Invitation:
- Cryptographically random, single-use token.
- Store token hash only.
- Default expiry: 7 days.
- PENDING invitation grants no Workspace access.
- Acceptance requires an authenticated EOP subject and verified recipient proof.
- Exact recipient proof claim/method is BLOCKED pending IAM-01R evidence.

Membership:
- Created ACTIVE only after successful acceptance.
- Soft states: ACTIVE, SUSPENDED, REVOKED.
- Revocation is not a hard delete.
- Historical membership and audit references remain.

### ADR-06 — Membership version and cross-instance authorization

**Status: ACCEPTED POLICY / DELIVERY MECHANISM PROPOSED**

membership_version is authoritative in the Sports database. It increments on Primary Role changes, permission override grant/revoke/reset, membership status changes and approved identity binding corrections.

Every sensitive mutation must read the current membership row and current effective overrides from the authoritative store inside the mutation transaction. It must fail closed if the authoritative check is unavailable. A cache key containing membership_version alone is not sufficient.

Proposed cross-instance mechanism:
- Persist a membership authorization change event in a transactional outbox in the same transaction as the version change.
- Every application instance consumes the outbox through a durable per-instance cursor.
- An event identifies Workspace, Membership and new version.
- Instances invalidate older membership/permission cache entries and terminate Host SSE subscriptions for that membership.
- A missed event cannot authorize a mutation because every sensitive mutation still revalidates the authoritative version.
- SSE heartbeat and before-send checks revalidate current membership/version; close the stream on mismatch.
- Frontend clears Workspace-scoped query caches and local selected-Workspace state after revocation/version change or 401/403.

Outbox transport, polling interval and cache TTL are implementation choices and remain PROPOSED. No Redis, broker or EOP cache behavior is assumed.

### ADR-07 — Owner-only delegation and last-Owner protection

**Status: ACCEPTED REQUIREMENT / TRANSACTION DESIGN PROPOSED**

Workspace membership administration and ownership transfer are Owner-only and non-delegable. ALLOW overrides cannot grant these permissions to non-Owners. DENY overrides cannot remove the protected minimum administration/transfer permissions from an Owner.

A Workspace must always retain at least one ACTIVE WORKSPACE_OWNER. Demotion, suspension or revocation of an Owner is rejected if it would leave zero active Owners. Ownership transfer promotes and confirms the successor before demoting/revoking the previous Owner in one transaction.

The exact row-lock protocol is defined in IAM-02A.1_RBAC.md and remains a design proposal until implementation review.

### ADR-08 — Venue ownership and sharing

**Status: ACCEPTED**

Each Venue has exactly one owner Workspace. Courts inherit ownership from Venue. Cross-Workspace use requires an explicit grant.

Approved grant policy:
- Venue-wide or Selected-Court scope.
- Separate VENUE_READ, COURT_READ, SESSION_CREATE and COURT_ALLOCATE permissions.
- Mandatory expiry, default 90 days and maximum 365 days.
- Venue grants never expose the owner's Sessions, roster, Player, Rating, Finance or Session audit.
- Grant revocation follows ADR-10 active-Session rules.

### ADR-09 — Optional EOP identity-to-Player linking

**Status: ACCEPTED FUTURE-ONLY / PROOF METHOD BLOCKED**

An EOP account is not automatically a Player. Linking is optional and future-only.

- Explicit claim and consent are required.
- One EOP account may link multiple Workspace-local Player profiles.
- No global Player search is introduced.
- One Player profile is not merged with another profile.
- Linking never synchronizes phone, display name, skill, Rating, Match history, notes or Finance.
- Linking grants no access to another Workspace.
- A phone OTP alone is not proof that two profiles represent the same person.
- Exact proof methods and external subject semantics remain BLOCKED.

This is the single canonical Player-linking ADR. The former duplicate Player-linking ADR is consolidated here.

### ADR-10 — Session ownership and Venue grant revocation

**Status: ACCEPTED**

A Session belongs to exactly one Workspace. The Session owner may use:
- Its own Workspace-owned Venue without a Venue grant; or
- Another Workspace's Venue through an active explicit grant.

A Venue grant does not change Session ownership. Cross-Workspace Session sharing is excluded from v1.

After grant revocation/expiry:
- A PLANNED Session cannot start.
- An IN_PROGRESS Session may finish on Courts already allocated before revocation.
- No new Court allocation is allowed.
- Session extension beyond the previously authorized interval is not allowed.
- Completed/Cancelled Session history remains visible only to its owning Workspace.

### ADR-11 — Player and Rating ownership

**Status: ACCEPTED**

Player, PlayerSportProfile, PlayerRating, RatingEvent and RatingAdjustment are Workspace-local. No cross-Workspace Player search or Rating aggregation exists in v1.

### ADR-12 — Rating reconstruction Option B

**Status: ACCEPTED POLICY / REPLAY VERIFICATION BLOCKED**

Use an owner-confirmed baseline per Workspace-local Player profile. Replay only eligible completed Matches from that Workspace. Do not copy the global Rating snapshot or fan out historical RatingAdjustments. Quarantine uncertain dependency chains. A profile without a trustworthy baseline remains UNVERIFIED and has no numeric Rating.

weng-lin-pl-v1 is a candidate algorithm only until deterministic replay and source compatibility are verified.

### ADR-13 — Legacy ownership and migration

**Status: ACCEPTED NO-BLIND-MIGRATION / DATA MAPPING BLOCKED**

No Venue, Session or Player is assigned to a Workspace using phone, display name, UUID, PlayerCode, sequence number, creation date or assumed Host ownership. Unresolved records remain quarantined.

### ADR-14 — Participant capability token migration

**Status: ACCEPTED SECURITY REQUIREMENT / CUTOVER EXECUTION BLOCKED**

Source inspection verified that V8 stores a raw UUID bearer token in session_participants.personal_access_token; V8 makes it globally unique. SessionService generates UUID.randomUUID(). The Host personal-access endpoint returns the token. Player routes use it for Player access, snapshot, SSE, phone update and Push registration; TurnCall endpoints also use it. V8 has no token expiry or revocation fields.

Therefore:
- Preserve SessionParticipant IDs and participant codes.
- Do not copy raw bearer tokens into migration artifacts, logs, reports or exports.
- Rotate all participant capability tokens at tenant cutover and invalidate the old tokens.
- Reissue QR links and require installed Player PWA clients to rebind/rescan.
- Prefer a future hash-only token verifier with explicit expiry/revocation; exact TTL is not decided here.
- Push subscription secrets are separate credentials and must remain in the private schema; do not export endpoint/p256dh/auth values into migration artifacts. Re-register Push if their secure continuity cannot be verified.

The exact cutover is blocked until a separately approved implementation and player communication plan exist.

### ADR-15 — Rollback and data loss

**Status: ACCEPTED DATA-PRESERVATION POLICY / NUMERIC RPO-RTO BLOCKED**

No unapproved loss of Finance/payment records or completed Match results is permitted. Pre-cutover snapshot restore and post-cutover forward recovery are separate strategies. Numeric RPO/RTO, data-loss allowance and production restore authorization remain BLOCKED pending backup/restore rehearsal and PM approval.

### ADR-16 — EOP integration contract

**Status: BLOCKED**

Do not invent or finalize:
- OIDC contract.
- Runtime context/introspection API.
- Audience.
- SPORTS_WEB Auth Client.
- Permission response DTO.
- External service authentication.
- Key rotation overlap or behavior.
- EOP Organization scope mapping.

All depend on Codex IAM-01R.1–1.4 verified evidence.

## 5. Rejected historical alternatives

| Alternative | Status | Reason |
|---|---|---|
| Automatically equate EOP Company/Organization with Workspace | REJECTED | PM rejected automatic equivalence |
| Global Player with unrestricted cross-Workspace membership visibility | REJECTED | Violates local profiles |
| Global Rating reused by all Workspaces | REJECTED | Cross-tenant history leakage |
| Unique phone as Player identity | REJECTED | Shared phone is possible |
| Automatic Player merge by phone/name/code | REJECTED | No verified identity equivalence |
| Cross-Workspace Session sharing in v1 | REJECTED | Explicitly deferred |
| Venue grant exposes owner Sessions/roster/Finance | REJECTED | Venue usage is not data tenancy |
| Workspace Owner receives global EOP IAM administration | REJECTED | Privilege escalation |
| Copy global Rating snapshot into each Workspace | REJECTED | Mixed-tenant history |

## 6. Dependencies and blocked decisions

| Dependency | Status |
|---|---|
| EOP issuer/subject stability | BLOCKED — IAM-01R.1 |
| EOP runtime validation and revocation contract | BLOCKED — IAM-01R.2 |
| EOP audience and SPORTS_WEB binding | BLOCKED — IAM-01R.3 |
| EOP permission/scoped grant response and key lifecycle | BLOCKED — IAM-01R.4 |
| Invitation recipient proof claim/method | BLOCKED — IAM-01R evidence |
| Legacy Venue/Session ownership | BLOCKED |
| Legacy Player multi-Workspace population | BLOCKED |
| Owner-attested Rating baselines | BLOCKED |
| Historical RatingAdjustment attribution | BLOCKED |
| Capability token cutover and rebind plan | BLOCKED |
| Numeric RPO/RTO and acceptable data loss | BLOCKED |

## 7. Cross-document references

- Membership/RBAC and version protocol: [IAM-02A.1_RBAC.md](./IAM-02A.1_RBAC.md)
- Exact candidate keys and FK tuples: [IAM-02A.1_TENANT_ERD.md](./IAM-02A.1_TENANT_ERD.md)
- Player, Rating and capability token migration: [IAM-02A.1_PLAYER_RATING_MIGRATION.md](./IAM-02A.1_PLAYER_RATING_MIGRATION.md)
- Venue grants and concurrency: [IAM-02A.1_VENUE_GRANTS.md](./IAM-02A.1_VENUE_GRANTS.md)
- Recovery and rollback: [IAM-02A.1_ROLLBACK.md](./IAM-02A.1_ROLLBACK.md)

## 8. Execution boundary

- Source code changes: NONE
- EOP changes: NONE
- Flyway V19: NOT CREATED
- Database changes: NONE
- Tests: NOT RUN
- Production data access: NONE
- Merge/deployment: NOT PERFORMED
