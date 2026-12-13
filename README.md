# Event Booking

A full-stack event ticket booking system built as part of the Incubyte Software Craftsperson assessment, using TypeScript, Express, PostgreSQL and React.

[Get started](#getting-started) · [API](#api) · [My AI usage](#my-ai-usage)

## Screenshots

|                 Discover events                  |               My bookings                |
| :----------------------------------------------: | :--------------------------------------: |
| ![Discover events](./assets/discover-events.png) | ![My bookings](./assets/my-bookings.png) |

|          Manage events (Admin only)          |        Edit event (Admin only)         |
| :------------------------------------------: | :------------------------------------: |
| ![Manage events](./assets/manage-events.png) | ![Edit event](./assets/edit-event.png) |

## Getting started

### One-command startup with Docker

Install Docker with Compose v2 or newer and start the Docker daemon. From the
repository root, run:

```sh
docker compose up --build -d --wait
```

Open [Event Booking](http://localhost:5173) and register an account. Compose
starts PostgreSQL 17, applies pending migrations, starts the Express API on
port 3000 and serves the React build on port 5173. Nginx forwards `/api`
requests to Express. No host Node.js installation or environment file is needed.

This setup is for local use. The API generates a fresh JWT secret on each
start unless you supply `JWT_SECRET` to Compose. Restarting with a new secret
invalidates existing tokens. The default localhost ports can be overridden
with `WEB_PORT`, `API_PORT` and `POSTGRES_PORT`.

A fresh database has no events. For a quick demo, run
`docker compose exec backend npm run db:seed:events` and refresh the events page.
See [Add sample events](#add-sample-events) or [create an administrator](#create-an-administrator)
to manage events yourself.

Use `docker compose logs -f` to inspect startup and `docker compose down` to
stop the stack. The database persists in the same named volume used by the
npm workflow. Rerun the startup command after changing application code.

### npm fallback for development

Use Node.js 22.12+ (22.x) or 24.x, npm and Docker Compose for PostgreSQL.
If the full Docker stack is running, stop it with `docker compose down` first
to release the application ports. Run the commands from the repository root.

#### Start the backend

Install dependencies using the backend lockfile and start PostgreSQL 17.

```sh
npm ci --prefix backend
docker compose up -d --wait postgres
```

Create `backend/.env` with the following settings. Generate a local JWT secret with `node -p "require('node:crypto').randomBytes(32).toString('hex')"` and replace the placeholder.

```dotenv
DATABASE_URL=postgres://event_booking:event_booking@127.0.0.1:5432/event_booking?sslmode=disable
JWT_SECRET=replace-with-generated-secret
```

Apply the migrations and start the API at `http://localhost:3000`.

```sh
npm run db:migrate
npm run dev
```

#### Start the frontend

Run these commands from the repository root in a separate terminal.

```sh
npm ci --prefix frontend
npm run dev:frontend
```

Open the URL printed by Vite (normally `http://localhost:5173`). Start the backend and
database for registration and login. Create an account at `/register`, then
sign in at `/login`. Sessions live in memory and end on refresh, logout, token
expiry or a protected request returning 401. Use `useAuth().authenticatedRequest`
for protected API calls. The server checks permissions on each request.

Signed-in users can browse upcoming events at `/events`. Search by name or
expand Filters for venue, category, dates and prices. Dates use the browser’s
local time zone and include the entire selected end day. Enter prices in
rupees with up to two decimal places. Book tickets from an event card.
Visit `/bookings` to review original totals and cancel confirmed bookings before the event starts.
Administrators can create, edit, add seats to and delete events at `/admin/events`.
The management list uses `GET /api/events`, so only upcoming, non-deleted
events appear. Saving a start time in the past removes the event from this list.
Deletion hides an event and prevents new bookings. Existing bookings remain
visible to their owners and the deleted event code remains reserved.

The client defaults to `/api`. Vite proxies that path to
`http://localhost:3000` during development. To override the API base, copy
`frontend/.env.example` to `frontend/.env.local`, set `VITE_API_URL` including
the API path, and restart Vite. This setting is public and embedded at build
time. A separate API origin must allow browser requests from the frontend.

```sh
npm run test:frontend
npm run typecheck:frontend
npm run build:frontend
```

Serve `frontend/dist` at the site root. With the default API base, forward
`/api/*` to Express without stripping the prefix. Fall back to `index.html`
for client routes such as `/events` so direct visits and refreshes work.

### Add sample events

This optional local demo adds 12 events starting 5 to 28 days after insertion.
No administrator account is required. After startup and migrations, run one
of these commands from the repository root.

**Docker Compose**

```sh
docker compose exec backend npm run db:seed:events
```

**npm** (uses the database configured in `backend/.env`)

```sh
npm run db:seed:events
```

Sign in with a regular account and open **Events**. Set the maximum price to
₹0 to find free events, try booking the last three seats in **Introduction to
Pottery**, or check the sold-out state on **Acoustic Under the Stars**.

The command inserts sample rows directly into PostgreSQL and reports how many
were added. It skips existing event codes, including past and soft-deleted
events. Running it again preserves dates, seat counts, edits and bookings.
It never runs automatically on startup.

### Create an administrator

Run the seed command once per administrator after starting the database and
applying migrations. Choose an email that has never been registered. The seed
command will not promote an existing user. Replace the example credentials
below and use a unique password of at least 8 characters.

#### Using Docker

With the stack running, run this command from the repository root:

```sh
docker compose exec \
  -e ADMIN_EMAIL=admin@example.com \
  -e ADMIN_NAME=Admin \
  -e ADMIN_PASSWORD=change-this-password \
  backend npm run db:seed
```

#### Using npm

Add these values to `backend/.env` alongside `DATABASE_URL` and `JWT_SECRET`:

```dotenv
ADMIN_EMAIL=admin@example.com
ADMIN_NAME=Admin
ADMIN_PASSWORD=change-this-password
```

From the repository root, run:

```sh
npm run db:seed
```

With either method, wait for `Admin user created`, then sign in through the
regular login page and open **Manage events**.

### Get a token

In another terminal, register a local user once and log in.

```sh
curl http://localhost:3000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Demo User","email":"demo@example.com","password":"local-demo-only"}'

curl http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@example.com","password":"local-demo-only"}'
```

Copy the `token` from the login response for the [search example](#search-events). [Add sample events](#add-sample-events) to try the search, or [create an administrator](#create-an-administrator) to add your own.

### Run the tests

[GitHub Actions](.github/workflows/tests.yml) runs the frontend and backend
test suites in parallel on every push and pull request. The backend job
starts a fresh PostgreSQL 17 service and applies migrations before running
unit and integration tests. No seed data or repository secrets are required.

Run the frontend tests locally with `npm run test:frontend`.

Integration tests use a separate PostgreSQL database on port 5433. It runs in memory, so rerun the migration each time you restart the test container.

```sh
docker compose --profile test up -d --wait postgres-test
DATABASE_URL="postgres://event_booking:event_booking@127.0.0.1:5433/event_booking_test?sslmode=disable" npm run db:migrate
npm test
```

## API

All event and booking endpoints require a JWT in the `Authorization: Bearer <token>` header.

| Method | Endpoint                    | Description                                                       |
| ------ | --------------------------- | ----------------------------------------------------------------- |
| POST   | `/api/auth/register`        | Register a regular user                                           |
| POST   | `/api/auth/login`           | Authenticate a user and issue a JWT                               |
| GET    | `/api/events`               | List upcoming events in start time order                          |
| GET    | `/api/events/search`        | [Search events](#search-events) by text, start time and price     |
| POST   | `/api/events`               | Create a new event (admin only)                                   |
| PUT    | `/api/events/:id`           | Replace editable event fields (admin only)                        |
| DELETE | `/api/events/:id`           | Soft-delete an event (admin only, 204 No Content)                 |
| POST   | `/api/events/:id/add-seats` | Add seats before the event starts (admin only)                    |
| POST   | `/api/events/:id/book`      | Book tickets for an upcoming event                                |
| GET    | `/api/bookings/me`          | List your bookings, including cancellations, newest first         |
| POST   | `/api/bookings/:id/cancel`  | Cancel your booking before the event starts and restore its seats |

### Search events

Both regular users and admins can search. For example, find upcoming events with “developer” in the name and “delhi” in the venue, priced from ₹100 to ₹500.

```sh
curl --get http://localhost:3000/api/events/search \
  -H 'Authorization: Bearer <token>' \
  --data-urlencode 'name=developer' \
  --data-urlencode 'venue=delhi' \
  --data-urlencode 'minPrice=10000' \
  --data-urlencode 'maxPrice=50000'
```

All filters are optional. An event must match every supplied filter. Omit unused fields.

| Parameter              | Matching rule                                                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `name`, `venue`        | Case-insensitive substring. `%` and `_` match literally.                                                             |
| `category`             | Case-insensitive exact match.                                                                                        |
| `startDate`, `endDate` | Inclusive bounds on the event start time. Use ISO 8601 timestamps with a timezone, e.g. `2027-01-15T10:00:00+05:30`. |
| `minPrice`, `maxPrice` | Inclusive ticket prices in paise, from 0 to 2,147,483,647. Use `maxPrice=0` for free events.                         |

With no filters, search returns the same `{ "events": [...] }` response as `GET /api/events`. Results include sold-out events, exclude past and deleted events, and appear in ascending start time order. If nothing matches, the API returns HTTP 200 with `{ "events": [] }`.

Empty, repeated, unsupported or invalid parameters and inverted ranges return HTTP 400 with `{ "error": "Invalid search parameters" }`.

## Design decisions and trade-offs

- **Access control.** The application assumes a single organization with role-based access control. All administrators can manage all events, regardless of who created them. Only the booking owner may cancel a booking. Multi-tenancy and event-level ownership are outside the current scope.
- **Stateless authentication:** Login issues a signed JWT rather than creating a server-side session. This keeps authentication simple, but immediate token revocation and refresh tokens are outside the current scope; access tokens should expire.
- **Roles.** Public registration creates regular users only. See [Create an administrator](#create-an-administrator) for admin access.
- **Duplicate emails:** PostgreSQL enforces email uniqueness, including concurrent registration attempts. The API returns 409 Conflict with a clear message for duplicates instead of exposing database errors.
- **Account enumeration:** Login returns a generic invalid-credentials error for both unknown emails and incorrect passwords. Registration deliberately provides explicit duplicate-email feedback for usability, which still reveals whether an email is registered. Email verification and stronger enumeration protection are outside the current scope.
- **Password storage:** Passwords are hashed with bcrypt and are not returned in API responses.

## My AI Usage

I used ChatGPT as a thought partner for discussing architecture, database design,
security considerations, and test scenarios, and Codex as a coding assistant for
project setup and implementation.

I personally implemented user registration, login, JWT authentication, and most
of the event management APIs. Codex assisted with project configuration, duplicate-email
handling, event listing and updating, and the booking APIs and their associated tests.

For AI-assisted features, I defined the requirements, expected API contracts, and test
scenarios before implementation. I reviewed the generated code, ran tests, and
investigated unexpected behavior rather than accepting AI-generated solutions blindly.

For example, while testing concurrent booking cancellations, I encountered a race condition
where only seven out of eight operations succeeded. Investigating the issue led to the
use of PostgreSQL row-level locking with SELECT ... FOR UPDATE.

My approach is to use AI to accelerate development and explore solutions,
not to replace engineering judgment, understanding, or testing. I take responsibility
for the code I submit, whether written manually or with AI assistance.

I am providing the AI interaction histories and attribution in accordance with the
assessment's AI usage requirements.

## Current status

- [x] PostgreSQL schema and migrations
- [x] User registration and login
- [x] JWT issuance and duplicate email handling
- [x] Registration and login tests
- [x] Authentication and admin authorization middleware
- [x] Event management and search
- [x] Ticket booking and cancellation
- [x] React frontend setup and design foundation
- [x] Frontend registration, login and role-based navigation
- [x] Event discovery and search
- [x] Ticket booking and personal booking management
- [x] Admin event management
