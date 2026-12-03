# CR-16A-02 — Vercel Ignored Build Step classifier

Date: 2026-12-03. Scope: CR-15E evidence reconciliation and offline diagnosis/implementation of the Vercel frontend build classifier. No Vercel/Render settings changed; no production push or synthetic deployment.

## CR-15E reconciliation — VERIFIED FACTS

- PR #97 merged: https://github.com/vonghiazzz/sports-session-platform/pull/97
- Exact tested PR head: `589f607800b52af2d2093d2fae6b6381233d6ff7`.
- Exact-head workflow run: https://github.com/vonghiazzz/sports-session-platform/actions/runs/47079291054
- The exact-head run reports `frontend-unit`, `backend-push`, and `player-pwa-browser-simulation` all completed with conclusion `success`.
- Merge/main SHA: `d52adf6eafb76027a32e5c1238024e48305f452f`.
- Vercel production deployment `dpl_mWLXL24n791pDHb7BRWQHDr4PG6G` is READY, targets production, and records the merge SHA. The production alias is `sports-session-platform-web.vercel.app`.
- Render deployment `dep-dc8jm74s728c7388mal0` is LIVE on the same merge SHA; Render events show build_ended succeeded and deploy_ended succeeded.
- Therefore the Master Plan status should be `PRODUCTION_VERIFIED / REAL_UAT_PENDING`, not `CI_PENDING / NOT_RELEASED`.

## CR-15E security boundary

The shared Session management URL is currently only for trusted operators. Host IAM/tenant authorization is not implemented or verified for this feature. The URL is not an authentication credential and must not be shared publicly. This release does not establish authenticated per-Host permissions, tenant ownership, or audit attribution. Team B owns IAM/tenant authorization; Team A must not invent a substitute.

## Ignored Build Step — observed evidence

The docs-only production deployment `dpl_CZaj3wRJ6kj4urg8LznA52ztcLmX` records commit `2b2204de23769b0668058b4b174f67e71937029e` and a full successful Vercel build. Its build log shows this configured command:

```bash
git fetch origin "$VERCEL_GIT_COMMIT_REF" --depth=2 >/dev/null 2>&1 || exit 1
git diff --quiet "$VERCEL_GIT_COMMIT_SHA^" "$VERCEL_GIT_COMMIT_SHA" -- ':(top)frontend/'
```

The compare from `e1f34a26ebba6701a147ab29f94a77ee8c0076fa` to `2b2204de23769b0668058b4b174f67e71937029e` contains only documentation changes. Nevertheless, Vercel ran `vercel build`, produced output, and deployed the result. The suppressed fetch stderr means the historical log does not establish whether fetch failed or the diff returned “changed”; do not state either as the proven root cause.

A previous docs-only commit `031f840bc20c771fd556ebca1057b01cf783625a` also produced READY deployment `dpl_2xLGwXZaG12wuj1rj9S2EdXVbiuX`; Master Plan records that an earlier pathspec was relative to the frontend project root. That is a separate historical failure.

## Proposed classifier

Vercel documents `VERCEL_GIT_PREVIOUS_SHA` as the SHA of the last successful deployment for the project and branch. It can be empty for a branch's first deployment and is exposed when an Ignored Build Step is configured. Use it as the comparison baseline, not `VERCEL_GIT_COMMIT_SHA^`.

Implementation in `scripts/deployment/vercel-ignored-build.mjs`:

- Resolve repository root from the actual invocation directory (Vercel project root may be `frontend/`).
- Validate previous/current SHA; if previous SHA is missing (first deploy), continue the build.
- Ensure both exact commits exist locally; fetch the exact SHA from origin if absent.
- If fetch fails or either commit remains unavailable, fail open and continue the build.
- Compare the complete tree range from last successful deployment SHA to current candidate SHA.
- Frontend source plus root Vercel/build/lock/runtime configuration changes trigger a build.
- Only a clean, empty diff for every declared frontend build input skips the build.
- Unexpected git errors fail open and continue the build.

The script uses exit code 0 to skip and exit code 1 to continue, matching Vercel's documented Ignored Build Step contract.

## Offline acceptance tests

`node --test scripts/deployment/vercel-ignored-build.test.mjs`

The test suite uses disposable local Git repositories and a local bare origin; it does not contact Vercel, create deployments, or mutate provider settings.

| Scenario | Expected result |
|---|---|
| Docs-only | Skip |
| Backend-only | Skip |
| Frontend-only | Build |
| Mixed frontend/backend | Build |
| Multi-commit range where earlier commit changes frontend and tip commit is docs-only | Build |
| Missing local baseline history but exact SHA fetch succeeds | Classify full range |
| Fetch failure | Fail open; build |
| Missing previous SHA / first deployment | Fail open; build |

## Baseline comparison proposal

Use the actual `VERCEL_GIT_PREVIOUS_SHA` supplied for the project/branch. Do not independently infer the previous successful deployment by selecting the newest deployment record: canceled, errored, preview, rolled-back, or unrelated branch deployments are not equivalent to the documented previous-successful SHA. If Vercel does not supply a valid baseline, always build.

The changed-path allowlist must include all inputs capable of changing the Vite output: `frontend/**`, root `vercel.json` / `.vercelignore`, root package manifests and lockfiles, npm configuration, Node version files, and any future shared build config imported by the frontend. Add newly discovered frontend build inputs to both the classifier and tests. Review changes to this list as part of PR review.

## Provider boundary and rollout

- Current project settings were read-only inspected. No update API was called.
- The proposed classifier is not yet configured in Vercel.
- Do not create a synthetic production deployment to test it.
- After PM review, the project owner may apply the command in the intended Vercel project's Ignored Build Step setting.
- Validate on the next natural docs-only commit and the next natural frontend change. Verify the build log explicitly shows the classifier decision and deployment outcome.
- A canceled build record is not assumed to consume zero quota.
- Render configuration remains unchanged. Existing Render behavior ignored frontend/docs commits and deployed backend changes; this task does not alter it.

## Test evidence

- Local isolated Git fixture suite: 8 tests, 8 passed, 0 failed, 0 skipped.
- `node --check` passed for classifier and test module.
- Exact-head GitHub Actions is required on this PR; not yet claimed here.

## Explicitly out of scope

No Vercel/Render setting changes, no production push, no manual deploy, no application feature change, no IAM/tenant authorization work, no CR-16B implementation.
