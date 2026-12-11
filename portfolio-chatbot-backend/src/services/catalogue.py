"""Facts given to the model with every question, whatever the search finds: who the owner is, their own Q&A, and every
published project, newest first. Similarity search returns only a few entries, so on its own it cannot list, count, compare or
tell which project is the latest. The ordering is done here in code, not by the model."""
import logging
import re
from datetime import date
from typing import Any

import httpx
from cachetools import TTLCache

from src.config import Config
from src.services import supabase_source

logger = logging.getLogger(__name__)

MAX_FAQ_CHARS = 2500  # the model's per-minute allowance is small; longer Q&A is still found by the search
_cache: TTLCache = TTLCache(maxsize=1, ttl=600)


def clear() -> None:
    _cache.clear()


def _month(value: str) -> str:
    return date.fromisoformat(value[:10]).strftime("%b %Y")


def _first_sentence(text: str, limit: int = 140) -> str:
    sentence = re.split(r"(?<=[.!?])\s", " ".join((text or "").split()), maxsplit=1)[0]
    return sentence if len(sentence) <= limit else sentence[:limit].rsplit(" ", 1)[0] + "…"


def _project_lines(projects: list[dict[str, Any]]) -> list[str]:
    visible = [p for p in projects if p.get("status") != "hidden"]
    # Newest first by the month it was built; the day it was added to the site stands in when that is not filled in.
    # The sort is stable, so ties keep the order used on the site.
    visible.sort(key=lambda p: p.get("sort_order") or 0)
    visible.sort(key=lambda p: str(p.get("built_on") or p.get("created_at") or ""), reverse=True)

    lines = []
    for position, p in enumerate(visible, start=1):
        built = p.get("built_on")
        when = f"built {_month(built)}" if built else (f"added {_month(p['created_at'])}" if p.get("created_at") else "")
        parts = [
            f"{position}. {p['title']}" + (f" ({when})" if when else ""),
            f"Role: {p['role']}" if p.get("role") else "",
            f"Award: {p['award']}" if p.get("award") else "",
            f"Tools: {', '.join(p['tags'])}" if p.get("tags") else "",
            _first_sentence(p.get("description", "")),
        ]
        lines.append(" | ".join(part for part in parts if part))
    return lines


def render(
    profile: dict[str, Any],
    education: list[dict[str, Any]],
    experience: list[dict[str, Any]],
    projects: list[dict[str, Any]],
    research: list[dict[str, Any]],
    faq: list[dict[str, Any]],
) -> str:
    name = profile.get("name", Config.OWNER_NAME)
    sections = []

    about = [f"Name: {name}"]
    about += [f"{label}: {profile[key]}" for key, label in (("location", "Based in"), ("availability", "Availability")) if profile.get(key)]
    about += [f"Studies: {e['degree']} at {e['institution']} ({e['period']})" for e in education]
    about += [f"Work: {e['role']} at {e['company']} ({e['period']})" for e in experience]
    skills = "; ".join(
        f"{s['category']}: {', '.join(supabase_source._skill_names(s['items']))}" for s in profile.get("skills") or [] if s.get("items")
    )
    if skills:
        about.append(f"Skills: {skills}")
    sections.append("Key facts\n" + "\n".join(about))

    answers, used = [], 0
    for row in faq:
        entry = f"Q: {row['question']}\nA: {row['answer']}"
        if used + len(entry) > MAX_FAQ_CHARS:
            break
        answers.append(entry)
        used += len(entry)
    if answers:
        sections.append(f"{name}'s own answers to common questions\n" + "\n".join(answers))

    lines = _project_lines(projects)
    if lines:
        sections.append(f"All projects, newest first. Total: {len(lines)}\n" + "\n".join(lines))
    if research:
        sections.append(
            f"Research papers. Total: {len(research)}\n"
            + "\n".join(f"- {r['title']}" + (f" ({r['venue']})" if r.get("venue") else "") for r in research)
        )
    return "\n\n".join(sections)


def get_facts() -> str:
    """The facts block, read from Supabase and kept for a few minutes. Empty if it cannot be read: the search still works."""
    if "facts" in _cache:
        return _cache["facts"]
    try:
        headers = {"apikey": Config.SUPABASE_ANON_KEY, "Authorization": f"Bearer {Config.SUPABASE_ANON_KEY}"}
        with httpx.Client(headers=headers, timeout=8) as client:
            profiles = supabase_source._get(client, "profile", order=None)
            facts = render(
                profiles[0],
                supabase_source._get(client, "education"),
                supabase_source._get(client, "work_experience"),
                supabase_source._get(client, "projects"),
                supabase_source._get(client, "research"),
                supabase_source.get_faq(client),
            )
    except Exception:
        logger.warning("Could not build the facts block; answering from the search results only", exc_info=True)
        return ""
    _cache["facts"] = facts
    return facts
