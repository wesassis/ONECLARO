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

    LM_STUDIO_URL: str = "http://localhost:1234"
    LM_STUDIO_TIMEOUT: int = 10

    DUCKDB_ENABLED: bool = True


settings = Settings()
