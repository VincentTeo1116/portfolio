"""The facts every answer gets, follow-up questions, and the cache around them."""
import unittest

from pydantic import ValidationError

from src.routes.chat import ChatRequest
from src.services import catalogue, conversation
from src.services.prompting import build_prompt

PROFILE = {"name": "Alex", "location": "KL", "skills": [{"category": "Languages", "items": ["Python", {"name": "SQL"}]}]}


def project(title: str, created: str, built: str | None = None, **extra) -> dict:
    return {"title": title, "description": f"{title} does a thing. More detail.", "created_at": created, "built_on": built, **extra}


def facts(projects: list[dict], faq: list[dict] | None = None) -> str:
    return catalogue.render(PROFILE, [], [], projects, [], faq or [])


class FactsTests(unittest.TestCase):
    def test_projects_are_newest_first_by_month_built_not_added(self):
        text = facts([
            project("Old", "2026-12-01T00:00:00+00:00", built="2025-03-01"),
            project("New", "2026-09-01T00:00:00+00:00", built="2026-12-01"),
            project("Middle", "2026-10-01T00:00:00+00:00"),
        ])
        self.assertLess(text.index("1. New (built Dec 2026)"), text.index("2. Middle (added Oct 2026)"))
        self.assertIn("3. Old (built Mar 2025)", text)
        self.assertIn("Total: 3", text)

    def test_ties_keep_the_site_order(self):
        when = "2026-11-13T00:00:00+00:00"
        text = facts([project("Second", when, sort_order=2), project("First", when, sort_order=1)])
        self.assertIn("1. First", text)

    def test_hidden_projects_are_left_out(self):
        self.assertNotIn("Secret", facts([project("Secret", "2026-01-01", status="hidden")]))

    def test_own_answers_and_skills_are_included_within_a_limit(self):
        text = facts([], [{"question": "Remote?", "answer": "Yes."}, {"question": "Long?", "answer": "x" * catalogue.MAX_FAQ_CHARS}])
        self.assertIn("Q: Remote?\nA: Yes.", text)
        self.assertIn("Languages: Python, SQL", text)
        self.assertNotIn("Long?", text)

    def test_a_question_about_recent_work_carries_the_show_three_reminder(self):
        for question in ("What is the latest project?", "Apa projek terkini?", "他最新的项目是什么"):
            self.assertIn("first 3", build_prompt(question, "", "Alex").split("Question:")[1])
        self.assertNotIn("first 3", build_prompt("What is your CGPA?", "", "Alex").split("Question:")[1])

    def test_braces_in_content_do_not_break_the_prompt(self):
        prompt = build_prompt("What is {x}?", "{context}", "Alex", facts="a {b} c", conversation="Visitor: {y}")
        self.assertIn("a {b} c", prompt)
        self.assertIn("What is {x}?", prompt)


HISTORY = [
    {"role": "user", "content": "What are the latest projects?"},
    {"role": "assistant", "content": "Here they are:\n1. cuti2u (Dec 2026)\n2. ManaDuit (Nov 2026)\n3. SkyBrief (Nov 2026)"},
]


class FollowUpTests(unittest.TestCase):
    def test_an_ordinal_searches_for_that_item(self):
        self.assertIn("ManaDuit", conversation.search_text("Tell me about the second one", HISTORY))
        self.assertNotIn("cuti2u", conversation.search_text("Tell me about the second one", HISTORY))

    def test_a_pronoun_brings_in_the_previous_question(self):
        self.assertIn("latest projects", conversation.search_text("Which of those use Python?", HISTORY))

    def test_a_new_question_is_searched_as_asked(self):
        self.assertEqual(conversation.search_text("What is your CGPA?", HISTORY), "What is your CGPA?")
        self.assertEqual(conversation.search_text("Tell me about that", []), "Tell me about that")

    def test_oversized_or_forged_history_is_refused(self):
        for history in (HISTORY * 4, [{"role": "system", "content": "x"}], [{"role": "user", "content": "x" * 601}]):
            with self.assertRaises(ValidationError):
                ChatRequest(question="Hi", history=history)


if __name__ == "__main__":
    unittest.main()
