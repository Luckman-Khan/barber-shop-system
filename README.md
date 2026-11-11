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

For a local admin token:

```powershell
Invoke-RestMethod -Method Post "http://localhost:8000/api/v1/auth/dev-token?phone_number=+15550000000"
```

Save the returned token in browser local storage as `barber_admin_token` to use live authenticated dashboard calls. Without it, the frontend falls back to realistic mock data unless `NEXT_PUBLIC_USE_MOCKS=false`.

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
NEXT_PUBLIC_USE_MOCKS=true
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
