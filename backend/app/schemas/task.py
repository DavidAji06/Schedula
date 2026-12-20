from pydantic import BaseModel, ConfigDict

class TaskCreate(BaseModel):
    title: str
    priority: str = "medium"
    due: str | None = None
    done: bool = False

class TaskOut(TaskCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int

class TaskUpdate(BaseModel):
    title: str | None = None
    priority: str | None = None
    due: str | None = None
    done: bool | None = None

# Fields an update may set to null; any other explicit null is rejected.
TASK_NULLABLE_FIELDS = {"due"}
