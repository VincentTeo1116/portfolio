"""Turns knowledge-base rows (built from Supabase, see supabase_source.py) into Pinecone vectors.
Only entries that are new or have changed are embedded again, because every embedding counts against the Gemini quota. Each
vector carries a fingerprint of what produced it, so the next sync can tell."""
import hashlib
import json
import logging
import time
from typing import Any

from google.genai import errors as genai_errors

from src.config import Config
from src.services import pinecone_service
from src.services.gemini_service import embed_text
from src.services.text_utils import clean_for_embedding

logger = logging.getLogger(__name__)

REQUIRED_FIELDS = ("category", "question", "answer")

# Waits before trying again when Gemini says there are too many requests. A per-minute limit clears within these; a daily one
# does not, and the sync then fails, keeping what it had already saved. Together they stay inside the site's 90-second wait.
RETRY_DELAYS = (20, 40)
SAVE_EVERY = 20  # entries embedded before they are saved, so a sync that fails partway does not start over

# Where each kind of entry lives on the portfolio site, so answers can link back to their source.
CATEGORY_URLS = {
    "About": "/#about",
    "Contact": "/#contact",
    "Education": "/#about",
    "Skills": "/#about",
    "Hackathons": "/#hackathons",
    "Work Experience": "/#experience",
    "Projects": "/#projects",
    "Research": "/#research",
    "Final Year Project": "/#fyp",
}


def source_url(category: str, url: str = "") -> str:
    return url or CATEGORY_URLS.get(category, "")


def _row_id(row: dict[str, Any]) -> str:
    """Stable id derived from category+question so edits update in place."""
    key = f"{row.get('category', '')}|{row.get('question', '')}".lower().strip()
    return hashlib.md5(key.encode("utf-8")).hexdigest()


# Words a visitor might use that the entry's own text doesn't, added to what gets embedded (never shown or stored as the answer).
CATEGORY_KEYWORDS = {
    "About": "who, introduction, background, summary, open to work, availability, hiring, job opportunities",
    "Contact": "email, phone, linkedin, github, reach out, get in touch, hire, social media",
    "Education": "university, degree, study, studied, school, college, qualification, grades, gpa, cgpa",
    "Skills": "technologies, tech stack, tools, programming languages, frameworks, expertise, proficiency",
    "Hackathons": "competitions, events, hackathon, teamwork",
    "Work Experience": "job, internship, employer, career, worked, employment history, role",
    "Projects": "portfolio, built, developed, app, application, system",
    "Research": "paper, publication, published, journal, conference, ieee, academic, doi",
    "Final Year Project": "fyp, thesis, capstone, dissertation",
}


def _embedding_text(row: dict[str, Any]) -> str:
    category = row.get("category", "")
    parts = [category, row.get("label", ""), row.get("question", ""), row.get("answer", "")]
    if row.get("tags"):
        parts.append(str(row["tags"]))
    keywords = ", ".join(k for k in (CATEGORY_KEYWORDS.get(category, ""), row.get("keywords", "")) if k)
    if keywords:
        parts.append(f"Keywords: {keywords}")
    return clean_for_embedding("\n".join(p for p in parts if p))


def _fingerprint(text: str, metadata: dict[str, Any]) -> str:
    """Changes whenever anything that is embedded or stored changes, including the embedding model and vector size."""
    parts = [Config.GEMINI_EMBEDDING_MODEL, Config.PINECONE_DIMENSION, text, metadata]
    return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode("utf-8")).hexdigest()


def _embed_with_retry(text: str) -> list[float]:
    for delay in RETRY_DELAYS:
        try:
            return embed_text(text, task_type="retrieval_document")
        except genai_errors.APIError as exc:
            if exc.code != 429:
                raise
            logger.warning("Gemini is over its request limit, trying again in %s seconds", delay)
            time.sleep(delay)
    return embed_text(text, task_type="retrieval_document")


def _stored_fingerprints(ids: list[str]) -> dict[str, str]:
    try:
        return pinecone_service.fetch_fingerprints(ids)
    except Exception:
        # Not knowing what is stored only costs quota, so embed everything rather than fail the sync.
        logger.exception("Could not read what is already in Pinecone; embedding every entry")
        return {}


def sync_rows(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Embed and upsert the new or changed active rows; delete vectors for rows that are gone or marked inactive."""
    valid_rows = []
    skipped = 0
    for row in rows:
        if not all(str(row.get(f, "")).strip() for f in REQUIRED_FIELDS):
            skipped += 1
            continue
        is_active = str(row.get("is_active", "true")).strip().lower()
        if is_active in ("false", "0", "no", ""):
            skipped += 1
            continue
        valid_rows.append(row)

    # Keyed by id, so two rows with the same category and question are embedded once (the later one wins, as before).
    entries: dict[str, tuple[str, dict[str, Any]]] = {}
    for row in valid_rows:
        metadata = {
            "category": row.get("category", ""),
            "question": row.get("question", ""),
            "answer": row.get("answer", ""),
            "tags": row.get("tags", ""),
            "url": source_url(row.get("category", ""), row.get("url", "")),
            "label": row.get("label", "") or row.get("category", ""),
            "source": "portfolio-kb-sheet",
        }
        entries[_row_id(row)] = (_embedding_text(row), metadata)

    stored = _stored_fingerprints(list(entries))
    pending: list[dict[str, Any]] = []
    upserted = 0
    unchanged = 0
    for row_id, (text, metadata) in entries.items():
        fingerprint = _fingerprint(text, metadata)
        if stored.get(row_id) == fingerprint:
            unchanged += 1
            continue
        try:
            embedding = _embed_with_retry(text)
        except Exception:
            pinecone_service.upsert_rows(pending)  # keep the finished ones; the next sync carries on from here
            raise
        pending.append({"id": row_id, "values": embedding, "metadata": {**metadata, "fingerprint": fingerprint}})
        if len(pending) >= SAVE_EVERY:
            upserted += pinecone_service.upsert_rows(pending)
            pending = []

    upserted += pinecone_service.upsert_rows(pending)
    removed = pinecone_service.delete_missing_ids(set(entries))

    logger.info("KB sync: %d upserted, %d unchanged, %d removed, %d skipped", upserted, unchanged, removed, skipped)
    return {"upserted": upserted, "unchanged": unchanged, "removed": removed, "skipped": skipped, "total_received": len(rows)}
