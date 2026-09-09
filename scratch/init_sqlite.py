import sys
sys.path.insert(0, ".")
import asyncio
import os
from sqlalchemy.ext.asyncio import create_async_engine
from src.oneclaro.models import Base

async def init():
    db_url = "sqlite+aiosqlite:///./oneclaro_dev.db"
    engine = create_async_engine(db_url)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await engine.dispose()
    print("SQLite database initialized successfully.")

if __name__ == "__main__":
    asyncio.run(init())
