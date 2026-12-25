import asyncio
from datetime import time

from sqlalchemy import select

from app.db.base import Base
from app.db.session import AsyncSessionLocal, engine
from app.core.config import get_settings
from app.core.security import hash_pin
from app.models.entities import Service, StaffProfile, StaffSchedule, User
from app.models.enums import UserRole


SERVICES = [
    ("Korean Layered Flow", 40, "180.00", "Soft scissor-textured layered flow with natural drape, curtain fringe, and weightless volume."),
    ("High Skin Fade", 30, "150.00", "Crisp foil-shaver razor skin fade on sides with sharp symmetry and precision edge lineup."),
    ("Low Fade with Fringes", 35, "150.00", "Subtle low drop fade paired with textured messy forward fringe and temple blending."),
    ("Classic Low Taper", 30, "120.00", "Tailored neckline and sideburns taper preserving natural volume and shape on top."),
    ("Modern Spiky Texture", 30, "130.00", "Defined piecey texture styled upward with matte clay and graduated mid-fade contrast."),
    ("Executive Pompadour", 45, "180.00", "Sweeping high-volume classic pompadour with immaculate razor side parting and polish."),
    ("Messy Textured Quiff", 35, "150.00", "Effortless fingers-through brushed quiff with textured crown and tapered temple transition."),
    ("Textured French Crop", 30, "140.00", "Blunt horizontal micro-fringe with heavy point-cutting and high skin fade contrast."),
    ("Modern Curly Mullet", 45, "190.00", "Temple taper fade with defined cascading curls and dramatic length through the nape."),
    ("Trendy Wolf Cut", 50, "200.00", "Voluminous shaggy layers with shattered fringe and face-contouring textured silhouette."),
    ("Precision Buzz & Lineup", 20, "100.00", "Clean uniform clipper buzz cut finished with surgical straight-razor edge and beard blend."),
    ("Shaggy Layered Waves", 40, "170.00", "Casual relaxed scissor layers designed for wavy texture, effortless flow and feathering."),
    ("Low Fade High Top", 35, "160.00", "Sculpted high volume on top paired with a clean graduated low fade along sides."),
    ("Classic Mullet Flow", 40, "170.00", "Classic straight-hair mullet with feathered sideburns and full length back flow."),
    ("Volume Brush-Up Quiff", 35, "160.00", "Dense vertical lift with blow-dried front volume and tapered side profile."),
    ("Taper Fade with Messy Top", 35, "140.00", "Messy point-cut crown styling seamlessly blending into a tight temple and nape taper."),
]


HAIRSTYLE_IMAGES = {
    "Korean Layered Flow": "/hairstyles/Korean_layered_flow.jpg",
    "High Skin Fade": "/hairstyles/high_skin_fade.png",
    "Low Fade with Fringes": "/hairstyles/LowFade_fringes.jpg",
    "Classic Low Taper": "/hairstyles/Low_taper.jpg",
    "Modern Spiky Texture": "/hairstyles/spiky.png",
    "Executive Pompadour": "/hairstyles/pompadour.png",
    "Messy Textured Quiff": "/hairstyles/messy_quiff.png",
    "Textured French Crop": "/hairstyles/textured_crop.jpg",
    "Modern Curly Mullet": "/hairstyles/curly_mullet.jpg",
    "Trendy Wolf Cut": "/hairstyles/wolf.jpg",
    "Precision Buzz & Lineup": "/hairstyles/buzz.png",
    "Shaggy Layered Waves": "/hairstyles/shaggy.png",
    "Low Fade High Top": "/hairstyles/lowFade_highTop.jpg",
    "Classic Mullet Flow": "/hairstyles/mullet.jpg",
    "Volume Brush-Up Quiff": "/hairstyles/quiff.png",
    "Taper Fade with Messy Top": "/hairstyles/taperFade_messy.jpg",
}


async def ensure_hairstyle_images(session) -> None:
    services = (await session.scalars(select(Service))).all()
    changed = False
    for svc in services:
        if not svc.image_url and svc.name in HAIRSTYLE_IMAGES:
            svc.image_url = HAIRSTYLE_IMAGES[svc.name]
            changed = True
    if changed:
        await session.commit()


BEARD_SERVICES = [
    ("Short Stubble", 15, "100.00", "Clean, even short stubble trim with crisp neckline and cheek line detailing.", "/beards/short_stubble.png"),
    ("Goatee / Circle Beard", 20, "120.00", "Classic sculpted goatee and connected mustache with sharp razor edging.", "/beards/goatee.jpg"),
    ("Corporate Beard", 20, "130.00", "Neat, tapered short boxed beard shaped cleanly along the jawline and cheeks.", "/beards/corporate_beard.jpg"),
    ("Balbo Beard", 25, "140.00", "Disconnected trimmed mustache paired with a contoured chin beard and smooth cheeks.", "/beards/balbo_beard.png"),
    ("Full Tapered Beard", 25, "150.00", "Dense full beard sculpted into a sharp V-taper with blended sideburns and razor finish.", "/beards/full_tapered_beard.jpg"),
]


async def ensure_beard_services(session) -> None:
    existing_names = set(
        (await session.scalars(select(Service.name).where(Service.category == "Beard"))).all()
    )
    missing = [
        Service(
            name=name,
            duration_minutes=duration,
            price=price,
            description=description,
            image_url=image_url,
            category="Beard",
            is_active=True,
        )
        for name, duration, price, description, image_url in BEARD_SERVICES
        if name not in existing_names
    ]
    if missing:
        session.add_all(missing)
        await session.commit()


STAFF = [
    ("Aarav", "+919800001001", "Sharp fades, calm chair, detail-obsessed finish."),
    ("Rehan", "+919800001002", "Textured cuts, beards, and easy conversation."),
    ("Kabir", "+919800001003", "Classic barbering with fast, clean execution."),
]


async def seed() -> None:
    settings = get_settings()
    if settings.environment.lower() == "development":
        admin_pin = settings.initial_admin_pin or "1234"
        staff_pin = settings.initial_staff_pin or "1234"
    else:
        admin_pin = settings.initial_admin_pin
        staff_pin = settings.initial_staff_pin
        if admin_pin is None or staff_pin is None:
            raise RuntimeError("Set INITIAL_ADMIN_PIN and INITIAL_STAFF_PIN before seeding a non-development database")
    if not (admin_pin.isdigit() and len(admin_pin) == 4 and staff_pin.isdigit() and len(staff_pin) == 4):
        raise RuntimeError("Initial staff and admin PINs must each be exactly four digits")

    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as session:
        existing_service = await session.scalar(select(Service).limit(1))
        if existing_service is not None:
            await ensure_hairstyle_images(session)
            await ensure_beard_services(session)
            return

        services = [
            Service(
                name=name,
                duration_minutes=duration,
                price=price,
                description=description,
                image_url=HAIRSTYLE_IMAGES.get(name),
            )
            for name, duration, price, description in SERVICES
        ]
        services.extend(
            Service(
                name=name,
                duration_minutes=duration,
                price=price,
                description=description,
                image_url=image_url,
                category="Beard",
                is_active=True,
            )
            for name, duration, price, description, image_url in BEARD_SERVICES
        )
        session.add_all(services)
        await session.flush()

        admin = User(
            name="Owner Admin",
            phone_number="+919800000000",
            role=UserRole.ADMIN,
            pin_hash=hash_pin(admin_pin),
        )
        session.add(admin)

        staff_profiles: list[StaffProfile] = []
        for index, (name, phone, bio) in enumerate(STAFF):
            user = User(
                name=name,
                phone_number=phone,
                role=UserRole.STAFF,
                pin_hash=hash_pin(staff_pin),
            )
            profile = StaffProfile(
                user=user,
                bio=bio,
                specialties=[service.id for service in services if (index + services.index(service)) % 2 == 0],
            )
            staff_profiles.append(profile)
            session.add(profile)

        await session.flush()
        for profile in staff_profiles:
            for weekday in range(6):
                session.add(
                    StaffSchedule(
                        staff_id=profile.id,
                        day_of_week=weekday,
                        start_time=time(9, 0),
                        end_time=time(19, 0),
                    )
                )
                session.add(
                    StaffSchedule(
                        staff_id=profile.id,
                        day_of_week=weekday,
                        start_time=time(13, 0),
                        end_time=time(13, 30),
                        is_off=True,
                    )
                )
        await session.commit()


if __name__ == "__main__":
    asyncio.run(seed())
