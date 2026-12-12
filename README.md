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

| Method | Endpoint             | Description                         |
| ------ | -------------------- | ----------------------------------- |
| POST   | `/api/auth/register` | Register a regular user             |
| POST   | `/api/auth/login`    | Authenticate a user and issue a JWT |

#### Design decisions and trade-offs

- **Stateless authentication:** Login issues a signed JWT rather than creating a server-side session. This keeps authentication simple, but immediate token revocation and refresh tokens are outside the current scope; access tokens should expire.
- **Roles.** Public registration creates regular users only. To create an admin account, set `ADMIN_USERNAME` to the admin’s email, set `ADMIN_PASSWORD` and `ADMIN_NAME`, then run `npm run db:seed` from the repository root.
- **Duplicate emails:** PostgreSQL enforces email uniqueness, including concurrent registration attempts. The API returns 409 Conflict with a clear message for duplicates instead of exposing database errors.
- **Account enumeration:** Login returns a generic invalid-credentials error for both unknown emails and incorrect passwords. Registration deliberately provides explicit duplicate-email feedback for usability, which still reveals whether an email is registered. Email verification and stronger enumeration protection are outside the current scope.
- **Password storage:** Passwords are hashed with bcrypt and are not returned in API responses.
