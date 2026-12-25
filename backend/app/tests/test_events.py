import asyncio
import json

import pytest

from app.core.events import EventHub


@pytest.mark.asyncio
async def test_event_hub_publishes_non_pii_event() -> None:
    hub = EventHub()
    stream = hub.subscribe()

    # First yield is the SSE connected comment
    initial = await stream.__anext__()
    assert initial.startswith(": connected")

    await hub.publish("booking_created", staff_id="staff-1", appointment_id="appt-1")
    message = await asyncio.wait_for(stream.__anext__(), timeout=2)
    assert message.startswith("data: ")
    payload = json.loads(message[len("data: "):].strip())
    assert payload["type"] == "booking_created"
    assert payload["staff_id"] == "staff-1"
    assert payload["appointment_id"] == "appt-1"
    assert "phone" not in payload
    assert "email" not in payload
    await stream.aclose()
