# Barber Shop Management & Booking System

Full-stack barber booking system with:

- FastAPI, Pydantic v2, async SQLAlchemy 2.0, Alembic
- PostgreSQL with UTC timestamps and transactional overlap checks
- Next.js App Router, TypeScript, Tailwind CSS, Lucide, shadcn-style owned UI components
- TanStack Query customer booking and staff dashboard flows
- One-time action tokens for frictionless accept/decline links
- Mockable WhatsApp/web-push notification service

## Structure

```text
backend/   FastAPI API, models, migrations, seed data, tests
frontend/  Next.js customer booking wizard and dashboard
```

## Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
docker compose -f ..\docker-compose.yml up -d
alembic upgrade head
python -m app.db.seed
uvicorn app.main:app --reload
```

The seed creates:

- Admin: `+15550000000`
- Staff: `+15550001001`, `+15550001002`, `+15550001003`

Staff and owners sign in at `/login` using their registered phone number and a four-digit PIN. In development, the seed defaults both initial PINs to `1234`; set `INITIAL_ADMIN_PIN` and `INITIAL_STAFF_PIN` in `backend/.env` before seeding to override them.

For an existing database, set or reset a staff/owner PIN with:

```powershell
python -m app.db.set_pin --phone "+15550001001" --pin 1234
```

Customers do not need an account. They book with a name, phone number, barber, and service; the API permits only one pending or confirmed booking per phone number.

## Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open:

- Customer booking: `http://localhost:3000`
- Dashboard: `http://localhost:3000/dashboard`

Optional `.env.local`:

```text
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_USE_MOCKS=false
```

## API Highlights

- `GET /api/v1/services`
- `GET /api/v1/staff`
- `GET /api/v1/availability?staff_id={id}&service_id={id}&date={YYYY-MM-DD}`
- `POST /api/v1/appointments/book`
- `POST /api/v1/appointments/actions/{token}/accept`
- `POST /api/v1/appointments/actions/{token}/decline`
- `GET /api/v1/admin/dashboard/daily-schedule?date={YYYY-MM-DD}`
- `PATCH /api/v1/admin/appointments/{id}/status`

## Verification

```powershell
cd backend
pytest

cd ..\frontend
npm run lint
npm run build
```
