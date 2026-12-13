# 🎟️ Event Ticket Booking System

[![CI](https://github.com/Abhishek30007/incubyte_assignment/actions/workflows/ci.yml/badge.svg)](https://github.com/Abhishek30007/incubyte_assignment/actions/workflows/ci.yml)

Full-stack event ticketing app built test-first for the Incubyte TDD Kata.
**Live demo:** https://abhishek-tickets.vercel.app (API: https://abhishek-tickets-api.vercel.app/api/health) · **Test report:** [docs/test-report/SUMMARY.md](docs/test-report/SUMMARY.md)

## Overview

Organisers publish upcoming events (concerts, conferences, sports, theatre, comedy, festivals) with a limited number of seats; attendees register, search and filter upcoming events, book tickets and cancel them while the event hasn't started. Users browse, book and cancel their own bookings; admins also create, edit and delete events and add seats. The API never oversells, snapshots the price on every booking and enforces who can do what.

## Highlights

- **Overbooking-safe booking**: the seat check and decrement are one conditional `UPDATE … WHERE seats_available >= $tickets AND starts_at > $now` inside the booking transaction ([HLD §4.1](docs/HLD.md#41-booking-br-2-br-3-br-4)); tested with 20 concurrent requests racing for 10 seats and with two users racing for the last seat. Double-cancel is prevented with a row lock.
- **Every business rule covered by named tests**: all 48 acceptance criteria BR-1.1 … BR-8.4 in the [PRD](docs/PRD.md#7-business-rules) are referenced by backend tests ([traceability](docs/PRD.md#10-traceability)).
- **Strict red → green → refactor history**: 45 `test: … (red)` commits, each followed by its `(green)` commit, plus refactor commits where useful.
- **Role-based access** (`user` / `admin`) with JWT (HS256, 24 h); admins can only be created by the seed script, never through the API.
- **Accessible, responsive SPA**: axe (WCAG 2.1 A/AA) finds no violations on the main pages; 1 → 2 → 3 column grid from 360 px to desktop.
- **473 tests passing**: 252 backend (99.76 % line coverage), 202 frontend, 19 end-to-end.

## Tech stack

| Layer | Tech |
|---|---|
| Backend | Node.js, TypeScript, Express 5, PostgreSQL (`pg`, plain parameterised SQL), node-pg-migrate, zod, JWT (`jsonwebtoken`), bcrypt, helmet, cors |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router 7 |
| Testing | Jest + Supertest (against real PostgreSQL), Vitest + React Testing Library + MSW, Playwright + @axe-core/playwright |
| Tooling | Docker Compose (PostgreSQL 16), GitHub Actions, ESLint, Prettier |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    SPA["React SPA<br/>pages → components → hooks → api client"]
  end
  subgraph API["Express API"]
    MW["middleware<br/>helmet · cors · 10 kb body limit<br/>authenticate · requireRole"]
    R[routes] --> C["controllers<br/>(zod at the boundary)"] --> S["services<br/>(business rules, injected Clock)"] --> Repo["repositories<br/>(parameterised SQL)"]
  end
  DB[("PostgreSQL<br/>users · events · bookings")]
  SPA -- "JSON + Bearer JWT" --> MW --> R
  Repo --> DB
```

Design docs: [PRD](docs/PRD.md) (requirements, business rules, acceptance criteria) · [HLD](docs/HLD.md) (layering, schema, concurrency design, API contract, testing strategy) · [CLAUDE.md](CLAUDE.md) (rules the AI agent worked under).

## Business rules → tests

All paths are under `backend/tests/integration/` unless noted. Test names carry the acceptance-criterion IDs (e.g. `BR-2.13`).

| Rule | Acceptance criteria | Where it's tested |
|---|---|---|
| Unique event code | BR-1.1 – BR-1.6 | `events.create.test.ts`, `events.update.test.ts` |
| Ticket count (whole number ≥ 1, ≤ seats; seats unchanged on rejection) | BR-2.1 – BR-2.14 | `bookings.create.test.ts`, `bookings.concurrency.test.ts` |
| No past events | BR-3.1 – BR-3.7 | `bookings.create.test.ts`, `events.create.test.ts`, `events.update.test.ts`, `events.list.test.ts`, `events.search.test.ts` |
| Booking record (price snapshot, timestamp, status) | BR-4.1 – BR-4.4 | `bookings.create.test.ts` |
| Cancellation (owner only, before start, once, seats returned) | BR-5.1 – BR-5.7 | `bookings.cancel.test.ts`, `bookings.concurrency.test.ts` |
| Role enforcement (derived) | BR-6.1 – BR-6.3 | `events.*.test.ts`, `auth.register.test.ts`, `backend/tests/unit/middleware/requireRole.test.ts` |
| Event deletion (derived) | BR-7.1 – BR-7.3 | `events.delete.test.ts` |
| Add seats (derived) | BR-8.1 – BR-8.4 | `events.addSeats.test.ts` |

Frontend requirements FE-1 … FE-9 are traced to their component, page and e2e tests in [PRD §10](docs/PRD.md#10-traceability).

## Getting started (local)

### Prerequisites

Node.js 22 (developed and tested with 22.13), npm, Docker.

### 1. Clone & start Postgres

```bash
git clone https://github.com/Abhishek30007/incubyte_assignment.git
cd incubyte_assignment
docker compose up -d postgres   # only Postgres: postgres:16 on :5432 with tickets_dev, tickets_test and tickets_e2e
```

### 2. Backend

```bash
cd backend
cp .env.example .env        # set JWT_SECRET (≥ 32 chars), ADMIN_EMAIL, ADMIN_PASSWORD
npm install
npm run migrate up
npm run seed:admin          # creates (or updates) the admin from ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev                 # http://localhost:4000  (GET /api/health → { "status": "ok" })
```

Backend environment (`backend/.env`):

| Variable | Required | Default / example | Purpose |
|---|---|---|---|
| `DATABASE_URL` | yes | `postgres://tickets:tickets@localhost:5432/tickets_dev` | App database |
| `JWT_SECRET` | yes | ≥ 32 random chars (the API refuses to start otherwise) | Signs JWTs |
| `CORS_ORIGIN` | yes | `http://localhost:5173` | Only origin allowed by CORS |
| `PORT` | no | `4000` | API port |
| `JWT_EXPIRES_IN` | no | `24h` | Token lifetime |
| `BCRYPT_COST` | no | `10` | Password hashing cost (4–15) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for `seed:admin` | — | Admin account to create/update |
| `DATABASE_URL_TEST` | tests | `postgres://tickets:tickets@localhost:5432/tickets_test` | Database used by Jest |

### 3. Frontend

```bash
cd frontend
cp .env.example .env.local  # VITE_API_URL=http://localhost:4000
npm install
npm run dev                 # http://localhost:5173
```

### Default accounts

Admin: the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you set in `backend/.env` (then run `npm run seed:admin`). Users: register through the UI. There is no way to become admin through the API.

## Run with Docker

Runs PostgreSQL, the API and the production build of the SPA (served by nginx) with one command; no local Node needed.

```bash
docker compose up --build -d             # postgres :5432, api :4000 (runs migrations on start), web :8080
docker compose exec api npm run seed:admin
```

Then open **http://localhost:8080** and log in with the admin account.

- **Credentials:** without a root `.env`, the compose file uses local-only defaults: admin `admin@example.com` / `change-me-admin-password`, plus a built-in development JWT secret. To use your own, create a `.env` next to `docker-compose.yml` (git-ignored) with `JWT_SECRET` (≥ 32 chars), `ADMIN_EMAIL` and `ADMIN_PASSWORD` before `docker compose up`. Don't use the defaults anywhere public.
- **Shared with local dev:** the API container uses the same `tickets_dev` database and ports (4000, 5432) as the local setup above, so stop `npm run dev` first. Seeding updates an existing admin with the same email.
- **Stop:** `docker compose down` (add `-v` to also delete the database volume).

## Deployment

The live demo runs on Vercel as two projects built from this repo, with a free Neon Postgres database:

- **API** (`backend/`, project `incubyte-tickets-api`): Vercel runs the Express app from `backend/api/index.ts` as a Function, and `backend/vercel.json` routes every path to it. The build command is `npm run migrate up && npm run seed:admin`, so every deploy applies pending migrations and upserts the admin. Env vars: `DATABASE_URL` (from the Neon integration), `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_COST`, `CORS_ORIGIN` (the frontend URL), `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
- **Frontend** (`frontend/`, project `incubyte-tickets`): Vite static build with `VITE_API_URL` set to the API URL. `frontend/vercel.json` rewrites every path to `index.html` so deep links survive a refresh.

Pushes to `main` deploy both projects.

## Running tests

```bash
cd backend && npm test             # unit + integration, against tickets_test (needs `docker compose up -d postgres`)
cd backend && npm run test:coverage   # same, enforcing ≥ 90 % line coverage
cd frontend && npm test            # Vitest + React Testing Library + MSW
cd e2e && npm install && npx playwright install chromium && npm test
                                   # full stack: migrates tickets_e2e, starts the API on :4100
                                   # and a production build on :4173 (doesn't touch the dev servers)
npm run test:report                # (repo root) all suites + HTML reports into docs/test-report/
```

Lint and typecheck: `npm run lint` and `npm run typecheck` in `backend/` and `frontend/` (both run in CI). README screenshots are regenerated with `cd e2e && npm run screenshots`.

## Test report

From [docs/test-report/SUMMARY.md](docs/test-report/SUMMARY.md), generated by `npm run test:report`:

| Suite | Tool | Files | Tests | Passed | Failed |
|---|---|---:|---:|---:|---:|
| Backend unit + integration | Jest + Supertest (real PostgreSQL) | 22 | 252 | 252 | 0 |
| Frontend components + pages | Vitest + React Testing Library + MSW | 19 | 202 | 202 | 0 |
| End-to-end (incl. axe + responsive) | Playwright (Chromium) | 5 | 19 | 19 | 0 |
| **All** | | | **473** | **473** | **0** |

| Coverage | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| Backend (threshold: lines ≥ 90 %) | 97.97 % | 90.25 % | 99.28 % | 99.76 % |
| Frontend | 98.89 % | 97.37 % | 97.92 % | 99.29 % |

![Backend coverage report](docs/test-report/backend-coverage.png)

HTML reports: [backend coverage](docs/test-report/backend-coverage/index.html) · [frontend coverage](docs/test-report/frontend-coverage/index.html) · [Playwright report](docs/test-report/e2e-report/index.html)

## API reference

All bodies are JSON; protected endpoints need `Authorization: Bearer <token>`. Errors use one shape: `{ "error": { "code", "message", "details"? } }` (codes in [PRD §5.1](docs/PRD.md#51-error-codes)). Money is integer paise; times are ISO-8601 UTC. Full contract and DTO shapes: [HLD §5](docs/HLD.md#5-api-contract), [PRD §6](docs/PRD.md#6-functional-requirements-per-endpoint).

| Method | Path | Auth | Role | Body | Success | Errors |
|---|---|---|---|---|---|---|
| POST | `/api/auth/register` | – | – | `{ name, email, password }` | 201 `{ token, user }` | 422, 409 `EMAIL_TAKEN` |
| POST | `/api/auth/login` | – | – | `{ email, password }` | 200 `{ token, user }` | 422, 401 `INVALID_CREDENTIALS` |
| GET | `/api/events` | ✅ | any | – | 200 `{ events }` (upcoming, by start) | 401 |
| GET | `/api/events/search` | ✅ | any | query: `name, venue, category, from, to, minPricePaise, maxPricePaise` | 200 `{ events }` | 401, 422 |
| POST | `/api/events` | ✅ | admin | `{ code, name, venue, category, startsAt, pricePaise, seatsAvailable }` | 201 event | 401, 403, 422 (`EVENT_IN_PAST`), 409 `DUPLICATE_EVENT_CODE` |
| PUT | `/api/events/:id` | ✅ | admin | `{ code, name, venue, category, startsAt, pricePaise }` | 200 event | 401, 403, 404, 422, 409 (`EVENT_STARTED`, `DUPLICATE_EVENT_CODE`) |
| DELETE | `/api/events/:id` | ✅ | admin | – | 204 | 401, 403, 404, 409 `EVENT_HAS_BOOKINGS` |
| POST | `/api/events/:id/book` | ✅ | any | `{ tickets }` | 201 `{ booking, seatsAvailable }` | 401, 404, 422, 409 (`EVENT_STARTED`, `INSUFFICIENT_SEATS`) |
| POST | `/api/events/:id/add-seats` | ✅ | admin | `{ seats }` (1–100,000) | 200 event | 401, 403, 404, 422 (`SEAT_LIMIT_EXCEEDED`), 409 `EVENT_STARTED` |
| GET | `/api/bookings/me` | ✅ | any | – | 200 `{ bookings }` (newest first) | 401 |
| POST | `/api/bookings/:id/cancel` | ✅ | owner | – | 200 `{ booking, seatsAvailable }` | 401, 404 `BOOKING_NOT_FOUND`, 409 (`BOOKING_ALREADY_CANCELLED`, `EVENT_STARTED`) |
| GET | `/api/health` | – | – | – | 200 `{ status: "ok" }` | – |

## Screenshots

| | |
|---|---|
| **Login**<br/>![Login](docs/screenshots/login.png) | **Events + filters**<br/>![Events with a price filter](docs/screenshots/events.png) |
| **Booking dialog**<br/>![Booking dialog](docs/screenshots/book.png) | **My bookings**<br/>![My bookings](docs/screenshots/bookings.png) |
| **Admin (edit, add seats, delete)**<br/>![Admin edit page](docs/screenshots/admin.png) | **Mobile (360 px)**<br/>![Mobile dashboard](docs/screenshots/mobile.png) |

## Project structure

```
.
├── backend/                 Express API
│   ├── migrations/          SQL migrations (node-pg-migrate)
│   ├── src/
│   │   ├── app.ts           buildApp({ pool, clock, config }) — wiring
│   │   ├── server.ts        entrypoint
│   │   ├── config/          env validation (zod)
│   │   ├── routes/ → controllers/ → services/ → repositories/
│   │   ├── middleware/      authenticate, requireRole, errors, JSON/body-size handling
│   │   ├── domain/          types, AppError factories, Clock
│   │   ├── validation/      zod schemas
│   │   ├── security/        JWT + bcrypt
│   │   └── scripts/         seed:admin
│   └── tests/               unit/ and integration/ (Jest + Supertest, real PostgreSQL)
├── frontend/                React SPA
│   └── src/
│       ├── api/             fetch client + typed endpoints
│       ├── auth/            AuthContext (token in localStorage)
│       ├── routes/          RequireAuth, RequireAdmin
│       ├── pages/           Login, Register, Dashboard, MyBookings, AdminEventForm, NotFound
│       ├── components/      EventCard, SearchFilters, BookingDialog, ConfirmDialog, Toast, …
│       ├── hooks/ · lib/    data hooks; money/time/validation helpers
│       └── **/__tests__/    Vitest + RTL tests next to the code
├── e2e/                     Playwright specs (auth, booking, admin, a11y, responsive) + screenshot capture
├── docs/                    PRD.md, HLD.md, test-report/, screenshots/
├── docker/initdb/           creates tickets_test and tickets_e2e
├── scripts/test-report.mjs  npm run test:report
├── prompts/                 AI chat history
├── .github/workflows/ci.yml
├── docker-compose.yml
└── CLAUDE.md                agent rules (TDD, commits, user sections)
```

## My AI Usage

### Tools

- **Claude Code** (Anthropic, Claude Opus): primary coding agent in the terminal, working under the rules in [CLAUDE.md](CLAUDE.md)
- **Claude** (claude.ai chat): planning (the sequenced prompt plan used to drive Claude Code) and step-by-step guidance while I wrote the Docker setup

### How I used them

What the AI did in each area, from the git history and our sessions. Claude Code's commits end with `Co-authored-by: Claude Code`; the two commits I made with help from Claude chat (`a1e072d`, `6b48e64`) end with `Co-authored-by: Claude`. Every commit in the history carries one of the two trailers.

- **Planning:** AI drafted the PRD, HLD and the agent rules in `CLAUDE.md` (`6c22e25`), resolving the spec's open questions with documented defaults. Decisions I made when the AI stopped to ask: the admin edit page loads its event from `GET /api/events` instead of adding a single-event endpoint, and create/save/delete return to the dashboard with a toast (`31b79e8`); test report and screenshots generated from real runs; deployment paused (`7071158`).
- **Backend:** AI wrote the failing tests and the implementation for health, config validation, register, login, the authenticate middleware, `seed:admin`, uniform errors, event create/update/delete/list/search, booking (with concurrency tests), add-seats, My bookings, cancellation and security headers/CORS/body limit. The requireRole middleware was my section: Claude Code wrote only the failing tests (`d70b5e9`); the implementation came from Claude chat, and I reviewed it, added it and ran the tests (`a1e072d`, disclosed in that commit). AI also fixed the "Only 1 seats available" message (`6974e30`, `6d8f733`).
- **Frontend:** AI wrote the tests and implementation for the API client, auth context, route guards and nav, login/register, the dashboard with URL-synced search, event cards, the booking dialog, toast, My bookings with cancel, the admin create/edit/add-seats/delete UI, and the accessibility polish (skip link, focus management, page titles). In a final review against the PRD's UX criteria at 360, 768 and 1280 px, AI made eight polish fixes: a compact filter panel on phones, whole-rupee prices, a "Clear filters" action in the no-matches state, sold-out cards that say so once, muted cancelled bookings, a neutral retry button, a separated signed-in name and a drawn toast close icon (`496c0e4` … `cbc64e8`).
- **Docker:** I wrote `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf` and the `api`/`web` compose services myself (`6b48e64`), following step-by-step guidance from Claude chat. Claude Code then reviewed them by building and running the stack, and wrote the README's "Run with Docker" section (`984d907`).
- **Testing:** AI wrote the Jest/Supertest, Vitest/RTL/MSW and Playwright suites (including axe and responsive checks, and the combined-filters journey `092e7fd`), the `test:report` script, the screenshot capture and the GitHub Actions workflow.
- **Debugging / review:** issues the AI found and fixed during the work:
  - dashboard tests that would start failing after 10 Jan 2027 because they used the real clock (`796be38`);
  - focus falling to the top of the page after cancelling a booking (`223832c`, `03c93bf`);
  - event cards not filling their grid columns, spotted in the screenshots (`cdf78cb`, `adcb967`);
  - frontend tests timing out on a busy machine (`240cf5d`);
  - a race in the screenshot script that cut the full-page events shot short (`b53a054`);
  - a Vercel build command that would have skipped migrations, and a frontend `VITE_API_URL` pointing at a `*.vercel.app` API that isn't this project's (deployment paused, `7071158`).

  AI mistakes caught during review:
  - running the backend tests without `--runInBand` produced 151 false failures;
  - one commit (`adcb967`) was created right after a flaky test run, which the next commit's message explains;
  - a temporary review spec was swept into a commit; it was removed before pushing;
  - a commit hash in the first README draft was written from memory; checking every cited hash against `git log` caught it before committing.
  - the first trailer audit only matched `Co-authored-by: Claude Code`, so it reported `a1e072d` as having no trailer and the README called it hand-written; reading the commit message showed the `Co-authored-by: Claude` trailer and the disclosure, and the README was corrected.


Full unedited chat history: [prompts/](prompts/)

#### Reflection

**Where AI sped me up.** The biggest gain was on boilerplate: Express routes, React pages and the test setup. Claude Code wrote the failing test first and then the code to pass it, so each red → green loop took minutes instead of hours. The project ended with 473 passing tests (252 backend, 202 frontend, 19 end-to-end), which I could not have written by hand in the same time.

**Where AI was wrong and how it was caught.** After I added Docker, the README's local setup started the containerised API *and* `npm run dev` together. Two APIs were fighting over port 4000 with different JWT secrets, and login broke with 401 errors. It was caught while re-checking the setup steps, and the fix was to start only Postgres for local development (`docker compose up -d postgres`). It taught me that AI can change one part correctly and still break another part it didn't re-check, so I always run the documented steps myself.

**How CLAUDE.md and TDD kept it honest.** Every feature started with a failing test, so I could see it really didn't exist before the code was written. CLAUDE.md made the agent ask me before any design decision and before committing my sections, and every AI-assisted commit carries a Co-authored-by trailer. I could check each step in the git log.

**What I would do differently.** I would write my own sections myself from the start instead of handing some of them back to the AI. I would also review every commit before pushing, and break the project into even smaller parts so each piece is easier to check.

## Future improvements

- Pagination for events and bookings
- Refresh tokens, password reset and email verification
- Email confirmations for bookings and cancellations (e.g. a BullMQ worker)
- Payments and refunds (today the total is recorded, not charged)
- Seat maps / assigned seating
- Collapsible filter panel on small screens (at 360 px it fills the first screen)
