# CR-16B — State Matrix

**Task:** SPORTS-CR16B-DESIGN-01
**Status:** DESIGN ONLY / PM REVIEW REQUIRED
**Baseline:** `main@d52adf6eafb76027a32e5c1238024e48305f452f`

This matrix separates verified business state from proposed release-gate interpretation. The gate never infers business state from client presence.

## 1. Session lifecycle

| Persisted Session status | Meaning | Counts as active Session? | Release-gate behavior |
|---|---|---:|---|
| `PLANNED` | Setup created, not started | No | New starts allowed only while gate is OPEN |
| `IN_PROGRESS` | Session started; may be between Matches/queue turns | **Yes** | Risky backend release waits; allow current Session to finish during QUIESCE_REQUESTED |
| `COMPLETED` | Session completed | No | Persisted finance/history remain protected; drain any in-flight writes |
| `CANCELLED` | Session cancelled | No by parent status alone | If any child Match/Court/Participant is still PLAYING, count defensively and flag inconsistency |

**Verified source:** `SessionStatus.java`, `Session.java`, `SessionService.java`, V2 migration.

## 2. Match lifecycle

| Match status | Meaning | Active Match? | Gate interpretation |
|---|---|---:|---|
| `CREATED` | Match persisted but not started | No | Usually belongs to an IN_PROGRESS Session, which already counts active |
| `PLAYING` | Match is currently playing | **Yes** | Count parent Session defensively even if Session status is inconsistent |
| `COMPLETED` | Result committed | No | Preserve result/rating history; do not rebuild from client state |
| `CANCELLED` | Match cancelled | No | Preserve cancellation/audit history |

A Session with two Courts playing is still one active Session for the release gate. The active Match count may be reported separately for diagnostics.

**Verified source:** `MatchStatus.java`, `Match.java`, `MatchService.java`, V3 migration.

## 3. Participant and Court runtime state

| Entity | Status | Gate significance |
|---|---|---|
| SessionParticipant | `REGISTERED` | Not playing |
| SessionParticipant | `WAITING` | Waiting/queue; parent IN_PROGRESS Session remains active |
| SessionParticipant | `PLAYING` | Defensive active-state signal |
| SessionParticipant | `PAUSED` | Not in a Match; parent IN_PROGRESS Session remains active |
| SessionParticipant | `LEFT` | Not active by itself |
| SessionCourt | `AVAILABLE` | No active Match on this Court |
| SessionCourt | `PLAYING` | Defensive active-state signal |
| SessionCourt | `UNAVAILABLE` | Not active by itself |

Do not count each Participant or Court as a separate Session. Count distinct parent Session IDs.

## 4. MatchPlan and queue

| MatchPlan status | Meaning | Is it a playing Match? | Gate behavior |
|---|---|---:|---|
| `PLANNED` | Pre-start plan | No | Parent Session may be PLANNED; block transition into IN_PROGRESS while gate is QUIESCE_REQUESTED |
| `QUEUED` | Plan is in Court queue | No | Parent Session is normally IN_PROGRESS and therefore active |
| `STARTED` | Plan linked to a started Match | Depends on linked Match | Linked Match status is authoritative for current play; Session remains active until completed/cancelled |
| `CANCELLED` | Plan cancelled | No | Preserve queue compaction/history |

Queue position and MatchPlan rows are persisted in PostgreSQL. SSE only invalidates client queries; it is not the queue source of truth.

**Verified source:** `MatchPlanStatus.java`, `MatchPlanService.java`, `MatchPlanRepository.java`, V5 and V12 migrations.

## 5. Finance state

| Finance state | Persisted representation | Active Session count? | Gate behavior |
|---|---|---:|---|
| No finance row | No `session_finances` row | No | No special active-session effect |
| Open finance | `closed_at IS NULL` | No, unless parent Session is IN_PROGRESS | Preserve ledger; drain current save/close transactions before shutdown |
| Closed finance | `closed_at IS NOT NULL` | No, unless parent Session is IN_PROGRESS | Preserve immutable settlement/history |
| Finance save in flight | Transaction holds parent Session row lock | Not a separate active Session | Wait for commit/rollback before backend shutdown/migration |

**Critical distinction:** A completed Session may still have open Finance. Do not block every deployment until all historic finance ledgers are closed. Do not interrupt a save/close transaction or clear an unconfirmed Host form.

Persisted data includes:
- `session_finances`
- `session_finance_shuttle_items`
- `session_finance_participant_payments`
- audit events written by the finance-payment trigger

**Verified source:** `SessionFinanceService.java`, `SessionFinanceRepository.java`, V13, V16 and V18.

## 6. SSE and Web Push state

| Component | Current behavior | Is it authoritative? | Release behavior |
|---|---|---:|---|
| Host SSE | In-memory emitters, heartbeat, reconnect and query invalidation | No | Send drain notice if possible, close, reconnect and refetch full Host state |
| Player SSE | In-memory emitters, reconnect and snapshot refetch | No | Close and reconnect; 5-second snapshot polling remains fallback |
| Redis | No Redis-backed runtime broker/service found in current topology | N/A | Redis outage is a future topology test; it must never replace DB truth |
| Service Worker | Handles Player Push and notification click; no fetch handler | No | Do not use SW cache to restore Session/Queue/Finance state |
| TurnCall | Persisted in `sports_private.turn_calls`; after-commit lifecycle and async delivery | Durable notification work record, not Session authority | On restart re-evaluate persisted due calls; do not send expired/acknowledged/cancelled calls |
| Push subscription | Persisted in `sports_private.player_push_subscriptions` | No | Preserve subscription rows; transient delivery failure must not roll back Match state |

SSE emitter count, Player tab count, push subscription count and online status are never active-session indicators.

## 7. Release gate state machine

| Gate mode | New Session start | Existing active Session mutations | New business writes after count reaches zero | Deploy permission |
|---|---|---|---|---|
| `OPEN` | Allow | Allow | Allow | Only release classes not requiring quiescence |
| `QUIESCE_REQUESTED` | **Deny/retry** | Allow to finish normally | Allow while sessions drain | No risky deploy |
| `DRAINING` | Deny | No active Sessions should remain; reject new writes | **Deny/retry** | Wait for in-flight write transactions to drain |
| `DEPLOYING` | Deny | Deny new business writes | Deny | Only approved exact SHA |
| `VERIFYING` | Deny | Deny until checks pass | Deny | No second deploy |
| `RECOVERY_REQUIRED` | Deny | Fail closed for uncertain mutations | Deny | No automatic next release |
| `EMERGENCY_DEPLOYING` | Policy-specific; record known count | Emergency risk accepted by approvers | Keep data-integrity controls | Only audited emergency artifact |

The gate is a durable proposed control-plane state, not an existing Sports table or endpoint.

## 8. Authoritative active-session count

Proposed rule:

```text
activeSessionIds =
  sessions where status = IN_PROGRESS
  UNION sessions with any Match status = PLAYING
  UNION sessions with any SessionParticipant status = PLAYING
  UNION sessions with any SessionCourt status = PLAYING

activeSessionCount = COUNT(DISTINCT activeSessionIds)
```

- Query the primary PostgreSQL writer.
- Return `count`, `observedAt`, `database/source identity`, and `consistencyAnomalyCount`.
- If query fails, source is uncertain, or child state conflicts with parent state: `UNKNOWN / NO-GO`.
- A stale cached value, metrics gauge, SSE count, Redis value, or client count cannot be substituted.
- Re-read after entering the quiesce fence and immediately before transitioning to DRAINING.

## 9. Release-class decision matrix

| Class | Active count = 0 | Active count > 0 | Count UNKNOWN |
|---|---|---|---|
| Safe frontend-only | GO if compatibility/CI pass | GO if no forced reload and dirty state is preserved | GO only if release is truly frontend-only and does not require backend/schema operation |
| Backward-compatible backend | Conditional GO after drain/readiness/rollback checks | Current Render topology: NO-GO; future zero-downtime rollout may be conditionally allowed | NO-GO |
| Risky backend | GO after quiesce + drain + maintenance/rollback checks | WAIT until zero; abort on timeout | NO-GO |
| Expand migration | Conditional on backward compatibility, lock/runtime proof and deployment model | Current startup-Flyway + single-instance path: NO-GO | NO-GO |
| Contract/destructive migration | NO-GO without separate backup/restore and explicit approval, even if count is zero | NO-GO | NO-GO |
| Emergency security release | GO with incident controls | May override zero-count requirement with audited two-person approval | **NO-GO** |

Emergency override does not waive test/provenance, integrity, backup requirements for schema changes, or post-deploy health verification.

## 10. Known gaps carried into implementation planning

1. `SessionService.startSession()` currently does not use the existing pessimistic Session row lock. The new fence must serialize start vs quiesce.
2. `SessionService.cancelSession()` permits IN_PROGRESS cancellation without the same active-Match guard used by completion. Count child runtime states defensively; implementation must decide whether to harden this invariant.
3. Render is one instance, auto-deploys main commits, has no configured healthCheckPath, and no verified graceful-shutdown config. Do not claim zero-downtime backend deployment.
4. Flyway runs on application startup; migration and backend restart are currently coupled.
5. Host/Player SSE brokers are process-local and will lose connections on restart. Client recovery must remain snapshot-based.
6. The main branch was observed unprotected. Required status checks/approval policy must be handled in a separate PM-approved repository governance change.

**No source changes or runtime guarantees are introduced by this design document.**


---

# Revision 2 finalization — normative state and release matrix

This section is authoritative where earlier shorthand differs.

## 1. Call-to-court pending state (Team C dependency)

The Host's initial Start action initiates the call-to-court phase, not official Match play. During 0/4 through 3/4 distinct participant acknowledgements:
- Match is not officially PLAYING.
- Court and participants are reserved against conflicting Match allocation under Team C's accepted design.
- The parent Session remains IN_PROGRESS and is therefore counted as one active Session.
- Acknowledging one participant stops only that participant's reminder cycle; it does not make the Session safe to deploy.
- At 4/4, Team C atomically transitions Match/Court/Participants to official playing state.

Team A does not invent Team C's new enum/table names and does not edit Team C files. When Team C's schema is accepted, pending-call/reservation rows must be included in the generic write barrier and parent/child anomaly checks.

## 2. Parent/child consistency rules

| Parent Session | Child Match/Participant/Court | Count | Anomaly / decision |
|---|---|---:|---|
| IN_PROGRESS | no PLAYING child; queue/waiting/call pending | 1 | Valid active Session; NO-GO for risky release |
| IN_PROGRESS | one or many PLAYING children | 1 | Valid active Session; NO-GO for risky release |
| PLANNED | any PLAYING child | 1 defensively | Inconsistent; UNKNOWN/NO-GO until reconciled |
| COMPLETED | any PLAYING child | 1 defensively | Inconsistent; UNKNOWN/NO-GO until reconciled |
| CANCELLED | any PLAYING child | 1 defensively | Inconsistent; UNKNOWN/NO-GO until reconciled |
| COMPLETED/CANCELLED | no active child | 0 | Terminal; persisted history/Finance remain protected |

A Team C pending-call/reserved state under a terminal parent must also be an anomaly after the new schema is approved. Never map it to zero merely because Match is not PLAYING.

## 3. Six release classes — decision matrix

| Class | Active count = 0 | Active count > 0 | UNKNOWN / anomaly |
|---|---|---|---|
| Safe frontend-only | GO if exact artifact/CI and backend compatibility pass; no forced reload | GO if static frontend-only and active Host/Player tabs continue without forced reload or dirty-state loss | Conditional GO only if proven frontend-only; otherwise NO-GO |
| Backward-compatible backend | Current Render: conditional GO after quiesce/write drain/readiness. Future rolling topology: GO with active Sessions only after zero-downtime proof | Current one-instance Render: WAIT until zero; future multi-instance: conditional on proof | NO-GO |
| Risky backend | GO after quiesce, fresh count, zero anomalies, write drain and PM approval | WAIT while existing Sessions finish; do not deploy | NO-GO |
| Expand migration | Current startup-Flyway path: GO only after zero + drain; separate online migration job may be considered after lock/compatibility proof | Current topology: WAIT; online only with separately proven expand design | NO-GO |
| Contract/destructive migration | Still requires backup/restore, old-code retirement, integrity review and explicit approval | NO-GO | NO-GO |
| Emergency security | GO with known state, two distinct approvers, incident, exact SHA/digest and audit | May bypass zero-count only; still fence new starts and drain in-flight writes | NO-GO, even for emergency |

## 4. Gate state and allowed actions

| Gate mode | New Session start | Existing Session work | New business mutations | Deployment |
|---|---|---|---|---|
| OPEN | Allow | Allow | Allow | Safe frontend or approved release sequence only |
| QUIESCE_REQUESTED | Reject/retry | Allow to finish, including Queue/Match/Finance | Allow while active Sessions drain | Wait |
| DRAINING | Reject | No active Session should remain | Reject after in-flight write barrier drains | Wait for confirmed barrier then deploy |
| DEPLOYING | Reject | Reads may be available; mutations rejected | Reject | Exact approved SHA only |
| VERIFYING | Reject | Mutations remain rejected | Reject | Verify health/schema/smoke |
| RECOVERY_REQUIRED | Reject | Fail closed for uncertain mutations | Reject | NO-GO until manual reconciliation |
| EMERGENCY_DEPLOYING | Reject new starts | Active Session interruption is explicitly risk-accepted; persisted state remains DB authority | Reject during replacement after write drain | Only audited emergency artifact |

## 5. Finance nuance

- An open Finance ledger on a COMPLETED Session is not an active sports Session by itself.
- Any in-flight Finance save/close transaction must finish before DRAINING completes.
- Once DRAINING is active, Finance mutation returns retryable maintenance response; Host form stays dirty and does not show success.
- Finance reads/history remain persisted and must not be rebuilt from browser state.

## 6. PR #97 / CR-15E state

CR-15E is **PRODUCTION_VERIFIED / REAL_UAT_PENDING** based on PR #97 exact-head run 47079291054, merge SHA d52adf6, Vercel deployment dpl_mWLXL24n791pDHb7BRWQHDr4PG6G READY and Render deployment dep-dc8jm74s728c7388mal0 LIVE. Flyway schema remained V18; no migration was needed. Generic external HTTP smoke was unavailable and remains a stated limitation. Shared management URL remains trusted-operator-only, not a credential; no Host IAM/tenant authorization exists.

PR #99 remains OPEN/UNMERGED due the deployment/quota hold. Ignored Build Step does not save deployment quota. CR-16A audit in PR #95 is not repeated.

See [source-to-requirement map](./CR16B_SOURCE_REQUIREMENT_MAP.md), [implementation plan](./CR16B_IMPLEMENTATION_PLAN.md), and [review-only migration proposal](./CR16B_MIGRATION_PROPOSAL.md).
