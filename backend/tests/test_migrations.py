import sqlalchemy as sa

from app.database import engine
from app.migrate import upgrade_database


def test_old_create_all_database_gets_missing_columns(client):
    """A database made by the old create_all code, before recurring_id/countdown existed."""
    with engine.begin() as conn:
        for table in ("tasks", "events", "alembic_version"):
            conn.exec_driver_sql(f'DROP TABLE IF EXISTS "{table}"')
        conn.exec_driver_sql(
            'CREATE TABLE events (id INTEGER PRIMARY KEY, title VARCHAR NOT NULL, category VARCHAR, '
            '"start" VARCHAR NOT NULL, "end" VARCHAR NOT NULL, location VARCHAR, repeat VARCHAR, '
            'user_id INTEGER NOT NULL REFERENCES users(id))'
        )

    upgrade_database()
    upgrade_database()  # running it again is a no-op

    inspector = sa.inspect(engine)
    cols = {c["name"] for c in inspector.get_columns("events")}
    assert {"repeat_until", "recurring_id", "countdown"} <= cols
    assert "tasks" in inspector.get_table_names()
