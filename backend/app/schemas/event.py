from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.validation import (
    Category, IsoDateTime, Location, OptionalDate, Repeat, Title, check_time_order,
)

RecurringId = str  # client-generated UUID

class EventCreate(BaseModel):
    title: Title
    category: Category = "personal"
    start: IsoDateTime
    end: IsoDateTime
    location: Location = ""
    repeat: Repeat = "none"
    repeat_until: OptionalDate = ""
    recurring_id: RecurringId | None = Field(default=None, max_length=64)
    countdown: bool = False

    @model_validator(mode="after")
    def _end_after_start(self):
        check_time_order(self.start, self.end)
        return self

class EventOut(BaseModel):
    # Output is not re-validated, so rows saved before validation existed still load.
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    title: str
    category: str
    start: str
    end: str
    location: str | None = ""
    repeat: str | None = "none"
    repeat_until: str | None = ""
    recurring_id: str | None = None
    countdown: bool | None = False

class EventUpdate(BaseModel):
    title: Title | None = None
    category: Category | None = None
    start: IsoDateTime | None = None
    end: IsoDateTime | None = None
    location: Location | None = None
    repeat: Repeat | None = None
    repeat_until: OptionalDate | None = None
    recurring_id: RecurringId | None = Field(default=None, max_length=64)  # null detaches from its series
    countdown: bool | None = None

class EventBulkUpdate(EventUpdate):
    id: int

# Fields an update may set to null; any other explicit null is rejected.
EVENT_NULLABLE_FIELDS = {"recurring_id"}

# Upper bound on events in one bulk request (a daily event for 3 years is ~1100).
MAX_BULK_EVENTS = 1500
