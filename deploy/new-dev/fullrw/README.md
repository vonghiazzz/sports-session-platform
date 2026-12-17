# NEW DEV Full Business RW — implementation candidate R1 (HOLD)

PM authorization: [Issue #109 / #7794763619](https://github.com/vonghiazzz/sports-session-platform/issues/109#issuecomment-7794763619).

This branch contains `route_policy.py` and `test_route_policy.py`, a non-deployable fail-closed implementation candidate. It does **not** authorize widening the accepted Lifecycle R3 gateway or existing database privileges. Owner-active session (26 participants, 4 courts) is preserved by leaving NEW DEV untouched.

## Implemented offline candidate

A Python route-policy module with 24 exact method/path business mutation routes, deny-by-default parsing and explicit required-admission gates was authored and tested, and is provided as the ChatGPT downloadable archive `sports-fullrw-implementation-r1.tar.gz`.

Archive SHA256: `606a841d456595d9926ee786b5a6af9f5efc9b6f6e9b67bbfd44b68ebe179efd`.

Actual local result: 4 unittest classes PASS; 24/24 exact route classification PASS, malformed/nonexistent methods and paths rejected, all routes continue to DENY even when an untrusted client claims attestation. `MANIFEST.sha256` 4/4 PASS. No backend build, database tests, remote activation, or production mutation was performed. The companion ChatGPT archive contains a fuller offline policy/evidence model; the GitHub candidate is deliberately always-deny. GitHub branch tests have **not** run in an authenticated CI environment in this delivery; offline archive tests are separate evidence. Neither source is wired into the live gateway.

## Required integrations before admission

A: finalize matchmaking and match-start vs call/ACK sequencing; ensure 4/4 ACK before PLAYING, no auto-start.
B: independent Host authentication, rotation/invalidation of old Owner Basic, private TLS, precise gateway route binding and cross-host negative controls.
C: NOTIFY-04 transactional, resend/ACK, and REQUIRES_NEW turn-call write gate.
D: exact least-privilege schema/table/sequence/function access for matchplan UPDATE/DELETE, player skill, result/rating and finance; negative ACL trials and owned rollback.
E: finance/reconciliation persistence and close.
F: 2-3 hosts / approximately 90 players resource and latency evidence.
H: both Player Skill UIs, unknown skill first assessment (recalibrateRating=false), matchmaking/queue UI regression.
G: integrated disposable PG17.12 + Java + browser E2E and one SHA-bound executable activation package with rollback preserving all application rows.

Do not merge/activate merely on offline route-policy tests. No blanket SQL GRANT or public gateway bypass.

`FULL_BUSINESS_RW=HOLD_PENDING_INTEGRATED_RELEASE` 
`NEW_DEV_ONLY=YES` 
`OLD_DEV_RETAIN=YES` 
`PRODUCTION_MUTATION=NONE`
