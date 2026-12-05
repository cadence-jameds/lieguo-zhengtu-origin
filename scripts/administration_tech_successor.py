"""Exact continuation for the four audited administrative UI source changes."""
from pathlib import Path
from hashlib import sha256

ROOT = Path(__file__).resolve().parents[1]
PINS = {
    'src/game/GameApp.tsx': ('8dd59bff17f326711d3bbf20e09f0fc54c343237b7b9f5085e88d80513b9bccd', 'fdebd8dedcda53a9fb1b2b7948e7728aee546c983cbd3fed01aab4e19771d2bf'),
    'src/game/useGame.ts': ('6e77c4f7fdc2b087c8b88e0e976fecf9de92248bde0b0faaf8c08b9084de85bc', 'd02142371891a371c6bcaec1a5667d4de956b2d6526aa9a34463e3f78b8c87c4'),
    'src/game/useGameInteraction.test.tsx': ('3854fff76e427289934bd9f25898a9fde2f5ee2c23dde5cd033ea11f7989d7bc', '55305aa9d8da4fbc684e598b1f09db285acc8cf24ba6c32da50803887f4c2920'),
    'src/game/presentation/GovernanceView.tsx': ('ae77c949d1678e370f79795c0b48f346c7a17c31e9169373de757ee118fa5dc4', '4db434a6c7c9d2078a22b56ab1314f09f8f7eb1c197e3913f0329d84491cd372'),
}

def accepts(path, predecessor, root=ROOT):
    if path not in PINS or predecessor != PINS[path][0]:
        return False
    p = root/path
    from first_city_ux_successor import continues as first_city
    return p.is_file() and (sha256(p.read_bytes()).hexdigest() == PINS[path][1] or first_city(path,PINS[path][1],root))

def validate(root=ROOT):
    for p, (before, _) in PINS.items():
        assert accepts(p, before, root), ('Unpinned administrative UI successor', p)
