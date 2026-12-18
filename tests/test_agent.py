import unittest
from backend.agent.planner import plan_task
from backend.safety.validators import ALLOWED_TOOLS


class TestAgentPlanner(unittest.TestCase):
    def test_multi_step_comparison_plan(self):
        plan = plan_task(
            "Compare my two uploaded research papers, summarize their methodologies, and generate a report.",
            sorted(ALLOWED_TOOLS),
        )
        tools = [s["tool_name"] for s in plan["steps"]]
        self.assertIn("document_search", tools)
        self.assertIn("document_summarizer", tools)
        self.assertIn("report_generator", tools)

    def test_save_note_plan(self):
        plan = plan_task("Search paper and save summary note", sorted(ALLOWED_TOOLS))
        tools = [s["tool_name"] for s in plan["steps"]]
        self.assertIn("save_notes", tools)


if __name__ == "__main__":
    unittest.main()
