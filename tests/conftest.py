import pytest
from src.oneclaro.db import async_engine

@pytest.fixture(autouse=True)
async def dispose_engine():
    yield
    await async_engine.dispose()
