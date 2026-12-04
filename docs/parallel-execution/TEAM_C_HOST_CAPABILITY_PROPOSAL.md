# SPORTS-NOTIFY-04 — Host Capability (Round 3)
Status: DESIGN ONLY / PM approval required. No endpoints or migration authorized.

## Trust boundary and initial issuance
Today a Session UUID, QR, display name, phone number, existing Host URL and Player token are not evidence of Host authority. Existing Sessions cannot securely self-claim a Host capability. A public Session creation endpoint must not grant rights to an existing Session or allow capability issuance by UUID. No anonymous recovery.

Proposed pilot trust root: PM designates a trusted operator with independent identity verification, e.g. in-person verification of the organizer against an approved pilot enrollment roster. The operator uses a restricted administrative provisioning process outside public HTTP routes (audited offline operator command using a dedicated least-privilege role, not the app runtime role). Operator and roster identity must be approved by PM; no existing identity is assumed verified. Operator selects the exact Session, verifies organizer through independent channel, issues a one-use 256-bit bootstrap secret and delivers it privately to the verified recipient, never in a shared QR/URL. If no trustworthy verification is available, issuance is denied. A browser starting at the public Session URL cannot bootstrap itself. For new Sessions, a future authenticated creator flow may establish ownership atomically with creation, subject to separate approval. No EOP/IAM integration.

## Credentials
- CSPRNG 256-bit opaque capability secret; public random credential UUID separate from secret and Session UUID.
- Persist credential UUID, Session UUID, HMAC-SHA-256 verifier with server-side pepper/key version, permissions, issued_at, expires_at, revoked_at, issued_by, rotation lineage. Never persist or log raw secret. Constant-time verification.
- Session-scoped TURN_CALL_READ, TURN_CALL_ACK, TURN_CALL_RESEND; explicit permission checks and resource membership. Read authorization migration is a separate compatibility decision.
- Bootstrap verifier has a 5-minute expiry (proposed), one-use atomic consumption, recipient/Session binding and replay rejection. Exchange via HTTPS POST only. Return Secure HttpOnly SameSite=Strict host-only cookie on same-origin API path, no token in query or history. If deployment is cross-origin, use approved same-origin proxy; do not relax cookie/CORS by default.
- Mutation requires active credential, exact Session, permission, strict Origin allowlist, CSRF token bound to credential, JSON/custom header, rate limit per credential/network plus per-match resend cooldown. Deny missing Origin; no wildcard CORS.
- Proposed absolute lifetime 24h, bounded by Session termination. Revocation and rotation transactional, cache cannot authorize stale credentials. Rotate creates new credential, revokes old, invalidates bootstrap/cookie. Co-hosts receive independent credentials only after verified enrollment.
- Audit actor_ref is credential UUID, scoped to same Session by composite FK, ON DELETE RESTRICT. Player audit actor_ref is verified participant capability identity (participant UUID; never bearer secret). Audit action, target, time, request idempotency key, generation and outcome.
- Leakage: revoke credential and related bootstrap; invalidate cookie/cache; record incident and review audit; independently reverify organizer before reissue; rotate pepper/version and revoke affected credentials if pepper compromised.
- Resend creates generation only for pending current members, under Match/Session lock and credential authorization; dedupe request, no acknowledged recipients. Maximum T0/T10/T20 attempts; overdue display only.

## Required approval and acceptance
PM must approve trusted operator identity/roster and independent delivery channel, provisioning role, lifecycle, expiry, same-origin topology, audit schema, role grants and leakage response. Until then Host ACK/resend endpoints remain BLOCKED. No Session UUID-only authorization. Prove unverified claimant, leaked UUID, wrong Session, expired/revoked/rotated credential, replayed bootstrap, CSRF/origin mismatch, and insufficient permission all deny. No implementation in this proposal.
