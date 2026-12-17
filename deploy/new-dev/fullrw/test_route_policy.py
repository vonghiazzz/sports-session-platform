"""Unit tests for offline candidate only; no network, credentials or DB writes."""
import pathlib
import sys
import unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from route_policy import ROUTES, classify, authorize

U = "123e4567-e89b-12d3-a456-426614174000"

def example(template):
    for name in ("sessionId", "courtId", "playerId", "planId", "matchId",
                 "participantId", "turnCallId"):
        template = template.replace("{" + name + "}", U)
    return template.replace("{sportCode}", "BADMINTON")

class FullBusinessPolicyTests(unittest.TestCase):
    def test_all_24_routes_classify_but_never_authorize(self):
        self.assertEqual(len(ROUTES), 24)
        for label, method, template in ROUTES:
            path = example(template)
            self.assertEqual(classify(method, path), label)
            self.assertEqual(authorize(method, path)[0], False)
            self.assertEqual(authorize(method, path, {"verified": True})[0], False)

    def test_fail_closed_for_unknown_mutations(self):
        valid = example(ROUTES[0][2])
        for bad in (valid + "/", valid + "?force=1", valid.replace(U, "wrong"),
                    valid.replace("/api/", "/api//"),
                    valid.replace("/api/", "/api/%2e%2e/")):
            self.assertIsNone(classify("PUT", bad))
        for method in ("GET", "HEAD", "DELETE", "PATCH", "TRACE"):
            self.assertIsNone(classify(method, valid))
        self.assertIsNone(classify("POST", "/api/matches/" + U + "/start/admin"))

if __name__ == "__main__":
    unittest.main(verbosity=2)
