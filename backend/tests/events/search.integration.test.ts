import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "@/app";
import { pool } from "@/db/pool";
import { insertEvent } from "@/modules/events/events.repository";

describe("GET /api/events/search", () => {
  let user: string;
  let admin: string;

  beforeAll(async () => {
    // Keep fixtures and requests on the connection that owns the temporary table.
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

    const token = (role: string) =>
      jwt.sign({ role }, secret, { subject: randomUUID(), expiresIn: "1h" });

    user = token("user");
    admin = token("admin");
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE pg_temp.events");
  });

  afterAll(async () => {
    await pool.end();
  });

  function search(token = user) {
    return request(app)
      .get("/api/events/search")
      .auth(token, { type: "bearer" });
  }

  it("rejects unauthenticated requests", async () => {
    await request(app)
      .get("/api/events/search")
      .expect(401, { error: "Unauthorized" });
  });

  it("allows administrators to search and returns an empty list when no events exist", async () => {
    await search(admin).expect(200, { events: [] });
  });

  it("returns the same upcoming events as the listing endpoint for a user without filters", async () => {
    const event = {
      name: "Developer Conference",
      venue: "New Delhi",
      category: "conference",
      ticketPrice: 49900,
      availableSeats: 100,
    };
    const startsAt = (days: number) =>
      new Date(Date.now() + days * 86400000).toISOString();

    await insertEvent({ ...event, code: "LATER", startsAt: startsAt(3) });
    await insertEvent({ ...event, code: "PAST", startsAt: startsAt(-1) });
    await insertEvent({ ...event, code: "DELETED", startsAt: startsAt(2) });
    await pool.query(
      "UPDATE pg_temp.events SET deleted_at = NOW() WHERE code = 'DELETED'",
    );

    await insertEvent({
      ...event,
      code: "SOLD",
      startsAt: startsAt(1),
      availableSeats: 0,
    });

    const listing = await request(app)
      .get("/api/events")
      .auth(user, { type: "bearer" })
      .expect(200);

    const { body } = await search().expect(200);
    expect(body).toEqual(listing.body);
    expect(body.events).toEqual([
      expect.objectContaining({ code: "SOLD", availableSeats: 0 }),
      expect.objectContaining({ code: "LATER" }),
    ]);
  });

  describe("text filters", () => {
    beforeEach(async () => {
      const event = {
        name: "Developer Conference",
        venue: "New Delhi",
        category: "Technology",
        ticketPrice: 49900,
        availableSeats: 100,
      };
      const fixtures = [
        { code: "DEV", availableSeats: 0 },
        { code: "OTHER_NAME", name: "Design Workshop" },
        { code: "OTHER_VENUE", venue: "Mumbai" },
        { code: "OTHER_CATEGORY", category: "Technology Expo" },
        { code: "LITERAL", name: "100% SQL", venue: "Hall_A" },
      ];
      for (const [index, fixture] of fixtures.entries()) {
        await insertEvent({
          ...event,
          ...fixture,
          startsAt: new Date(Date.now() + (index + 1) * 86400000).toISOString(),
        });
      }
    });

    it.each([
      [
        "exact name",
        { name: "Developer Conference" },
        ["DEV", "OTHER_VENUE", "OTHER_CATEGORY"],
      ],
      [
        "partial name ignoring case",
        { name: "vELop" },
        ["DEV", "OTHER_VENUE", "OTHER_CATEGORY"],
      ],
      [
        "partial venue ignoring case",
        { venue: "  dEL  " },
        ["DEV", "OTHER_NAME", "OTHER_CATEGORY"],
      ],
      [
        "exact category ignoring case",
        { category: "tECHnology" },
        ["DEV", "OTHER_NAME", "OTHER_VENUE", "LITERAL"],
      ],
      [
        "all supplied filters",
        { name: "developer", venue: "delhi", category: "technology" },
        ["DEV"],
      ],
      ["a literal percent sign", { name: "%" }, ["LITERAL"]],
      ["a literal underscore", { venue: "_" }, ["LITERAL"]],
    ] as const)("matches %s", async (_, filters, codes) => {
      const { body } = await search().query(filters).expect(200);
      expect(body.events).toEqual(
        codes.map((code) => expect.objectContaining({ code })),
      );
    });

    it("returns an empty array when no name matches", async () => {
      await search().query({ name: "Nonexistent" }).expect(200, { events: [] });
    });

    it("matches SQL-like text literally and leaves all records unchanged", async () => {
      const name = "' OR 1=1 --";
      await pool.query(
        "UPDATE pg_temp.events SET name = $1 WHERE code = 'DEV'",
        [name],
      );
      const snapshot = async () =>
        (await pool.query("SELECT * FROM pg_temp.events ORDER BY code")).rows;
      const before = await snapshot();
      const { body } = await search().query({ name }).expect(200);
      expect(body.events).toEqual([
        expect.objectContaining({ code: "DEV", name }),
      ]);
      expect(await snapshot()).toEqual(before);
    });
  });

  it.each([
    "name=",
    "venue=",
    "category=",
    "name=%20%20",
    "name=a&name=b",
    "venue=a&venue=b",
    "category=a&category=b",
    "unknown=value",
    "name=developer&sort=price",
  ])("rejects invalid search parameters %s", async (query) => {
    await search()
      .query(query)
      .expect(400, { error: "Invalid search parameters" });
  });

  it("keeps search validation separate from the listing endpoint", async () => {
    await request(app)
      .get("/api/events?unknown=value")
      .auth(user, { type: "bearer" })
      .expect(200, { events: [] });
  });
});
