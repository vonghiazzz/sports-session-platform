# IAM-02A.1 — Venue Ownership, Access Grants & Concurrency

**Status:** CORE POLICY ACCEPTED / DETAILED TRANSACTION DESIGN SUBMITTED  
**Classification:** DESIGN ONLY

## 1. Accepted policy

- Each Venue has exactly one owner Workspace.
- Courts inherit ownership from Venue.
- Cross-Workspace use requires an explicit Venue Access Grant.
- Session belongs to exactly one Workspace.
- Cross-Workspace Session sharing is excluded from v1.
- Venue grant never exposes the owner's Sessions, roster, Player, Rating, Finance or Session audit.
- Grant validity is mandatory.
- Default validity is 90 days; maximum validity is 365 days.

The grantee creates and owns its own Session, roster, Matches, MatchPlans, Rating activity and Finance.

## 2. Own-Venue and borrowed-Venue Session paths

### 2.1. Own Venue

When Session Workspace equals Venue owner Workspace:
- Session stores workspace_id = venue_owner_workspace_id.
- venue_access_grant_id is NULL.
- No grant is created or required.
- Normal Workspace Venue/Court permissions apply.

### 2.2. Borrowed Venue

When Session Workspace differs from Venue owner:
- Session Workspace is the grantee.
- venue_owner_workspace_id is resolved from the persisted Venue.
- venue_access_grant_id is mandatory.
- Grant must identify that Venue owner and that Session Workspace as grantee.
- Session is owned only by the grantee Workspace.
- Grant permissions and Court scope are checked transactionally.

The two paths are mutually exclusive. See exact Session and SessionCourt invariants in IAM-02A.1_TENANT_ERD.md.

## 3. Grant scope types

### 3.1. Venue-wide

A Venue-wide grant applies to:
- All current Courts included at grant activation.
- All Courts subsequently created while the grant remains active.

When a Court is created, the transaction adds it to every active Venue-wide grant for that Venue. This is serialized against grant creation/update/revocation.

Venue-wide scope does not grant Venue management or access to owner Sessions.

### 3.2. Selected-Court

A Selected-Court grant lists exact Court IDs:
- Only listed Courts are in scope.
- New Courts are not automatically included.
- Adding/removing a Court requires an Owner-authorized grant update.
- Every Court must belong to the granted Venue.

## 4. Independent grant permissions

**Status: PERMISSION SEPARATION ACCEPTED**

| Permission | Allows | Does not allow |
|---|---|---|
| VENUE_READ | Read permitted Venue metadata | Edit Venue; view owner Sessions |
| COURT_READ | Read metadata for authorized Courts | Edit Court; view owner allocations |
| SESSION_CREATE | Create a Session owned by grantee Workspace at this Venue | Read/manage owner Sessions |
| COURT_ALLOCATE | Allocate authorized Courts into grantee-owned Sessions | Modify physical Court configuration or owner Session state |

Rules:
- SESSION_CREATE does not imply COURT_ALLOCATE.
- VENUE_READ does not imply COURT_READ.
- COURT_READ does not imply COURT_ALLOCATE.
- COURT_ALLOCATE does not grant Venue or Court management.
- No grant permission grants access to owner Workspace business data.

## 5. Grant record and audit fields

Logical fields:
- grant_id
- venue_id
- owner_workspace_id
- grantee_workspace_id
- scope_kind: VENUE_WIDE or SELECTED_COURTS
- status: PENDING, ACTIVE, SUSPENDED, EXPIRED, REVOKED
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

The owner Workspace is derived from the Venue row, not supplied by the grantee. Grant rows and historical Court scope are retained after revocation because Sessions may reference the grant/version used at creation.

## 6. Create, activate and expiry

1. Only an active WORKSPACE_OWNER of the Venue owner Workspace may create/manage the grant.
2. Owner selects grantee Workspace.
3. Owner selects Venue-wide or Selected-Court scope.
4. Owner selects each permission independently.
5. Selected Courts are validated against the Venue.
6. valid_from and valid_until are mandatory.
7. Default validity is 90 days.
8. Maximum validity is 365 days.
9. Grant activation and its permission/Court scope rows commit atomically.
10. Expiry is enforced by timestamp even if a background job has not marked status EXPIRED.

A grant is usable only when:
- status = ACTIVE;
- valid_from <= current transaction time < valid_until;
- revoked_at IS NULL; and
- required permission and Court scope are present.

Renewal creates an audited revision/new validity period. It must not silently extend an expired or revoked grant.

## 7. Revocation and existing Sessions

Only the Venue owner Workspace may revoke or suspend its grant.

Revocation:
- Locks the Venue first, then the grant row.
- Sets REVOKED and records actor/time/reason.
- Increments grant_version.
- Invalidates grant decisions.
- Prevents new Session creation.
- Prevents new Court allocation.
- Retains grant and scope rows for historical references.

### 7.1. Accepted active-Session behavior

| Session state at revocation/expiry | Behavior |
|---|---|
| No Session exists | No new Session can be created using this grant |
| PLANNED, not started | Cannot start; must obtain a valid grant or use another Venue |
| IN_PROGRESS | May finish on Courts already allocated before revocation |
| IN_PROGRESS, new Court requested | Denied |
| IN_PROGRESS, extension beyond previously authorized interval | Denied |
| COMPLETED/CANCELLED | Historical record remains visible only to owning Workspace |

For an IN_PROGRESS Session, already allocated Courts may remain in use only until the previously authorized Session interval. No new Court is added after revocation. The Venue Owner does not gain access to grantee Session details.

## 8. Venue-wide Court creation/revocation concurrency

**Status: TRANSACTION DESIGN PROPOSED**

Use one universal lock order for all operations touching Venue scope:

1. Venue row.
2. Relevant VenueAccessGrant rows in ascending grant ID.
3. Session row, if needed.
4. SessionCourt row.

Every operation must use the same order:
- Create Court.
- Create/activate/update/revoke Venue grant.
- Add/remove Court from Selected-Court grant.
- Allocate Court to Session.
- Start a borrowed-Venue PLANNED Session.

### Court creation transaction

1. Lock Venue.
2. Verify Venue owner and permission.
3. Insert Court.
4. Enumerate ACTIVE Venue-wide grants ordered by grant ID.
5. Lock those grant rows in that order.
6. Add the new Court to each active Venue-wide grant's Court scope.
7. Commit Court and scope rows atomically.

### Grant activation transaction

1. Lock Venue.
2. Lock grant.
3. For Venue-wide scope, add all current Courts.
4. Activate grant and increment grant_version.
5. Commit.

### Grant revocation transaction

1. Lock Venue.
2. Lock grant.
3. Mark REVOKED and increment grant_version.
4. Commit.

All grant create/revoke/scope update operations lock the Venue row first. This prevents a Court creation transaction from missing a concurrent new Venue-wide grant. If Court creation wins, it adds the Court before revocation; if revocation wins, the Court is not added to the revoked grant.

## 9. Borrowed Session and Court transaction

For borrowed Session creation:
1. Resolve caller's active Workspace Membership.
2. Lock Venue.
3. Load Venue owner from persisted Venue.
4. Load exact grant for Venue, owner Workspace and grantee Workspace.
5. Lock grant.
6. Verify ACTIVE, valid window, not revoked and SESSION_CREATE.
7. Verify planned Session interval does not exceed grant validity.
8. Create Session with its own Workspace owner and grant ID/version snapshot.
9. Commit.

For Court allocation:
1. Follow Venue-first lock order.
2. Resolve the Session's persisted Venue owner and grant.
3. Verify COURT_ALLOCATE.
4. Verify the Court belongs to the Venue and is in the grant scope.
5. Verify the grant is active and valid for a new allocation.
6. Insert SessionCourt with grant ID/version at allocation.
7. Commit.

For an own-Venue Session, the grant check is skipped only when Session Workspace equals Venue owner Workspace and grant ID is NULL. The exactly-one-path invariant prevents a borrowed Session from using the own-Venue bypass.

## 10. Audit attribution

Each grant event records:
- owner_workspace_id
- grantee_workspace_id
- venue_id
- grant_id
- action: CREATED, ACTIVATED, PERMISSION_CHANGED, COURT_SCOPE_CHANGED, SUSPENDED, REACTIVATED, EXPIRED, REVOKED
- actor Workspace Membership ID
- verified external identity reference only after IAM-01R contract approval
- timestamp
- previous/new permissions
- previous/new Court scope
- previous/new validity
- reason
- request/correlation ID

A grantee Session records its own Workspace, Venue owner Workspace, grant ID, grant version and actor membership at creation.

No raw JWT, refresh token or Player capability token is stored.

## 11. Data visibility

| Data | Venue Owner Workspace | Grantee Workspace |
|---|---|---|
| Venue metadata | Full owner control | If VENUE_READ |
| Court metadata | Full owner control | If COURT_READ |
| Court configuration | Manage | No |
| Grant configuration | Manage | Own grant summary only |
| Owner Sessions | Own only | Never |
| Grantee Sessions | Never by grant alone | Own only |
| Owner roster/Players | Own only | Never |
| Grantee roster/Players | Never by grant alone | Own only |
| Owner Rating | Own only | Never |
| Grantee Rating | Never by grant alone | Own only |
| Owner Finance | Own only | Never |
| Grantee Finance | Never by grant alone | Own only |
| Owner Session audit | Own only | Never |
| Grant lifecycle audit | Owner | Limited grant status/permissions |

## 12. Decision register

| Decision | Status |
|---|---|
| Venue has one owner Workspace | ACCEPTED |
| Cross-Workspace usage requires explicit grant | ACCEPTED |
| Venue-wide and Selected-Court scopes | ACCEPTED IN PRINCIPLE |
| Separate VENUE_READ, COURT_READ, SESSION_CREATE and COURT_ALLOCATE | ACCEPTED |
| Mandatory expiry | ACCEPTED |
| 90-day default / 365-day maximum | ACCEPTED |
| Revoke blocks new Session/Court operations | ACCEPTED |
| PLANNED Session cannot start after revocation | ACCEPTED |
| IN_PROGRESS Session may finish on allocated Courts only | ACCEPTED |
| Owner never sees grantee Session/roster/Rating/Finance | ACCEPTED |
| Venue-first lock ordering and grant-row serialization | PROPOSED |
| Venue-wide grant auto-includes future Courts | PROPOSED |
| Emergency physical safety override | BLOCKED / separate operational policy |

## 13. Cross-document references

- ADR decisions: IAM-02A.1_ADR_RECONCILIATION.md
- Exact Session/SessionCourt own/borrowed FKs: IAM-02A.1_TENANT_ERD.md
- Membership/owner authorization: IAM-02A.1_RBAC.md
