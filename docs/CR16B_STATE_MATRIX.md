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


---

# PM-required correction set — complete V18 inventory and state integrity

This section is authoritative for the 21 mutable V18 business tables and supersedes any earlier partial table inventory.

## 1. Complete mutable V18 business-table inventory

All 21 tables below are protected by the proposed generic transaction write barrier. "Protected" means a DML transaction takes the shared barrier lock and is rejected after DRAINING commits. The barrier is not limited to currently active Sessions; global master data, rating and operational tables are included so no business mutation races a backend restart/migration.

| # | Schema.table | Introduced / changed by | Data class | Indirect write / cascade | Barrier |
|---:|---|---|---|---|---|
| 1 | `public.players` | V1, V9, V11 | Global Player master/contact | Player deletes may cascade to profile/rating relationships where declared | YES |
| 2 | `public.player_sport_profiles` | V1, V9.1 | Player sport profile | FK to Player | YES |
| 3 | `public.venues` | V1 | Global Venue master | Parent of Courts/Sessions | YES |
| 4 | `public.courts` | V1 | Global Court master | FK to Venue; referenced by SessionCourt/TurnCall | YES |
| 5 | `public.sessions` | V2 | Session lifecycle | V15 status audit; cascades to Finance/audit rows where declared | YES + admission fence |
| 6 | `public.session_participants` | V2, V5–V8, V16 | Session roster/runtime | V15 audit; cascades to PushSubscription and FinancePayment where declared | YES |
| 7 | `public.session_courts` | V2, V5 | Session Court allocation/runtime | V15 audit | YES |
| 8 | `public.matches` | V3 | Match/result lifecycle | V15 audit; cascades to TurnCalls on Match delete | YES |
| 9 | `public.match_participants` | V3 | Match roster/history | V15 audit on updates | YES |
| 10 | `public.player_ratings` | V4, V9.1 | Rating projection/current state | Written by scheduled rating reconciliation | YES |
| 11 | `public.rating_events` | V4 | Rating history | Written by scheduled rating reconciliation | YES |
| 12 | `public.match_plans` | V5, V12 | Pre-arranged Match/queue state | V15 audit on insert/update | YES |
| 13 | `public.match_plan_participants` | V5 | MatchPlan roster | FK to MatchPlan and SessionParticipant | YES |
| 14 | `public.rating_adjustments` | V9.1 | Rating adjustment history | FK to PlayerRating | YES |
| 15 | `public.session_finances` | V13, V16 | Finance aggregate/closeout | V15 audit; cascades from Session | YES |
| 16 | `public.session_finance_shuttle_items` | V13, V14, V18 | Shuttle cost/inventory snapshots | V15 audit; cascades from Finance | YES |
| 17 | `public.session_audit_events` | V15 | Business audit log | Inserted indirectly by V15/V16 trigger functions; cascades from Session | YES; runtime direct DML denied |
| 18 | `public.session_finance_participant_payments` | V16 | Participant settlement | V16 audit trigger; cascades from Finance/Participant | YES |
| 19 | `public.shuttle_catalog_presets` | V17 | Global Finance catalog | Separate create/update API | YES |
| 20 | `sports_private.player_push_subscriptions` | V10 | Private Web Push transport credentials | FK to SessionParticipant; cascades on participant delete | YES; private schema |
| 21 | `sports_private.turn_calls` | V10.1 | Player call/ack/reminder state | Async scheduler/worker; cascades from Match delete | YES; private schema |

Additional mutable database object:
- `public.players_player_code_seq` (V9) — sequence, not a table. Runtime receives only required USAGE/SELECT; no UPDATE/ALTER/OWNERSHIP. A rejected Player INSERT may consume a sequence value before trigger rejection; gaps are acceptable.

## 2. Indirect write inventory

| Source DML | Existing trigger | Indirect target | Barrier requirement |
|---|---|---|---|
| Session UPDATE | V15 `trg_audit_sessions` | `public.session_audit_events` | Source and target covered |
| SessionParticipant UPDATE | V15 `trg_audit_session_participants` | `public.session_audit_events` | Source and target covered |
| SessionCourt INSERT/UPDATE | V15 `trg_audit_session_courts` | `public.session_audit_events` | Source and target covered |
| Match UPDATE | V15 `trg_audit_matches` | `public.session_audit_events` | Source and target covered |
| MatchParticipant UPDATE | V15 `trg_audit_match_participants` | `public.session_audit_events` | Source and target covered |
| MatchPlan INSERT/UPDATE | V15 `trg_audit_match_plans` | `public.session_audit_events` | Source and target covered |
| SessionFinance INSERT/UPDATE | V15 `trg_audit_session_finances` | `public.session_audit_events` | Source and target covered |
| Finance shuttle INSERT/UPDATE/DELETE | V15 `trg_audit_session_finance_shuttles` | `public.session_audit_events` | Source and target covered |
| Finance participant payment INSERT/UPDATE/DELETE | V16 `trg_audit_session_finance_participant_payments` | `public.session_audit_events` | Source and target covered |
| Rating reconciliation | Scheduled service every 5 seconds by default | `player_ratings`, `rating_events` | Both tables covered |
| TurnCall reminder worker | Scheduled when Web Push enabled | `sports_private.turn_calls` | Covered; Team C owns worker code |
| Push subscription API | Player Push subscription service | `sports_private.player_push_subscriptions` | Covered |

The source and indirect target writes execute in one PostgreSQL transaction. The shared transaction lock is held until that transaction commits/rolls back. V15/V16 audit functions currently use invoker security; future role separation requires narrowly scoped SECURITY DEFINER audit functions owned by a NOLOGIN audit role if runtime direct INSERT on the audit table is revoked.

## 3. Explicit exclusions from the business-table barrier

| Object | Exclusion reason | Protection |
|---|---|---|
| `flyway_schema_history` | Migration metadata, not Sports business state | Separate migrator only; no runtime DML; coordinator permits migration only during approved DEPLOYING |
| PostgreSQL `pg_catalog`, `information_schema`, stats/system views | Platform metadata/observability | PostgreSQL/provider privileges |
| `public.players_player_code_seq` | Sequence, not a table | USAGE/SELECT only for runtime; no UPDATE/ALTER/ownership |
| Proposed `sports_ops.release_gate_state` | Gate control-plane state, not V18 business data | Transition functions only; no direct app/job DML |
| Proposed `sports_ops.release_gate_audit` | Release-control audit, not V18 business audit | Append-only; coordinator INSERT through audited transition function; no runtime DML |

There are **no mutable V18 business tables explicitly excluded** from the write-barrier inventory.

## 4. Admission and write-barrier lock matrix

| Operation | Trigger / lock | Gate modes allowed | Result otherwise |
|---|---|---|---|
| INSERT Session with status IN_PROGRESS | Generic write-barrier shared lock, then admission shared lock | OPEN only | Reject with `SPORTS_SESSION_START_BLOCKED_BY_RELEASE_GATE` |
| UPDATE Session into IN_PROGRESS | Generic write-barrier shared lock, then admission shared lock | OPEN only | Reject |
| INSERT Session PLANNED | Generic write-barrier shared lock | OPEN, QUIESCE_REQUESTED | Reject in DRAINING+ |
| Other business INSERT/UPDATE/DELETE | Generic write-barrier shared lock | OPEN, QUIESCE_REQUESTED | Reject in DRAINING+ |
| Gate OPEN→QUIESCE_REQUESTED | Admission exclusive lock | OPEN only | No state transition |
| Gate QUIESCE_REQUESTED→DRAINING | Write-barrier exclusive lock, then fresh count/anomaly recheck | QUIESCE_REQUESTED with count 0/anomaly 0 | Keep waiting or NO-GO |
| TRUNCATE business table | Runtime privilege denied; BEFORE TRUNCATE statement trigger defense | Never allowed for runtime | Permission/trigger rejection |
| ALTER/DROP/disable trigger | Owner/migration role only | Outside runtime gate | Runtime permission denied |

Generic write trigger name sorts before Session-start trigger name for the same BEFORE event. The gate never holds the admission exclusive lock while waiting for the write-barrier exclusive lock; it commits QUIESCE_REQUESTED first, then drains in a separate transaction.

## 5. Active-state observation — one snapshot

One SQL statement returns active count and anomaly count from the primary PostgreSQL writer using the same READ COMMITTED statement snapshot.

Active Session IDs are the UNION of:
- Session rows with status IN_PROGRESS;
- parent Session IDs of Match rows with status PLAYING;
- parent Session IDs of SessionParticipant rows with status PLAYING;
- parent Session IDs of SessionCourt rows with status PLAYING.

Count is COUNT(DISTINCT session_id), not number of Matches, Courts, Participants, tabs or SSE emitters.

The same statement checks `pg_is_in_recovery() = false` and the session-runtime reference graph:
- Session→Venue;
- Participant→Session/Player;
- SessionCourt→Session/Court/Venue;
- Match→Session/SessionCourt;
- MatchParticipant→Match/Participant with same Session;
- MatchPlan→Session/SessionCourt/started Match with same Session;
- MatchPlanParticipant→Plan/Participant with same Session;
- Finance→Session;
- ShuttleItem→Finance;
- FinancePayment→Finance/Participant with same Session;
- TurnCall→Session/Match/Participant/Player/Court with consistent Session/Player relationships;
- PushSubscription→Participant;
- SessionAuditEvent→Session;
- RatingEvent→Match/PlayerRating/participating Player where applicable.

Any missing parent or inconsistent reference in this graph returns UNKNOWN/NO-GO and active_count NULL. Query failure, timeout, replica source or inability to prove primary also returns UNKNOWN. Team C CALLING/reservation status is included only after its schema is accepted; no speculative V18 enum is assumed.

## 6. Finance-specific state

| Operation | Current verified path | Transaction/idempotency | Drain requirement |
|---|---|---|---|
| Finance read | GET `/api/sessions/{id}/finance` | Read-only | Does not block DRAINING |
| Finance save | PUT same route → `SessionFinanceService.save` | Transaction + parent Session FOR UPDATE; aggregate upsert; shuttle replace; optional payment replace | Wait for every table and V15/V16 audit write |
| Finance close | POST `/close` → `SessionFinanceService.close` | Transaction + parent Session FOR UPDATE; `closed_at=COALESCE(closed_at, now)` | Wait for Finance update/insert and audit write |
| Shuttle preset create/update | ShuttleCatalogPresetService | Separate transactional global write | Protect `shuttle_catalog_presets` |
| Retry same payment payload | Participant payment composite PK; absolute amount_owed/amount_paid values | No additive increment; same PUT does not double amount | Explicit retry after 503; no blind auto-replay |

A gate rejection must roll back the entire Finance transaction and map the stable gate error token to HTTP 503 + bounded Retry-After. Keep the Host form dirty; do not show success or clear values. Current GlobalExceptionHandler has no gate-specific 503 mapping, so this is future implementation work.

## 7. Role and privilege matrix

| Capability | app runtime | job runtime | migration | gate coordinator | NOLOGIN gate/audit owner |
|---|---:|---:|---:|---:|---:|
| Required business SELECT/DML | Yes, explicit grants | Yes, explicit grants | Yes as needed | No direct business DML | Minimal read/function privileges |
| Session-start trigger | Cannot bypass | Cannot bypass | Can alter only during approved migration | Cannot bypass | Owns guard function only |
| TRUNCATE | Denied | Denied | Controlled maintenance only | Denied | No |
| CREATE/ALTER/DROP/disable trigger | Denied | Denied | Yes, isolated migration job | Denied | Owns only its objects |
| SET ROLE to owner/migrator | Denied | Denied | Controlled membership | Denied | NOLOGIN |
| SUPERUSER/REPLICATION/BYPASSRLS | No | No | No superuser; owner membership only | No | No login |
| Gate row direct UPDATE | Denied | Denied | Migration only for schema changes | Denied; transition EXECUTE only | Yes |
| Gate audit UPDATE/DELETE/TRUNCATE | Denied | Denied | No normal mutation | Denied | Denied by append-only policy |

Actual Render DB role attributes/memberships/grants remain UNVERIFIED. `application.yml` currently enables startup Flyway using the application datasource and has a `postgres` fallback username; a separate migration job/credential is required before runtime role separation can be claimed.

## 8. State evidence classification

- **VERIFIED CURRENT SOURCE:** 21 table inventory, V15/V16 trigger definitions, Finance API/service/repository paths, rating scheduler (default 5s), TurnCall scheduler (when Web Push enabled), Flyway startup config.
- **VERIFIED PROVIDER CONFIG:** Render autoDeploy=yes, one instance, healthCheckPath empty.
- **PROPOSED / NOT EXECUTED:** all gate locks, triggers, role grants, one-statement active-state query, HTTP 503 behavior, TRUNCATE rejection and emergency transition.
- **PRODUCTION EVIDENCE:** CR-15E PR #97 deployment evidence only; it does not prove CR-16B gate behavior.


## Round 3 SQL authority

[Migration Proposal](CR16B_MIGRATION_PROPOSAL.md) and its sole [disposable SQL contract](CR16B_POC/gate.sql) supersede earlier illustrative SQL, row-only locking and isolation descriptions. Runtime writers must acquire W at transaction entry before domain locks; statement and row triggers are backstops. READ COMMITTED applies to writers and coordinator. Ten POC groups are prepared, not executed; existing 98 acceptance IDs are unchanged. No production gate or provider change is authorized.
