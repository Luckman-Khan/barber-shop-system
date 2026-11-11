from uuid import uuid4

from jose import jwt

from app.core.config import get_settings
from app.core.security import create_access_token
from app.models.enums import UserRole


def test_create_access_token_encodes_sub_and_role() -> None:
    user_id = uuid4()
    token = create_access_token(user_id, UserRole.ADMIN)

    settings = get_settings()
    payload = jwt.decode(
        token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm]
    )

    assert payload["sub"] == str(user_id)
    assert payload["role"] == UserRole.ADMIN.value
    assert "exp" in payload
