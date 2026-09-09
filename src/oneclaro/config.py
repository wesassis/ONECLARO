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

    # OpenRouter AI Configuration (Primary)
    OPENROUTER_API_KEY: str | None = None
    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"
    OPENROUTER_MODEL: str = "qwen/qwen-2.5-7b-instruct"
    OPENROUTER_TIMEOUT: float = 8.0

    # Backwards compatibility / alias settings
    LM_STUDIO_URL: str = "https://openrouter.ai/api/v1"
    LM_STUDIO_TIMEOUT: float = 8.0
    LM_STUDIO_API_KEY: str | None = None
    LM_STUDIO_MODEL: str = "qwen/qwen-2.5-7b-instruct"

    DUCKDB_ENABLED: bool = False

    MOCK_SUPPORT_API_URL: str = "http://127.0.0.1:4010"
    MOCK_IDENTITY_API_URL: str = "http://127.0.0.1:4011"



settings = Settings()
