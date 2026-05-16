import re

async def is_valid_email(email: str) -> bool:
    if not email:
        return False
    # Basic email regex
    pattern = r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$"
    return re.match(pattern, email) is not None
