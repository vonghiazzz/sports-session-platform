# CR-16A — Release and maintenance readiness audit

Date: 2026-12-03. Scope: read-only audit; no provider changes, production writes, load tests, paid services or EOP/IAM work.

## Baseline and evidence

- GitHub main `2b2204de23769b0668058b4b174f67e71937029e`, no open PR at audit start. PR #94 application release `e1f34a26ebba6701a147ab29f94a77ee8c0076fa`, exact tested head `36206c04d2b46736244bd89b8dbd8f91c93130c3`. Compatibility 47069412672 and DR 47069412554 PASS; frontend 591, backend 771, browser simulations PASS, audit 0.
- Vercel project sports-session-platform-web: Vite, Node 24.x, public production alias; preview SSO enabled. Application deployment `dpl_HZt9DGNcM4BPzK5nPgdVnDfJFYjN` READY and HTTP smoke 8/8; documentation-only deployment `dpl_CZaj3wRJ6kj4urg8LznA52ztcLmX` also READY and owns alias.
- Render production service `srv-dal4upm7bikc73eda3dg` on main, backend/ root, Docker, free plan, one instance, Oregon. Latest live deployment `dep-dc8f83hsrm7s73cid0og`, commit `32af4d0729c53e6c445e59f175931419bb6d8124`. Prior rollback candidate `dep-dc8d8um7bikc73aomev0` deactivated; no rollback executed.
- Render events confirm commit_ignored for bf9f391, e1f34a2, 2b2204d. No duplicate backend release for these three.
- Render error-level query explicit 08:00–09:03:30 UTC: zero records returned; not proof of absence of client or runtime failures. Vercel runtime log query failed; no Vercel error-free claim. No Vercel log drains returned. Render public health probe unavailable through current web tool; current backend health HTTP not certified. Physical iPhone and functional UAT remain pending.

## Current flow

```
PR -> path-filtered GitHub Actions (frontend, backend, Chromium/WebKit, DR as applicable)
      -> manual merge decision -> main
                                 |-> Vercel Git auto build / production alias
                                 |-> Render Git commit auto deploy / backend root
                                 |-> docs-only: Render ignored; Vercel unexpectedly built
```

CI runs do not stop production. There is no demonstrated active-session release interlock. Neither a green build nor a public HTML 200 proves business workflow health.

## Findings and ownership

| ID | Evidence | Risk | Next owner/action |
|---|---|---|---|
| A01 | GitHub branch response protected=false; rulesets list empty; detailed protection API 403 and branch rules endpoint unavailable | Merge can potentially bypass checks; exact enforcement not fully verified | Repository owner: review required checks and no direct application pushes; use an always-running decision check compatible with path filters before requiring it |
| A02 | Compatibility and DR are PR/manual triggers; both contents:read; all seven inspected workflow headers contents:read | No automatic proof every main commit was tested; actions referenced by mutable major tags | Engineering: exact-head CI policy, review action pinning, verify default token permissions and secret/environment restrictions with owner; do not read secrets |
| A03 | Vercel docs-only 2b2204d built and deployed; actual build log below | Redundant builds, quota pressure; skipped changes if unsafe single-parent logic | CR-16A follow-up: test ignore classifier offline; inspect setting and compare with last successful deployed SHA; no synthetic production push |
| A04 | Render autoDeployTrigger=commit, production branch main, backend root; frontend/docs commits ignored | Risky backend merges may deploy while games active | CR-16B: separate merge from risky release; fail closed if active count unavailable; explicit audited override; no silent bypass |
| A05 | Render production healthCheckPath empty; staging /api/health | Provider may not verify app-level readiness | CR-16B/G: verify endpoint contract and actual response before any configuration change |
| A06 | Preview SSO; Render staging separate service/branch, auto-deploy commit; rank staging off, build-test suspended | Preview can still point to production API/DB; actual data isolation not verified | Engineering: verify environment routing and test fixtures without exposing secrets; no production mutation |
| A07 | Vercel runtime log query failed; drains empty; explicit Render error sample empty; CI latest artifacts count 0 | Client errors, rollback diagnosis and visual evidence incomplete | CR-16G/I: privacy-safe error monitoring, retention and release evidence; existing capacity artifacts retention 7 days |
| A08 | Previous Vercel and Render deploy IDs available, DR isolated PASS; no rollback exercised in this audit | Database downgrade and app compatibility hazards | CR-16F/G: exact release manifest, independent frontend/backend rollback, forward-compatible Flyway and isolated restore |
| A09 | CR-15F/G HTTP smoke and browser CI pass; manual visual/physical-device UAT pending | Commercial readiness not proven | Host pilot owner: collect real device/host feedback; no paid rollout claim |

## Ignored Build Step diagnosis

Observed from build logs for `dpl_CZaj3wRJ6kj4urg8LznA52ztcLmX`:
```sh
git fetch origin "$VERCEL_GIT_COMMIT_REF" --depth=2 >/dev/null 2>&1||exit 1; git diff --quiet "$VERCEL_GIT_COMMIT_SHA^" "$VERCEL_GIT_COMMIT_SHA" -- ':(top)frontend/'
```
Then Vercel ran its normal build. GitHub compare e1f34a2..2b2204d lists only docs/01_MASTER_PLAN.md and docs/03_TESTING_AND_QUALITY.md. Exact fetch/diff failure cannot be distinguished because fetch output is suppressed. Historical operations docs claim a previous-SHA rule; observed command instead compares the parent. Treat the live build log as evidence, not the historical statement.

Proposed classifier contract, not deployed:
- Compare current candidate to last successfully deployed compatible frontend commit; do not blindly assume parent is the deployed baseline.
- Skip only after both refs and the affected runtime/dependency paths are verified and the diff is empty for those paths. Missing baseline, missing history, ambiguous diff, config/dependency change or error -> build.
- Verify docs-only, backend-only, frontend-only, mixed changes, multi-commit push, skipped previous release, merge, first deployment, shallow/missing ref, config/dependency paths and fetch failure. Confirm Vercel's actual environment-variable semantics and quota counting before rollout.
- Apply only to the intended Vercel project after review; test on next natural eligible change. A canceled build record is not necessarily zero quota usage.
- Do not alter Render's working skip behavior until CR-16B design review.

## Release safety sequence

1. CR-16A follow-up: classifier tests and provider setting review. No new production release for audit docs.
2. CR-16B: authoritative active-session count, fail-closed decision, backend auto-deploy separation, explicit reviewed override, audit record. Do not claim zero active sessions from missing or stale data.
3. CR-16C/D/E/F/G/I and then H/J/K per Master Plan. No forced reload in active sessions; no provider upgrade or 2k/5k/10k load escalation. CR-06 PAUSED_BY_OWNER, EOP/IAM DEFERRED_EOP_INTEGRATION.

Status: AUDIT_DOCUMENTED / REVIEW_PENDING. Provider configuration and production application unchanged; not a proof of commercial readiness.
