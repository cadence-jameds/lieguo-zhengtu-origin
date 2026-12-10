import tempfile
import unittest
from pathlib import Path

import late_game_successor as gate


class LateGameSuccessorTests(unittest.TestCase):
    def setUp(self):
        td = tempfile.TemporaryDirectory(prefix='late-game-proof-')
        self.addCleanup(td.cleanup)
        self.root = Path(td.name)
        for path in {*gate.SOURCES, *gate.CHILD_SOURCES, *gate.RESEARCH_SOURCES, *gate.REPLAY_SOURCES, gate.BOUNDARY}:
            dest = self.root / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes((gate.ROOT / path).read_bytes())

    def test_exact_files_and_known_path_specific_predecessors(self):
        record = gate.validate(self.root)
        self.assertEqual(set(record['changes']), gate.SOURCES | gate.CHILD_SOURCES | gate.RESEARCH_SOURCES | gate.REPLAY_SOURCES)
        for path, entry in record['changes'].items():
            if entry['before'] and (path not in gate.REPLAY_SOURCES or path in gate.REPLAY_RUNTIME):
                self.assertTrue(gate.accepts(path, entry['before'], self.root))
            self.assertFalse(gate.accepts(path, '0' * 64, self.root))
        reducer = 'src/game/formal/reducer.ts'
        order = 'src/game/orderAdmission.ts'
        self.assertFalse(gate.accepts(order, record['changes'][reducer]['before'], self.root))
        self.assertFalse(gate.accepts('src/game/formal/schema.ts', record['changes'][reducer]['before'], self.root))

    def test_cooperation_child_accepts_only_exact_bytes_and_order_predecessors(self):
        order = 'src/game/orderAdmission.ts'
        previous = gate.previous(gate.CHILD_BASE, order)
        target = self.root / order
        self.assertTrue(gate.accepts(order, gate.sha(previous), self.root))
        self.assertFalse(gate.accepts(order, gate.sha(gate.previous(gate.CHILD_BASE, 'src/game/formal/reducer.ts')), self.root))
        target.write_bytes(previous)
        self.assertFalse(gate.accepts(order, gate.sha(previous), self.root))
        with self.assertRaisesRegex(AssertionError, order):
            gate.validate(self.root)

    def test_completed_research_requires_exact_reducer_and_path_specific_predecessor(self):
        path = gate.RESEARCH_REDUCER
        before = gate.previous(gate.RESEARCH_BASE, path)
        outgoing = gate.sha(before)
        self.assertTrue(gate.accepts(path, outgoing, self.root))
        self.assertFalse(gate.accepts(path, gate.sha(gate.previous(gate.RESEARCH_BASE, 'src/game/orderAdmission.ts')), self.root))
        for added in gate.RESEARCH_ADDITIONS:
            self.assertFalse(gate.accepts(added, outgoing, self.root))
        (self.root / path).write_bytes(before)
        self.assertFalse(gate.accepts(path, outgoing, self.root))
        with self.assertRaisesRegex(AssertionError, path):
            gate.validate(self.root)

    def test_replay_candidate_grants_exact_runtime_only_and_keeps_prior_scope(self):
        runtime_grants = gate.exact_scope()[1]
        for path in sorted(gate.REPLAY_SOURCES):
            target = self.root / path
            recorded = target.read_bytes()
            if path in gate.REPLAY_RUNTIME:
                preceding = gate.sha(gate.previous(gate.REPLAY_BASE, path))
                self.assertTrue(gate.accepts(path, preceding, self.root), path)
                wrong_path = next(p for p in gate.REPLAY_RUNTIME if p != path)
                self.assertFalse(gate.accepts(path, gate.sha(gate.previous(gate.REPLAY_BASE, wrong_path)), self.root))
                self.assertTrue(runtime_grants[path])
            else:
                self.assertFalse(runtime_grants[path], path)
            target.write_bytes(recorded + b'\n')
            with self.assertRaisesRegex(AssertionError, path):
                gate.validate(self.root)
            target.write_bytes(recorded)
        self.assertFalse(gate.accepts('src/game/formal/scheduler.ts', '0' * 64, self.root))
        self.assertTrue(gate.validate(self.root))

    def test_route_reuse_only_continues_the_exact_reviewed_routing_file(self):
        from exact_route_reuse_successor import ROUTING, PREDECESSOR, CANDIDATE, continues_file
        target = self.root / ROUTING
        pinned = target.read_bytes()
        historical = gate.exact_scope()[0][ROUTING]['before']
        self.assertEqual(gate.sha(pinned), CANDIDATE)
        self.assertTrue(continues_file(ROUTING, PREDECESSOR, self.root))
        self.assertFalse(continues_file(ROUTING, historical, self.root))
        self.assertFalse(continues_file('src/game/formal/economy.ts', PREDECESSOR, self.root))
        self.assertTrue(gate.accepts(ROUTING, historical, self.root))
        target.write_bytes(pinned + b'\n')
        self.assertFalse(gate.accepts(ROUTING, historical, self.root))
        with self.assertRaisesRegex(AssertionError, ROUTING):
            gate.validate(self.root)
        original = gate.previous('bf4b520308dc06ef8934636398b9d7c83612e792', ROUTING)
        self.assertEqual(gate.sha(original), PREDECESSOR)
        target.write_bytes(original)
        self.assertFalse(continues_file(ROUTING, PREDECESSOR, self.root))
        self.assertTrue(gate.accepts(ROUTING, historical, self.root))
        self.assertTrue(gate.validate(self.root))

    def test_offline_city_draft_requires_exact_bytes_and_path_specific_predecessor(self):
        from offline_city_draft_successor import CITY_DISPATCH_CANDIDATE, REDUCER, PREDECESSOR, WILD_RAID_CANDIDATE, continues_file
        target = self.root / REDUCER
        candidate = gate.previous('68801cd691b9554e2af6ba454fc1b1272f267a6e', REDUCER)
        historical = gate.exact_scope()[0][REDUCER]['before']
        self.assertEqual(gate.sha(candidate), CITY_DISPATCH_CANDIDATE)
        prior = gate.previous('f49a8d59931648f821112afb7b34f0528da557fe', REDUCER)
        self.assertEqual(gate.sha(prior), WILD_RAID_CANDIDATE)
        target.write_bytes(prior)
        self.assertTrue(continues_file(REDUCER, PREDECESSOR, self.root))
        self.assertTrue(gate.accepts(REDUCER, historical, self.root))
        target.write_bytes(candidate)
        self.assertTrue(continues_file(REDUCER, PREDECESSOR, self.root))
        self.assertFalse(continues_file(REDUCER, historical, self.root))
        self.assertFalse(continues_file('src/game/formal/routing.ts', PREDECESSOR, self.root))
        self.assertTrue(gate.accepts(REDUCER, historical, self.root))
        target.write_bytes(candidate + b'\n')
        self.assertFalse(gate.accepts(REDUCER, historical, self.root))
        with self.assertRaisesRegex(AssertionError, REDUCER):
            gate.validate(self.root)
        original = gate.previous('bf4b520308dc06ef8934636398b9d7c83612e792', REDUCER)
        self.assertEqual(gate.sha(original), PREDECESSOR)
        target.write_bytes(original)
        self.assertFalse(continues_file(REDUCER, PREDECESSOR, self.root))
        self.assertTrue(gate.accepts(REDUCER, historical, self.root))
        self.assertTrue(gate.validate(self.root))

    def test_offline_queue_journal_requires_exact_path_and_prior_bytes(self):
        from offline_city_queue_journal_successor import BASE, OVERLAY, PINS, REDUCER, SHIPPING_SUCCESSOR, WONDER_SHIPMENT_SUCCESSOR, continues_file, matches_overlay
        historical = gate.exact_scope()[0]
        for path, (before, after) in PINS.items():
            target = self.root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            exact = (gate.ROOT / path).read_bytes()
            target.write_bytes(exact)
            upstream = historical[path]['before'] if path in historical else before
            self.assertEqual(gate.sha(gate.previous(BASE, path)), before)
            if path == REDUCER:
                published = gate.previous('bcb551f87763db67d76fc9e27db2a498c706b2d0', path)
                self.assertEqual(gate.sha(published), after)
                target.write_bytes(published)
                self.assertTrue(continues_file(path, before, self.root))
                self.assertTrue(gate.accepts(path, upstream, self.root))
                shipping = gate.previous('e03b9b28a6cbcf29f284e1186da587cab56f0c4b', path)
                self.assertEqual(gate.sha(shipping), SHIPPING_SUCCESSOR)
                target.write_bytes(shipping)
                self.assertTrue(continues_file(path, before, self.root))
                self.assertTrue(gate.accepts(path, upstream, self.root))
                target.write_bytes(exact)
                self.assertEqual(gate.sha(exact), WONDER_SHIPMENT_SUCCESSOR)
            else:
                self.assertEqual(gate.sha(exact), after)
            self.assertTrue(continues_file(path, before, self.root))
            self.assertTrue(gate.accepts(path, upstream, self.root))
            self.assertFalse(continues_file(path, after, self.root))
            self.assertFalse(gate.accepts(path, '0' * 64, self.root))
            wrong = next(p for p in PINS if p != path)
            self.assertFalse(continues_file(path, PINS[wrong][0], self.root))
            self.assertFalse(continues_file('src/game/formal/model.ts', before, self.root))
            target.write_bytes(exact + b'\n')
            self.assertFalse(continues_file(path, before, self.root))
            self.assertFalse(gate.accepts(path, upstream, self.root))
            with self.assertRaisesRegex(AssertionError, path):
                gate.validate(self.root)
            target.write_bytes(exact)
        published = (gate.ROOT / OVERLAY).read_bytes()
        target = self.root / OVERLAY
        self.assertFalse(matches_overlay(self.root))
        target.write_bytes(published)
        self.assertTrue(matches_overlay(self.root))
        target.write_bytes(published+b'\n')
        self.assertFalse(matches_overlay(self.root))

    def test_offline_outcome_sharing_needs_exact_predecessor_path_and_bytes(self):
        from offline_ledger_outcome_successor import LEDGER, PREDECESSOR, CANDIDATE, continues_file
        target = self.root / LEDGER
        current = target.read_bytes()
        changes, grants = gate.exact_scope()
        historical = changes[LEDGER]['before']
        self.assertEqual(changes[LEDGER]['after'], PREDECESSOR)
        self.assertIn(historical, grants[LEDGER])
        self.assertEqual(gate.sha(current), CANDIDATE)
        self.assertTrue(continues_file(LEDGER, PREDECESSOR, self.root))
        self.assertFalse(continues_file(LEDGER, historical, self.root))
        self.assertFalse(continues_file('src/game/formal/reducer.ts', PREDECESSOR, self.root))
        self.assertTrue(gate.accepts(LEDGER, historical, self.root))
        target.write_bytes(current + b'\n')
        self.assertFalse(gate.accepts(LEDGER, historical, self.root))
        with self.assertRaisesRegex(AssertionError, LEDGER):
            gate.validate(self.root)
        target.write_bytes(gate.previous(gate.REPLAY_IMPLEMENTATION, LEDGER))
        self.assertEqual(gate.sha(target.read_bytes()), PREDECESSOR)
        self.assertFalse(continues_file(LEDGER, PREDECESSOR, self.root))
        self.assertTrue(gate.accepts(LEDGER, historical, self.root))
        self.assertTrue(gate.validate(self.root))

    def test_tampering_fails_even_when_new_source_has_no_predecessor(self):
        for path in sorted({'src/game/formal/economy.ts', 'src/game/formal/logisticsRoute.ts'} | gate.CHILD_SOURCES | gate.RESEARCH_SOURCES):
            target = self.root / path
            original = target.read_bytes()
            target.write_bytes(original + b'\n')
            with self.subTest(path=path), self.assertRaises(AssertionError):
                gate.validate(self.root)
            target.write_bytes(original)

    def test_projection_adapter_only_accepts_the_exact_historical_predecessor_and_edit(self):
        path = gate.BOUNDARY
        before = gate.previous(gate.BASE, path)
        target = self.root / path
        self.assertTrue(gate.accepts_adapter(path, before, self.root))
        self.assertFalse(gate.accepts_adapter(path, before + b'\n', self.root))
        self.assertFalse(gate.accepts_adapter('.github/workflows/ci.yml', before, self.root))
        target.write_bytes(target.read_bytes() + b'\n')
        self.assertFalse(gate.accepts_adapter(path, before, self.root))
        with self.assertRaises(AssertionError):
            gate.validate(self.root)


if __name__ == '__main__':
    unittest.main()
