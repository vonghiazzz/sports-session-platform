# HOTFIX — PLAYING court responsive / Vietnamese player A–Z

Status: OFFLINE_CANDIDATE / APPLICATION_REGRESSION_PENDING / NO_PUSH.

PM: https://github.com/vonghiazzz/sports-session-platform/issues/105#issuecomment-7403880422 and https://github.com/vonghiazzz/sports-session-platform/issues/105#issuecomment-7404119531
Base verified through GitHub connector: `d52adf6eafb76027a32e5c1238024e48305f452f`. PR #107 head `9f1f31de92623f344c6bd53546c9cfbe81f6a7ae` untouched. Suggested local branch `hotfix/playing-court-responsive-player-sort`.

## Changes

- `HostTurnCallPanel`: one select per valid member, default Đổi người; selecting opens native modal with old/new names, court and slot. Cancel/Escape resets without mutation. Synchronous ref lock and disabled controls prevent duplicate submit. No retry on uncertain write. Reject stale member/candidate before submit; reconcile exact matches/participants queries after success/failure, block next write if sync fails, offer read-only refresh. Original replacement API unchanged, server remains authority and retains notification semantics. No forced reload in application.
- CSS: grid responds to available card width, long names wrap, native select preserved with appearance reset and visible arrow, 44px touch controls, responsive native modal, flexible result controls within narrow cards. No overflow:hidden. Existing repeated playing badge removed; team slot order unchanged.
- `sortPlayersByName`: Vietnamese locale with accent sensitivity (case-insensitive), NFC normalization and deterministic ID tie-break. Copy before sort. Render-time only in attendance, each existing status group in live player list, shared MatchPlanEditor (queue all courts + manual history), replacement candidates. Existing search/status/eligibility/selection logic unchanged. No model/priority/queue/team-slot changes.
- Tests: confirm/cancel/no writes/pending/duplicate/409/stale/no candidates/refetch error/ID preservation; locale/accents/Đ/duplicates/source order; attendance search; queue eligibility and selection; browser fixture 4 simultaneous PLAYING courts x 4 players, long names and waiting options, both browser engines at 320/390/768/1024/1440. Existing browser assertions retained, playing fixture runs before original suites. All writes target local fake API only.

## Evidence

GitHub PM comments and source/blob IDs inspected. Local package validation only: Python syntax, JavaScript/TypeScript syntax, standalone locale sort execution (see package evidence). Full React/Vitest/Chromium/WebKit and regression are NOT RUN in this environment: GitHub DNS clone unavailable; dependencies and Playwright browsers not installed. No new candidate commit/SHA or CI claimed; no remote ref was created. `apply_hotfix.py` verifies pinned local origin/main and every original blob, generates independent worktree and exact diff, then checks scope and whitespace. Do not apply if baseline drifted.

Known separate baseline issue: macOS WebKit Finance native select metrics from PM Round 5 / Codex comment 7398942673; this hotfix is not a Finance hotfix and does not change that code. Existing full browser assertions may still report that baseline failure; report separately, do not skip/weaken. Native dialog, all 10 layout combinations and real React integration still require Codex validation. No physical iPhone UAT claim.

## Local validation and release gate

Use package README. Test focused unit suites first, then one full frontend lint/test/build and existing browser harness (includes new playing layout matrix). Backend untouched; existing full CI can only run after separate PM push approval. Save exact stdout/exit codes and screenshots on failure. Do not push, open remote PR, merge, deploy, access production or force reload live hosts. PM review of diff, evidence and release safety required. If failure, fix within hotfix scope and report actual results; do not modify PR #107.
