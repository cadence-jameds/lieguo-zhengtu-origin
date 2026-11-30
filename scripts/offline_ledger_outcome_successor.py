"""Recognize the exact replay-only command outcome copy successor."""
from hashlib import sha256
from pathlib import Path

LEDGER = 'src/game/formal/commandLedger.ts'
PREDECESSOR = '9a2f22ed4b24cd0f0662a6b4dfd48740a2e81d49a817001573bd5d3f9fccd08a'
CANDIDATE = '7f5f06bb8df525c2f7a49d13851cd05b7f5f2953b797cf9cef3500fae4c057fb'


def continues_file(path, predecessor, root: Path):
    if path != LEDGER or predecessor != PREDECESSOR:
        return False
    target = root / LEDGER
    return target.is_file() and sha256(target.read_bytes()).hexdigest() == CANDIDATE
