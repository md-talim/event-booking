import { app } from "@/app";
import { pool } from "@/db/pool";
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

describe("POST /api/events/:id/add-seats", () => {
  let admin: string;
  let user: string;
  let event: Awaited<ReturnType<typeof insertEvent>>;

  beforeAll(async () => {
    const { rows } = await pool.query("SELECT current_database() AS database");
    expect(rows[0].database).toBe("event_booking_test");

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error("Set JWT_SECRET in the Vitest config");
    }

    const token = (role: string) =>
      jwt.sign({ role }, secret, { subject: randomUUID(), expiresIn: "1h" });

    admin = token("admin");
    user = token("user");
  });

  beforeEach(async () => {
    event = await insertEvent({
      code: randomUUID(),
      name: "Developer Conference",
      venue: "New Delhi",
      category: "conference",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      ticketPrice: 59900,
      availableSeats: 100,
    });
  });

  afterEach(async () => {
    if (event) await pool.query("DELETE FROM events WHERE id = $1", [event.id]);
  });

  afterAll(async () => {
    await pool.end();
  });

  function addSeats(id = event.id, token = admin) {
    return request(app)
      .post(`/api/events/${id}/add-seats`)
      .auth(token, { type: "bearer" });
  }

  async function availableSeats() {
    const { rows } = await pool.query(
      "SELECT available_seats FROM events WHERE id = $1",
      [event.id],
    );
    return rows[0].available_seats;
  }

  it("increments seats and returns the updated event", async () => {
    const { body } = await addSeats().send({ seats: 50 }).expect(200);
    expect(body).toEqual({
      event: {
        ...event,
        startsAt: event.startsAt.toISOString(),
        createdAt: event.createdAt.toISOString(),
        updatedAt: expect.any(String),
        availableSeats: 150,
      },
    });
    expect(Date.parse(body.event.updatedAt)).toBeGreaterThan(
      event.updatedAt.getTime(),
    );
    expect(await availableSeats()).toBe(150);
  });

  it("applies every concurrent increment to a sold-out event", async () => {
    await pool.query("UPDATE events SET available_seats = 0 WHERE id = $1", [
      event.id,
    ]);
    await Promise.all(
      [1, 2, 3, 4].map((seats) => addSeats().send({ seats }).expect(200)),
    );
    expect(await availableSeats()).toBe(10);
  });

  it("requires authentication", async () => {
    await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .send({ seats: 1 })
      .expect(401);
  });

  it("rejects regular users", async () => {
    await addSeats(event.id, user).send({ seats: 1 }).expect(403);
    expect(await availableSeats()).toBe(100);
  });

  it.each([
    {},
    { seats: 0 },
    { seats: -1 },
    { seats: 1.5 },
    { seats: "1" },
    { seats: null },
    { seats: 2147483648 },
    { seats: 1, availableSeats: 10 },
  ])("rejects invalid body %j", async (body) => {
    await addSeats().send(body).expect(400);
    expect(await availableSeats()).toBe(100);
  });

  it("rejects malformed IDs", async () => {
    await addSeats("invalid").send({ seats: 1 }).expect(400);
  });

  it("returns 404 for a missing event", async () => {
    await addSeats(randomUUID())
      .send({ seats: 1 })
      .expect(404, { error: "Event not found" });
  });

  it("returns 404 for a deleted event", async () => {
    await pool.query("UPDATE events SET deleted_at = NOW() WHERE id = $1", [
      event.id,
    ]);
    await addSeats()
      .send({ seats: 1 })
      .expect(404, { error: "Event not found" });
    expect(await availableSeats()).toBe(100);
  });

  it("rejects additions once the event has started", async () => {
    await pool.query("UPDATE events SET starts_at = NOW() WHERE id = $1", [
      event.id,
    ]);
    await addSeats()
      .send({ seats: 1 })
      .expect(409, { error: "Event has already started" });
    expect(await availableSeats()).toBe(100);
  });

  it("rejects increments that would overflow the seat count", async () => {
    await addSeats().send({ seats: 2147483647 }).expect(409);
    expect(await availableSeats()).toBe(100);
  });
});
