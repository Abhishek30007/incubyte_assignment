# PRD — Event Ticket Booking System (Incubyte TDD Kata)

Status: Approved (all clarifications resolved with defaults on 2026-12-13)
Companion docs: [HLD.md](./HLD.md), [../CLAUDE.md](../CLAUDE.md)

---

## 1. Problem statement

Event organisers need a simple way to publish upcoming events (concerts, conferences, sports, theatre, …) and sell a limited number of seats. Attendees need to discover events, book a number of tickets, see what they booked and cancel when plans change. The system must never oversell seats, must keep an accurate financial record of each booking, and must enforce who can do what.

## 2. Goals

- A secure REST API (Node.js + TypeScript + Express + PostgreSQL) implementing every endpoint and business rule in the kata spec.
- A responsive, accessible React SPA covering registration/login, event discovery, booking, "My Bookings" and admin management.
- Built with strict TDD and a visible Red → Green → Refactor commit history; ≥ 90 % backend line coverage.
- Correct under concurrency: two users racing for the last seats can never overbook.

## 3. Non-goals

- Payments, refunds or invoices (total price is recorded, not charged).
- Seat maps / assigned seating; tickets are a count only.
- Email verification, password reset, refresh tokens, OAuth/social login.
- Multi-currency (INR only), multi-tenant organisers, event images/uploads.
- Pagination of lists (data volume is small; can be added later).
- Admin management of other users or of other users' bookings.

## 4. Personas & roles

| Persona | Role | Description |
|---|---|---|
| Attendee (Priya) | `user` | Registers herself, browses upcoming events, books and cancels her own tickets. |
| Organiser (Arjun) | `admin` | Seeded via `npm run seed:admin` (env `ADMIN_EMAIL`, `ADMIN_PASSWORD`; same validation as register). The seed is an upsert: it creates the admin (name "Admin") or, if the email already exists, promotes that user to admin and resets the password, so it is safe to re-run. Manages events and seats. Can also do everything a user can (book/cancel own bookings). |

There is no way to become admin through the API: `POST /api/auth/register` always creates `role = 'user'` and ignores any `role` field.

### 4.1 Permission matrix

| Endpoint | Anonymous | user | admin |
|---|---|---|---|
| `POST /api/auth/register` | ✅ | ✅ | ✅ |
| `POST /api/auth/login` | ✅ | ✅ | ✅ |
| `GET /api/events` | ❌ 401 | ✅ | ✅ |
| `GET /api/events/search` | ❌ 401 | ✅ | ✅ |
| `POST /api/events` | ❌ 401 | ❌ 403 | ✅ |
| `PUT /api/events/:id` | ❌ 401 | ❌ 403 | ✅ |
| `DELETE /api/events/:id` | ❌ 401 | ❌ 403 | ✅ |
| `POST /api/events/:id/book` | ❌ 401 | ✅ | ✅ |
| `POST /api/events/:id/add-seats` | ❌ 401 | ❌ 403 | ✅ |
| `GET /api/bookings/me` | ❌ 401 | ✅ (own) | ✅ (own) |
| `POST /api/bookings/:id/cancel` | ❌ 401 | ✅ own only (else 404) | ✅ own only (else 404) |

---

## 5. Global conventions

- **Transport:** JSON over HTTPS. Auth via `Authorization: Bearer <JWT>` (HS256, secret `JWT_SECRET` from env, 24 h expiry, payload `{ sub: userId, role }`).
- **Time:** all timestamps are ISO-8601 UTC strings in the API and `timestamptz` in the DB. "Now" comes from an injected `Clock`. An event has **started** when `starts_at <= now`; it is **upcoming / bookable / cancellable** only when `starts_at > now`.
- **Money:** integer paise (INR). API fields `pricePaise`, `unitPricePaise`, `totalPricePaise`. Frontend displays `₹1,234.50`.
- **IDs:** UUID v4. A malformed UUID in a path is treated as not found (404).
- **Strict input:** request bodies are validated with zod `.strict()`; unknown fields → 422. Numbers must be JSON numbers (no string coercion).
- **Error format:** `{ "error": { "code": "SOME_CODE", "message": "Human readable", "details": [...]? } }`.
- **Status codes:** 400 malformed JSON · 413 body over 10 kb · 401 unauthenticated · 403 wrong role · 404 not found · 409 business-rule conflict · 422 validation · 500 unexpected (generic message, no stack).

### 5.1 Error codes

| Code | Status | Meaning |
|---|---|---|
| `MALFORMED_JSON` | 400 | Body is not valid JSON |
| `VALIDATION_ERROR` | 422 | Body/query failed schema validation (`details` = zod issues) |
| `UNAUTHENTICATED` | 401 | Missing, malformed, invalid or expired token |
| `INVALID_CREDENTIALS` | 401 | Login failed (same message for unknown email and wrong password) |
| `FORBIDDEN` | 403 | Authenticated but role not allowed |
| `EMAIL_TAKEN` | 409 | Register with existing email (case-insensitive) |
| `EVENT_NOT_FOUND` | 404 | Event id unknown / malformed |
| `BOOKING_NOT_FOUND` | 404 | Booking unknown, malformed, or not owned by caller |
| `DUPLICATE_EVENT_CODE` | 409 | Event code already used by another event |
| `EVENT_IN_PAST` | 422 | Create/update with `startsAt <= now` |
| `EVENT_STARTED` | 409 | Operation not allowed because event has started (book, cancel, update, add-seats) |
| `INSUFFICIENT_SEATS` | 409 | Tickets requested > seats available |
| `EVENT_HAS_BOOKINGS` | 409 | Delete of event with confirmed bookings |
| `BOOKING_ALREADY_CANCELLED` | 409 | Cancel of an already cancelled booking |
| `SEAT_LIMIT_EXCEEDED` | 422 | add-seats would push total above 1,000,000 |
| `NOT_FOUND` | 404 | Unknown route |
| `PAYLOAD_TOO_LARGE` | 413 | Request body exceeds the 10 kb limit |
| `INTERNAL_ERROR` | 500 | Unexpected failure |

---

## 6. Functional requirements (per endpoint)

### FR-AUTH-1 `POST /api/auth/register`
- Body: `{ name, email, password }` (strict).
  - `name`: trimmed string, 1–100 chars.
  - `email`: valid email, trimmed, stored lowercase; unique case-insensitively.
  - `password`: string, 8–72 chars; stored as bcrypt hash (cost 10; 4 in tests).
- Creates a user with `role = 'user'`. A `role` field in the body → 422 (strict schema).
- 201 `{ token, user: { id, name, email, role } }`. Never returns `password_hash`.
- Errors: 422 `VALIDATION_ERROR`, 409 `EMAIL_TAKEN`.

### FR-AUTH-2 `POST /api/auth/login`
- Body: `{ email, password }`. Email matched case-insensitively.
- 200 `{ token, user }`.
- Errors: 422 `VALIDATION_ERROR`, 401 `INVALID_CREDENTIALS` (identical for unknown email and wrong password).

### FR-AUTH-3 Authentication middleware
- Every protected route requires a valid Bearer token → otherwise 401 `UNAUTHENTICATED`.
- The user referenced by the token must still exist → otherwise 401.

### FR-AUTH-4 Role middleware
- Admin-only routes return 403 `FORBIDDEN` for `role = 'user'`.
- Authentication is checked before authorisation (no token on admin route → 401, not 403).

### FR-EV-1 `POST /api/events` (admin)
- Body (strict): `{ code, name, venue, category, startsAt, pricePaise, seatsAvailable }`.
  - `code`: trimmed, uppercased, `^[A-Z0-9-]{3,20}$`; unique case-insensitively.
  - `name`: trimmed, 1–150 chars. `venue`: trimmed, 1–150 chars.
  - `category`: one of `concert | conference | sports | theatre | comedy | festival | other`.
  - `startsAt`: ISO-8601 datetime with offset; must be `> now`.
  - `pricePaise`: integer 0–10,000,000.
  - `seatsAvailable`: integer 0–100,000.
- 201 with the event resource.
- Errors: 401, 403, 422 `VALIDATION_ERROR`, 422 `EVENT_IN_PAST`, 409 `DUPLICATE_EVENT_CODE`.

Event resource shape:
```json
{ "id": "uuid", "code": "ROCK-2027", "name": "...", "venue": "...", "category": "concert",
  "startsAt": "2027-01-10T14:30:00.000Z", "pricePaise": 150000, "seatsAvailable": 200,
  "createdAt": "...", "updatedAt": "..." }
```

### FR-EV-2 `GET /api/events` (authenticated)
- Returns only upcoming events (`starts_at > now`), ordered by `starts_at ASC`, then `code ASC`.
- 200 `{ events: Event[] }`.

### FR-EV-3 `GET /api/events/search` (authenticated)
- Query params, all optional, combined with **AND**:
  - `name`: case-insensitive substring of event name.
  - `venue`: case-insensitive substring of venue.
  - `category`: exact match against the enum.
  - `from`, `to`: ISO-8601 datetimes, inclusive bounds on `starts_at`.
  - `minPricePaise`, `maxPricePaise`: non-negative integers (query strings parsed strictly as integers), inclusive.
- Only upcoming events are ever returned (search never surfaces past events, even if `from` is in the past).
- `from > to` or `minPricePaise > maxPricePaise` → 422. Unknown query params → 422.
- No filters → same result as `GET /api/events`. Same ordering.
- 200 `{ events: Event[] }`.

### FR-EV-4 `PUT /api/events/:id` (admin)
- Full replacement of editable fields: `{ code, name, venue, category, startsAt, pricePaise }` (strict). `seatsAvailable` is **not** editable here (→ 422).
- Same field rules as create; `startsAt` must be `> now`.
- The event being edited must not have started → else 409 `EVENT_STARTED`.
- Its own current code is allowed; another event's code → 409 `DUPLICATE_EVENT_CODE`.
- Price changes never affect existing bookings (they store a price snapshot).
- 200 with updated event (`updatedAt` refreshed).
- Errors: 401, 403, 404 `EVENT_NOT_FOUND`, 422, 409.

### FR-EV-5 `DELETE /api/events/:id` (admin)
- If the event has any **confirmed** booking → 409 `EVENT_HAS_BOOKINGS`.
- Otherwise hard-delete the event (cancelled bookings cascade-delete).
- 204 No Content. Errors: 401, 403, 404, 409.

### FR-BK-1 `POST /api/events/:id/book` (authenticated, user or admin)
- Body (strict): `{ tickets }` — JSON integer ≥ 1.
- Event must exist (404), must not have started (409 `EVENT_STARTED`), and `tickets <= seatsAvailable` (409 `INSUFFICIENT_SEATS`).
- On success, atomically: decrement `seats_available` by `tickets`; insert booking with `unit_price_paise` = current event price, `total_price_paise = unit × tickets`, `status = 'confirmed'`, `booked_at = now`.
- 201 `{ booking: Booking, seatsAvailable: number }`.
- On any error, seats available are unchanged.

Booking resource shape:
```json
{ "id": "uuid", "eventId": "uuid", "tickets": 2, "unitPricePaise": 150000, "totalPricePaise": 300000,
  "status": "confirmed", "bookedAt": "...", "cancelledAt": null,
  "event": { "id": "...", "code": "...", "name": "...", "venue": "...", "startsAt": "..." },
  "cancellable": true }
```

### FR-BK-2 `POST /api/events/:id/add-seats` (admin)
- Body (strict): `{ seats }` — JSON integer 1–100,000.
- Event must exist (404) and not have started (409 `EVENT_STARTED`).
- Resulting total must be ≤ 1,000,000 → else 422 `SEAT_LIMIT_EXCEEDED`.
- 200 with updated event.

### FR-BK-3 `GET /api/bookings/me` (authenticated)
- Returns all of the caller's bookings (confirmed and cancelled), newest `booked_at` first, each with an embedded event summary and computed `cancellable` (`status = 'confirmed' AND event.starts_at > now`).
- 200 `{ bookings: Booking[] }`. Never includes other users' bookings.

### FR-BK-4 `POST /api/bookings/:id/cancel` (authenticated)
- Booking must exist **and belong to the caller** → else 404 `BOOKING_NOT_FOUND` (admins included; existence is not disclosed).
- Already cancelled → 409 `BOOKING_ALREADY_CANCELLED`.
- Event started (`starts_at <= now`) → 409 `EVENT_STARTED`.
- On success, atomically: set `status = 'cancelled'`, `cancelled_at = now`, and increment the event's `seats_available` by the booking's tickets.
- 200 `{ booking: Booking, seatsAvailable: number }`.

### FR-SYS-1 Unknown route → 404 `NOT_FOUND`. Malformed JSON → 400 `MALFORMED_JSON`. Unexpected → 500 `INTERNAL_ERROR` (logged server-side, generic message to client).

---

## 7. Business Rules

### BR-1 Unique event code
> "Unique event code: No two events may share an event code. Adding or updating an event with a code that already exists must be rejected with a clear error."

**Clarifications:** codes are normalised (trim + uppercase) before comparison, so uniqueness is case-insensitive. Enforced by a DB `UNIQUE` constraint (race-safe) plus a friendly mapping of the unique-violation to 409 `DUPLICATE_EVENT_CODE`. Updating an event with its own code is allowed.

**Acceptance criteria:**
- **BR-1.1** Given an event with code `ROCK-1` exists, When an admin creates another event with code `ROCK-1`, Then the response is 409 `DUPLICATE_EVENT_CODE` with a message naming the code, and no event is created.
- **BR-1.2** Given an event with code `ROCK-1` exists, When an admin creates an event with code `rock-1` (or ` rock-1 `), Then the response is 409 `DUPLICATE_EVENT_CODE`.
- **BR-1.3** Given events `ROCK-1` and `JAZZ-1` exist, When an admin updates `JAZZ-1` setting code `ROCK-1`, Then the response is 409 `DUPLICATE_EVENT_CODE` and `JAZZ-1` is unchanged.
- **BR-1.4** Given event `ROCK-1` exists, When an admin updates `ROCK-1` keeping code `ROCK-1` and changing its name, Then the response is 200 and the name is updated.
- **BR-1.5** Given event `ROCK-1` exists, When an admin updates it to code `ROCK-2` (unused), Then the response is 200 with code `ROCK-2`.
- **BR-1.6** Given no events, When an admin creates an event with code `ab` (too short) or `AB CD` (invalid chars), Then the response is 422 `VALIDATION_ERROR`.

### BR-2 Ticket count
> "Ticket count: The number of tickets must be a whole number of at least 1 and must not exceed the seats available. Invalid requests must be rejected with a clear error, and seats available must not change."

**Clarifications:** only a JSON integer is accepted (no string coercion). Malformed/non-integer/< 1 values → 422 `VALIDATION_ERROR`. Valid integer exceeding seats → 409 `INSUFFICIENT_SEATS`. In every rejected case `seats_available` is unchanged and no booking row is created.

**Acceptance criteria** (Given an upcoming event with `seatsAvailable = 5` and a logged-in user):
- **BR-2.1** When booking `{ "tickets": 0 }`, Then 422 `VALIDATION_ERROR`, seats stay 5, no booking.
- **BR-2.2** When booking `{ "tickets": -1 }`, Then 422, seats stay 5.
- **BR-2.3** When booking `{ "tickets": 1.5 }`, Then 422, seats stay 5.
- **BR-2.4** When booking `{ "tickets": "2" }`, Then 422, seats stay 5.
- **BR-2.5** When booking `{ "tickets": null }`, Then 422, seats stay 5.
- **BR-2.6** When booking `{}` (missing), Then 422, seats stay 5.
- **BR-2.7** When booking `{ "tickets": 2, "foo": 1 }` (unknown field), Then 422, seats stay 5.
- **BR-2.8** When booking `{ "tickets": 1 }`, Then 201 and seats become 4.
- **BR-2.9** When booking `{ "tickets": 5 }` (equal to seats), Then 201 and seats become 0.
- **BR-2.10** When booking `{ "tickets": 6 }` (seats + 1), Then 409 `INSUFFICIENT_SEATS`, seats stay 5, no booking.
- **BR-2.11** Given `seatsAvailable = 0`, When booking `{ "tickets": 1 }`, Then 409 `INSUFFICIENT_SEATS`.
- **BR-2.12** Given an unknown event id, When booking, Then 404 `EVENT_NOT_FOUND`.
- **BR-2.13 (concurrency)** Given `seatsAvailable = 1`, When two users each book `{ "tickets": 1 }` simultaneously, Then exactly one gets 201 and the other 409 `INSUFFICIENT_SEATS`, final seats = 0, exactly one confirmed booking exists.
- **BR-2.14 (concurrency)** Given `seatsAvailable = 10`, When 20 parallel requests each book 1 ticket, Then exactly 10 succeed, 10 get 409, final seats = 0, and the sum of confirmed tickets = 10.

### BR-3 No past events
> "No past events: An event whose date and time have already passed cannot be booked."

**Clarifications:** "passed" means `starts_at <= now` (an event starting exactly now counts as started). "Now" is the injected clock. Also: events cannot be created or moved into the past (`EVENT_IN_PAST`), and started events cannot be updated or have seats added (`EVENT_STARTED`). List/search only return upcoming events.

**Acceptance criteria** (fixed clock `now = 2027-01-01T12:00:00Z`):
- **BR-3.1** Given an event with `startsAt = now − 1 min`, When a user books 1 ticket, Then 409 `EVENT_STARTED` and seats unchanged.
- **BR-3.2** Given an event with `startsAt = now` exactly, When a user books 1 ticket, Then 409 `EVENT_STARTED`.
- **BR-3.3** Given an event with `startsAt = now + 1 ms`, When a user books 1 ticket, Then 201.
- **BR-3.4** When an admin creates an event with `startsAt <= now`, Then 422 `EVENT_IN_PAST`.
- **BR-3.5** When an admin updates an upcoming event setting `startsAt <= now`, Then 422 `EVENT_IN_PAST`.
- **BR-3.6** Given an event that has started, When an admin updates it or adds seats, Then 409 `EVENT_STARTED`.
- **BR-3.7** Given one past and one upcoming event, When a user lists or searches (even with `from` in the past), Then only the upcoming event is returned.

### BR-4 Booking record
> "Booking record: Every successful booking must be stored with the user, the event, the number of tickets, the total price (ticket price at the time of booking multiplied by the number of tickets), the date and time of booking, and a status (confirmed or cancelled)."

**Clarifications:** the unit price is snapshotted as `unit_price_paise`; `total_price_paise = unit_price_paise × tickets`, computed in the same transaction that decrements seats. `booked_at` = clock now. Status is `confirmed` on creation. Later price edits don't change existing bookings.

**Acceptance criteria:**
- **BR-4.1** Given an event priced 150000 paise, When a user books 3 tickets, Then a booking row exists with that user id, event id, `tickets = 3`, `unit_price_paise = 150000`, `total_price_paise = 450000`, `status = 'confirmed'`, `booked_at = now`, and the response body reflects it.
- **BR-4.2** Given that booking exists, When an admin changes the event price to 200000, Then the booking still shows `unitPricePaise = 150000`, `totalPricePaise = 450000`; a new booking of 1 ticket shows 200000.
- **BR-4.3** Given a free event (price 0), When a user books 2, Then `totalPricePaise = 0`.
- **BR-4.4** Given a failed booking (any error), Then no booking row is stored.

### BR-5 Cancellation
> "Cancellation: Only the user who made a booking can cancel it, and only before the event starts. Cancelling marks the booking as cancelled and returns its tickets to the seats available. A booking cannot be cancelled twice."

**Clarifications:** non-owners (including admins) get 404 `BOOKING_NOT_FOUND`. "Before the event starts" means `starts_at > now`. The booking row is kept (status `cancelled`, `cancelled_at` set) — never deleted. Cancel runs in one transaction with a row lock so double-cancel cannot return seats twice.

**Acceptance criteria** (Given user A booked 2 tickets for an upcoming event that now has 3 seats left):
- **BR-5.1** When A cancels the booking, Then 200, booking `status = 'cancelled'`, `cancelledAt = now`, event seats become 5.
- **BR-5.2** When user B cancels A's booking, Then 404 `BOOKING_NOT_FOUND`, booking still confirmed, seats stay 3.
- **BR-5.3** When an admin (not the booker) cancels A's booking, Then 404 `BOOKING_NOT_FOUND`.
- **BR-5.4** Given A already cancelled, When A cancels again, Then 409 `BOOKING_ALREADY_CANCELLED` and seats are not incremented again.
- **BR-5.5** Given the event has started (`startsAt <= now`, including exactly now), When A cancels, Then 409 `EVENT_STARTED`, booking stays confirmed, seats unchanged.
- **BR-5.6** When A cancels an unknown or malformed booking id, Then 404 `BOOKING_NOT_FOUND`.
- **BR-5.7 (concurrency)** When A sends two cancel requests for the same booking simultaneously, Then exactly one returns 200 and the other 409 `BOOKING_ALREADY_CANCELLED`; seats increase by exactly 2.

### BR-6 Role enforcement (derived from "Admin only")
**Acceptance criteria:**
- **BR-6.1** Given a `user` token, When calling create/update/delete event or add-seats, Then 403 `FORBIDDEN` and nothing changes.
- **BR-6.2** Given no token, When calling any protected endpoint, Then 401 `UNAUTHENTICATED`.
- **BR-6.3** Given a register request with `"role": "admin"`, Then 422 and no user created.

### BR-7 Event deletion (derived)
- **BR-7.1** Given an event with a confirmed booking, When an admin deletes it, Then 409 `EVENT_HAS_BOOKINGS` and it still exists.
- **BR-7.2** Given an event with only cancelled bookings, When an admin deletes it, Then 204 and the event and its bookings are gone.
- **BR-7.3** Given an event with no bookings, When deleted, Then 204; a subsequent GET list doesn't include it.

### BR-8 Add seats (derived)
- **BR-8.1** Given an upcoming event with 10 seats, When an admin adds `{ "seats": 50 }`, Then 200 and seats = 60.
- **BR-8.2** When `seats` is 0, −5, 2.5, `"50"`, null or missing, Then 422 and seats unchanged.
- **BR-8.3** When the result would exceed 1,000,000, Then 422 `SEAT_LIMIT_EXCEEDED`.
- **BR-8.4** Given a started event, Then 409 `EVENT_STARTED`. Unknown event → 404.

---

## 8. Frontend requirements

Pages & routes:

| Route | Access | Content |
|---|---|---|
| `/login` | public (redirects to `/` if logged in) | Email + password form |
| `/register` | public | Name, email, password (+ confirm) form |
| `/` | authenticated | Dashboard: upcoming events grid + search/filter panel |
| `/bookings` | authenticated | My Bookings |
| `/admin/events/new` | admin | Create event form |
| `/admin/events/:id/edit` | admin | Edit event form + add-seats + delete |
| `*` | — | 404 page |

### UX acceptance criteria
- **FE-1** Register/login forms validate client-side (same rules as API), show server errors inline, disable submit while pending, and on success store the token and go to the dashboard.
- **FE-2** Unauthenticated access to a protected route redirects to `/login`; non-admin access to admin routes shows "Not authorised" (and the nav hides admin links). A 401 from the API logs the user out and redirects to login.
- **FE-3** Dashboard lists upcoming events as cards showing name, code, category badge, venue, local date/time, price in ₹, seats left (with "Sold out" / "Few left" badges).
- **FE-4** Search/filter panel: name, venue, category select, date from/to, min/max price (₹ input converted to paise). Filters combine (AND), "Clear" resets, empty state message when nothing matches (with a "Clear filters" action). Filter state is reflected in the URL query string.
- **FE-5** Each card has a **Book** button. It is **disabled** with an explanatory label when the event is sold out (`seatsAvailable = 0`) or has started (`startsAt <= now` in the browser). Clicking opens a dialog with a quantity stepper (1 … seatsAvailable), live total price, confirm button; success shows a toast and updates seats; API errors (e.g. 409 insufficient seats) are shown in the dialog.
- **FE-6** My Bookings lists bookings newest first with event, tickets, total, booked date and status badge. A **Cancel** button appears only when `cancellable` is true; it asks for confirmation, then updates status to cancelled.
- **FE-7** Admin: create/edit form with all event fields and validation; edit page offers "Add seats" (number input) and "Delete" (confirmation; shows the 409 message if the event has bookings). Admin controls (Edit) appear on event cards for admins.
  - *Clarifications (2026-12-13):* the form takes the start as a local date/time and the price in ₹ (converted to an ISO instant and paise). The edit page loads the event from `GET /api/events` by id — there is no single-event endpoint, and only upcoming events can be edited anyway — so an unknown or started id shows "Event not found". After a successful create, save or delete the admin returns to the dashboard with a toast ("Event <name> created/updated/deleted."); "Add seats" stays on the edit page and shows the new seat count.
- **FE-8** Visually appealing (Tailwind, consistent spacing/colour scale), responsive from 360 px to desktop (1 column → 2 → 3 grid), loading skeletons and friendly empty/error states.
- **FE-9** Accessibility: semantic HTML, labelled inputs, visible focus, dialogs trap focus and close on Esc, colour contrast AA, buttons have accessible names, status messages announced via `aria-live`.

---

## 9. Non-functional requirements

- **Security:** bcrypt password hashing; `JWT_SECRET` from env (app refuses to start without it, min 32 chars); no secrets committed (`.env` git-ignored, `.env.example` provided); parameterised SQL only; `helmet` and a restricted CORS origin (`CORS_ORIGIN` env); request body size limit 10 kb; password hash never returned. Token in `localStorage` is an accepted trade-off (documented in HLD).
- **Validation:** zod schemas at the HTTP boundary; DB CHECK/UNIQUE constraints as a second line of defence.
- **Error format:** uniform as in §5.
- **Testing:** backend ≥ 90 % line coverage (Jest + Supertest against real Postgres); frontend components covered with Vitest + RTL; key journeys in Playwright.
- **Accessibility:** basics in FE-9; Playwright run includes an axe check on main pages (best-effort).
- **Responsiveness:** FE-8.
- **Code quality:** TypeScript strict, ESLint + Prettier, no `any`, SOLID layering (see HLD).

---

## 10. Traceability

| Requirement / Rule | Planned test file(s) |
|---|---|
| FR-AUTH-1 register | `backend/tests/integration/auth.register.test.ts`, `backend/tests/unit/services/authService.test.ts` |
| FR-AUTH-2 login | `backend/tests/integration/auth.login.test.ts`, `backend/tests/unit/services/authService.test.ts` |
| FR-AUTH-3/4, BR-6 | `backend/tests/integration/authorization.test.ts`, `backend/tests/unit/middleware/authenticate.test.ts`, `backend/tests/unit/middleware/requireRole.test.ts` |
| FR-EV-1, BR-1.1/1.2/1.6, BR-3.4 | `backend/tests/integration/events.create.test.ts`, `backend/tests/unit/services/eventService.test.ts` |
| FR-EV-2, BR-3.7 | `backend/tests/integration/events.list.test.ts` |
| FR-EV-3 | `backend/tests/integration/events.search.test.ts`, `backend/tests/unit/validation/searchSchema.test.ts` |
| FR-EV-4, BR-1.3/1.4/1.5, BR-3.5/3.6, BR-4.2 | `backend/tests/integration/events.update.test.ts` |
| FR-EV-5, BR-7 | `backend/tests/integration/events.delete.test.ts` |
| FR-BK-1, BR-2.1–2.12, BR-3.1–3.3, BR-4.1/4.3/4.4 | `backend/tests/integration/bookings.create.test.ts`, `backend/tests/unit/services/bookingService.test.ts` |
| BR-2.13/2.14 | `backend/tests/integration/bookings.concurrency.test.ts` |
| FR-BK-2, BR-8 | `backend/tests/integration/events.addSeats.test.ts` |
| FR-BK-3 | `backend/tests/integration/bookings.me.test.ts` |
| FR-BK-4, BR-5.1–5.6 | `backend/tests/integration/bookings.cancel.test.ts`, `backend/tests/unit/services/bookingService.test.ts` |
| BR-5.7 | `backend/tests/integration/bookings.concurrency.test.ts` |
| FR-SYS-1, §5 error format | `backend/tests/integration/errors.test.ts`, `backend/tests/unit/middleware/errorHandler.test.ts` |
| FE-1 | `frontend/src/pages/__tests__/LoginPage.test.tsx`, `RegisterPage.test.tsx` |
| FE-2 | `frontend/src/routes/__tests__/guards.test.tsx`, `frontend/src/api/__tests__/client.test.ts` |
| FE-3, FE-4 | `frontend/src/pages/__tests__/DashboardPage.test.tsx`, `frontend/src/components/__tests__/EventCard.test.tsx`, `SearchFilters.test.tsx` |
| FE-5 | `frontend/src/components/__tests__/BookingDialog.test.tsx`, `EventCard.test.tsx`, `Toast.test.tsx`, `frontend/src/pages/__tests__/DashboardPage.test.tsx` |
| FE-6 | `frontend/src/pages/__tests__/MyBookingsPage.test.tsx`, `frontend/src/components/__tests__/ConfirmDialog.test.tsx` |
| FE-7 | `frontend/src/pages/__tests__/AdminEventFormPage.test.tsx`, `frontend/src/lib/__tests__/eventForm.test.ts`, `frontend/src/components/__tests__/ConfirmDialog.test.tsx`, `EventCard.test.tsx`, `frontend/src/pages/__tests__/DashboardPage.test.tsx` |
| FE-8/9, end-to-end journeys | `e2e/tests/auth.spec.ts`, `e2e/tests/booking.spec.ts`, `e2e/tests/admin.spec.ts`, `e2e/tests/a11y.spec.ts`, `e2e/tests/responsive.spec.ts`; FE-9 also `frontend/src/__tests__/App.test.tsx` (skip link, page titles) |

---

## 11. Action items (implementation milestones)

Each milestone is delivered as one or more Red → Green → Refactor cycles, then lint + typecheck + tests + push.

1. **Scaffold** — monorepo folders, docker-compose (Postgres 16, dev + test DBs), backend TS/Express/Jest skeleton with `GET /api/health` test, migration tooling, frontend Vite + Tailwind + Vitest skeleton, ESLint/Prettier, `.env.example`, CI-ready npm scripts.
2. **Auth** — users migration, register + login (FR-AUTH-1/2), JWT issue/verify, `authenticate` middleware (FR-AUTH-3).
3. **Roles** — `requireRole`, admin seed script (FR-AUTH-4, BR-6).
4. **Events CRUD** — events and bookings migrations, Clock, create/update/delete with BR-1, BR-3.4–3.6, BR-7. (The bookings table moved here from milestone 6 so delete can enforce BR-7.)
5. **List & search** — FR-EV-2, FR-EV-3, BR-3.7, indexes.
6. **Booking** — FR-BK-1, BR-2, BR-3.1–3.3, BR-4, concurrency tests.
7. **Add seats** — FR-BK-2, BR-8.
8. **My bookings** — FR-BK-3.
9. **Cancel** — FR-BK-4, BR-5 incl. concurrency.
10. **Error handling hardening** — FR-SYS-1, malformed JSON, 404 route, 500 path, coverage ≥ 90 %.
11. **Frontend: foundation** — API client, auth context, router + guards, layout/nav (FE-2).
12. **Frontend: auth pages** (FE-1).
13. **Frontend: dashboard + search** (FE-3, FE-4).
14. **Frontend: booking dialog** (FE-5).
15. **Frontend: My Bookings + cancel** (FE-6).
16. **Frontend: admin UI** (FE-7), polish (FE-8, FE-9).
17. **E2E** — Playwright journeys against docker Postgres + running API + SPA.
18. **Test report** — coverage + test summary in `docs/TEST_REPORT.md`.
19. **Deploy** (optional) — Render (API) + Neon (DB) + Vercel (SPA).
20. **README** — setup, scripts, screenshots, "My AI Usage", links to docs and `prompts/`.
