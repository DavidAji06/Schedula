"""Shared field rules for request schemas."""
from datetime import date, datetime, timezone
from typing import Annotated, Literal

from pydantic import AfterValidator, StringConstraints

Category = Literal["lecture", "assignment", "society", "personal"]
Repeat = Literal["none", "daily", "weekly", "monthly"]
Priority = Literal["high", "medium", "low"]

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Location = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]


def parse_datetime(value: str) -> datetime:
    try:
        return datetime.fromisoformat(value)
    except (TypeError, ValueError):
        raise ValueError("must be an ISO 8601 date-time, e.g. 2026-01-05T10:00:00Z")


def _check_datetime(value: str) -> str:
    parse_datetime(value)
    return value


def _check_optional_date(value: str | None) -> str | None:
    """'' and None mean "no date"; anything else must be YYYY-MM-DD."""
    if value in (None, ""):
        return value
    try:
        date.fromisoformat(value)
    except ValueError:
        raise ValueError("must be a date in YYYY-MM-DD format")
    return value


IsoDateTime = Annotated[str, AfterValidator(_check_datetime)]
OptionalDate = Annotated[str, AfterValidator(_check_optional_date)]


def _as_utc(dt: datetime) -> datetime:
    # A value without an offset is treated as UTC so it can be compared with one that has one.
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def check_time_order(start: str | None, end: str | None) -> None:
    if start is None or end is None:
        return
    if _as_utc(parse_datetime(end)) <= _as_utc(parse_datetime(start)):
        raise ValueError("end must be after start")
