# IAM-02A.1 — Venue Ownership & Cross-Workspace Grant Policy

**Status:** OWNERSHIP POLICY ACCEPTED / DETAILED GRANT MODEL PROPOSED  
**Classification:** DESIGN ONLY

## 1. Policy

A Venue has exactly one owning Sports Workspace.

Courts inherit ownership from Venue. A Court cannot be transferred independently from its Venue.

A different Workspace may use the Venue only through an explicit Venue Access Grant.

A Venue grant never exposes:
- Owner Workspace Sessions.
- Owner Workspace Player roster.
- Owner Workspace Player profiles or Ratings.
- Owner Workspace Finance or settlement.
- Owner Workspace audit history.
- Owner Workspace Host membership.

The grantee creates and owns its own Sessions, roster, Matches, MatchPlans, Rating activity and Finance.

## 2. Grant scopes

Two grant scopes are supported in the proposed model.

### 2.1. Venue-wide grant

A Venue-wide grant applies to all active Courts in the Venue at grant activation and to Courts subsequently added while the grant remains active.

When a new Court is created, the system must add the Court to each active Venue-wide grant's authorized Court set in the same transaction as Court creation.

Venue-wide does not grant Venue management or access to the owner's Sessions.

### 2.2. Selected-Court grant

A selected-Court grant lists the exact Court IDs the grantee may use.

- Only listed Courts are readable/allocatable according to the grant permissions.
- New Courts are not automatically included.
- Adding or removing a Court requires an owner-authorized grant update.
- Court IDs must belong to the granted Venue.

## 3. Permission catalog

Permissions are independent. A grant may contain one or more of these codes.

| Permission | Allows | Does not allow |
|---|---|---|
| VENUE_READ | Read permitted Venue metadata | Edit Venue; view owner Sessions |
| COURT_READ | Read metadata for authorized Courts | Edit Court; view other Workspace allocations |
| SESSION_CREATE | Create a new Session owned by the grantee Workspace at the Venue | Read or manage owner Sessions |
| COURT_ALLOCATE | Allocate authorized Courts into the grantee's own Sessions | Modify physical Court configuration or owner Session state |

SESSION_CREATE and COURT_ALLOCATE are separate. A Workspace may receive Venue/Court read access without the right to create Sessions or allocate Courts.

VENUE_READ does not imply COURT_READ. COURT_READ does not imply COURT_ALLOCATE.

## 4. Grant record

Logical fields:
- grant_id
- venue_id
- owner_workspace_id
- grantee_workspace_id
- scope_kind: VENUE_WIDE or SELECTED_COURTS
- status: ACTIVE, SUSPENDED, EXPIRED, REVOKED
- valid_from
- valid_until
- revoked_at
- revoked_by_membership_id
- created_by_membership_id
- grant_version
- created_at
- updated_at
- reason

Child records:
- venue_access_grant_permissions(grant_id, permission_code)
- venue_access_grant_courts(grant_id, venue_id, court_id)

The owner Workspace is derived from the persisted Venue and is not accepted from the grantee request.

Grant rows and Court-scope history are retained after expiry or revocation because Sessions may reference the grant used at creation.

## 5. Creation and approval

1. Only an active Venue Owner Workspace member with the grant-management permission may create a grant.
2. The owner selects the grantee Workspace.
3. The owner selects Venue-wide or Selected-Court scope.
4. The owner selects permissions independently.
5. For Selected-Court scope, every Court ID is validated as belonging to the Venue.
6. A validity period is mandatory.
7. The owner confirms the grant summary before activation.
8. The grant and its permissions/Court list are committed atomically.
9. The grantee receives only the granted Venue/Court capabilities.

No grant is created merely because a Session request references a Venue ID.

## 6. Expiry

- valid_from and valid_until are stored in UTC.
- valid_until must be greater than valid_from.
- Grant is usable only when status is ACTIVE and valid_from <= now < valid_until.
- Expiry denies new Session creation and Court allocations even if a background expiry job has not run.
- A background process may mark status EXPIRED for reporting; it is not the source of authorization truth.
- Renewal creates a new validity period or an audited grant revision; it must not silently extend an already expired grant.

Proposed default expiry is 90 days. Proposed maximum validity is 365 days. Both are PROPOSED product controls requiring PM approval; the invariant that grants have an explicit expiry is the recommended security baseline.

## 7. Revocation

Only the Venue Owner Workspace may revoke or suspend its grant.

Revocation:
- Locks the grant row.
- Sets status REVOKED and records revoked_at, actor membership and reason.
- Increments grant_version.
- Prevents new Session creation.
- Prevents new Court allocation.
- Invalidates cached grant decisions.
- Does not delete the grant or its child Court records.

### 7.1. Existing Session behavior after revocation

Proposed v1 policy:

| Session state at revocation | Behavior |
|---|---|
| No Session exists | No new Session can be created using the grant |
| PLANNED, not started | Cannot start after revocation/expiry; grantee must obtain a valid grant or use another Venue |
| IN_PROGRESS | May continue to completion/cancellation using Courts already allocated before revocation |
| COMPLETED/CANCELLED | Historical record remains accessible only to the owning Workspace |

For an IN_PROGRESS Session:
- Existing SessionCourt allocations remain valid for that Session's lifecycle.
- No additional Court can be added after revocation.
- The Session cannot be extended beyond the previously authorized planned interval without a new grant.
- The Venue Owner cannot view the Session roster, Match results or Finance merely because it owns the physical Venue.

This is a proposed continuity policy. An emergency safety override for physical Venue incidents requires a separate operational decision and must not silently grant access to Session business data.

## 8. Transactional authorization

Foreign keys prove that:
- The Venue belongs to the recorded owner Workspace.
- The grant names the grantee Workspace.
- The Court belongs to the Venue.
- The Session belongs to the grantee Workspace.
- The SessionCourt references a Court included in the grant's Court set.

Foreign keys cannot prove that a grant is active at the current instant.

Session creation and Court allocation therefore require a transaction:

1. Resolve the caller's active Workspace Membership.
2. Load the persisted Venue.
3. Resolve the owner Workspace from Venue.
4. Load the exact grant for (Venue, grantee Workspace).
5. Lock the grant row.
6. Verify status, validity window, revocation and required permission.
7. Verify selected Court membership or Venue-wide scope.
8. Verify Session planned interval fits within the grant validity.
9. Create Session/SessionCourt and store the grant reference.
10. Commit atomically.

Revocation locks the same grant row. This serializes grant revocation against concurrent Session creation and Court allocation.

A request-supplied grant ID or Venue ID is never sufficient authorization evidence.

## 9. Audit attribution

Every grant lifecycle event records:
- owner_workspace_id
- grantee_workspace_id
- venue_id
- grant_id
- action: CREATED, PERMISSION_CHANGED, COURT_SCOPE_CHANGED, SUSPENDED, REACTIVATED, EXPIRED, REVOKED
- actor Workspace Membership ID
- external EOP issuer/subject reference when verified
- timestamp
- previous and new permissions
- previous and new Court scope
- previous and new validity
- reason
- request/correlation ID

No raw JWT, refresh token or Player capability token is stored.

Session creation by a grantee records:
- Session owning Workspace.
- Venue owner Workspace.
- Grant ID used.
- Grant version at creation.
- Actor membership.
- Creation timestamp.

The Venue Owner's audit view may show grant lifecycle events and usage counts, but not grantee Session titles, roster, Player identities, Matches, Ratings or Finance.

## 10. Data visibility matrix

| Data | Venue Owner Workspace | Grantee Workspace |
|---|---|---|
| Venue metadata | Full owner control | Only if VENUE_READ |
| Court metadata | Full owner control | Only if COURT_READ |
| Court configuration | Manage | No |
| Grant configuration | Manage | Read own grant summary |
| Owner Sessions | Own only | Never |
| Grantee Sessions | Never by grant alone | Own only |
| Owner roster/Players | Own only | Never |
| Grantee roster/Players | Never by grant alone | Own only |
| Owner Rating | Own only | Never |
| Grantee Rating | Never by grant alone | Own only |
| Owner Finance | Own only | Never |
| Grantee Finance | Never by grant alone | Own only |
| Owner Session audit | Own only | Never |
| Grant audit | Owner | Limited grant status/permissions |

## 11. Decision register

| Decision | Status |
|---|---|
| Venue has one owner Workspace | ACCEPTED |
| Cross-Workspace usage requires explicit grant | ACCEPTED |
| Venue-wide and Selected-Court grant types | PROPOSED |
| Separate VENUE_READ, COURT_READ, SESSION_CREATE and COURT_ALLOCATE | PROPOSED |
| Venue-wide grant includes future Courts | PROPOSED |
| Mandatory expiry | PROPOSED |
| Default 90-day / maximum 365-day validity | PROPOSED |
| Revoke blocks new Session and Court allocation | PROPOSED |
| IN_PROGRESS Session may finish on existing Courts | PROPOSED |
| PLANNED Session cannot start after revocation | PROPOSED |
| Venue grant never exposes owner Sessions, roster, Rating or Finance | ACCEPTED |
