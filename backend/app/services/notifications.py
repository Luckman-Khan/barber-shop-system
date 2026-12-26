import asyncio
from dataclasses import dataclass
from datetime import timedelta, timezone
import json
import logging
from uuid import UUID

import httpx
from pywebpush import WebPushException, webpush
from sqlalchemy import delete, or_, select

from app.core.config import get_settings
from app.db.session import AsyncSessionLocal
from app.models.entities import Appointment, PushSubscription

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

    @property
    def push_configured(self) -> bool:
        settings = get_settings()
        return bool(settings.vapid_public_key and settings.vapid_private_key)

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

    def _deliver_single_push_sync(
        self,
        *,
        endpoint: str,
        p256dh: str,
        auth: str,
        title: str,
        body: str,
        url: str,
        tag: str | None,
    ) -> str:
        settings = get_settings()
        if not settings.vapid_public_key or not settings.vapid_private_key:
            return "disabled"

        subscription_info = {
            "endpoint": endpoint,
            "keys": {"p256dh": p256dh, "auth": auth},
        }
        data = json.dumps(
            {
                "title": title,
                "body": body,
                "url": url,
                "tag": tag or "barber-alert",
            }
        )
        try:
            webpush(
                subscription_info=subscription_info,
                data=data,
                vapid_private_key=settings.vapid_private_key.strip(),
                vapid_claims={"sub": settings.vapid_subject},
                ttl=3600,
                timeout=10,
            )
            return "sent"
        except WebPushException as exc:
            status_code = getattr(exc.response, "status_code", None) if exc.response is not None else None
            if status_code in (404, 410):
                return "expired"
            logger.warning("Web push delivery failed (status=%s): %s", status_code, exc)
            return "failed"
        except Exception as exc:
            logger.warning("Unexpected web push error: %s", exc)
            return "failed"

    async def _deliver_to_subscriptions(
        self,
        subscriptions: list[PushSubscription],
        *,
        title: str,
        body: str,
        url: str,
        tag: str | None = None,
    ) -> tuple[int, list[UUID]]:
        if not subscriptions or not self.push_configured:
            return 0, []

        tasks = [
            asyncio.to_thread(
                self._deliver_single_push_sync,
                endpoint=sub.endpoint,
                p256dh=sub.p256dh,
                auth=sub.auth,
                title=title,
                body=body,
                url=url,
                tag=tag,
            )
            for sub in subscriptions
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        sent = 0
        expired_ids: list[UUID] = []
        for sub, res in zip(subscriptions, results):
            if res == "sent":
                sent += 1
            elif res == "expired":
                expired_ids.append(sub.id)
        return sent, expired_ids

    async def safe_push_to_staff(
        self,
        *,
        staff_id: UUID,
        title: str,
        body: str,
        url: str = "/dashboard",
        tag: str | None = None,
    ) -> None:
        if not self.push_configured:
            return
        try:
            async with AsyncSessionLocal() as session:
                subs = list(
                    await session.scalars(
                        select(PushSubscription).where(
                            or_(
                                PushSubscription.staff_id == staff_id,
                                PushSubscription.role == "ADMIN",
                            )
                        )
                    )
                )
                _, expired_ids = await self._deliver_to_subscriptions(
                    subs, title=title, body=body, url=url, tag=tag
                )
                if expired_ids:
                    await session.execute(
                        delete(PushSubscription).where(PushSubscription.id.in_(expired_ids))
                    )
                    await session.commit()
        except Exception:
            logger.exception("Failed to send staff web push for staff_id=%s", staff_id)

    async def safe_push_to_customer(
        self,
        *,
        customer_id: UUID | None,
        phone_number: str | None,
        title: str,
        body: str,
        url: str = "/my-bookings",
        tag: str | None = None,
    ) -> None:
        if not self.push_configured:
            return
        conditions = []
        if customer_id is not None:
            conditions.append(PushSubscription.user_id == customer_id)
        if phone_number:
            conditions.append(PushSubscription.phone_number == phone_number)
        if not conditions:
            return
        try:
            async with AsyncSessionLocal() as session:
                subs = list(
                    await session.scalars(
                        select(PushSubscription).where(or_(*conditions))
                    )
                )
                _, expired_ids = await self._deliver_to_subscriptions(
                    subs, title=title, body=body, url=url, tag=tag
                )
                if expired_ids:
                    await session.execute(
                        delete(PushSubscription).where(PushSubscription.id.in_(expired_ids))
                    )
                    await session.commit()
        except Exception:
            logger.exception("Failed to send customer web push")

    async def send_test_push(
        self,
        *,
        endpoint: str | None = None,
        user_id: UUID | None = None,
    ) -> tuple[int, int]:
        if not self.push_configured:
            return 0, 0
        conditions = []
        if endpoint:
            conditions.append(PushSubscription.endpoint == endpoint)
        if user_id is not None:
            conditions.append(PushSubscription.user_id == user_id)
        if not conditions:
            return 0, 0
        async with AsyncSessionLocal() as session:
            subs = list(
                await session.scalars(
                    select(PushSubscription).where(or_(*conditions))
                )
            )
            sent, expired_ids = await self._deliver_to_subscriptions(
                subs,
                title="Blade & Chair — Alerts Active",
                body="Background push notifications are working on this device.",
                url="/dashboard",
                tag="test-alert",
            )
            if expired_ids:
                await session.execute(
                    delete(PushSubscription).where(PushSubscription.id.in_(expired_ids))
                )
                await session.commit()
            return sent, len(expired_ids)


notification_service = NotificationService()
