from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App configuration. Environment variables win over .env, which wins over these defaults."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Matches the docker-compose.yml defaults, so local dev works without a .env file.
    database_url: str = "postgresql://healthcare:healthcare@localhost:5432/healthcare"
    db_pool_min_size: int = 1
    db_pool_max_size: int = 10


@lru_cache
def get_settings() -> Settings:
    """Read the environment once and reuse the result."""
    return Settings()
