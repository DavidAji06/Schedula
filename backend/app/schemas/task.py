from pydantic import BaseModel, ConfigDict, field_validator

from app.schemas.validation import OptionalDate, Priority, Title

class TaskCreate(BaseModel):
    title: Title
    priority: Priority = "medium"
    due: OptionalDate | None = None
    done: bool = False

    @field_validator("due")
    @classmethod
    def _empty_due_is_none(cls, v):
        return v or None

class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    title: str
    priority: str
    due: str | None = None
    done: bool

class TaskUpdate(BaseModel):
    title: Title | None = None
    priority: Priority | None = None
    due: OptionalDate | None = None
    done: bool | None = None

    @field_validator("due")
    @classmethod
    def _empty_due_is_none(cls, v):
        return v or None

# Fields an update may set to null; any other explicit null is rejected.
TASK_NULLABLE_FIELDS = {"due"}
