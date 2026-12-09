"""Exact offline queue successor preserving the legacy scheduler of the verified v0.31.17 runtime."""
from hashlib import sha256
from pathlib import Path

BASE = '68801cd691b9554e2af6ba454fc1b1272f267a6e'
OVERLAY = 'src/game/formal/replayQueueOverlay.ts'
AUTONOMY = 'src/game/formal/autonomy.ts'
REDUCER = 'src/game/formal/reducer.ts'
SHIPPING_SUCCESSOR = '8c986f9d5606221678367c2dd642540d0e8a32bbcf20553326b2cbdb36a33009'
WONDER_SHIPMENT_SUCCESSOR = 'bd60c6bfa6acfac8461e429f782216c90ddfce59d428bc78d51710068e7d8377'
PINS = {
    AUTONOMY: (
        'b7ef19bd5d1231f4e5f7454ce3daa5a2f696de9205b41de86b1ec09c8a9f2af9',
        'e0ff59096ee2212e8c58be3b7b8a13a4697224123903507c3c9f51ddaef04516',
    ),
    REDUCER: (
        '225ae285395fb541c3defc2d025aaaee0743323191ec365fc90a0239944c8ebb',
        '099995487630ad6d57d51f3d668d4a2d1eb0888106a5f88d5b825f0c93937939',
    ),
}


def continues_file(path, predecessor, root: Path):
    pair = PINS.get(path)
    if not pair or predecessor != pair[0]:
        return False
    target = root / path
    if not target.is_file():
        return False
    digest = sha256(target.read_bytes()).hexdigest()
    # Preserve the original accepted runtime and exact reviewed shipping successors.
    return digest == pair[1] or (
        path == REDUCER
        and digest in (SHIPPING_SUCCESSOR, WONDER_SHIPMENT_SUCCESSOR)
    )

OVERLAY_SHA = '3a44e802f1061098f621dacdf98d6574f667e9eb21ea1edf4d27f6d57848379f'


def matches_overlay(root: Path):
    target = root / OVERLAY
    return target.is_file() and sha256(target.read_bytes()).hexdigest() == OVERLAY_SHA
