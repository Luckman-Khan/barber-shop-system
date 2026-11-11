from app.services.notifications import NotificationService


def test_notification_service_action_links() -> None:
    service = NotificationService()
    token = "test-token-12345"
    links = service.action_links(token)

    assert "accept" in links
    assert "decline" in links
    assert f"/api/v1/appointments/actions/{token}/accept" in links["accept"]
    assert f"/api/v1/appointments/actions/{token}/decline" in links["decline"]
