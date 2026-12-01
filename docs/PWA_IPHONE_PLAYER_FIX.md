# iPhone Player PWA fix

Date: 2026-12-01

## Root cause

Production manifest before the fix had:

- id = /
- start_url = /
- scope = /
- display = standalone

Route "/" renders HomePage, which is the Host/session-operations UI. The QR Player route is "/player-session/:token". Because index.html exposed only the global manifest, Add to Home Screen installed the global app and cold launch returned to "/", which explains why iPhone players opened Host View.

Source audit also confirmed:

- one origin-wide service worker "/sw.js" already existed;
- PushSubscription reuse/deduplication already existed;
- there was no Player-specific installed-app launch route;
- notification click previously depended on the personal Player route in the push payload.

The launch bug was therefore the manifest/routing/restore architecture, not duplicate service workers or duplicate subscriptions.

## Architecture after the fix

Host:

- index.html
- /manifest.webmanifest
- id=/
- start_url=/

Player:

- player.html
- /player-manifest.webmanifest
- id=/player-app
- start_url=/player-app
- display=standalone
- one shared /sw.js remains

QR bootstrap:

1. Open /player-session/<existing personal access token>.
2. Backend resolves the exact SessionParticipant.
3. Store one verified Player binding for the current browser.
4. Replace the visible browser history URL with /player-app.
5. Render Player View.

Installed-app / notification launch:

1. Open /player-app.
2. Read the stored binding.
3. Resolve the stored Player access again with the backend.
4. Confirm sessionId and sessionParticipantId still match.
5. Render Player View.

If storage is missing, invalid, expired, or mismatched, /player-app never falls back to Host Home. It shows a safe "scan QR again" recovery flow.

## Security and privacy

- Player manifest contains no phone number, participant identity, or credential.
- Push payload no longer contains the personal Player URL/token.
- Notification click opens/focuses /player-app, not a credential-bearing route.
- No new service worker is created.
- Existing PushSubscription reuse and endpoint ownership checks remain unchanged.
- Phone number stays optional and is not placed in manifest, launch URL, push data, or logs.
- The existing QR credential is removed from visible browser history after successful bootstrap when storage is available.

The repository currently has no backend Host authentication/authorization layer. This change guarantees that Player PWA routing does not grant or redirect into Host UI, but it cannot claim an authorization boundary the platform does not currently implement.

## iPhone UX

Player View shows installation instructions only when iOS is detected and the app is not already standalone:

1. Open Player View.
2. Tap Share in Safari or Chrome.
3. Choose Add to Home Screen.
4. Open the installed app "Người chơi".
5. Tap "Bật thông báo tới lượt".
6. Choose "Cho phép".

When notification permission is denied in standalone mode, Player View points the user to iPhone Settings > Notifications > Người chơi.

## Notification behavior retained

- "Sắp tới lượt" foreground notification.
- "Tới lượt bạn" Web Push.
- Existing foreground reminder/chime behavior.
- ACK remains valid after 30 seconds while the TurnCall is still actionable.
- Host still observes "Đã thấy".
- Reminder stops after acknowledgement.
- Host can replace a player after acknowledgement.
- Replacement rotates TurnCalls to the replacement participant; the old participant's acknowledgement does not carry over.

## Automated test matrix

| ID | Case | Automated result / release gate |
|---|---|---|
| PWA-01 | QR opens Player View | PASS |
| PWA-02 | Player View uses Player manifest | PASS |
| PWA-03 | start_url does not open Host View | PASS |
| PWA-04 | Relaunch restores correct player | PASS |
| PWA-05 | Relaunch restores correct session | PASS |
| PWA-06 | Safe restore/re-verification | PASS |
| PWA-07 | Notification permission | PASS automated; physical iPhone pending |
| PWA-08 | Push subscription registration | PASS automated |
| PWA-09 | No duplicate subscription | PASS automated |
| PWA-10 | Turn notification | PASS automated; physical device pending |
| PWA-11 | Notification click opens Player View | PASS automated; physical iPhone pending |
| PWA-12 | ACK after 30 seconds | PASS existing regression |
| PWA-13 | Host receives ACK | PASS existing regression |
| PWA-14 | Reminder stops after ACK | PASS existing regression |
| PWA-15 | Replacement player gets fresh TurnCall/ACK | PASS existing integration coverage |
| PWA-16 | Session ended | PASS |
| PWA-17 | Player PWA does not route to Host UI | PASS routing; backend Host authorization not implemented |
| PWA-18 | Android regression | Chromium CI gate |
| PWA-19 | Host View regression | Full frontend suite + Host manifest check |
| PWA-20 | Multiple players/sessions not mixed | PASS binding/mismatch tests |

## Release gates

The PR must pass all jobs in "Player PWA Compatibility":

- frontend-unit: lint, full Vitest suite, production build;
- backend-push: JDK 25 compile + push/TurnCall targeted tests;
- player-pwa-browser-simulation: Chromium + WebKit.

Vercel Preview must also be READY before merge.

## Physical iPhone test

Physical iPhone status is BLOCKED / NOT EXECUTED until a real device is used. WebKit simulation is not a substitute.

After production deploy:

1. Scan a Player QR on iPhone.
2. Confirm Player View, not Host View.
3. Add to Home Screen.
4. Cold-open "Người chơi".
5. Confirm the same Player/session is restored.
6. Enable notifications.
7. Background/lock the phone and trigger a turn.
8. Confirm native notification.
9. Tap it and confirm the correct Player View.
10. ACK after more than 30 seconds and confirm Host shows "Đã thấy".
11. Replace the player and confirm the new player receives a fresh TurnCall.
12. End the session and confirm the ended-session/new-QR message.

## iOS limits

- Web Push support depends on supported iOS and Home Screen installation state.
- Arbitrary background audio timers are not guaranteed by iOS; native push is the supported lock-screen/background path.
- Web apps cannot programmatically increase system notification volume.
- If iOS purges site storage, the safe recovery is QR re-verification.


## Production deployment compatibility note — 2026-12-01

PR #12 merged to main as e41c5f44275ed75ddfbb6cba207faddc09065ec0 after all PWA release-relevant CI gates passed.

Vercel then blocked new production deployments because the team exceeded the Free-plan API deployment quota (more than 100 deployments/day). The verified Preview cannot safely be aliased to production because Preview build environment does not contain the production VAPID public key.

Render auto-deployed the merged backend before the frontend could deploy. To avoid breaking notification clicks for the still-live legacy service worker, a temporary backward-compatibility hotfix restores the legacy push `url` field while retaining all new frontend Player PWA code on main. The new service worker ignores that field, so this compatibility payload works with both old and new frontend versions.

The token-free push payload remains a release target, but it must be re-enabled only after the new Player PWA frontend is actually live on the production Vercel alias. Physical iPhone acceptance also remains NOT EXECUTED.
