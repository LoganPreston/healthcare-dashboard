from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.config import get_settings
from app.db import create_pool
from app.routers import patients

app.include_router(patients.router)

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Open the connection pool before serving requests, and close it on shutdown."""
    pool = create_pool(get_settings())
    # wait=True fails startup if the database is unreachable, instead of failing the first request.
    pool.open(wait=True, timeout=10)
    app.state.db_pool = pool
    try:
        yield
    finally:
        pool.close()


app = FastAPI(lifespan=lifespan)

@app.get("/health")
def read_root():
    return {"status": "ok"}
