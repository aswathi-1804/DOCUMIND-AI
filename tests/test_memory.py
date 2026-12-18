import os
import tempfile
import unittest
from backend.config import settings
from backend.database.db import init_db, db_session
from backend.memory.long_term import save_long_term_memory, list_long_term_memories, delete_long_term_memory
from backend.memory.short_term import add_short_term_memory, get_short_term_memories


class TestMemoryPersistence(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self.tmp.close()
        object.__setattr__(settings, "database_url", f"sqlite:///{self.tmp.name}")
        init_db()
        with db_session() as conn:
            conn.execute(
                "INSERT OR IGNORE INTO users (id, name, email, role, created_at) VALUES ('u1', 'Test', 't@t.local', 'admin', '2026-01-01')"
            )

    def tearDown(self):
        if os.path.exists(self.tmp.name):
            os.unlink(self.tmp.name)

    def test_long_and_short_term_memory(self):
        mem = save_long_term_memory("u1", "preference", "Citation format", "Always cite page numbers.")
        listed = list_long_term_memories("u1", search="page numbers")
        self.assertEqual(len(listed), 1)
        self.assertEqual(listed[0]["id"], mem["id"])

        add_short_term_memory("u1", "Current query", "Compare papers")
        short = get_short_term_memories("u1")
        self.assertEqual(len(short), 1)

        self.assertTrue(delete_long_term_memory("u1", mem["id"]))
        self.assertEqual(len(list_long_term_memories("u1")), 0)


if __name__ == "__main__":
    unittest.main()
