import time
from typing import Any

from fastapi import HTTPException, status
import httpx
from jose import JWTError, jwt

from app.core.config import get_settings

GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")
JWKS_CACHE_TTL_SECONDS = 3600

_jwks_cache: dict[str, Any] = {"keys": None, "expires_at": 0.0}


async def _fetch_google_jwks(force_refresh: bool = False) -> list[dict[str, Any]]:
    now = time.monotonic()
    if (
        not force_refresh
        and _jwks_cache["keys"] is not None
        and now < float(_jwks_cache["expires_at"])
    ):
        return _jwks_cache["keys"]

    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.get(GOOGLE_JWKS_URL)
        response.raise_for_status()
        data = response.json()

    keys = data.get("keys")
    if not isinstance(keys, list) or not keys:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve Google signing keys.",
        )
    _jwks_cache["keys"] = keys
    _jwks_cache["expires_at"] = now + JWKS_CACHE_TTL_SECONDS
    return keys


async def verify_google_id_token(id_token: str) -> dict[str, Any]:
    settings = get_settings()
    if not settings.google_client_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Sign-In is not configured on the server (missing GOOGLE_CLIENT_ID).",
        )

    try:
        header = jwt.get_unverified_header(id_token)
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google credential token.",
        ) from exc

    kid = header.get("kid")
    if not kid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google token is missing key identifier.",
        )

    keys = await _fetch_google_jwks()
    jwk = next((k for k in keys if k.get("kid") == kid), None)
    if jwk is None:
        keys = await _fetch_google_jwks(force_refresh=True)
        jwk = next((k for k in keys if k.get("kid") == kid), None)
    if jwk is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google signing key not found.",
        )

    try:
        claims = jwt.decode(
            id_token,
            jwk,
            algorithms=["RS256"],
            audience=settings.google_client_id,
            options={"verify_iss": False},
        )
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google Sign-In token verification failed.",
        ) from exc

    if claims.get("iss") not in GOOGLE_ISSUERS:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google token issuer.",
        )
    if not claims.get("email") or not claims.get("email_verified"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google account email must be verified.",
        )
    if not claims.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google token is missing subject identifier.",
        )

    return claims
