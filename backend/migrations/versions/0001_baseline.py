"""Baseline schema.

Works on a fresh database and on one made by the old `create_all` startup code:
creates any missing table, then adds any column an older table is missing
(e.g. events.recurring_id or events.countdown).

Revision ID: 0001_baseline
Revises:
Create Date: 2026-12-20
"""
from alembic import op
import sqlalchemy as sa

revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None


def _users_columns():
    return [
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("username", sa.String(), nullable=False),
        sa.Column("email", sa.String(), nullable=False),
        sa.Column("hashed_password", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=True),
    ]


def _events_columns():
    return [
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("category", sa.String(), nullable=True, server_default="personal"),
        sa.Column("start", sa.String(), nullable=False),
        sa.Column("end", sa.String(), nullable=False),
        sa.Column("location", sa.String(), nullable=True, server_default=""),
        sa.Column("repeat", sa.String(), nullable=True, server_default="none"),
        sa.Column("repeat_until", sa.String(), nullable=True, server_default=""),
        sa.Column("recurring_id", sa.String(), nullable=True),
        sa.Column("countdown", sa.Boolean(), nullable=True, server_default=sa.false()),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
    ]


def _tasks_columns():
    return [
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("priority", sa.String(), nullable=True, server_default="medium"),
        sa.Column("due", sa.String(), nullable=True),
        sa.Column("done", sa.Boolean(), nullable=True, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
    ]


TABLES = {"users": _users_columns, "events": _events_columns, "tasks": _tasks_columns}

# (column, unique) per table, named ix_<table>_<column> as create_all named them.
INDEXES = {
    "users": [("id", False), ("username", True), ("email", True)],
    "events": [("id", False)],
    "tasks": [("id", False)],
}


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    existing_tables = set(inspector.get_table_names())

    for table, columns in TABLES.items():
        if table not in existing_tables:
            op.create_table(table, *columns())
            for column, unique in INDEXES[table]:
                op.create_index(f"ix_{table}_{column}", table, [column], unique=unique)
            continue

        # Table made by older code: add any columns it lacks. Added columns are nullable
        # (with a server default where the model has one), so existing rows stay valid.
        have = {c["name"] for c in inspector.get_columns(table)}
        for c in columns():
            if c.name not in have:
                op.add_column(table, sa.Column(c.name, c.type, nullable=True, server_default=c.server_default))


def downgrade() -> None:
    for table in ("tasks", "events", "users"):
        op.drop_table(table)
