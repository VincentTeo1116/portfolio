"""A sync embeds only what is new or changed, waits out a per-minute limit, and keeps finished work when it fails."""
import unittest
from unittest.mock import patch

from google.genai import errors as genai_errors

from src.services import kb_sync


def row(name: str, answer: str = "An answer") -> dict:
    return {"category": "Projects", "question": f"What is {name}?", "answer": answer}


def over_limit() -> genai_errors.APIError:
    return genai_errors.APIError(429, {"error": {"message": "quota"}})


class FakeIndex:
    def __init__(self):
        self.saved: dict[str, dict] = {}

    def upsert(self, vectors):
        self.saved.update({v["id"]: v for v in vectors})
        return len(vectors)

    def fingerprints(self, ids):
        return {i: self.saved[i]["metadata"]["fingerprint"] for i in ids if i in self.saved}

    def delete_missing(self, keep):
        stale = set(self.saved) - keep
        for i in stale:
            del self.saved[i]
        return len(stale)


class KbSyncTests(unittest.TestCase):
    def setUp(self):
        self.index = FakeIndex()
        self.embed = patch.object(kb_sync, "embed_text", return_value=[0.1]).start()
        self.sleep = patch.object(kb_sync.time, "sleep").start()
        patch.object(kb_sync.pinecone_service, "upsert_rows", self.index.upsert).start()
        patch.object(kb_sync.pinecone_service, "fetch_fingerprints", self.index.fingerprints).start()
        patch.object(kb_sync.pinecone_service, "delete_missing_ids", self.index.delete_missing).start()
        self.addCleanup(patch.stopall)

    def test_second_sync_embeds_nothing(self):
        rows = [row("A"), row("B")]
        self.assertEqual(kb_sync.sync_rows(rows)["upserted"], 2)
        self.embed.reset_mock()
        stats = kb_sync.sync_rows(rows)
        self.assertEqual((stats["upserted"], stats["unchanged"]), (0, 2))
        self.embed.assert_not_called()

    def test_only_the_edited_entry_is_embedded_and_deleted_ones_are_removed(self):
        kb_sync.sync_rows([row("A"), row("B"), row("C")])
        self.embed.reset_mock()
        stats = kb_sync.sync_rows([row("A"), row("B", "A new answer")])
        self.assertEqual((stats["upserted"], stats["unchanged"], stats["removed"]), (1, 1, 1))
        self.assertEqual(self.embed.call_count, 1)

    def test_a_changed_link_is_saved(self):
        kb_sync.sync_rows([row("A")])
        self.assertEqual(kb_sync.sync_rows([{**row("A"), "url": "/projects/a"}])["upserted"], 1)

    def test_everything_is_embedded_when_stored_entries_cannot_be_read(self):
        kb_sync.sync_rows([row("A")])
        with patch.object(kb_sync.pinecone_service, "fetch_fingerprints", side_effect=RuntimeError("down")):
            self.assertEqual(kb_sync.sync_rows([row("A")])["upserted"], 1)

    def test_waits_and_retries_when_over_the_limit(self):
        self.embed.side_effect = [over_limit(), [0.1]]
        self.assertEqual(kb_sync.sync_rows([row("A")])["upserted"], 1)
        self.sleep.assert_called_once_with(kb_sync.RETRY_DELAYS[0])

    def test_a_failed_sync_keeps_finished_entries_and_removes_nothing(self):
        kb_sync.sync_rows([row("Old")])
        self.embed.side_effect = [[0.1]] + [over_limit()] * 3
        with self.assertRaises(genai_errors.APIError):
            kb_sync.sync_rows([row("A"), row("B")])
        self.assertEqual(len(self.index.saved), 2)  # "Old" is still there, "A" was saved

    def test_other_errors_are_not_retried(self):
        self.embed.side_effect = genai_errors.APIError(400, {"error": {"message": "bad request"}})
        with self.assertRaises(genai_errors.APIError):
            kb_sync.sync_rows([row("A")])
        self.sleep.assert_not_called()


if __name__ == "__main__":
    unittest.main()
