import tempfile
import unittest
from pathlib import Path
import recruitment_tier_successor as gate


class ExactRecruitmentTier(unittest.TestCase):
    def test_rejects_unrecognized_revisions_and_modified_source(self):
        for path in gate.RESULTS:
            with self.subTest(path=path), tempfile.TemporaryDirectory() as temp:
                baseline = gate.sha(gate.original(path))
                self.assertTrue(gate.accepts(path, baseline))
                self.assertFalse(gate.accepts(path, '0' * 64))
                root = Path(temp)
                candidate = root / path
                candidate.parent.mkdir(parents=True)
                candidate.write_bytes((gate.ROOT / path).read_bytes() + b'\n')
                self.assertFalse(gate.accepts(path, baseline, root))
        self.assertFalse(gate.accepts('src/game/formal/military.ts', '0' * 64))

    def test_preserves_r302_witness_and_rejects_forged_adapter(self):
        import b10_r3_02_successor as original
        import b10_r3_05_successor as persistence
        path = 'scripts/recruit_input_successor.py'
        adapter = original.adapters()[path]
        self.assertEqual(gate.sha(adapter), '218c4c4d1767552bbacc7e87a523a64503febba6e2952670d80a34312ba0bffc')
        self.assertTrue(persistence.accepts_adapter(path, adapter))
        self.assertFalse(persistence.accepts_adapter(path, adapter + b' '))


if __name__ == '__main__':
    unittest.main()
