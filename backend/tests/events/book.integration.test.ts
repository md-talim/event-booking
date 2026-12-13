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

describe("POST /api/events/:id/book", () => {
  let userId: string;
  let event: Awaited<ReturnType<typeof insertEvent>>;

  beforeAll(async () => {
    const { rows } = await pool.query("SELECT current_database() AS database");
    expect(rows[0].database).toBe("event_booking_test");

    const user = await insertUser({
      name: "Ticket Buyer",
      email: `${randomUUID()}@example.com`,
      passwordHash: "unused",
    });
    userId = user.id;
  });

  beforeEach(async () => {
    event = await insertEvent({
      code: randomUUID(),
      name: "Developer Conference",
      venue: "New Delhi",
      category: "conference",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      ticketPrice: 49900,
      availableSeats: 5,
    });
  });

  afterEach(async () => {
    if (!event) return;
    await pool.query("DELETE FROM bookings WHERE event_id = $1", [event.id]);
    await pool.query("DELETE FROM events WHERE id = $1", [event.id]);
  });

  afterAll(async () => {
    if (userId) await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    await pool.end();
  });

  async function availableSeats() {
    const { rows } = await pool.query(
      "SELECT available_seats FROM events WHERE id = $1",
      [event.id],
    );
    return rows[0].available_seats;
  }

  function book(id: string = event.id, subject = userId) {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error("Set JWT_SECRET in the Vitest config");
    const token = jwt.sign({ role: "user" }, secret, {
      subject,
      expiresIn: "1h",
    });
    return request(app)
      .post(`/api/events/${id}/book`)
      .auth(token, { type: "bearer" });
  }

  async function expectNoPurchase() {
    expect(await availableSeats()).toBe(event.availableSeats);
    const { rows } = await pool.query(
      "SELECT id FROM bookings WHERE event_id = $1",
      [event.id],
    );
    expect(rows).toEqual([]);
  }

  it("rejects unauthenticated booking requests", async () => {
    await request(app)
      .post(`/api/events/${event.id}/book`)
      .send({ tickets: 2 })
      .expect(401, { error: "Authentication required" });
    await expectNoPurchase();
  });

  it("rejects malformed event IDs", async () => {
    await book("invalid")
      .send({ tickets: 1 })
      .expect(400, { error: "Invalid event ID" });
    await expectNoPurchase();
  });

  it.each([
    {},
    { tickets: 0 },
    { tickets: -1 },
    { tickets: 1.5 },
    { tickets: "2" },
    { tickets: "two" },
    { tickets: null },
  ])("rejects invalid ticket input %j", async (body) => {
    await book()
      .send(body)
      .expect(400, { error: "Tickets must be a positive integer" });
    await expectNoPurchase();
  });

  it.each(["userId", "eventId", "totalPrice", "ticketPrice", "status"])(
    "rejects client-provided %s",
    async (key) => {
      await book()
        .send({ tickets: 1, [key]: "override" })
        .expect(400);
      await expectNoPurchase();
    },
  );

  it("rejects missing events", async () => {
    await book(randomUUID())
      .send({ tickets: 1 })
      .expect(404, { error: "Event not found" });
    await expectNoPurchase();
  });

  it("rejects deleted events", async () => {
    await pool.query("UPDATE events SET deleted_at = NOW() WHERE id = $1", [
      event.id,
    ]);
    await book().send({ tickets: 1 }).expect(404, { error: "Event not found" });
    await expectNoPurchase();
  });

  it("rejects events that have started", async () => {
    await pool.query("UPDATE events SET starts_at = NOW() WHERE id = $1", [
      event.id,
    ]);
    await book()
      .send({ tickets: 1 })
      .expect(409, { error: "Cannot book an event that has already started" });
    await expectNoPurchase();
  });

  it("rejects requests exceeding available seats", async () => {
    await book()
      .send({ tickets: 6 })
      .expect(409, { error: "Not enough seats available" });
    await expectNoPurchase();
  });

  it("confirms tickets for the authenticated user at the stored price", async () => {
    const { body } = await book().send({ tickets: 2 }).expect(201);
    expect(body).toEqual({
      booking: {
        id: expect.any(String),
        userId,
        eventId: event.id,
        tickets: 2,
        totalPrice: 99800,
        status: "confirmed",
        bookedAt: expect.any(String),
        cancelledAt: null,
      },
    });

    const { rows } = await pool.query(
      "SELECT * FROM bookings WHERE event_id = $1",
      [event.id],
    );
    expect(rows).toEqual([
      {
        id: body.booking.id,
        user_id: userId,
        event_id: event.id,
        ticket_count: 2,
        total_price: "99800",
        status: "confirmed",
        booked_at: new Date(body.booking.bookedAt),
        cancelled_at: null,
      },
    ]);
    expect(rows[0].booked_at.toISOString()).toBe(body.booking.bookedAt);
  });

  it("allows a user to book again and deducts each purchase", async () => {
    const first = await book().send({ tickets: 2 }).expect(201);
    expect(await availableSeats()).toBe(3);

    const second = await book().send({ tickets: 1 }).expect(201);
    expect(second.body.booking.id).not.toBe(first.body.booking.id);
    expect(second.body.booking.totalPrice).toBe(49900);
    expect(await availableSeats()).toBe(2);
  });

  it("allows booking all remaining seats exactly once", async () => {
    await book().send({ tickets: 5 }).expect(201);
    expect(await availableSeats()).toBe(0);
    await book()
      .send({ tickets: 1 })
      .expect(409, { error: "Not enough seats available" });
    expect(await availableSeats()).toBe(0);
  });

  it("rolls back the seat deduction if the booking insert fails", async () => {
    // A valid token for a missing user violates the booking foreign key.
    await book(event.id, randomUUID()).send({ tickets: 2 }).expect(500);
    await expectNoPurchase();
  });

  it("prevents concurrent purchases from overselling an event", async () => {
    // Open connections first so the requests race on the same event.
    await Promise.all(Array.from({ length: 8 }, () => pool.query("SELECT 1")));
    const responses = await Promise.all(
      Array.from({ length: 8 }, () => book().send({ tickets: 4 })),
    );

    expect(
      responses.filter((response) => response.status === 201),
    ).toHaveLength(1);
    const rejected = responses.filter((response) => response.status !== 201);
    for (const response of rejected) {
      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: "Not enough seats available" });
    }

    expect(await availableSeats()).toBe(1);
    const { rows } = await pool.query(
      "SELECT ticket_count FROM bookings WHERE event_id = $1",
      [event.id],
    );
    expect(rows).toEqual([{ ticket_count: 4 }]);
  });
});
