"""Builds the chatbot's knowledge base straight from the portfolio's Supabase tables -- editing
content in /admin is the only step needed to update what the chatbot knows. Turns each row into
an FAQ-style {category, question, answer, tags} dict for kb_sync.sync_rows()."""
import logging
from typing import Any

import httpx

from src.config import Config

logger = logging.getLogger(__name__)


class SupabaseFetchError(RuntimeError):
    pass


def _get(client: httpx.Client, table: str, order: str | None = "sort_order") -> list[dict[str, Any]]:
    params = {"select": "*"}
    if order:
        params["order"] = order
    try:
        response = client.get(f"{Config.SUPABASE_URL}/rest/v1/{table}", params=params)
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise SupabaseFetchError(f"Could not read Supabase table '{table}': {exc}") from exc
    return response.json()


def get_faq(client: httpx.Client) -> list[dict[str, Any]]:
    """The owner's own questions and answers (migration 033). Empty until that has been run."""
    try:
        rows = _get(client, "faq")
    except SupabaseFetchError as exc:
        logger.warning("%s -- run frontend/supabase/033 to add your own Q&A", exc)
        return []
    return [r for r in rows if r.get("is_published", True) and r.get("question") and r.get("answer")]


def _faq_rows(entries: list[dict[str, Any]]) -> list[dict[str, str]]:
    return [{"category": "About", "question": e["question"], "answer": e["answer"], "label": "Common questions"} for e in entries]


def _join(*parts: Any) -> str:
    return " ".join(str(p).strip() for p in parts if p and str(p).strip())


def _detail_text(detail: str) -> str:
    """Multi-line details are bullet points in the admin; flatten them to sentences."""
    lines = [line.strip() for line in (detail or "").splitlines() if line.strip()]
    return " ".join(line if line.endswith((".", "!", "?")) else f"{line}." for line in lines)


def _skill_names(items: list[Any]) -> list[str]:
    # items can be plain strings (old rows) or {"name", "level"} dicts (new) -- same dual shape frontend's normalizeSkillItem() handles.
    return [item if isinstance(item, str) else item.get("name", "") for item in items]


def _profile_rows(profile: dict[str, Any]) -> list[dict[str, str]]:
    name = profile["name"]
    rows = [
        {
            "category": "About",
            "question": f"Who is {name}?",
            "answer": _join(
                f"{name} — {profile['tagline']}.",
                f"Based in {profile['location']}." if profile.get("location") else "",
                profile.get("hero_summary"),
                profile.get("about"),
            ),
        }
    ]

    contact = [f"Email: {profile['contact_email']}"] if profile.get("contact_email") else []
    if profile.get("contact_github"):
        contact.append(f"GitHub: {profile['contact_github']}")
    if profile.get("contact_linkedin"):
        contact.append(f"LinkedIn: {profile['contact_linkedin']}")
    if contact:
        rows.append(
            {"category": "Contact", "question": f"How can I contact {name}?", "answer": ". ".join(contact) + "."}
        )

    if profile.get("stat_cgpa") is not None:
        rows.append(
            {
                "category": "Education",
                "question": f"What is {name}'s CGPA?",
                "answer": f"{name}'s current CGPA is {profile['stat_cgpa']}.",
            }
        )
    if profile.get("stat_hackathons") is not None:
        rows.append(
            {
                "category": "Hackathons",
                "question": f"How many hackathons has {name} taken part in?",
                "answer": f"{name} has taken part in {profile['stat_hackathons']} hackathons.",
            }
        )
    if profile.get("availability"):
        rows.append(
            {
                "category": "About",
                "question": f"Is {name} available for work?",
                "answer": profile["availability"],
            }
        )

    skills = sorted(profile.get("skills") or [], key=lambda s: s.get("sort_order", 0))
    for skill in skills:
        if skill.get("category") and skill.get("items"):
            names = _skill_names(skill["items"])
            rows.append(
                {
                    "category": "Skills",
                    "question": f"What {skill['category']} skills does {name} have?",
                    "answer": f"{name}'s {skill['category']} skills: {', '.join(names)}.",
                    "tags": ", ".join(names),
                }
            )
    if skills:
        overview = "; ".join(f"{s['category']}: {', '.join(_skill_names(s['items']))}" for s in skills if s.get("items"))
        rows.append(
            {"category": "Skills", "question": f"What are {name}'s technical skills?", "answer": overview + "."}
        )
    return rows


def _education_summary_rows(entries: list[dict[str, Any]], name: str) -> list[dict[str, str]]:
    """One entry that answers "when does he graduate / what is he studying", which the per-degree entries rank poorly for."""
    if not entries:
        return []
    timeline = "; ".join(f"{e['degree']} at {e['institution']} ({e['period']})" for e in entries)
    return [
        {
            "category": "Education",
            "question": f"When does {name} graduate, and what is {name} studying?",
            "answer": f"{name}'s education and study periods: {timeline}.",
            "tags": "graduation, graduate, graduating, study period, degree, university",
        }
    ]


def _education_rows(entries: list[dict[str, Any]]) -> list[dict[str, str]]:
    return [
        {
            "category": "Education",
            "question": f"Tell me about {e['degree']} at {e['institution']}",
            "answer": _join(f"{e['degree']} at {e['institution']} ({e['period']}).", _detail_text(e.get("detail", ""))),
        }
        for e in entries
    ]


def _experience_rows(entries: list[dict[str, Any]], name: str) -> list[dict[str, str]]:
    return [
        {
            "category": "Work Experience",
            "question": f"What did {name} do as {e['role']} at {e['company']}?",
            "answer": _join(f"{e['role']} at {e['company']} ({e['period']}).", _detail_text(e.get("detail", ""))),
        }
        for e in entries
    ]


def _project_keywords(p: dict[str, Any]) -> str:
    """Extra search words for a project, so "which project won a prize?" finds the one that did."""
    text = f"{p.get('description', '')} {p.get('award') or ''}".lower()
    words = []
    if p.get("award") or any(w in text for w in ("placed", "won ", "winner", "prize")):
        words.append("award, won, winner, prize, achievement, placed, ranking")
    if "hackathon" in text:
        words.append("hackathon, competition, built in 24-48 hours")
    return ", ".join(words)


def _project_rows(projects: list[dict[str, Any]]) -> list[dict[str, str]]:
    rows = []
    for p in projects:
        # A hidden project must not be known to the chatbot either. The database already withholds it from this read; this keeps it out
        # even if that ever changes. Rows from before the status column existed have no status and count as published.
        if p.get("status") == "hidden":
            continue
        links = [f"{link['label']}: {link['url']}" for link in (p.get("links") or []) if link.get("url")]
        tags = p.get("tags") or []
        rows.append(
            {
                "category": "Projects",
                "url": f"/projects/{p['slug']}" if p.get("slug") else "/#projects",
                "label": p["title"],
                "keywords": _project_keywords(p),
                "question": f"Tell me about the {p['title']} project",
                "answer": _join(
                    p["description"],
                    f"Role: {p['role']}." if p.get("role") else "",
                    f"Impact: {p['impact']}." if p.get("impact") else "",
                    f"Award: {p['award']}." if p.get("award") else "",
                    f"Built with: {', '.join(tags)}." if tags else "",
                    f"Links — {'; '.join(links)}." if links else "",
                ),
                "tags": ", ".join(tags),
            }
        )
        # Keep sections separate: a long case study must not become one oversized embedding.
        case_study = p.get("case_study")
        if not isinstance(case_study, dict):
            continue
        section_titles = {
            "problem": "The problem",
            "contribution": "My contribution",
            "approach": "How it works",
            "decisions": "Engineering decisions",
            "validation": "Evidence and evaluation",
            "limitations": "Limitations and next steps",
        }
        for key, title in section_titles.items():
            text = case_study.get(key)
            if not isinstance(text, str) or not text.strip():
                continue
            rows.append({
                "category": "Projects",
                "url": f"/projects/{p['slug']}#{key}" if p.get("slug") else "/#projects",
                "label": f"{p['title']}: {title}",
                "question": f"{title} for the {p['title']} project",
                "answer": f"{p['title']} - {title}: {text.strip()}",
                "tags": ", ".join(tags),
            })
    return rows


def _research_rows(papers: list[dict[str, Any]]) -> list[dict[str, str]]:
    rows = []
    for r in papers:
        rows.append(
            {
                "category": "Research",
                "url": f"/research/{r['slug']}" if r.get("slug") else "/#research",
                "label": r["title"],
                "question": f"Tell me about the paper '{r['title']}'",
                "answer": _join(
                    f"'{r['title']}', published at {r['venue']}." if r.get("venue") else f"'{r['title']}'.",
                    f"Authors: {', '.join(r['authors'])}." if r.get("authors") else "",
                    f"Supervised by {r['supervisor']}." if r.get("supervisor") else "",
                    f"DOI: {r['doi_url'] or r['doi']}." if (r.get("doi_url") or r.get("doi")) else "",
                    r.get("description"),
                ),
            }
        )
        details = r.get("case_study")
        if isinstance(details, dict):
            for key, title in (
                ("problem", "The problem"), ("contribution", "My contribution"),
                ("approach", "How it works"), ("decisions", "Engineering decisions"),
                ("validation", "Evidence and evaluation"), ("limitations", "Limitations and next steps"),
            ):
                text = details.get(key)
                if isinstance(text, str) and text.strip():
                    rows.append({
                        "category": "Research",
                        "url": f"/research/{r['slug']}#{key}" if r.get("slug") else "/#research",
                        "label": f"{r['title']}: {title}",
                        "question": f"{title} for the paper '{r['title']}'",
                        "answer": f"{r['title']} - {title}: {text.strip()}",
                    })
    return rows


def _fyp_rows(fyp: dict[str, Any] | None, name: str) -> list[dict[str, str]]:
    # Singleton row, left blank ("Coming Soon" on the site) until the admin fills it in.
    if not fyp or not (fyp.get("title") or fyp.get("description")):
        return []
    return [
        {
            "category": "Final Year Project",
            "question": f"What is {name}'s final year project?",
            "answer": _join(
                fyp.get("title"),
                fyp.get("description"),
                f"Dataset: {fyp['dataset_description']}." if fyp.get("dataset_description") else "",
                f"Supervised by {fyp['supervisor']}." if fyp.get("supervisor") else "",
                f"Feedback: {fyp['lecturer_feedback']}." if fyp.get("lecturer_feedback") else "",
                f"GitHub: {fyp['github_url']}." if fyp.get("github_url") else "",
            ),
        }
    ]


def build_rows() -> list[dict[str, str]]:
    """Fetch every content table and convert it into KB rows for sync_rows()."""
    headers = {
        "apikey": Config.SUPABASE_ANON_KEY,
        "Authorization": f"Bearer {Config.SUPABASE_ANON_KEY}",
    }
    with httpx.Client(headers=headers, timeout=15) as client:
        profiles = _get(client, "profile", order=None)
        if not profiles:
            raise SupabaseFetchError("The 'profile' table has no row -- run supabase/seed.sql on the frontend first.")
        rows = _profile_rows(profiles[0])
        education = _get(client, "education")
        rows += _education_rows(education)
        rows += _education_summary_rows(education, profiles[0]["name"])
        rows += _experience_rows(_get(client, "work_experience"), profiles[0]["name"])
        rows += _project_rows(_get(client, "projects"))
        rows += _faq_rows(get_faq(client))
        rows += _research_rows(_get(client, "research"))
        fyp_table = _get(client, "fyp", order=None)
        rows += _fyp_rows(fyp_table[0] if fyp_table else None, profiles[0]["name"])

    logger.info("Built %d knowledge-base rows from Supabase", len(rows))
    return rows
