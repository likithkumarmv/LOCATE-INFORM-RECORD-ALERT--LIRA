import os
import unittest
from unittest.mock import patch
from itertools import product

from lab import REFERENCE, evaluate_samples, exact, fixtures, formulation, ising, score
from providers import credential, free_rate, ibm_run, qpiai_run


class LabTest(unittest.TestCase):
    def test_reference(self):
        best = exact(REFERENCE)
        self.assertEqual((best["value"], best["penalty"], best["optima"], best["selected"]), (13, 27, 2, ("A0", "B1")))

    def test_ising_matches_qubo_for_all_fixtures(self):
        for sample in fixtures():
            matrix = ising(sample)
            order, edges, penalty = formulation(sample)
            for bits in product((0, 1), repeat=len(order)):
                z = [1 - 2 * bit for bit in bits]
                expected = matrix["offset"] + sum(value * z[i] for i, value in enumerate(matrix["linear"]))
                expected += sum(value * z[i] * z[j] for i, j, value in matrix["coupling"])
                self.assertEqual(score(order, edges, penalty, bits)[-1], expected)
            self.assertLessEqual(exact(sample)["assignments"], 4096)

    def test_provider_samples(self):
        results = evaluate_samples(REFERENCE, {"1001": 4, "1111": 3, "8": 1}, 13)
        self.assertEqual((results["objectiveGap"], results["feasibleFraction"], results["invalidSamples"]), (0, 0.5, 1))
        with self.assertRaises(ValueError):
            evaluate_samples(REFERENCE, {"0101": 1}, 13, ordering="UNKNOWN")

    def test_cloud_gates(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(qpiai_run({}, 16)["status"], "NOT_CONFIGURED")
            self.assertEqual(ibm_run({}, 16, 0)["status"], "NOT_CONFIGURED")
        with patch.dict(os.environ, {"QPIAI_API_KEY": "fictional-a", "QPI_API_KEY": "fictional-b"}, clear=True):
            with self.assertRaises(ValueError):
                credential("QPIAI_API_KEY", "QPI_API_KEY")
        self.assertTrue(free_rate("0.00"))
        self.assertFalse(free_rate("unknown"))
        self.assertFalse(free_rate("1.25"))


if __name__ == "__main__":
    unittest.main()

