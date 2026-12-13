import { app } from "@/app";
import { pool } from "@/db/pool";
import { insertUser } from "@/modules/auth/auth.repository";
import { insertEvent } from "@/modules/events/events.repository";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

describe("GET /api/bookings/me", () => {
  let userId: string;
  let otherUserId: string;
  let token: string;
  let event: Awaited<ReturnType<typeof insertEvent>>;

  beforeAll(async () => {
    const { rows } = await pool.query("SELECT current_database() AS database");
    expect(rows[0].database).toBe("event_booking_test");

    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error("Set JWT_SECRET in the Vitest config");

    const createUser = () =>
      insertUser({
        name: "Ticket Buyer",
        email: `${randomUUID()}@example.com`,
        passwordHash: "unused",
      });
    userId = (await createUser()).id;
    otherUserId = (await createUser()).id;
    token = jwt.sign({ role: "user" }, secret, {
      subject: userId,
      expiresIn: "1h",
    });
  });

  beforeEach(async () => {
    event = await insertEvent({
      code: randomUUID(),
      name: "Developer Meetup",
      venue: "New Delhi",
      category: "Technology",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      ticketPrice: 49900,
      availableSeats: 50,
    });
  });

  afterEach(async () => {
    if (!event) return;
    await pool.query("DELETE FROM bookings WHERE event_id = $1", [event.id]);
    await pool.query("DELETE FROM events WHERE id = $1", [event.id]);
  });

  afterAll(async () => {
    if (userId) {
      await pool.query("DELETE FROM users WHERE id IN ($1, $2)", [
        userId,
        otherUserId,
      ]);
    }
    await pool.end();
  });

  function listBookings() {
    return request(app).get("/api/bookings/me").auth(token, { type: "bearer" });
  }

  async function addBooking({
    owner = userId,
    bookedAt = "2026-01-01T09:00:00.000Z",
    cancelledAt = null,
  }: { owner?: string; bookedAt?: string; cancelledAt?: string | null } = {}) {
    const status = cancelledAt ? "cancelled" : "confirmed";
    const { rows } = await pool.query(
      `INSERT INTO bookings (user_id, event_id, ticket_count, total_price,
                             status, booked_at, cancelled_at)
       VALUES ($1, $2, 2, 99800, $3, $4, $5)
       RETURNING id`,
      [owner, event.id, status, bookedAt, cancelledAt],
    );
    return rows[0].id;
  }

  it("requires authentication", async () => {
    await request(app)
      .get("/api/bookings/me")
      .expect(401, { error: "Unauthorized" });
  });

  it("returns an empty list when the user has no bookings", async () => {
    await listBookings().expect(200, { bookings: [] });
  });

  it("returns the authenticated user's bookings only", async () => {
    const id = await addBooking();
    await addBooking({ owner: otherUserId });
    const { body } = await listBookings().expect(200);
    expect(body.bookings).toEqual([
      expect.objectContaining({
        id,
        userId,
        eventId: event.id,
        tickets: 2,
        totalPrice: 99800,
        status: "confirmed",
        bookedAt: "2026-01-01T09:00:00.000Z",
        cancelledAt: null,
      }),
    ]);
  });

  it("includes confirmed and cancelled bookings in newest-first order", async () => {
    const cancelledAt = "2026-01-03T09:00:00.000Z";
    const older = await addBooking({ cancelledAt });
    const newer = await addBooking({ bookedAt: "2026-01-02T09:00:00.000Z" });
    const { body } = await listBookings().expect(200);
    expect(body.bookings).toEqual([
      expect.objectContaining({
        id: newer,
        status: "confirmed",
        cancelledAt: null,
      }),
      expect.objectContaining({ id: older, status: "cancelled", cancelledAt }),
    ]);
  });

  it("includes the associated event details", async () => {
    const id = await addBooking();
    await listBookings().expect(200, {
      bookings: [
        {
          id,
          userId,
          eventId: event.id,
          tickets: 2,
          totalPrice: 99800,
          status: "confirmed",
          bookedAt: "2026-01-01T09:00:00.000Z",
          cancelledAt: null,
          event: {
            name: event.name,
            code: event.code,
            venue: event.venue,
            category: event.category,
            startsAt: event.startsAt.toISOString(),
          },
        },
      ],
    });
  });

  it("keeps bookings for past events", async () => {
    const id = await addBooking();
    await pool.query(
      "UPDATE events SET starts_at = NOW() - INTERVAL '1 day' WHERE id = $1",
      [event.id],
    );
    const { body } = await listBookings().expect(200);
    expect(body.bookings).toEqual([expect.objectContaining({ id })]);
  });

  it("keeps bookings for soft-deleted events", async () => {
    const id = await addBooking();
    await pool.query("UPDATE events SET deleted_at = NOW() WHERE id = $1", [
      event.id,
    ]);
    const { body } = await listBookings().expect(200);
    expect(body.bookings).toEqual([expect.objectContaining({ id })]);
  });

  it("preserves the original total when the ticket price changes", async () => {
    await addBooking();
    await pool.query("UPDATE events SET ticket_price = 79900 WHERE id = $1", [
      event.id,
    ]);
    const { body } = await listBookings().expect(200);
    expect(body.bookings[0].totalPrice).toBe(99800);
  });
});
