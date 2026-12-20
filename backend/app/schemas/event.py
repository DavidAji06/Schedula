from pydantic import BaseModel, ConfigDict

class EventCreate(BaseModel):
    title: str
    category: str = "personal"
    start: str
    end: str
    location: str = ""
    repeat: str = "none"
    repeat_until: str = ""
    recurring_id: str | None = None
    countdown: bool = False

class EventOut(EventCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int

class EventUpdate(BaseModel):
    title: str | None = None
    category: str | None = None
    start: str | None = None
    end: str | None = None
    location: str | None = None
    repeat: str | None = None
    repeat_until: str | None = None
    recurring_id: str | None = None  # null detaches the event from its series
    countdown: bool | None = None

# Fields an update may set to null; any other explicit null is rejected.
EVENT_NULLABLE_FIELDS = {"recurring_id"}
