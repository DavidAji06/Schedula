from fastapi import HTTPException
from pydantic import BaseModel


def update_fields(update: BaseModel, nullable: set[str]) -> dict:
    """Fields the client sent, rejecting null for columns that can't be null."""
    data = update.model_dump(exclude_unset=True)
    bad = sorted(k for k, v in data.items() if v is None and k not in nullable)
    if bad:
        raise HTTPException(status_code=422, detail=f"These fields can't be null: {', '.join(bad)}")
    return data
