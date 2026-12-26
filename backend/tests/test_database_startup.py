import os
import unittest
from unittest.mock import patch

# Set before importing the app so a local .env can never point the tests at a real database.
os.environ["DATABASE_URL"] = "postgresql://unused:unused@localhost:1/unused"
os.environ["AUTH_SECRET"] = "test-only-secret-that-is-long-enough"

from sqlalchemy import create_engine, event

from app import database


class DatabaseStartupTests(unittest.TestCase):
    def test_each_schema_change_commits_on_its_own(self):
        # Locks held across tables deadlocked with live traffic during a deploy.
        engine = create_engine("sqlite://")
        seen = []

        @event.listens_for(engine, "before_cursor_execute", retval=True)
        def record(connection, cursor, statement, parameters, context, executemany):
            if statement.startswith("ALTER TABLE"):
                seen.append(connection.get_execution_options().get("isolation_level"))
                return "SELECT 1", parameters  # SQLite has no ADD COLUMN IF NOT EXISTS.
            return statement, parameters

        with patch.object(database, "engine", engine):
            database.init_database()

        self.assertGreater(len(seen), 50)
        self.assertEqual(set(seen), {"AUTOCOMMIT"})


if __name__ == "__main__":
    unittest.main()
