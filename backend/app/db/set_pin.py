import argparse
import asyncio

from sqlalchemy import select

from app.core.security import hash_pin
from app.db.session import AsyncSessionLocal
from app.models.entities import User
from app.models.enums import UserRole


async def set_pin(phone_number: str, pin: str) -> None:
    if not pin.isdigit() or len(pin) != 4:
        raise ValueError("PIN must be exactly four digits")

    async with AsyncSessionLocal() as session:
        user = await session.scalar(select(User).where(User.phone_number == phone_number).with_for_update())
        if user is None or user.role not in {UserRole.ADMIN, UserRole.STAFF}:
            raise ValueError("No staff or admin account exists for that phone number")
        user.pin_hash = hash_pin(pin)
        user.pin_failed_attempts = 0
        user.pin_locked_until = None
        await session.commit()


def main() -> None:
    parser = argparse.ArgumentParser(description="Set a four-digit staff or admin PIN")
    parser.add_argument("--phone", required=True, help="Registered staff/admin phone number")
    parser.add_argument("--pin", required=True, help="New four-digit PIN")
    args = parser.parse_args()
    asyncio.run(set_pin(args.phone, args.pin))


if __name__ == "__main__":
    main()
