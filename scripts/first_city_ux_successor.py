"""Exact first-city UI continuation; no legacy witness or source pin is replaced."""
import hashlib
import subprocess
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = "eb26a9089df7472a299bf67861f72b66f46579a7"
FEATURE = "8b418da11d028324e0ca629145fee1ad66d74a67"
FEATURE_BASE = "84a33157844ac790a5a991b1cc0445fd7c753614"
EXACT = ('src/game/FormalCityPanel.tsx', 'src/game/GameApp.tsx', 'src/game/presentation/BuildingDetail.tsx', 'src/game/presentation/CityScenes.tsx', 'src/game/presentation/QuickSettings.tsx', 'src/game/presentation/integrationV94.css', 'src/game/presentation/quickSettings.test.tsx')
RECRUIT = {
    "src/game/presentation/DevelopmentViews.tsx": (b"a.d.attack", 1),
    "src/game/presentation/RecruitmentForm.tsx": (b"d.attack", 2),
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


@lru_cache(maxsize=None)
def witness(commit, path):
    return subprocess.check_output(['git', '-C', str(ROOT), 'show', f'{commit}:{path}'])


@lru_cache(maxsize=None)
def pair(path):
    baseline = witness(BASE, path)
    old_feature = witness(FEATURE_BASE, path)
    new = witness(FEATURE, path)
    if path in EXACT:
        assert baseline == old_feature and new != baseline, ('Unexpected first-city predecessor', path)
    else:
        attack, count = RECRUIT[path]
        before = '攻 '.encode() + b'{' + attack + b'}'
        after = '攻 '.encode() + b'{fmt(Math.round(' + attack + b'))}'
        assert old_feature.count(before) == new.count(before) == count, ('Ambiguous attack labels', path)
        assert baseline == old_feature.replace(before, after), ('Other recruitment changes are not permitted', path)
        new = new.replace(before, after)
    return baseline, new


def exact_predecessor(path, data):
    if path not in EXACT and path not in RECRUIT:
        return None
    old, new = pair(path)
    return old if data == new else None


def continues(path, predecessor, root=ROOT):
    if path not in EXACT and path not in RECRUIT:
        return False
    f = root/path
    if not f.is_file():
        return False
    old = exact_predecessor(path, f.read_bytes())
    return old is not None and predecessor == sha(old)
