"""Exact three-file offline queue successor of the verified v0.31.17 runtime."""
from hashlib import sha256
from pathlib import Path

BASE = '68801cd691b9554e2af6ba454fc1b1272f267a6e'
SCHEDULER = 'src/game/formal/scheduler.ts'
AUTONOMY = 'src/game/formal/autonomy.ts'
REDUCER = 'src/game/formal/reducer.ts'
SCHEDULER_BEFORE = 'ea176cd36d492049d1bde7475cfa0880394aa3826cec2e0fe97597c078282d59'
PINS = {
    SCHEDULER: (
        SCHEDULER_BEFORE,
        '42d35349f1032991947f1cb0f7c95498578a152203ce637953fded576c09d9df',
    ),
    AUTONOMY: (
        'b7ef19bd5d1231f4e5f7454ce3daa5a2f696de9205b41de86b1ec09c8a9f2af9',
        'e0ff59096ee2212e8c58be3b7b8a13a4697224123903507c3c9f51ddaef04516',
    ),
    REDUCER: (
        '225ae285395fb541c3defc2d025aaaee0743323191ec365fc90a0239944c8ebb',
        '27ea1d4f960afa6bbaa8800f25ab48f1ace5f325a5232668cfa1a5e5abca7087',
    ),
}


def continues_file(path, predecessor, root: Path):
    pair = PINS.get(path)
    if not pair or predecessor != pair[0]:
        return False
    target = root / path
    return target.is_file() and sha256(target.read_bytes()).hexdigest() == pair[1]
