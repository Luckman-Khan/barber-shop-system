import pytest
from fastapi import HTTPException

from app.core.rate_limit import SlidingWindowRateLimiter


@pytest.mark.asyncio
async def test_rate_limiter_enforces_limit() -> None:
    limiter = SlidingWindowRateLimiter()
    await limiter.check("test:127.0.0.1", limit=2, window_seconds=60)
    await limiter.check("test:127.0.0.1", limit=2, window_seconds=60)

    with pytest.raises(HTTPException) as exc_info:
        await limiter.check("test:127.0.0.1", limit=2, window_seconds=60)
    assert exc_info.value.status_code == 429

    # Different key is independent
    await limiter.check("test:10.0.0.1", limit=2, window_seconds=60)
