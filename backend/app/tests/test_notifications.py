from app.services.notifications import NotificationService


def test_notification_service_action_links() -> None:
    service = NotificationService()
    token = "test-token-12345"
    links = service.action_links(token)

    assert "accept" in links
    assert "decline" in links
    assert f"/api/v1/appointments/actions/{token}/accept" in links["accept"]
    assert f"/api/v1/appointments/actions/{token}/decline" in links["decline"]


def test_push_delivery_returns_disabled_when_unconfigured(monkeypatch) -> None:
    from app.core.config import Settings

    empty_settings = Settings(_env_file=None, vapid_public_key=None, vapid_private_key=None)
    monkeypatch.setattr("app.services.notifications.get_settings", lambda: empty_settings)
    service = NotificationService()
    assert service.push_configured is False
    result = service._deliver_single_push_sync(
        endpoint="https://fcm.googleapis.com/fcm/send/example",
        p256dh="BOrFakeKey",
        auth="FakeAuth",
        title="Test",
        body="Body",
        url="/dashboard",
        tag="test",
    )
    assert result == "disabled"
