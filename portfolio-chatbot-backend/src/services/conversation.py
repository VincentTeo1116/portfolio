"""Follow-up questions: "tell me more about the second one" means nothing to a search without the turn before it."""
import re

MAX_TURNS = 6  # messages kept: three questions and their answers
MAX_TURN_CHARS = 600

_FOLLOW_UP = re.compile(
    r"\b(it|its|that|this|those|these|them|they|one|ones|first|second|third|fourth|fifth|last|more|also|else|both|why|how come)\b", re.IGNORECASE
)
_ORDINALS = {"first": 0, "second": 1, "third": 2, "fourth": 3, "fifth": 4, "last": -1}
_LIST_ITEM = re.compile(r"^\s*(?:[-*]|\d+[.)])\s+(.+)$", re.MULTILINE)


def search_text(question: str, history: list[dict[str, str]]) -> str:
    """What to search for. A follow-up gets the thing it points at: the numbered item of the last answer, else the last question."""
    if not history or not _FOLLOW_UP.search(question):
        return question
    answer = next((turn["content"] for turn in reversed(history) if turn["role"] == "assistant"), "")
    items = _LIST_ITEM.findall(answer)
    for word, index in _ORDINALS.items():
        if re.search(rf"\b{word}\b", question, re.IGNORECASE) and items and index < len(items):
            return f"{question} {items[index][:200]}"
    previous = next((turn["content"] for turn in reversed(history) if turn["role"] == "user"), "")
    return f"{previous[:300]} {question}".strip()


def transcript(history: list[dict[str, str]]) -> str:
    names = {"user": "Visitor", "assistant": "You"}
    return "\n".join(f"{names[turn['role']]}: {turn['content']}" for turn in history)
