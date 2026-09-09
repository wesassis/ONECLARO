import pytest
from src.email_validator import is_valid_email

@pytest.mark.unit
@pytest.mark.anyio
async def test_valid_email():
    assert await is_valid_email("test@example.com") is True

@pytest.mark.unit
@pytest.mark.anyio
async def test_invalid_email_missing_at():
    assert await is_valid_email("testexample.com") is False

@pytest.mark.unit
@pytest.mark.anyio
async def test_invalid_email_missing_domain():
    assert await is_valid_email("test@") is False
