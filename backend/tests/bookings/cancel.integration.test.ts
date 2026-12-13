import { app } from "@/app";
import { pool } from "@/db/pool";
import { bookTickets } from "@/modules/bookings/bookings.repository";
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

describe("POST /api/bookings/:id/cancel", () => {
  const owner = randomUUID();
  const other = randomUUID();
  const admin = randomUUID();
  let eventId: string;
  let bookingId: string;
  let bookedAt: Date;

  beforeAll(async () => {
    const { rows } = await pool.query("SELECT current_database() AS database");
    expect(rows[0].database).toBe("event_booking_test");

    for (const id of [owner, other, admin]) {
      await pool.query(
        `INSERT INTO users (id, name, email, password_hash, role)
         VALUES ($1, 'Test User', $2, 'unused', $3)`,
        [id, `${id}@example.com`, id === admin ? "admin" : "user"],
      );
    }
  });

  beforeEach(async () => {
    const event = await insertEvent({
      code: randomUUID(),
      name: "Developer Meetup",
      venue: "New Delhi",
      category: "Technology",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      ticketPrice: 49900,
      availableSeats: 10,
    });
    eventId = event.id;
    const booking = await bookTickets(eventId, owner, 2);
    if (typeof booking === "string") throw new Error(booking);
    bookingId = booking.id;
    bookedAt = booking.bookedAt;
  });

  afterEach(async () => {
    if (!eventId) return;
    await pool.query("DELETE FROM bookings WHERE event_id = $1", [eventId]);
    await pool.query("DELETE FROM events WHERE id = $1", [eventId]);
  });

  afterAll(async () => {
    await pool.query("DELETE FROM users WHERE id IN ($1, $2, $3)", [
      owner,
      other,
      admin,
    ]);
    await pool.end();
  });

  function cancel(id = bookingId, subject: string = owner) {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error("Set JWT_SECRET in the Vitest config");
    const token = jwt.sign(
      { role: subject === admin ? "admin" : "user" },
      secret,
      {
        subject,
        expiresIn: "1h",
      },
    );
    return request(app)
      .post(`/api/bookings/${id}/cancel`)
      .auth(token, { type: "bearer" });
  }

  async function storedBooking() {
    const { rows } = await pool.query(
      `SELECT b.*, e.available_seats
       FROM bookings b JOIN events e ON e.id = b.event_id
       WHERE b.id = $1`,
      [bookingId],
    );
    return rows[0];
  }

  it("cancels the entire booking and restores its seats", async () => {
    const { body } = await cancel().expect(200);
    const stored = await storedBooking();
    expect(stored).toEqual({
      id: bookingId,
      user_id: owner,
      event_id: eventId,
      ticket_count: 2,
      total_price: "99800",
      booked_at: bookedAt,
      status: "cancelled",
      cancelled_at: expect.any(Date),
      available_seats: 10,
    });
    expect(body).toEqual({
      booking: {
        id: bookingId,
        userId: owner,
        eventId,
        tickets: 2,
        totalPrice: 99800,
        status: "cancelled",
        bookedAt: bookedAt.toISOString(),
        cancelledAt: stored.cancelled_at.toISOString(),
      },
    });
  });

  it("requires authentication", async () => {
    await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .expect(401, { error: "Authentication required" });
  });

  it("rejects invalid booking IDs", async () => {
    await cancel("invalid").expect(400, { error: "Invalid booking ID" });
  });

  it("rejects missing bookings", async () => {
    await cancel(randomUUID()).expect(404, { error: "Booking not found" });
  });

  it.each([
    ["another user", other],
    ["an admin", admin],
  ])("rejects cancellation by %s", async (_, subject) => {
    await cancel(bookingId, subject).expect(403, {
      error: "You cannot cancel this booking",
    });
  });

  it("rejects cancellation once the event starts", async () => {
    await pool.query("UPDATE events SET starts_at = NOW() WHERE id = $1", [
      eventId,
    ]);
    await cancel().expect(409, {
      error: "Cannot cancel a booking after the event has started",
    });
  });

  it("rejects an already cancelled booking", async () => {
    await cancel().expect(200);
    await cancel().expect(409, { error: "Booking is already cancelled" });
  });
});
