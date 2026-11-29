"""Reject any substitute for the narrowly reviewed signoff files."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main

from administration_tech_successor import PINS, ROOT, accepts, validate

class AdministrationSuccessor(TestCase):
    def test_candidate_and_unrelated_path(self):
        validate()
        self.assertFalse(accepts('src/game/runtime.worker.ts', '0'*64))
        self.assertFalse(accepts('src/game/persistence.ts', '0'*64))

    def test_missing_wrong_predecessor_and_tamper(self):
        with TemporaryDirectory() as d:
            root = Path(d)
            for name, (before, after) in PINS.items():
                with self.subTest(name=name):
                    target = root/name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    self.assertFalse(accepts(name, before, root))
                    original = (ROOT/name).read_bytes()
                    target.write_bytes(original)
                    self.assertTrue(accepts(name, before, root))
                    self.assertFalse(accepts(name, after, root))
                    self.assertFalse(accepts(name, '0'*64, root))
                    target.write_bytes(original+b'\n// unexpected change')
                    self.assertFalse(accepts(name, before, root))

if __name__ == '__main__':
    main()
