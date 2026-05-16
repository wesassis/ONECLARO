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


settings = Settings()
