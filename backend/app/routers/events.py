from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.deps import get_current_user
from app.models.user import User
from app.models.event import Event
from app.schemas.event import (
    EventCreate, EventOut, EventUpdate, EventBulkUpdate, EVENT_NULLABLE_FIELDS, MAX_BULK_EVENTS,
)
from app.schemas.validation import check_time_order
from app.routers.updates import update_fields
from typing import List

router = APIRouter(prefix="/events", tags=["events"])

BulkCreate = List[EventCreate]


def _check_bulk_size(items: list) -> None:
    if len(items) > MAX_BULK_EVENTS:
        raise HTTPException(status_code=422, detail=f"At most {MAX_BULK_EVENTS} events per request")


def _apply_update(event: Event, changes: dict) -> None:
    for key, value in changes.items():
        setattr(event, key, value)
    try:
        check_time_order(event.start, event.end)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))


@router.get("/", response_model=List[EventOut])
def get_events(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return db.query(Event).filter(Event.user_id == current_user.id).all()

@router.post("/", response_model=EventOut, status_code=201)
def create_event(event: EventCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    new_event = Event(**event.model_dump(), user_id=current_user.id)
    db.add(new_event)
    db.commit()
    db.refresh(new_event)
    return new_event

@router.post("/bulk", response_model=List[EventOut], status_code=201)
def create_events(events: BulkCreate = Body(...), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Create many events (e.g. every occurrence of a series) in one transaction: all or nothing."""
    _check_bulk_size(events)
    created = [Event(**e.model_dump(), user_id=current_user.id) for e in events]
    db.add_all(created)
    db.commit()
    for e in created:
        db.refresh(e)
    return created

@router.put("/bulk", response_model=List[EventOut])
def update_events(updates: List[EventBulkUpdate] = Body(...), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Update many events in one transaction: if any is missing or invalid, nothing changes."""
    _check_bulk_size(updates)
    ids = [u.id for u in updates]
    found = {e.id: e for e in db.query(Event).filter(Event.id.in_(ids), Event.user_id == current_user.id)}
    missing = [i for i in ids if i not in found]
    if missing:
        raise HTTPException(status_code=404, detail=f"Events not found: {missing}")
    try:
        for u in updates:
            changes = update_fields(u, EVENT_NULLABLE_FIELDS)
            changes.pop("id", None)
            _apply_update(found[u.id], changes)
    except HTTPException:
        db.rollback()
        raise
    db.commit()
    result = [found[i] for i in ids]
    for e in result:
        db.refresh(e)
    return result

@router.put("/series/{recurring_id}", response_model=List[EventOut])
def replace_series(recurring_id: str, events: BulkCreate = Body(...), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Delete every event in a series and create the given ones in its place, in one transaction."""
    _check_bulk_size(events)
    db.query(Event).filter(Event.recurring_id == recurring_id, Event.user_id == current_user.id).delete()
    created = [Event(**e.model_dump(), user_id=current_user.id) for e in events]
    db.add_all(created)
    db.commit()
    for e in created:
        db.refresh(e)
    return created

@router.put("/{event_id}", response_model=EventOut)
def update_event(event_id: int, updated: EventUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    event = db.query(Event).filter(Event.id == event_id, Event.user_id == current_user.id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    try:
        _apply_update(event, update_fields(updated, EVENT_NULLABLE_FIELDS))
    except HTTPException:
        db.rollback()
        raise
    db.commit()
    db.refresh(event)
    return event

@router.delete("/{event_id}", status_code=204)
def delete_event(event_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    event = db.query(Event).filter(Event.id == event_id, Event.user_id == current_user.id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    db.delete(event)
    db.commit()

@router.delete("/series/{recurring_id}", status_code=204)
def delete_series(recurring_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    db.query(Event).filter(Event.recurring_id == recurring_id, Event.user_id == current_user.id).delete()
    db.commit()
