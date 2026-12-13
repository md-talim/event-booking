import { app } from "@/app";
import { pool } from "@/db/pool";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

describe("DELETE /api/events/:id", () => {
  let admin: string;
  let otherAdmin: string;
  let user: string;
  let id: string;

  beforeAll(async () => {
    // Keep requests and fixtures on the same temporary table as in the list tests.
    pool.options.max = 1;
    const { rows } = await pool.query("SELECT current_database() AS database");
    expect(rows[0].database).toBe("event_booking_test");
    await pool.query(
      "CREATE TEMP TABLE events (LIKE public.events INCLUDING ALL)",
    );

    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error("Set JWT_SECRET in the Vitest config");
    const token = (role: string) =>
      jwt.sign({ role }, secret, { subject: randomUUID(), expiresIn: "1h" });
    admin = token("admin");
    otherAdmin = token("admin");
    user = token("user");
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createEvent() {
    const { body } = await request(app)
      .post("/api/events")
      .auth(admin, { type: "bearer" })
      .send({
        code: randomUUID(),
        name: "Developer Conference",
        venue: "New Delhi",
        category: "conference",
        startsAt: new Date(Date.now() + 86400000).toISOString(),
        ticketPrice: 49900,
        availableSeats: 100,
      })
      .expect(201);
    return body.event.id as string;
  }

  beforeEach(async () => {
    await pool.query("TRUNCATE pg_temp.events");
    id = await createEvent();
  });

  function remove(eventId: string, token = admin) {
    return request(app)
      .delete(`/api/events/${eventId}`)
      .auth(token, { type: "bearer" });
  }

  async function timestamps() {
    const { rows } = await pool.query(
      "SELECT deleted_at, updated_at FROM pg_temp.events WHERE id = $1",
      [id],
    );
    return rows[0];
  }

  it("soft-deletes only the selected event and hides it from the list", async () => {
    const remaining = await createEvent();
    await remove(id).expect(204, "");
    const row = await timestamps();
    expect(row.deleted_at).toBeInstanceOf(Date);
    expect(row.updated_at).toEqual(row.deleted_at);

    const { body } = await request(app)
      .get("/api/events")
      .auth(user, { type: "bearer" })
      .expect(200);
    expect(body.events).toEqual([expect.objectContaining({ id: remaining })]);
  });

  it("allows another admin to delete the event", async () => {
    await remove(id, otherAdmin).expect(204);
    expect((await timestamps()).deleted_at).toBeInstanceOf(Date);
  });

  it("rejects regular users without changing the event", async () => {
    await remove(id, user).expect(403);
    expect((await timestamps()).deleted_at).toBeNull();
  });

  it("rejects unauthenticated requests without changing the event", async () => {
    await request(app).delete(`/api/events/${id}`).expect(401);
    expect((await timestamps()).deleted_at).toBeNull();
  });

  it("rejects malformed IDs", async () => {
    await remove("invalid").expect(400);
  });

  it("returns 404 for a nonexistent event", async () => {
    await remove(randomUUID()).expect(404, { error: "Event not found" });
  });

  it("returns 404 on repeated deletion and preserves the original timestamps", async () => {
    await remove(id).expect(204);
    const first = await timestamps();
    await remove(id).expect(404, { error: "Event not found" });
    expect(await timestamps()).toEqual(first);
  });
});
