# TEAM C — SPORTS-NOTIFY-04 EXECUTION BRIEF

**Canonical plan:** [SPORTS_EOP_PARALLEL_EXECUTION_PLAN.md](./SPORTS_EOP_PARALLEL_EXECUTION_PLAN.md)  
**GitHub task:** [Issue #105](https://github.com/vonghiazzz/sports-session-platform/issues/105)  
**Owner:** Team C — Match Lifecycle & Player Notification Engineering  
**Mode:** Isolated implementation; exact migration DDL requires PM approval first.

## Final business workflow

`HOST INITIATES CALL`  
→ `CALLING / WAITING FOR ACKNOWLEDGEMENT`  
→ `0/4 → 1/4 → 2/4 → 3/4`  
→ `4/4 ACKNOWLEDGED`  
→ `MATCH PLAYING`

Host's initial action starts the call-to-court process, not official play.

## C-01 — Match/call lifecycle and reservation
- Match must not become PLAYING at initial Host action.
- Create four independent TurnCalls at call initiation.
- Keep the Court and four participants reserved while CALLING; prevent competing allocation.
- Expose call state in Host and Player views.
- At 4/4, atomically move Match, Court and participants to playing and publish MatchStarted once.
- Choose the smallest safe persisted state model after source audit; document state/API compatibility.

## C-02 — Player acknowledgement
- `ĐÃ THẤY`: acknowledged_at only.
- `ĐÃ THẤY VÀ VÀO SÂN`: acknowledged_at + arrived_at.
- ARRIVED implies ACKNOWLEDGED.
- Player can only acknowledge their own TurnCall.

## C-03 — Host acknowledgement
Host can confirm each participant separately:
- ĐÃ THẤY.
- ĐÃ THẤY VÀO SÂN.

Host confirms only after direct verification. Record actor type/reference, action and timestamp. Reuse trusted Host access. Do not create a public endpoint protected only by Session UUID. If trusted Host identity is not available, stop and report the blocker.

## C-04 — Official 4/4 gate
- 0/4 to 3/4 => not PLAYING.
- 4/4 => atomic official transition.
- Simultaneous fourth acknowledgements and duplicate requests cannot start twice.
- Preserve acknowledgements if a separate business condition temporarily blocks transition.
- No timeout auto-start.

## C-05 — Exactly three automatic notifications per cycle
Per pending participant:
- T0 initial.
- T+10 seconds second.
- T+20 seconds third.
- T+30 seconds overdue display only.
- No fourth automatic notification.
- No auto-start at timeout.

After the third notification, Match stays CALLING until acknowledgement. Host may explicitly resend to pending participants; each resend starts a new audited notification generation. Already acknowledged participants are excluded.

This supersedes previous wording that allowed indefinite automatic reminders.

## C-06 — Stop conditions
Stop a participant's reminders when:
- Player ACK.
- Host ACK on behalf.
- Replacement.
- Match cancellation/completion.
- Explicit call cancellation.

One participant ACK never stops the other three.

## C-07 — Database migration approval
Inspect current main Flyway sequence and V10.1 constraints. Do not edit V10.1.

Before creating executable migration, submit:
- exact proposed DDL;
- candidate keys/indexes/constraints;
- lock and transaction behavior;
- data/backfill compatibility;
- rollback/forward recovery;
- disposable PostgreSQL test plan and evidence.

Wait for written PM approval. No production DB access.

## C-08 — Sound
- Consistent foreground chime, approximately existing 2.4s unless evidence warrants change.
- Deduplicate by TurnCall ID + notification generation + attempt number.
- No simultaneous AudioContext and Service Worker sound for the same event.
- Foreground page event when visible; native Web Push when no visible client.
- Background sound remains OS-controlled.
- Refresh/reconnect must not replay already handled sounds.

## C-09 — Required test matrix

Business:
- Host call leaves Match non-PLAYING.
- Exactly four distinct TurnCalls.
- 0/4, 1/4, 2/4, 3/4 stay non-PLAYING.
- 4/4 transitions once.
- Player ACK/ARRIVED updates own TurnCall.
- Host ACK/ARRIVED updates only selected participant and records audit.
- Replacement requires new acknowledgement.
- Cancel/complete stops calls.
- Court/participants cannot be double-allocated while calling.

Notifications:
- T0/T10/T20 exactly three automatic attempts.
- No fourth automatic attempt.
- ACK before T+10 suppresses later attempts.
- ACK between T+10 and T+20 suppresses third attempt.
- Other participants continue.
- Host resend creates a new generation only for pending participants.
- Worker restart preserves due schedule.
- Multiple workers cannot double-send one attempt.
- Delivery failure is idempotent.

Concurrency:
- Simultaneous fourth ACK.
- Duplicate ACK.
- ACK vs reminder claim.
- ACK vs cancellation.
- Replacement vs ACK.
- Duplicate call initiation.
- Competing Court/Participant allocation.

PWA/UI:
- No foreground/background double sound.
- Hidden-to-visible recovery.
- Refresh/reconnect persistence.
- Notification click remains Player View.
- iPhone PWA route remains correct.

Regression:
- Queue/MatchPlan.
- Planned/recommended/manual Match.
- Participant replacement.
- Finance/settlement.
- Host and Player views.
- SSE/Web Push.

## C-10 — Source scope
MatchService create/start flows, MatchController/state, Court/Participant reservation, MatchStarted/call-initiated events, TurnCall Repository/Service/Controller, lifecycle listener, reminder scheduler, push delivery, Player notification UI/hooks, Host TurnCall UI, Service Worker and tests.

Do not edit Team A release-gate files, Team B audit files, IAM/tenant files or EOP source.

## Restrictions and handover
- Dedicated feature branch and one PR.
- No direct main push.
- No V10.1 edit.
- No migration before PM approval.
- No EOP/IAM/tenant changes.
- No Vercel/Render settings.
- No merge/deployment.

Submit branch/base/head SHA, changed files, DDL approval reference, tests, concurrency evidence, PWA/browser evidence, exact-head CI and known limitations in Issue #105.
