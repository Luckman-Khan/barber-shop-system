import asyncio
from collections.abc import AsyncIterator
from datetime import datetime, timezone
import json
from typing import Any


class EventHub:
    """Lightweight in-memory SSE broadcaster for cross-device cache invalidation.

    Events carry only non-PII signals (type, IDs, timestamp). Clients then re-fetch
    authorized data from the regular REST endpoints.
    """

    def __init__(self) -> None:
        self._subscribers: set[asyncio.Queue[dict[str, Any]]] = set()
        self._lock = asyncio.Lock()

    async def subscribe(self) -> AsyncIterator[str]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=64)
        async with self._lock:
            self._subscribers.add(queue)
        try:
            # Initial keepalive comment so proxies flush headers immediately
            yield ": connected\n\n"
            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=25.0)
                    yield f"data: {json.dumps(event)}\n\n"
                except TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            async with self._lock:
                self._subscribers.discard(queue)

    async def publish(
        self,
        event_type: str,
        *,
        staff_id: str | None = None,
        appointment_id: str | None = None,
    ) -> None:
        payload: dict[str, Any] = {
            "type": event_type,
            "ts": datetime.now(timezone.utc).isoformat(),
        }
        if staff_id is not None:
            payload["staff_id"] = staff_id
        if appointment_id is not None:
            payload["appointment_id"] = appointment_id

        async with self._lock:
            subscribers = list(self._subscribers)

        for queue in subscribers:
            if queue.full():
                try:
                    queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                queue.put_nowait(payload)
            except asyncio.QueueFull:
                pass


event_hub = EventHub()
