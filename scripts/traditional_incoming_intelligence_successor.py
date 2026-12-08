"""Pin one finite authority-derived incoming intelligence display successor."""
from functools import lru_cache
import subprocess
import json
import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = 'c3ee4050987f479a297471c6c29293905c5f883a'
RESULTS = {
    'docs/maintenance/TRADITIONAL_INCOMING_INTELLIGENCE.md': '27a0d780c8a4e8395e813a391d22e2485a0c11d7b99f20ecdea97328df57f402',
    'releases/notes/traditional-incoming-intelligence.json': 'e386f13f13f073622e2619d0c5ea54edb4215960a19edf77646ff0f529e81fb4',
    'src/game/formal/incomingIntelligence.test.ts': 'd73f09b90f3db9f4f007aaca5cdd43108394ea6e1b24dd59a64fa40aaba83759',
    'src/game/incomingIntelligence.ts': 'e393df70af342eabd09137cb09934825a2b3e8e170c43fd469ce85657c05b54e',
    'src/game/presentation/CombatPanel.tsx': 'e38ce9ac797d4831356e0425d32627a9680038c4832e6a314ced177f3afffb18',
    'src/game/presentation/IncomingArmyAlert.tsx': '0869299df6d5354bb6eb01a65800469d9f2da2e2b33107941afdc9631f235f81',
    'src/game/presentation/LegionView.tsx': '381723b309204cd04e28151c493f1103d7bf35ed5133e1a68dc9df32e5d21b9e',
    'src/game/presentationModel.ts': 'f119fdc444454eb83917bfa20af5bc7186bd94007f51b943b19b83ed4fc24fb8',
    'src/game/presentationStore.ts': '612043e93740c2dc2c0a606b8cd00f65ae642514e00f3f930a60540b4e57f0de',
    'src/game/worldProjection.ts': 'f31bbce8bba200f271ffaa47a32be8a84a749f04d3137318206bf3d49a362663',
}
SOURCES = frozenset(RESULTS)
ADDITIONS = frozenset({
    'docs/maintenance/TRADITIONAL_INCOMING_INTELLIGENCE.md',
    'releases/notes/traditional-incoming-intelligence.json',
    'src/game/formal/incomingIntelligence.test.ts',
    'src/game/incomingIntelligence.ts',
})


def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT), *args], stderr=subprocess.DEVNULL)


def previous(ref, path):
    return git('show', f'{ref}:{path}')


def sha(data):
    return hashlib.sha256(data).hexdigest()


@lru_cache(maxsize=1)
def record():
    changes = RESULTS
    grants = {path: {sha(previous(BASE, path))} for path in sorted(SOURCES - ADDITIONS)}
    for path in sorted(ADDITIONS):
        assert not git('ls-tree', '-r', '--name-only', BASE, '--', path), ('Expected new intelligence path', path)
    for file in git('ls-tree', '-r', '--name-only', BASE, 'docs/validation').decode().splitlines():
        if not file.endswith('/compatibility.json'):
            continue
        proof = json.loads(previous(BASE, file))
        for path, digests in grants.items():
            item = proof.get('changes', {}).get(path, {})
            for value in [proof.get('invariants', {}).get(path), item.get('before'), item.get('after'), *proof.get('grants', {}).get(path, [])]:
                if isinstance(value, str) and len(value) == 64:
                    digests.add(value)
    # LegionView's last accepted change was political community nesting. Carry
    # only that file's known hashes, and assert the new baseline is its exact output.
    from political_community_successor import RESULTS as political_results, predecessors as political_predecessors
    legion = 'src/game/presentation/LegionView.tsx'
    assert sha(previous(BASE, legion)) == political_results[legion]
    grants[legion].update(political_predecessors()[legion])
    return changes, {path: frozenset(values) for path, values in grants.items()}


def accepts(path, predecessor, root=ROOT):
    if path not in SOURCES - ADDITIONS:
        return False
    changes, grants = record()
    target = root / path
    return predecessor in grants[path] and target.is_file() and sha(target.read_bytes()) == changes[path]


def validate(root=ROOT):
    changes, _ = record()
    for path, digest in changes.items():
        target = root / path
        assert target.is_file() and sha(target.read_bytes()) == digest, ('Unpinned incoming intelligence display', path)
