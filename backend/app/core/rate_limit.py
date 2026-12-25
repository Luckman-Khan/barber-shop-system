import asyncio
from collections import defaultdict, deque
import time

from fastapi import HTTPException, Request, status


class SlidingWindowRateLimiter:
    """Simple in-memory per-process sliding-window rate limiter.

    Suitable for single-worker deployments. If scaling to multiple workers/replicas,
    back this with Redis so limits are shared across processes.
    """

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()
        self._last_prune = time.monotonic()

    async def check(self, key: str, limit: int, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        async with self._lock:
            if now - self._last_prune > 300:
                stale_keys = [
                    k for k, dq in self._hits.items() if not dq or dq[-1] < cutoff
                ]
                for k in stale_keys:
                    del self._hits[k]
                self._last_prune = now

            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please wait a moment and try again.",
                )
            bucket.append(now)

    def reset(self) -> None:
        self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    return request.client.host if request.client else "unknown"


def rate_limit(scope: str, limit: int, window_seconds: int):
    async def dependency(request: Request) -> None:
        ip = get_client_ip(request)
        await rate_limiter.check(f"{scope}:{ip}", limit=limit, window_seconds=window_seconds)

    return dependency
