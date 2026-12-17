"""NEW DEV Full Business candidate route policy. NEVER an authentication decision.
Does not modify or run the existing Lifecycle R3 gateway. Denies all live writes.
"""
import re

UUID = r"[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}"
SPORT = r"[A-Z][A-Z0-9_]{1,31}"
ROUTES = [
  [
    "player.skill",
    "PUT",
    "/api/players/{playerId}/sports/{sportCode}/skill-level"
  ],
  [
    "player.identity",
    "PUT",
    "/api/players/{playerId}/identity"
  ],
  [
    "matchmaking.global.preview",
    "POST",
    "/api/sessions/{sessionId}/match-recommendations"
  ],
  [
    "matchmaking.court.preview",
    "POST",
    "/api/sessions/{sessionId}/courts/{courtId}/match-recommendations"
  ],
  [
    "matchmaking.global.queue",
    "POST",
    "/api/sessions/{sessionId}/match-recommendations/queue"
  ],
  [
    "matchmaking.court.queue",
    "POST",
    "/api/sessions/{sessionId}/courts/{courtId}/match-recommendations/queue"
  ],
  [
    "matchmaking.court.accept",
    "POST",
    "/api/sessions/{sessionId}/courts/{courtId}/match-recommendations/accept"
  ],
  [
    "matchplan.planned",
    "POST",
    "/api/sessions/{sessionId}/courts/{courtId}/match-plans/planned"
  ],
  [
    "matchplan.create",
    "POST",
    "/api/sessions/{sessionId}/courts/{courtId}/match-plans"
  ],
  [
    "matchplan.update",
    "PUT",
    "/api/match-plans/{planId}"
  ],
  [
    "matchplan.move",
    "POST",
    "/api/match-plans/{planId}/move"
  ],
  [
    "matchplan.enqueue",
    "POST",
    "/api/match-plans/{planId}/enqueue"
  ],
  [
    "matchplan.reorder",
    "POST",
    "/api/match-plans/{planId}/reorder"
  ],
  [
    "matchplan.cancel",
    "POST",
    "/api/match-plans/{planId}/cancel"
  ],
  [
    "matchplan.start",
    "POST",
    "/api/match-plans/{planId}/start"
  ],
  [
    "match.manual.create",
    "POST",
    "/api/sessions/{sessionId}/matches"
  ],
  [
    "match.start",
    "POST",
    "/api/matches/{matchId}/start"
  ],
  [
    "match.replace",
    "POST",
    "/api/matches/{matchId}/participants/{participantId}/replace"
  ],
  [
    "match.complete",
    "POST",
    "/api/matches/{matchId}/complete"
  ],
  [
    "match.cancel",
    "POST",
    "/api/matches/{matchId}/cancel"
  ],
  [
    "turncall.resend",
    "POST",
    "/api/sessions/{sessionId}/turn-calls/{turnCallId}/resend"
  ],
  [
    "turncall.arrive",
    "POST",
    "/api/sessions/{sessionId}/turn-calls/{turnCallId}/arrive"
  ],
  [
    "finance.save",
    "PUT",
    "/api/sessions/{sessionId}/finance"
  ],
  [
    "finance.close",
    "POST",
    "/api/sessions/{sessionId}/finance/close"
  ]
]
TOKENS = {"sessionId": UUID, "courtId": UUID, "playerId": UUID,
          "planId": UUID, "matchId": UUID, "participantId": UUID,
          "turnCallId": UUID, "sportCode": SPORT}
def _pattern(template):
    escaped = re.escape(template)
    for token, expression in TOKENS.items():
        escaped = escaped.replace(re.escape("{" + token + "}"), "(?:" + expression + ")")
    if re.search(r"\\\{[A-Za-z][A-Za-z0-9]*\\\}", escaped):
        raise ValueError("unknown route placeholder")
    return re.compile(r"\\A" + escaped + r"\\Z")

COMPILED = tuple((label, method, _pattern(template)) for label, method, template in ROUTES)
assert len(ROUTES) == len({(method, template) for _, method, template in ROUTES})

def classify(method, path):
    if method not in ("POST", "PUT") or not path.startswith("/api/") or len(path) > 2048:
        return None
    if any(token in path for token in ("%", "?", "#", "//", "/../", "/./")):
        return None
    for label, accepted_method, pattern in COMPILED:
        if method == accepted_method and pattern.fullmatch(path):
            return label
    return None

def authorize(method, path, _untrusted_claims=None):
    """The external Host ownership, DB ACL and ACK gates are NOT implemented.
    Deliberately no runtime configuration, fake receipt or caller-supplied claims
    may promote this candidate to live mutation permission.
    """
    return False, "HOLD_FULL_BUSINESS_RW_UNVERIFIED" if classify(method, path) else "DENY_UNKNOWN_ROUTE"
