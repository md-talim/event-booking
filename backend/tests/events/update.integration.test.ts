import { app } from "@/app";
import { pool } from "@/db/pool";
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

describe("PUT /api/events/:id", () => {
  const original = {
    code: randomUUID(),
    name: "Developer Conference",
    venue: "Delhi",
    category: "conference",
    startsAt: "2027-01-15T04:30:00.000Z",
    ticketPrice: 49900,
    availableSeats: 100,
  };
  const update = {
    code: randomUUID(),
    name: "Developer Workshop 2027",
    venue: "New Delhi",
    category: "workshop",
    startsAt: "2027-01-20T10:00:00+05:30",
    ticketPrice: 59900,
  };
  let admin: string;
  let otherAdmin: string;
  let user: string;
  let event: { id: string; createdAt: string; updatedAt: string };
  const ids: string[] = [];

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
    otherAdmin = token("admin");
    user = token("user");
  });

  async function create(code: string) {
    const response = await request(app)
      .post("/api/events")
      .auth(admin, { type: "bearer" })
      .send({ ...original, code })
      .expect(201);
    ids.push(response.body.event.id);
    return response.body.event;
  }

  beforeEach(async () => {
    event = await create(original.code);
  });

  afterEach(async () => {
    if (ids.length)
      await pool.query("DELETE FROM events WHERE id = ANY($1::uuid[])", [ids]);
    ids.length = 0;
  });

  afterAll(async () => {
    await pool.end();
  });

  function put(id: string, token = admin) {
    return request(app)
      .put(`/api/events/${id}`)
      .auth(token, { type: "bearer" });
  }

  it("updates all editable fields and preserves seats and creation time", async () => {
    const { body } = await put(event.id).send(update).expect(200);
    expect(body).toEqual({
      event: {
        ...update,
        id: event.id,
        startsAt: "2027-01-20T04:30:00.000Z",
        availableSeats: original.availableSeats,
        createdAt: event.createdAt,
        updatedAt: expect.any(String),
      },
    });

    expect(Date.parse(body.event.updatedAt)).toBeGreaterThan(
      Date.parse(event.updatedAt),
    );

    const { rows } = await pool.query(
      "SELECT code, ticket_price FROM events WHERE id = $1",
      [event.id],
    );
    expect(rows[0]).toEqual({
      code: update.code,
      ticket_price: update.ticketPrice,
    });
  });

  it("allows another admin to update the event and keep its code", async () => {
    const { body } = await put(event.id, otherAdmin)
      .send({ ...update, code: original.code })
      .expect(200);

    expect(body.event).toMatchObject({
      id: event.id,
      code: original.code,
      name: update.name,
    });
  });

  it("rejects regular users", async () => {
    await put(event.id, user).send(update).expect(403);
  });

  it("rejects unauthenticated requests", async () => {
    await request(app).put(`/api/events/${event.id}`).send(update).expect(401);
  });

  it("rejects malformed event IDs", async () => {
    await put("invalid").send(update).expect(400);
  });

  it("returns 404 for a nonexistent event", async () => {
    await put(randomUUID())
      .send(update)
      .expect(404, { error: "Event not found" });
  });

  it("returns 404 for a soft-deleted event", async () => {
    await pool.query("UPDATE events SET deleted_at = now() WHERE id = $1", [
      event.id,
    ]);
    await put(event.id).send(update).expect(404, { error: "Event not found" });
  });

  it("rejects a code belonging to another event", async () => {
    await create(update.code);
    await put(event.id)
      .send(update)
      .expect(409, { error: "Event code already exists" });
  });

  it.each(Object.keys(update))("requires %s", async (field) => {
    await put(event.id)
      .send({ ...update, [field]: undefined })
      .expect(400);
  });

  it.each([
    { field: "availableSeats", value: 50 },
    { field: "id", value: randomUUID() },
    { field: "createdAt", value: "2026-12-13T06:00:00.000Z" },
    { field: "updatedAt", value: "2026-12-13T07:00:00.000Z" },
    { field: "deletedAt", value: "2026-12-13T08:00:00.000Z" },
  ])("rejects $field", async ({ field, value }) => {
    await put(event.id)
      .send({ ...update, [field]: value })
      .expect(400);
  });
});
