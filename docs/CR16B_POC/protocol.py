"""Ordered, fail-closed psql command framing for the disposable CR16B harness."""
import re
import uuid

PREFIX = "__CR16B_FRAME__"
PRIMARY = re.compile(r"^ERROR:\s+([0-9A-Z]{5}):\s+(.*)$")
DIAGNOSTIC = re.compile(r"^(?:ERROR|FATAL|PANIC):")


def ordered_command(argv):
    # Merge BEFORE Docker multiplexing. Caller supplies stdbuf for real psql.
    # SQL goes through stdin, never into this constant shell script or argv.
    return ["sh", "-c", 'exec "$@" 2>&1', "cr16b-psql", *argv]


def command_frame(sql):
    nonce = uuid.uuid4().hex
    return nonce, (f"\\echo {PREFIX} {nonce} BEGIN\n"
                   f"{sql.rstrip()}\n"
                   f"\\echo {PREFIX} {nonce} END :SQLSTATE\n")


def read_frame(read_line, nonce, lines):
    """Read one ordered frame; caller supplies a bounded line reader and log buffer."""
    begin = f"{PREFIX} {nonce} BEGIN"
    end = f"{PREFIX} {nonce} END "
    line = read_line()
    if line != begin:
        raise AssertionError(f"expected {begin!r}, got {line!r}; stale/unframed output")
    while True:
        line = read_line()
        if line.startswith(PREFIX):
            if line.startswith(end) and re.fullmatch(r"[0-9A-Z]{5}", line[len(end):]):
                return line[len(end):]
            raise AssertionError(f"unexpected/malformed frame marker: {line!r}; output={lines!r}")
        lines.append(line)


def primary_errors(lines):
    return [m.group(2) for line in lines if (m := PRIMARY.fullmatch(line))]


def validate_result(name, actual, lines, code, token=None):
    errors = [m for line in lines if (m := PRIMARY.fullmatch(line))]
    diagnostics = [line for line in lines if DIAGNOSTIC.match(line)]
    if actual != code:
        raise AssertionError(f"{name}: expected SQLSTATE {code}, got {actual}: {lines}")
    if code == "00000":
        if any(re.search(r"\b(?:ERROR|FATAL|PANIC):", row) for row in lines):
            raise AssertionError(f"{name}: intermediate SQL failure: {lines}")
    else:
        if len(errors) != 1 or len(diagnostics) != 1:
            raise AssertionError(f"{name}: expected exactly one primary ERROR: {lines}")
        if errors[0].group(1) != code:
            raise AssertionError(f"{name}: primary ERROR SQLSTATE differs from marker: {lines}")
    if token is not None and primary_errors(lines) != [token]:
        raise AssertionError(f"{name}: expected primary ERROR {token}, got {primary_errors(lines)}: {lines}")
