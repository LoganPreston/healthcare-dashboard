# FastAPI backend. Build from the repo root: docker build -t healthcare-api .

# Builder stage: install locked dependencies into /app/.venv with uv.
FROM python:3.13-slim AS builder

COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv

# Use the image's Python instead of downloading one, and copy files into the venv
# instead of hard-linking, because the venv moves to another stage.
ENV UV_PYTHON_DOWNLOADS=0 \
    UV_LINK_MODE=copy \
    UV_COMPILE_BYTECODE=1

WORKDIR /app

# Dependencies first, so editing app code doesn't invalidate this layer.
# --frozen fails the build if uv.lock is out of date with pyproject.toml.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

# Runtime stage: only the venv and the app code, without uv.
FROM python:3.13-slim

RUN useradd --create-home --uid 1000 app

WORKDIR /app
COPY --from=builder /app/.venv /app/.venv
COPY app ./app

ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1

USER app
EXPOSE 8000

# The lifespan hook in app/main.py opens the pool and seeds an empty database on startup.
CMD ["fastapi", "run", "app/main.py", "--host", "0.0.0.0", "--port", "8000"]
