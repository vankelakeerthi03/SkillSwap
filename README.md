# SkillSwap — Learn, Teach & Grow Together

> *"Your Skills Are Someone Else's Opportunity."*  
> *"Learn Without Money. Teach Without Limits."*

SkillSwap is a free peer-to-peer skill-sharing and mentorship platform built with **React + Vite + Tailwind CSS + Framer Motion** on the frontend and **Django + Django REST Framework + Django Channels (ASGI/Daphne) + PostgreSQL + Redis** on the backend.

## Architecture Overview

```
skillswap/
├── backend/
│   ├── config/          # Django settings, ASGI entrypoint, root URLs
│   ├── accounts/        # Phase 1: Custom User, JWT auth, email verification, password reset
│   ├── profiles/        # Phase 2: Extended profiles, availability & privacy
│   ├── skills/          # Phase 2: Skill categories & user teaching/learning skills
│   ├── matching/        # Phase 3: Smart skill matching engine
│   ├── skill_requests/  # Phase 3–4: Broadcast requests & atomic first-accept-wins
│   ├── bookings/        # Phase 4: Slot management & double-booking prevention
│   ├── connections/     # Phase 5: Peer connections & blocking
│   ├── messaging/       # Phase 5: WhatsApp-like WebSocket chat
│   ├── calls/           # Phase 6–7: WebRTC voice, video & live learning room signaling
│   ├── notifications/   # Phase 8: Real-time notification center
│   ├── reviews/         # Phase 8: Ratings & session feedback
│   ├── credits/         # Phase 8: Skill exchange credit ledger
│   └── administration/  # Phase 9: RBAC admin & moderation
└── frontend/
    └── src/
        ├── components/
        ├── pages/
        ├── layouts/
        ├── hooks/
        ├── context/
        ├── services/
        ├── routes/
        ├── assets/
        ├── styles/
        └── utils/
```

## Current Build Status

- **Phase 1 (Complete):** Project setup, ASGI + PostgreSQL + Redis architecture, bespoke responsive landing page with real DB statistics, JWT authentication (register with optional avatar upload, login, logout token blacklisting, refresh rotation, email verification, forgot/reset password), and protected dashboard shell.
- **Phases 2–10:** Queued pending approval before each major phase.

## Local Run Commands

### 1. Start PostgreSQL & Redis
```bash
sudo service postgresql start
sudo service redis-server start
```

### 2. Backend (Django ASGI via Daphne)
```bash
cd /home/antigravity/skillswap/backend
cp .env.example .env   # Already pre-configured for local dev
./venv/bin/python manage.py migrate
./venv/bin/python manage.py test accounts
./venv/bin/daphne -b 0.0.0.0 -p 8000 config.asgi:application
```

### 3. Frontend (React + Vite)
```bash
cd /home/antigravity/skillswap/frontend
npm run dev
```

## External Services Required for Production

- **PostgreSQL 16+**: Managed relational DB for atomic locking (`select_for_update`) and constraints.
- **Redis 7+**: Django Channels layer for real-time WebSocket broadcasts.
- **SMTP Email Provider**: Set `EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend` and credentials in `.env` (local dev uses Django's console email backend).
- **STUN / TURN Server** (Phases 6–7): Required for reliable WebRTC audio/video calls across symmetric NATs (`TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`).
- **Cloud Object Storage** (S3 / Cloudflare R2 / Cloudinary): Recommended for avatars and chat attachments in production.
- **HTTPS**: Mandatory in production for WebRTC camera/microphone access and secure cookies.
