"""Bring the database schema up to date by running the Alembic migrations."""
from pathlib import Path

from alembic import command
from alembic.config import Config

BACKEND_DIR = Path(__file__).resolve().parent.parent


def upgrade_database() -> None:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.attributes["configure_logger"] = False  # keep uvicorn's logging setup
    command.upgrade(config, "head")


if __name__ == "__main__":
    upgrade_database()
