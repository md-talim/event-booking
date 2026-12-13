import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "@/app";
import { pool } from "@/db/pool";
import { insertEvent } from "@/modules/events/events.repository";

describe("GET /api/events", () => {
  let token: string;

  beforeAll(async () => {
    // Keep the route and fixtures on the same connection so they share a
    // temporary table isolated from concurrent event creation tests.
    pool.options.max = 1;
    const { rows } = await pool.query("SELECT current_database() AS database");
    expect(rows[0].database).toBe("event_booking_test");

    await pool.query(
      "CREATE TEMP TABLE events (LIKE public.events INCLUDING ALL)",
    );

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error("Set JWT_SECRET in the Vitest config");
    }

    token = jwt.sign({ role: "user" }, secret, {
      subject: randomUUID(),
      expiresIn: "1h",
    });
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE pg_temp.events");
  });

  afterAll(async () => {
    await pool.end();
  });

  function listEvents() {
    return request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${token}`);
  }

  it("returns an empty list when there are no events", async () => {
    await listEvents().expect(200, { events: [] });
  });

  it("rejects unauthenticated requests", async () => {
    await request(app).get("/api/events").expect(401);
  });

  it("lists all upcoming, non-deleted events in start order, including sold-out events", async () => {
    const event = {
      name: "Developer Conference",
      venue: "New Delhi",
      category: "conference",
      ticketPrice: 49900,
      availableSeats: 100,
    };

    const day = 24 * 60 * 60 * 1000;
    const startsAt = (days: number) =>
      new Date(Date.now() + days * day).toISOString();

    const later = await insertEvent({
      ...event,
      code: "LATER",
      startsAt: startsAt(3),
    });

    await insertEvent({ ...event, code: "PAST", startsAt: startsAt(-1) });
    await insertEvent({ ...event, code: "DELETED", startsAt: startsAt(2) });

    await pool.query(
      "UPDATE pg_temp.events SET deleted_at = now() WHERE code = 'DELETED'",
    );

    const soldOut = await insertEvent({
      ...event,
      code: "SOLD",
      startsAt: startsAt(1),
      availableSeats: 0,
    });

    const response = await listEvents().expect(200);

    expect(response.body.events).toHaveLength(2);
    expect(response.body).toEqual({
      events: [soldOut, later].map((row) => ({
        ...row,
        startsAt: row.startsAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
    });
  });
});
