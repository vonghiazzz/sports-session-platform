"""Offline protocol tests. No Docker, psql, PostgreSQL or network required."""
import subprocess
import sys
import unittest

from protocol import PREFIX, command_frame, ordered_command, read_frame, validate_result


class ProtocolTests(unittest.TestCase):
    def frame(self, nonce, lines, state):
        return [f"{PREFIX} {nonce} BEGIN", *lines, f"{PREFIX} {nonce} END {state}"]

    def consume(self, source, nonce, code="00000", token=None):
        lines = []
        actual = read_frame(lambda: next(source), nonce, lines)
        validate_result("offline", actual, lines, code, token)
        return lines

    def test_success(self):
        self.assertEqual(self.consume(iter(self.frame("a", ["1"], "00000")), "a"), ["1"])

    def test_expected_error(self):
        self.consume(iter(self.frame("a", ["ERROR:  P0001: DRAIN_NO_GO", "CONTEXT: SQL statement"],
                                     "P0001")), "a", "P0001", "DRAIN_NO_GO")

    def test_missing_error(self):
        for lines in ([], ["CONTEXT: DRAIN_NO_GO"]):
            with self.subTest(lines=lines), self.assertRaises(AssertionError):
                self.consume(iter(self.frame("a", lines, "P0001")), "a", "P0001", "DRAIN_NO_GO")

    def test_unexpected_error(self):
        for lines, marker, expected, token in (
            (["ERROR:  55P03: canceling statement due to lock timeout"], "55P03", "55P03", "SPORTS_SESSION_START_BLOCKED_BY_RELEASE_GATE"),
            (["ERROR:  42501: wrong SQLSTATE"], "P0001", "P0001", "wrong SQLSTATE"),
            (["ERROR:  P0001: DRAIN_NO_GO"], "P0001", "55P03", None),
            (["ERROR:  42501: intermediate error", "1"], "00000", "00000", None),
            (["ERROR:  P0001: DRAIN_NO_GO", "FATAL:  connection closed"], "P0001", "P0001", "DRAIN_NO_GO"),
        ):
            with self.subTest(lines=lines), self.assertRaises(AssertionError):
                self.consume(iter(self.frame("a", lines, marker)), "a", expected, token)

    def test_duplicate_error(self):
        lines = ["ERROR:  P0001: DRAIN_NO_GO"] * 2
        with self.assertRaises(AssertionError):
            self.consume(iter(self.frame("a", lines, "P0001")), "a", "P0001", "DRAIN_NO_GO")

    def test_reordered_or_stale_output(self):
        early_end = self.frame("a", [], "P0001") + ["ERROR:  P0001: DRAIN_NO_GO"]
        with self.assertRaises(AssertionError):
            self.consume(iter(early_end), "a", "P0001", "DRAIN_NO_GO")
        stale = ["ERROR:  P0001: DRAIN_NO_GO", *self.frame("b", ["1"], "00000")]
        with self.assertRaises(AssertionError):
            self.consume(iter(stale), "b")
        wrong_id = [f"{PREFIX} a BEGIN", f"{PREFIX} b END 00000"]
        with self.assertRaises(AssertionError):
            self.consume(iter(wrong_id), "a")

    def test_success_immediately_after_rejection(self):
        source = iter(self.frame("a", ["ERROR:  P0001: DRAIN_NO_GO"], "P0001")
                      + self.frame("b", ["1"], "00000"))
        self.consume(source, "a", "P0001", "DRAIN_NO_GO")
        self.assertEqual(self.consume(source, "b"), ["1"])
        self.assertIsNone(next(source, None))

    def test_unique_frames_and_sql_stdin(self):
        sql = "SELECT '$HOME; literal';"
        a, payload = command_frame(sql)
        b, _ = command_frame(sql)
        self.assertNotEqual(a, b)
        self.assertEqual(payload, f"\\echo {PREFIX} {a} BEGIN\n{sql}\n\\echo {PREFIX} {a} END :SQLSTATE\n")

    def test_real_ordered_pipe_fragmented_error(self):
        # Child uses real stdout/stderr and split writes, no timing sleeps.
        # The same wrapper used in Docker must preserve order at the byte stream.
        child = (
            "import os,sys; "
            "assert sys.argv[1] == '$HOME; literal'; "
            f"os.write(1,b'{PREFIX} a BEGIN\\n'); "
            "os.write(2,b'ERROR:  P0001: '); os.write(2,b'DRAIN_NO_GO\\n'); "
            f"os.write(1,b'{PREFIX} a END P0001\\n{PREFIX} b BEGIN\\n1\\n{PREFIX} b END 00000\\n')"
        )
        proc = subprocess.run(ordered_command([sys.executable, "-c", child, "$HOME; literal"]),
                              capture_output=True, text=True, timeout=5, check=True)
        self.assertEqual(proc.stderr, "")
        source = iter(proc.stdout.splitlines())
        self.consume(source, "a", "P0001", "DRAIN_NO_GO")
        self.assertEqual(self.consume(source, "b"), ["1"])
        self.assertIsNone(next(source, None))


if __name__ == "__main__":
    unittest.main(verbosity=2)
