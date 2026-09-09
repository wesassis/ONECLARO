"""
ONECLARO configuration layer.
ATRA-38
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = (
        "postgresql+asyncpg://oneclaro:oneclaro_dev@localhost:5432/oneclaro"
    )

    REDIS_URL: str = "redis://127.0.0.1:6379/0"
    REDIS_CACHE_TTL_SECONDS: int = 1800

    LM_STUDIO_URL: str = "http://127.0.0.1:1234"
    LM_STUDIO_TIMEOUT: float = 0.2
    LM_STUDIO_API_KEY: str | None = None

    LM_STUDIO_MODEL: str = "gemma-3-4b-it"

    DUCKDB_ENABLED: bool = True

    MOCK_SUPPORT_API_URL: str = "http://127.0.0.1:4010"
    MOCK_IDENTITY_API_URL: str = "http://127.0.0.1:4011"



settings = Settings()
