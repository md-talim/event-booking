# Event Booking

A full-stack event ticket booking system built as part of the Incubyte Software Craftsperson assessment, using TypeScript, Express, PostgreSQL and React.

#### Current status

- [x] PostgreSQL schema and migrations
- [x] User registration and login
- [x] JWT issuance and duplicate email handling
- [x] Registration and login tests
- [ ] Authentication and admin authorization middleware
- [ ] Event management and search
- [ ] Ticket booking and cancellation
- [ ] React frontend

#### API

All event and booking endpoints require a JWT in the `Authorization: Bearer <token>` header.

| Method | Endpoint                    | Description                                                       |
| ------ | --------------------------- | ----------------------------------------------------------------- |
| POST   | `/api/auth/register`        | Register a regular user                                           |
| POST   | `/api/auth/login`           | Authenticate a user and issue a JWT                               |
| GET    | `/api/events`               | List upcoming events in start time order                          |
| POST   | `/api/events`               | Create a new event (admin only)                                   |
| PUT    | `/api/events/:id`           | Replace editable event fields (admin only)                        |
| DELETE | `/api/events/:id`           | Soft-delete an event (admin only, 204 No Content)                 |
| POST   | `/api/events/:id/add-seats` | Add seats before the event starts (admin only)                    |
| POST   | `/api/events/:id/book`      | Book tickets for an upcoming event                                |
| GET    | `/api/bookings/me`          | List your bookings, including cancellations, newest first         |
| POST   | `/api/bookings/:id/cancel`  | Cancel your booking before the event starts and restore its seats |

#### Design decisions and trade-offs

- **Access control.** The application assumes a single organization with role-based access control. All administrators can manage all events, regardless of who created them. Only the booking owner may cancel a booking. Multi-tenancy and event-level ownership are outside the current scope.
- **Stateless authentication:** Login issues a signed JWT rather than creating a server-side session. This keeps authentication simple, but immediate token revocation and refresh tokens are outside the current scope; access tokens should expire.
- **Roles.** Public registration creates regular users only. To create an admin account, set `ADMIN_USERNAME` to the admin’s email, set `ADMIN_PASSWORD` and `ADMIN_NAME`, then run `npm run db:seed` from the repository root.
- **Duplicate emails:** PostgreSQL enforces email uniqueness, including concurrent registration attempts. The API returns 409 Conflict with a clear message for duplicates instead of exposing database errors.
- **Account enumeration:** Login returns a generic invalid-credentials error for both unknown emails and incorrect passwords. Registration deliberately provides explicit duplicate-email feedback for usability, which still reveals whether an email is registered. Email verification and stronger enumeration protection are outside the current scope.
- **Password storage:** Passwords are hashed with bcrypt and are not returned in API responses.

## My AI Usage

I implemented registration, login, JWT authentication and most of the event management APIs myself. I used OpenAI Codex to help with project setup, handling duplicate emails, listing and updating events, and implementing the booking APIs.

For bookings, I wrote down the request and response formats, the error cases and what I wanted to test. I asked Codex to write the tests, run them to see why they failed, and then implement the behavior. I've kept some of my [prompts](./prompts) in the repo.

Where did this help the most? Testing concurrent requests. In one run, seven out of eight requests to cancel the same booking succeeded. We were already using a transaction, but multiple requests could read the booking as confirmed before any of them updated it. Locking the row with `SELECT ... FOR UPDATE` fixed that. Codex saved me time writing the test setup, and I could see exactly why the transaction alone wasn't enough.
