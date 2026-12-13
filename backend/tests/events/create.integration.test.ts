import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { app } from "@/app";
import { pool } from "@/db/pool";

describe("POST /api/events", () => {
  const event = {
    code: `CONF-${randomUUID()}`,
    name: "Developer Conference",
    venue: "Delhi",
    category: "conference",
    startsAt: "2027-01-15T10:00:00+05:30",
    ticketPrice: 49900,
    availableSeats: 100,
  };

  let adminToken: string;
  let userToken: string;
  let usingTestDatabase = false;

  beforeAll(async () => {
    const { rows } = await pool.query<{ database: string }>(
      "SELECT current_database() AS database",
    );

    expect(rows[0]?.database).toBe("event_booking_test");
    usingTestDatabase = true;

    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error("Set JWT_SECRET in the Vitest config");

    adminToken = jwt.sign({ role: "admin" }, secret, {
      subject: randomUUID(),
      expiresIn: "1h",
      algorithm: "HS256",
    });

    userToken = jwt.sign({ role: "user" }, secret, {
      subject: randomUUID(),
      expiresIn: "1h",
      algorithm: "HS256",
    });
  });

  afterEach(async () => {
    if (usingTestDatabase) {
      await pool.query("DELETE FROM events WHERE code = $1", [event.code]);
    }
  });

  afterAll(async () => {
    await pool.end();
  });

  it("allows an admin to create an event", async () => {
    const response = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(event)
      .expect(201)
      .expect("Content-Type", /json/);

    expect(response.body).toEqual({
      event: {
        ...event,
        id: expect.any(String),
        startsAt: "2027-01-15T04:30:00.000Z",
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });

    const { rows } = await pool.query(
      `SELECT id, code, name, venue, category, starts_at,
              ticket_price, available_seats, created_at, updated_at
       FROM events
       WHERE id = $1`,
      [response.body.event.id],
    );

    expect(rows).toEqual([
      {
        id: response.body.event.id,
        code: event.code,
        name: event.name,
        venue: event.venue,
        category: event.category,
        starts_at: new Date(event.startsAt),
        ticket_price: event.ticketPrice,
        available_seats: event.availableSeats,
        created_at: new Date(response.body.event.createdAt),
        updated_at: new Date(response.body.event.updatedAt),
      },
    ]);
  });

  it("allows an event with zero ticket price and zero available seats", async () => {
    const response = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...event,
        ticketPrice: 0,
        availableSeats: 0,
      })
      .expect(201);

    expect(response.body.event).toMatchObject({
      ticketPrice: 0,
      availableSeats: 0,
    });
  });

  it("rejects unauthenticated requests with 401", async () => {
    await request(app).post("/api/events").send(event).expect(401);
  });

  it("rejects an invalid token with 401", async () => {
    await request(app)
      .post("/api/events")
      .set("Authorization", "Bearer invalid-token")
      .send(event)
      .expect(401);
  });

  it("rejects regular users with 403", async () => {
    await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${userToken}`)
      .send(event)
      .expect(403);
  });

  it("rejects a duplicate event code with 409", async () => {
    await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(event)
      .expect(201);

    await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...event, name: "Another Conference" })
      .expect(409);
  });

  it.each([
    { label: "empty code", input: { code: "" } },
    { label: "whitespace-only code", input: { code: "   " } },
    { label: "empty name", input: { name: "" } },
    { label: "empty venue", input: { venue: "" } },
    { label: "empty category", input: { category: "" } },
    { label: "invalid datetime", input: { startsAt: "invalid" } },
    {
      label: "datetime without timezone",
      input: { startsAt: "2027-01-15T10:00:00" },
    },
    {
      label: "negative ticket price",
      input: { ticketPrice: -1 },
    },
    {
      label: "fractional ticket price",
      input: { ticketPrice: 99.5 },
    },
    {
      label: "negative available seats",
      input: { availableSeats: -1 },
    },
    {
      label: "fractional available seats",
      input: { availableSeats: 1.5 },
    },
  ])("rejects $label with 400", async ({ input }) => {
    await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...event, ...input })
      .expect(400);
  });
});
