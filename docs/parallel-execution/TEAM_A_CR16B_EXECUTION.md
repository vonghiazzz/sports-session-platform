# TEAM A — CR-16B EXECUTION BRIEF

**Canonical plan:** [SPORTS_EOP_PARALLEL_EXECUTION_PLAN.md](./SPORTS_EOP_PARALLEL_EXECUTION_PLAN.md)  
**GitHub task:** [Issue #103](https://github.com/vonghiazzz/sports-session-platform/issues/103)  
**Existing PR:** [#101](https://github.com/vonghiazzz/sports-session-platform/pull/101)  
**Owner:** Team A — Sports Product & Release Safety  
**Mode:** DESIGN FINALIZATION ONLY for this parallel round.

## Mission

Finalize a safe release gate for Sports so deployments and backend restarts cannot corrupt active Sessions, Matches, Queue or Finance work.

## Work packages

### A-01 — PR #101 reconciliation
- Continue existing branch and PR #101.
- Do not create a duplicate PR.
- Reconcile CR-15E to `PRODUCTION_VERIFIED / REAL_UAT_PENDING`.
- Preserve trusted-operator-only caveat for Shared Management URL.
- Preserve PR #99 merge hold and quota caveat.
- Do not repeat CR-16A audit already covered by PR #95.

### A-02 — Release classification
Document GO/WAIT/NO-GO for:
- Safe frontend-only.
- Backward-compatible backend.
- Risky backend.
- Expand migration.
- Contract/destructive migration.
- Emergency security release.

Each class needs compatibility, active Session, write drain, readiness, rollback/forward recovery and approval policy.

### A-03 — Authoritative active Session count
- Primary PostgreSQL only.
- Count distinct Session IDs.
- IN_PROGRESS Session remains active between queue turns.
- Unknown, DB failure, stale/replica state or parent/child inconsistency => NO-GO.
- Never infer from browser tabs, SSE or Redis.

### A-04 — Race-free quiesce fence
Prove transaction ordering between Session start and release quiesce. No Session may start after a zero-active count has been accepted.

### A-05 — Drain and continuity
Cover Finance writes, dirty forms, Queue, MatchPlan, Player/Host snapshots, SSE, PWA, graceful shutdown and Render readiness. No force reload or dropped user work.

### A-06 — Emergency security release
Two-person approval, exact artifact SHA, incident ID, known active count, reason, audit. Unknown state remains NO-GO.

## Deliverables
- CR16B_ARCHITECTURE.md
- CR16B_STATE_MATRIX.md
- CR16B_RELEASE_SEQUENCE.md
- CR16B_ACCEPTANCE_TESTS.md
- Source-to-requirement map.
- Bounded implementation plan and any proposed DDL as review-only text.

## Acceptance
- Six release classes explicit.
- Authoritative active Session count fail-closed.
- Session-start race closed.
- Finance/Queue/Match preserved.
- Emergency override cannot bypass unknown state.
- Current Render single-instance topology treated conservatively.
- No provider settings, merge or production deployment.
- No edits to Team C Match/TurnCall/notification files.

## Reporting
Post progress and blockers in Issue #103. Submit exact branch/head SHA, file list, design evidence and documentation validation. Wait for PM review before implementation or migration.
