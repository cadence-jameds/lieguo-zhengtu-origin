"""The successor accepts only the exact reviewed UI and never arbitrary changes."""
import tempfile
import unittest
from pathlib import Path

import first_city_ux_successor as gate


class ExactFirstCityUX(unittest.TestCase):
    def test_exact_source_and_predecessor_only(self):
        for name in (*gate.EXACT, *gate.RECRUIT):
            with self.subTest(path=name), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                p = root/name
                p.parent.mkdir(parents=True)
                old, new = gate.pair(name)
                self.assertEqual((gate.ROOT/name).read_bytes(), new)
                p.write_bytes(new)
                self.assertTrue(gate.continues(name, gate.sha(old), root))
                self.assertFalse(gate.continues(name, '0'*64, root))
                p.write_bytes(new + b'\n')
                self.assertFalse(gate.continues(name, gate.sha(old), root))
                self.assertFalse(gate.continues('src/game/runtime.worker.ts', gate.sha(old), root))

    def test_recruitment_keeps_the_three_integer_labels(self):
        for name, (attack, copies) in gate.RECRUIT.items():
            old, new = gate.pair(name)
            label = '攻 '.encode() + b'{fmt(Math.round(' + attack + b'))}'
            self.assertEqual(new.count(label), copies)
            self.assertEqual(old.count(label), copies)


if __name__ == '__main__':
    unittest.main()
