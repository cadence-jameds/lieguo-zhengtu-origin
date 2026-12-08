"""Admit only the tested single-pass wild-coordinate selection, from its exact ancestor."""
from hashlib import sha256
from pathlib import Path

WILD_LIFECYCLE = 'src/game/formal/wildLifecycle.ts'
PREDECESSOR = '28d1f60a218edfd14d00236d3e2687e6e531e5acde1845f272d02787117bc36b'
CANDIDATE = 'aa12a0e82d2e860b59f57b435d91aa3ddae7b432dc3c2b92ec319bf0a6bccc8b'


def accepts(path: str, predecessor: str, root: Path) -> bool:
    if path != WILD_LIFECYCLE or predecessor != PREDECESSOR:
        return False
    target = root / WILD_LIFECYCLE
    return target.is_file() and sha256(target.read_bytes()).hexdigest() == CANDIDATE
