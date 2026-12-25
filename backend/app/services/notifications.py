from dataclasses import dataclass
from datetime import timedelta, timezone
import logging

import httpx

from app.core.config import get_settings
from app.models.entities import Appointment
from app.models.enums import AppointmentStatus

logger = logging.getLogger(__name__)
IST = timezone(timedelta(hours=5, minutes=30))


@dataclass(frozen=True)
class NotificationPayload:
    channel: str
    recipient: str
    title: str
    body: str
    actions: dict[str, str] | None = None


class NotificationService:
    def __init__(self) -> None:
        self.settings = get_settings()

    def action_links(self, token: str) -> dict[str, str]:
        base_url = str(self.settings.public_api_base_url).rstrip("/")
        return {
            "accept": f"{base_url}/api/v1/appointments/actions/{token}/accept",
            "decline": f"{base_url}/api/v1/appointments/actions/{token}/decline",
        }

    async def dispatch_staff_request(self, appointment: Appointment) -> NotificationPayload:
        assert appointment.action_token is not None
        start_ist = appointment.start_time.astimezone(IST)
        formatted_start = start_ist.strftime("%b %d, %I:%M %p").replace(" 0", " ")
        service_names = (
            " + ".join(s.name for s in appointment.services)
            if appointment.services
            else appointment.service.name
        )
        payload = NotificationPayload(
            channel="whatsapp",
            recipient=appointment.staff.user.phone_number,
            title="New booking request",
            body=(
                f"{appointment.customer.name} requested {service_names} "
                f"at {formatted_start}."
            ),
            actions=self.action_links(appointment.action_token),
        )
        await self._send_whatsapp(payload)
        return payload

    async def dispatch_customer_update(self, appointment: Appointment) -> NotificationPayload:
        payload = NotificationPayload(
            channel="web-push",
            recipient=appointment.customer.phone_number,
            title="Appointment updated",
            body=f"Your appointment is now {appointment.status.value.lower()}.",
        )
        await self._send_web_push(payload)
        return payload

    async def _send_whatsapp(self, payload: NotificationPayload) -> None:
        if not self.settings.notifications_enabled or not self.settings.whatsapp_cloud_api_url:
            return
        headers = {"Authorization": f"Bearer {self.settings.whatsapp_access_token}"}
        action_text = ""
        if payload.actions:
            action_text = "\n" + "\n".join(
                f"{label.capitalize()}: {url}" for label, url in payload.actions.items()
            )
        data = {
            "messaging_product": "whatsapp",
            "to": payload.recipient,
            "type": "text",
            "text": {"body": f"{payload.title}\n{payload.body}{action_text}"},
        }
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                self.settings.whatsapp_cloud_api_url, headers=headers, json=data
            )
            response.raise_for_status()

    async def safe_dispatch_staff_request(self, appointment: Appointment) -> None:
        try:
            await self.dispatch_staff_request(appointment)
        except Exception:
            logger.exception("Failed to dispatch staff notification for appointment %s", appointment.id)

    async def safe_dispatch_customer_update(self, appointment: Appointment) -> None:
        try:
            await self.dispatch_customer_update(appointment)
        except Exception:
            logger.exception("Failed to dispatch customer update for appointment %s", appointment.id)

    async def _send_web_push(self, payload: NotificationPayload) -> None:
        if not self.settings.notifications_enabled:
            return


notification_service = NotificationService()
