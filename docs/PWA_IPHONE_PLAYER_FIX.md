# iPhone Player PWA — Player View launch, identity restore, and notifications

Date: 2026-12-01

## Scope

Fix the installed iPhone Player PWA reopening the Host/Home operations view instead of Player View while preserving the existing Web Push, TurnCall acknowledgement, reminder audio, host player replacement, queue, match history, and match-start behavior.

The change does not add a Host role to Player View. The repository currently has no backend Host authentication/authorization layer, so this release guarantees routing separation and no new Host capability from the Player flow; it does not claim a backend authorization boundary that does not exist in the current platform.

## Root cause

Production evidence before the fix showed the only manifest at `/manifest.webmanifest` had:

- `id: /`
- `start_url: /`
- `scope: /`
- `display: standalone`

Source evidence showed:

- `/` renders `HomePage`, the Host/session operations UI.
- QR Player access uses `/player-session/:token`.
- `index.html` referenced only the global manifest.
- Add to Home Screen therefore installed the global app and relaunched at `/`.
- No stable credential-free Player launch route existed to restore a verified SessionParticipant.
- The existing app already used a single origin-wide `/sw.js` and PushSubscription reuse/deduplication; duplicate service workers/subscriptions were not the launch root cause.
- Before this fix, notification navigation depended on a personal Player access route. The backend branch now removes the personal access token from the push payload, and the service worker opens the stable Player route instead.

## Architecture before

```text
QR
  -> /player-session/<personal-access-token>
  -> resolve Player
  -> PlayerSessionView

index.html
  -> global manifest
     id=/
     start_url=/

Home Screen launch
  -> /
  -> Host/Home operations

sw.js notification click
  -> personal Player URL
```

## Architecture after

```text
Host routes
  -> index.html
  -> /manifest.webmanifest
  -> id=/, start_url=/

Player QR route
  -> player.html
  -> /player-manifest.webmanifest
  -> resolve personal token once
  -> persist verified {token, sessionId, sessionParticipantId}
  -> history.replaceState('/player-app')
  -> PlayerSessionView

Player Home Screen launch
  -> /player-app
  -> player.html
  -> restore verified binding from localStorage
  -> resolve token against backend again
  -> PlayerSessionView

If storage cannot be restored
  -> /player-app
  -> safe "Cần quét lại QR" recovery flow

Single /sw.js
  -> existing PushSubscription reuse
  -> PLAYER_TURN notification contains no personal token URL
  -> click focuses an existing Player client or opens /player-app
```

No phone number, personal access token, long-lived credential, or sensitive profile value is placed in either manifest. The QR bootstrap URL still necessarily contains the existing opaque personal access token; after successful verification the visible URL is replaced with `/player-app`.

## Files and responsibilities

- `frontend/player.html`: Player-specific HTML/PWA entry.
- `frontend/public/player-manifest.webmanifest`: Player PWA identity and stable launch route.
- `frontend/vercel.json`: routes Player bootstrap and `/player-app` to `player.html`; Host routes still use `index.html`.
- `frontend/vite.config.ts`: builds both Host and Player HTML entries.
- `frontend/src/lib/playerPwaIdentity.ts`: safe local binding restore/replacement.
- `frontend/src/features/player-session/PlayerPwaLaunchPage.tsx`: Home Screen restore/re-verification flow.
- `frontend/src/features/player-session/PlayerPwaInstallGuide.tsx`: iPhone Safari/Chrome installation instructions.
- `frontend/src/features/player-session/PlayerSessionAccessPage.tsx`: stores verified binding and removes token from visible URL.
- `frontend/src/features/player-session/PlayerSessionPage.tsx`: install guide and finished-session notice.
- `frontend/src/features/player-session/PlayerNotificationOptIn.tsx`: iPhone-specific denied/unsupported guidance.
- `frontend/public/sw.js`: one service worker; notification click targets Player PWA only.
- `backend/.../PlayerTurnMessage.java`: push payload contains no personal Player URL.
- `backend/.../PlayerTurnPushDeliveryService.java`: no longer needs personal token for push delivery.
- `.github/workflows/pwa-player-compat.yml`: frontend, backend and Chromium/WebKit release gates.

## Test matrix

Legend:

- `PASS-AUTO`: automated unit/component/source test passed.
- `PASS-SIM`: browser simulation passed in Chromium/WebKit CI.
- `PASS-EXISTING`: covered by existing TurnCall/push/regression suite.
- `BLOCKED-DEVICE`: requires physical iPhone; never reported as PASS without device evidence.
- `PENDING-CI`: branch-local implementation is present but hosted CI evidence is not yet attached.

| ID | Requirement | Current evidence |
| --- | --- | --- |
| PWA-01 | QR opens Player View | PASS-AUTO / existing Player access route tests |
| PWA-02 | Player View uses Player manifest | PASS-AUTO manifest + HTML entry tests |
| PWA-03 | Start URL does not enter Host View | PASS-AUTO route/manifest; browser CI PENDING-CI |
| PWA-04 | Relaunch restores correct player | PASS-AUTO binding tests; browser CI PENDING-CI |
| PWA-05 | Relaunch restores correct session | PASS-AUTO binding tests; browser CI PENDING-CI |
| PWA-06 | Safe restore or re-verification | PASS-AUTO recovery flow |
| PWA-07 | Notification permission | PASS-EXISTING `PlayerNotificationOptIn` tests |
| PWA-08 | Push subscription registration | PASS-EXISTING push opt-in tests |
| PWA-09 | No duplicate subscription | PASS-EXISTING existing-subscription reuse/in-flight dedupe tests |
| PWA-10 | Receive turn notification | PENDING-CI backend push regression; physical receipt BLOCKED-DEVICE |
| PWA-11 | Notification click opens Player View | PASS-AUTO service-worker tests; native iOS click BLOCKED-DEVICE |
| PWA-12 | ACK after 30 seconds | PASS-EXISTING TurnCall lifecycle tests |
| PWA-13 | Host receives ACK state | PASS-EXISTING Host/TurnCall tests |
| PWA-14 | Reminder stops after ACK | PASS-EXISTING TurnCall/foreground alert tests |
| PWA-15 | Replacement player receives new call and ACK | PASS-EXISTING replacement/TurnCall tests |
| PWA-16 | Finished session | PASS-AUTO finished-session notice + new QR guidance |
| PWA-17 | Player flow does not grant Host capability | PASS-AUTO routing separation; backend Host auth remains a pre-existing platform gap |
| PWA-18 | Android regression | PENDING-CI Chromium; physical Android not required for this iPhone fix |
| PWA-19 | Host View regression | PASS-AUTO Host manifest remains `/`; browser CI PENDING-CI |
| PWA-20 | Multiple players/sessions do not mix identity | PASS-AUTO latest verified binding replaces prior binding |

## Physical iPhone acceptance checklist

Run on iOS 16.4 or newer, preferably a currently supported iOS version:

1. Open the Host QR for Player A in Safari. Confirm Player View, not Host View.
2. Confirm page source/installed app name is `Người chơi` and Add to Home Screen is offered.
3. Add to Home Screen and close Safari.
4. Open `Người chơi` from Home Screen. Confirm the same player/session is restored and the URL/launch route is `/player-app`.
5. Tap `Bật thông báo tới lượt` and choose `Cho phép`.
6. Lock the phone or background the PWA; start/advance the relevant match from Host.
7. Verify native `Sắp tới lượt`/`Tới lượt bạn` delivery where the current product flow emits those notifications.
8. Tap the native notification. Confirm it focuses/opens Player View, never Host View.
9. Tap `Đã thấy` after more than 30 seconds while the TurnCall is still valid; confirm Host reflects ACK and foreground reminder stops.
10. Replace the player from Host. Confirm old ACK does not satisfy the new player call and the new player can ACK.
11. Deny notifications, then verify Player View explains the iPhone Settings path to enable them again.
12. Complete/cancel the session and reopen the PWA. Confirm finished-session guidance and use a new QR to join another session.

## iOS limitations

- Web Push on iPhone requires a Home Screen web app and iOS 16.4+.
- Permission must follow an explicit user action.
- Browsers cannot guarantee foreground audio volume escalation while iOS suspends/backgrounds the web app; native Web Push remains the supported background/lock-screen channel.
- Repeating a JavaScript chime every 10 seconds only works while the app is active enough for timers/audio to run.
- iOS can evict website/PWA storage. The safe fallback is QR re-verification; the app must not fall back to Host View.
- Physical notification sound, lock-screen delivery, Home Screen launch semantics, and native notification click behavior remain device-only acceptance items.
