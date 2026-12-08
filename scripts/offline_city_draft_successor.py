"""Accept only the exact offline V95 city lookup and its reviewed dispatch successors."""
from hashlib import sha256
from pathlib import Path

REDUCER = 'src/game/formal/reducer.ts'
PREDECESSOR = '2e48f23cd47251c0af9ab649bad939952202a13f809e9a0fc3dfc0fbbdd50419'
CANDIDATE = 'aadb6679f7228deaf4fab3413d16dabd437fcf0a996d3e0ce6f736dfbe947175'
WILD_RAID_CANDIDATE = '0c3851f806b5200d34540c2dab8fab4e9ebecdb24b96127902b5ba1a8e738843'
CITY_DISPATCH_CANDIDATE = '225ae285395fb541c3defc2d025aaaee0743323191ec365fc90a0239944c8ebb'


def continues_file(path, predecessor, root: Path):
    if path != REDUCER or predecessor != PREDECESSOR:
        return False
    target = root / REDUCER
    return target.is_file() and sha256(target.read_bytes()).hexdigest() in (CANDIDATE, WILD_RAID_CANDIDATE, CITY_DISPATCH_CANDIDATE)
