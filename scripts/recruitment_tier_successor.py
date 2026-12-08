"""Exact continuation for recruitment presentation on the deployed v0.31.10 tree."""
import hashlib
import json
import subprocess
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = 'a9d5517fdd33e97d55a0dfd1e6b9ae1babc7ad78'
RESULTS = {'scripts/b10_r3_05_successor.py': 'c3c3eb052d82aeddd5c75a0dc2df0e63a81bea224e4452a8ed9ac99e404b9734',
 'scripts/recruit_input_successor.py': '7bbdff7299e48bd673338e90ad47e96f10fded566f9f361dbe8bfb5e9e6ad9e8',
 'src/game/presentation/DevelopmentViews.tsx': '935664c8aa5061ec653c79c2f7edc753aaa430378629a43437ae90081a5b74c8',
 'src/game/presentation/RecruitmentForm.tsx': '07e04db2083a7feb4e1f5482f9a160278b290dcffe1cb5cd70950205b468954e',
 'src/game/presentation/cityActions.ts': 'fe5a0a6f67e0223e0bfbb4b8a837dbb7531027823a3e7106d562c7c9e8d4660e',
 'src/game/presentation/recruitmentInput.test.tsx': '4ba65592a16dfd009595173078026b6ed3f1ec2530794fbf43cb2c97e9daa779'}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def original(path):
    return subprocess.check_output(['git', '-C', str(ROOT), 'show', BASE + ':' + path])


@lru_cache(maxsize=1)
def predecessors():
    values = {path: {sha(original(path))} for path in RESULTS}
    paths = subprocess.check_output(
        ['git', '-C', str(ROOT), 'ls-tree', '-rz', '--name-only', BASE, '--', 'docs/validation', 'docs/art-unification']
    ).decode().split('\0')
    for path in paths:
        if not path.endswith('.json'):
            continue
        data = json.loads(original(path))
        if not isinstance(data, dict):
            continue
        for key in ('sourceFiles', 'sources', 'files', 'invariants', 'changes', 'grants', 'updates', 'evidence', 'adapters', 'adapterGrants'):
            entries = data.get(key)
            if not isinstance(entries, dict):
                continue
            for source, permitted in values.items():
                item = entries.get(source)
                if isinstance(item, str):
                    permitted.add(item)
                elif isinstance(item, list):
                    permitted.update(value for value in item if isinstance(value, str))
                elif isinstance(item, dict):
                    for field in ('before', 'after', 'baseSha256', 'uiSha256', 'currentSha256'):
                        if isinstance(item.get(field), str):
                            permitted.add(item[field])
    # This exact historical adapter is reconstructed by R3-02, not stored in the manifests.
    values['scripts/recruit_input_successor.py'].add('218c4c4d1767552bbacc7e87a523a64503febba6e2952670d80a34312ba0bffc')
    return {source: frozenset(permitted) for source, permitted in values.items()}


def accepts(path, predecessor, root=ROOT):
    if path not in RESULTS or predecessor not in predecessors()[path]:
        return False
    source = root / path
    if not source.is_file():
        return False
    data = source.read_bytes()
    from first_city_ux_successor import exact_predecessor
    data = exact_predecessor(path, data) or data
    if sha(data) == RESULTS[path]:
        return True
    # The only additional allowed successor edit is integer display in the
    # three recruitment attack labels. The prior witness remains exact.
    rounded = {
        'src/game/presentation/RecruitmentForm.tsx': (b'd.attack', 2),
        'src/game/presentation/DevelopmentViews.tsx': (b'a.d.attack', 1),
    }.get(path)
    if rounded is None:
        return False
    attack, count = rounded
    label = '攻 '.encode('utf-8')
    after = label + b'{fmt(Math.round(' + attack + b'))}'
    before = label + b'{' + attack + b'}'
    return data.count(after) == count and sha(data.replace(after, before)) == RESULTS[path]
