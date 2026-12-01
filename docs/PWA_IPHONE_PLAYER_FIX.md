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
  -> /manifest.webman...[truncated]