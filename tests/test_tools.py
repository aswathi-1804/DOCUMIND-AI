import unittest
from backend.tools.calculator import run_calculator


class TestCalculatorTool(unittest.TestCase):
    def test_valid_arithmetic(self):
        res = run_calculator("(91.8 - 71.2) / 71.2 * 100")
        self.assertAlmostEqual(res["result"], 28.9325842697, places=4)

    def test_functions_and_constants(self):
        res = run_calculator("sqrt(144) + 2^3")
        self.assertEqual(res["result"], 20)

    def test_rejects_code_injection(self):
        with self.assertRaises(Exception):
            run_calculator("__import__('os').system('ls')")

    def test_division_by_zero(self):
        with self.assertRaises(ZeroDivisionError):
            run_calculator("10 / 0")


if __name__ == "__main__":
    unittest.main()
