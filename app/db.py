from collections.abc import Iterator
from typing import Annotated, Any

from fastapi import Depends, Request
from psycopg import Connection
from psycopg.rows import DictRow, dict_row
from psycopg_pool import ConnectionPool

from app.config import Settings

# Rows come back as dicts, like {"first_name": "Alex", ...}, so they map onto Pydantic models.
DbConnection = Connection[DictRow]


def create_pool(settings: Settings) -> ConnectionPool[DbConnection]:
    """Create a closed pool. The app's lifespan opens it on startup and closes it on shutdown."""
    kwargs: dict[str, Any] = {"row_factory": dict_row}
    return ConnectionPool(
        settings.database_url,
        min_size=settings.db_pool_min_size,
        max_size=settings.db_pool_max_size,
        kwargs=kwargs,
        open=False,
    )


def get_db(request: Request) -> Iterator[DbConnection]:
    """Lend a pooled connection for one request, as one transaction.

    The pool's context manager commits when the request finishes normally, and rolls back
    if anything raises, including an HTTPException from the route. Then it returns the
    connection to the pool.
    """
    pool: ConnectionPool[DbConnection] = request.app.state.db_pool
    with pool.connection() as conn:
        yield conn


# Use in route signatures: def get_patient(patient_id: UUID, db: Db) -> Patient
Db = Annotated[DbConnection, Depends(get_db)]
