# HLD — Event Ticket Booking System

Companion docs: [PRD.md](./PRD.md) (requirements, rule IDs), [../CLAUDE.md](../CLAUDE.md) (process rules).

---

## 1. Architecture

```mermaid
flowchart TB
  SPA["React SPA"] -- "JSON + Bearer JWT" --> G
  subgraph API["Express API"]
    G["Global: helmet · cors · JSON body ≤ 10 kb"] --> R["Route chain<br/>authenticate → requireRole → validate (zod)"]
    R --> C["Controller<br/>HTTP ↔ DTO, no rules"]
    C --> S["Service<br/>business rules · transactions · Clock"]
    S --> Repo["Repository<br/>parameterised SQL"]
    R -. "401 / 403 / 422" .-> EH["errorHandler<br/>{ error: { code, message } }"]
    S -. "AppError (404 / 409)" .-> EH
  end
  Repo --> DB[("PostgreSQL<br/>users · events · bookings")]
```

Repository layout:

```
/backend   Express API, migrations (node-pg-migrate), Jest tests
/frontend  React SPA, Vitest + RTL tests
/e2e       Playwright tests
/docs      PRD, HLD, test-report/ (SUMMARY.md + coverage), screenshots/
/prompts   Unedited AI chat history
docker-compose.yml   Postgres (dev + test databases)
```

## 2. Backend layering

```
backend/src/
  app.ts                 buildApp(deps) — composes middleware/routes; no listen()
  server.ts              reads env, creates pool + deps, listens
  config/env.ts          zod-validated env (DATABASE_URL, JWT_SECRET, JWT_EXPIRES_IN, CORS_ORIGIN, BCRYPT_COST, PORT)
  db/transaction.ts      createTransactionRunner(pool): runs work in BEGIN/COMMIT/ROLLBACK
  db/queryable.ts        Queryable = Pool | PoolClient
  db/pgErrors.ts         isUniqueViolation(error, constraint)
  domain/
    clock.ts             interface Clock { now(): Date }; systemClock; fixedClock(date) for tests
    errors.ts            AppError(code, status, message, details?) + typed factories
    types.ts             User, Event, Booking, Role, Category
  repositories/          userRepository, eventRepository, bookingRepository (SQL only, no rules)
  services/              authService, eventService, bookingService (rules, transactions, Clock)
  controllers/           thin: parse req → call service → map to response DTO
  routes/                authRoutes, eventRoutes, bookingRoutes
  middleware/            authenticate, requireRole, validate(schema, 'body'|'query'), errorHandler, notFound
  validation/            zod schemas: register, login, createEvent, updateEvent, searchEvents, book, addSeats
  security/              passwordHasher (bcrypt), tokenService (jsonwebtoken)
  scripts/seedAdmin.ts
backend/api/index.ts     Vercel entrypoint: default-exports buildApp(...)
backend/migrations/      node-pg-migrate SQL migrations
```

**Responsibilities**
- **Routes** wire path + middleware chain + controller.
- **Controllers** contain no business logic; they translate HTTP ↔ service calls and map rows → DTOs (camelCase).
- **Services** own every business rule (BR-1 … BR-8) and transaction boundaries. Dependencies (repositories, hasher, token service, `Clock`, pool/transaction runner) are injected via constructor/factory → unit-testable with fakes (Dependency Inversion).
- **Repositories** run parameterised SQL; accept an optional `Queryable` (pool or transaction client) so services can compose them in one transaction.
- **Middleware**
  - `authenticate(tokenService, userRepo)` — parses Bearer token, verifies, loads user, sets `req.user = { id, role }`; else 401 `UNAUTHENTICATED`.
  - `requireRole('admin')` — 403 `FORBIDDEN` if role mismatch. Always mounted after `authenticate`.
  - `validate(schema, source)` — zod `.strict()` parse; replaces `req.body`/`req.query` with parsed data; failure → 422 `VALIDATION_ERROR` with `details`.
  - `errorHandler` — maps `AppError` → status + body; body-parser SyntaxError → 400 `MALFORMED_JSON`; body over the 10 kb limit → 413 `PAYLOAD_TOO_LARGE`; pg unique violation on `users_email_key` → 409 `EMAIL_TAKEN`; anything else → 500 `INTERNAL_ERROR` (logged, no stack leaked).
- **Clock** — `interface Clock { now(): Date }` injected into services (and passed into SQL as `$now` parameter, never `NOW()` in SQL), so "now" is deterministic in tests. `buildApp({ clock })` lets integration tests fix time.

## 3. Database schema

Migrations via node-pg-migrate (SQL). Extension `pgcrypto` for `gen_random_uuid()`.

```mermaid
erDiagram
  USERS ||--o{ BOOKINGS : makes
  EVENTS ||--o{ BOOKINGS : "is booked in"
  USERS {
    uuid id PK
    text email UK "unique on lower(email)"
    text role "user | admin"
  }
  EVENTS {
    uuid id PK
    text code UK "uppercase"
    timestamptz starts_at
    int price_paise
    int seats_available "CHECK >= 0"
  }
  BOOKINGS {
    uuid id PK
    uuid user_id FK
    uuid event_id FK
    int tickets "CHECK >= 1"
    int unit_price_paise "price snapshot"
    text status "confirmed | cancelled"
  }
```

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  email         text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
-- emails are stored lowercase by the service; unique index on lower() is a safety net
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code            text NOT NULL,
  name            text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 150),
  venue           text NOT NULL CHECK (char_length(venue) BETWEEN 1 AND 150),
  category        text NOT NULL CHECK (category IN
                    ('concert','conference','sports','theatre','comedy','festival','other')),
  starts_at       timestamptz NOT NULL,
  price_paise     integer NOT NULL CHECK (price_paise >= 0),
  seats_available integer NOT NULL CHECK (seats_available >= 0),
  created_at      timestamptz NOT NULL,  -- set from the injected Clock, never NOW()
  updated_at      timestamptz NOT NULL,
  CONSTRAINT events_code_key UNIQUE (code),
  CONSTRAINT events_code_upper CHECK (code = upper(code))
);
CREATE INDEX events_starts_at_idx   ON events (starts_at);
CREATE INDEX events_category_idx    ON events (category, starts_at);
CREATE INDEX events_lower_name_idx  ON events (lower(name));
CREATE INDEX events_lower_venue_idx ON events (lower(venue));
CREATE INDEX events_price_idx       ON events (price_paise);
-- (pg_trgm GIN indexes could replace lower() btree indexes for %substring% at scale; not needed now)

CREATE TABLE bookings (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  event_id          uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  tickets           integer NOT NULL CHECK (tickets >= 1),
  unit_price_paise  integer NOT NULL CHECK (unit_price_paise >= 0),
  total_price_paise integer NOT NULL CHECK (total_price_paise = unit_price_paise * tickets),
  status            text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
  booked_at         timestamptz NOT NULL,
  cancelled_at      timestamptz NULL,
  CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);
CREATE INDEX bookings_user_idx  ON bookings (user_id, booked_at DESC);
CREATE INDEX bookings_event_idx ON bookings (event_id) WHERE status = 'confirmed';
```

Notes: case-insensitive code uniqueness is achieved by normalising to uppercase in the service + the `events_code_upper` check, so the plain `UNIQUE (code)` is sufficient. Max values (price ≤ 10,000,000 paise, seats ≤ 1,000,000, tickets ≤ seats) keep `unit × tickets` well inside `integer` range for realistic data; total is validated by the CHECK. Event delete cascades only cancelled bookings in practice because the service refuses deletion while confirmed bookings exist (checked inside the delete transaction with `SELECT ... FOR UPDATE` on the event).

## 4. Concurrency design

### 4.1 Booking (BR-2, BR-3, BR-4)

One transaction, conditional update first:

```sql
BEGIN;
UPDATE events
   SET seats_available = seats_available - $tickets, updated_at = $now
 WHERE id = $eventId
   AND seats_available >= $tickets
   AND starts_at > $now
RETURNING price_paise, seats_available;
-- 1 row  → INSERT INTO bookings (user_id, event_id, tickets, unit_price_paise, total_price_paise,
--                                status, booked_at)
--          VALUES ($userId, $eventId, $tickets, $price, $price * $tickets, 'confirmed', $now)
--          RETURNING *;  COMMIT;
-- 0 rows → SELECT starts_at, seats_available FROM events WHERE id = $eventId;
--          no row                 → ROLLBACK, 404 EVENT_NOT_FOUND
--          starts_at <= $now      → ROLLBACK, 409 EVENT_STARTED
--          otherwise              → ROLLBACK, 409 INSUFFICIENT_SEATS
```

Two requests racing for the last seats:

```mermaid
sequenceDiagram
  autonumber
  participant A as Request A (2 tickets)
  participant DB as PostgreSQL<br/>event has 3 seats
  participant B as Request B (2 tickets)
  A->>DB: UPDATE events SET seats = seats − 2<br/>WHERE seats ≥ 2 AND starts_at > now
  Note over DB: row locked by A
  B->>DB: same UPDATE (blocks on A's lock)
  DB-->>A: 1 row → INSERT booking, COMMIT
  Note over DB: seats = 1, lock released
  DB-->>B: WHERE re-checked: 1 ≥ 2 is false → 0 rows
  Note over B: ROLLBACK → 409 INSUFFICIENT_SEATS
```

**Why it prevents overbooking:** the `UPDATE` takes a row-level lock on the event. A concurrent transaction targeting the same row blocks until the first commits, then PostgreSQL (READ COMMITTED) **re-evaluates the WHERE clause against the newly committed row**. If the seats were consumed, `seats_available >= $tickets` is now false, it updates 0 rows and that request is rejected. The check and the decrement are a single atomic statement, so there is no read-then-write gap. The `CHECK (seats_available >= 0)` constraint is a final safety net. The price snapshot is read by the same statement that reserves the seats, so the booking always records the price that was in force at that moment. Any failure after the update (e.g. insert error) rolls back the seat decrement.

### 4.2 Cancellation (BR-5)

```sql
BEGIN;
SELECT b.id, b.user_id, b.status, b.tickets, b.event_id, e.starts_at
  FROM bookings b JOIN events e ON e.id = b.event_id
 WHERE b.id = $bookingId
   FOR UPDATE OF b;
-- no row or user_id <> $userId → ROLLBACK, 404 BOOKING_NOT_FOUND
-- status = 'cancelled'         → ROLLBACK, 409 BOOKING_ALREADY_CANCELLED
-- starts_at <= $now            → ROLLBACK, 409 EVENT_STARTED
UPDATE bookings SET status = 'cancelled', cancelled_at = $now WHERE id = $bookingId RETURNING *;
UPDATE events SET seats_available = seats_available + $tickets, updated_at = $now
 WHERE id = $eventId RETURNING seats_available;
COMMIT;
```

**Why it prevents double-cancel:** `FOR UPDATE` locks the booking row. A second concurrent cancel blocks on the lock; once the first commits, the second's `SELECT ... FOR UPDATE` returns the committed row with `status = 'cancelled'` and is rejected with 409, so seats are only returned once. The status change and seat increment are in one transaction, so they succeed or fail together. Lock order is always booking → event (and booking takes only the event lock), so there is no deadlock cycle with the booking flow.

### 4.3 Other writes
- **add-seats:** `UPDATE events SET seats_available = seats_available + $n WHERE id = $id AND starts_at > $now AND seats_available + $n <= 1000000 RETURNING *`; on 0 rows, read to choose 404 / 409 `EVENT_STARTED` / 422 `SEAT_LIMIT_EXCEEDED`.
- **delete:** transaction: `SELECT ... FROM events WHERE id = $id FOR UPDATE` (blocks concurrent bookings on this event), `SELECT EXISTS(... status = 'confirmed')`, then `DELETE`.
- **create/update:** duplicate code is caught via the `events_code_key` unique constraint (race-safe); `eventService` translates that violation into 409 `DUPLICATE_EVENT_CODE` so the message can name the code.
- **update:** `SELECT ... FOR UPDATE`, check started/past, `UPDATE`.

## 5. API contract

All protected endpoints may also return 401 `UNAUTHENTICATED`; admin endpoints may return 403 `FORBIDDEN`. All bodies may return 400 `MALFORMED_JSON`.

| Method | Path | Auth | Role | Request | Success | Errors |
|---|---|---|---|---|---|---|
| POST | `/api/auth/register` | – | – | `{ name, email, password }` | 201 `{ token, user }` | 422 VALIDATION_ERROR, 409 EMAIL_TAKEN |
| POST | `/api/auth/login` | – | – | `{ email, password }` | 200 `{ token, user }` | 422 VALIDATION_ERROR, 401 INVALID_CREDENTIALS |
| GET | `/api/events` | ✅ | any | – | 200 `{ events: Event[] }` (upcoming, `startsAt` asc) | 401 |
| GET | `/api/events/search` | ✅ | any | query: `name, venue, category, from, to, minPricePaise, maxPricePaise` | 200 `{ events: Event[] }` | 401, 422 VALIDATION_ERROR |
| POST | `/api/events` | ✅ | admin | `{ code, name, venue, category, startsAt, pricePaise, seatsAvailable }` | 201 `Event` | 401, 403, 422 VALIDATION_ERROR, 422 EVENT_IN_PAST, 409 DUPLICATE_EVENT_CODE |
| PUT | `/api/events/:id` | ✅ | admin | `{ code, name, venue, category, startsAt, pricePaise }` | 200 `Event` | 401, 403, 404 EVENT_NOT_FOUND, 422 VALIDATION_ERROR, 422 EVENT_IN_PAST, 409 EVENT_STARTED, 409 DUPLICATE_EVENT_CODE |
| DELETE | `/api/events/:id` | ✅ | admin | – | 204 | 401, 403, 404 EVENT_NOT_FOUND, 409 EVENT_HAS_BOOKINGS |
| POST | `/api/events/:id/book` | ✅ | any | `{ tickets }` | 201 `{ booking, seatsAvailable }` | 401, 404 EVENT_NOT_FOUND, 422 VALIDATION_ERROR, 409 EVENT_STARTED, 409 INSUFFICIENT_SEATS |
| POST | `/api/events/:id/add-seats` | ✅ | admin | `{ seats }` | 200 `Event` | 401, 403, 404 EVENT_NOT_FOUND, 422 VALIDATION_ERROR, 422 SEAT_LIMIT_EXCEEDED, 409 EVENT_STARTED |
| GET | `/api/bookings/me` | ✅ | any | – | 200 `{ bookings: Booking[] }` (newest first) | 401 |
| POST | `/api/bookings/:id/cancel` | ✅ | any (owner) | – | 200 `{ booking, seatsAvailable }` | 401, 404 BOOKING_NOT_FOUND, 409 BOOKING_ALREADY_CANCELLED, 409 EVENT_STARTED |
| GET | `/api/health` | – | – | – | 200 `{ status: "ok" }` | – |
| * | unknown | – | – | – | – | 404 NOT_FOUND |

Route ordering: `/api/events/search` is registered before `/api/events/:id`-style routes.
Event and Booking DTO shapes: see PRD §6.

## 6. Error model

```json
{ "error": { "code": "INSUFFICIENT_SEATS", "message": "Only 3 seats available", "details": { "seatsAvailable": 3 } } }
```

`AppError` carries `code`, `status`, `message`, optional `details`. Services throw typed factories (`errors.eventNotFound()`, `errors.insufficientSeats(n)`, …). Full code list: PRD §5.1 (`MALFORMED_JSON, VALIDATION_ERROR, UNAUTHENTICATED, INVALID_CREDENTIALS, FORBIDDEN, EMAIL_TAKEN, EVENT_NOT_FOUND, BOOKING_NOT_FOUND, DUPLICATE_EVENT_CODE, EVENT_IN_PAST, EVENT_STARTED, INSUFFICIENT_SEATS, EVENT_HAS_BOOKINGS, BOOKING_ALREADY_CANCELLED, SEAT_LIMIT_EXCEEDED, NOT_FOUND, PAYLOAD_TOO_LARGE, INTERNAL_ERROR`).

## 7. Frontend architecture

```
frontend/src/
  main.tsx, App.tsx          Router + providers
  api/client.ts              fetch wrapper: base URL (VITE_API_URL), JSON, Bearer header,
                             parses { error } into ApiError, on 401 → auth.logout()
  api/{auth,events,bookings}.ts   typed endpoint functions
  auth/AuthContext.tsx       { user, token, login, register, logout }; persists to localStorage
  routes/RequireAuth.tsx     redirect to /login
  routes/RequireAdmin.tsx    "Not authorised" for non-admins
  pages/                     LoginPage, RegisterPage, DashboardPage, MyBookingsPage,
                             AdminEventFormPage (create/edit), NotFoundPage
  components/                Layout/NavBar, EventCard, EventGrid, SearchFilters, BookingDialog,
                             BookingRow, ConfirmDialog, Toast, FormField, Badge, Spinner/Skeleton
  lib/money.ts               paise ↔ ₹ formatting/parsing
  lib/time.ts                local formatting via Intl, isStarted(startsAt, now)
  types.ts                   DTO types mirroring API
```

- State: React state + context (no global store needed). Data fetching via small hooks (`useEvents(filters)`, `useMyBookings()`).
- Token transport: `localStorage` + `Authorization` header. Trade-off: simpler than cookies and immune to CSRF, but readable by injected scripts → mitigated by React escaping, no `dangerouslySetInnerHTML`, CSP via hosting headers.
- Admin edit page finds its event in `GET /api/events` (no `GET /api/events/:id`); success messages after create/save/delete travel to the dashboard as router navigation state and are shown in its toast.
- Book button disabled when `seatsAvailable === 0 || isStarted(startsAt, Date.now())`; server remains the source of truth.

## 8. Testing strategy

| Level | Tooling | Scope |
|---|---|---|
| Unit (backend) | Jest | Services with in-memory fake repositories + `fixedClock`; validation schemas; middleware with mock req/res; money/time helpers. |
| Integration (backend) | Jest + Supertest | `buildApp()` with a real `pg` pool to `tickets_test`, `fixedClock` injected. Each test file: tables truncated in `beforeEach` (`TRUNCATE bookings, events, users RESTART IDENTITY CASCADE`). Concurrency tests use `Promise.all` of parallel requests (pool size ≥ 10). |
| Component (frontend) | Vitest + RTL + jsdom, `msw` for API mocking | Pages and components, guard behaviour, form validation, disabled states. |
| E2E | Playwright | Full stack: docker Postgres (e2e DB), API, Vite preview. Journeys: register → book → cancel; admin create/edit/add-seats/delete; sold-out disabled button. Events created via API relative to real time. |

**Running e2e:** `docker compose up -d postgres`, then `cd e2e && npm ci && npx playwright install chromium && npm test`. Global setup migrates and truncates `tickets_e2e` and seeds the admin; Playwright starts the API on :4100 (random per-run `JWT_SECRET`) and `vite preview` of a production build on :4173, so a running dev stack (:4000/:5173) is untouched. One worker, because specs share the database. Specs: `auth`, `booking`, `admin`, `a11y` (axe, WCAG 2.1 A/AA) and `responsive` (1/2/3 columns at 360/768/1280 px).

**Test DB creation:** `docker-compose.yml` runs `postgres:16` with an init script (`docker/initdb/01-create-dbs.sql`) creating `tickets_dev`, `tickets_test` and `tickets_e2e`. Jest `globalSetup` runs `node-pg-migrate up` against `DATABASE_URL_TEST`; Jest runs with `--runInBand` (single worker) so truncation doesn't race. Coverage threshold configured in `jest.config.ts` (lines ≥ 90 %).

## 9. Deployment

Live on Vercel as two projects from this repo, with a Neon Postgres database (details in the README's Deployment section):

- **API** (`backend/`): Vercel runs the Express app from `backend/api/index.ts` as a Function; `backend/vercel.json` routes every path to it. Build command `npm run migrate up && npm run seed:admin`, so each deploy applies migrations and upserts the admin. Env: `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_COST`, `CORS_ORIGIN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
- **SPA** (`frontend/`): Vite build with `VITE_API_URL`; `frontend/vercel.json` rewrites every path to `index.html`.
