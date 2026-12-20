from contextlib import asynccontextmanager
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.migrate import upgrade_database
from app.routers import auth, events, tasks, ai


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Create or update tables on startup. Set RUN_MIGRATIONS=0 to manage them yourself
    # (e.g. run `alembic upgrade head` as a separate deploy step).
    if os.getenv("RUN_MIGRATIONS", "1") != "0":
        upgrade_database()
    yield


app = FastAPI(title="Schedula API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "https://schedula-xi.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(events.router)
app.include_router(tasks.router)
app.include_router(ai.router)

@app.get("/")
def root():
    return {"message": "Schedula API is running"}