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

  describe("date filters", () => {
    const year = new Date().getUTCFullYear() + 1;
    const first = `${year}-01-01T09:00:00Z`;
    const second = `${year}-01-02T09:00:00Z`;
    const third = `${year}-01-03T09:00:00Z`;
    const last = `${year}-01-04T09:00:00Z`;
    const past = new Date(Date.now() - 86400000).toISOString();

    it.each([
      ["includes the lower bound alone", { startDate: third }, [third, last]],
      ["includes the upper bound alone", { endDate: second }, [first, second]],
      [
        "includes both boundaries",
        { startDate: second, endDate: third },
        [second, third],
      ],
      [
        "accepts equal bounds",
        { startDate: second, endDate: second },
        [second],
      ],
      [
        "compares equivalent instants across offsets",
        {
          startDate: `${year}-01-02T14:30:00+05:30`,
          endDate: second,
        },
        [second],
      ],
      [
        "excludes past events inside the range",
        { startDate: past, endDate: first },
        [first],
      ],
    ] as const)("%s", async (_, filters, expected) => {
      for (const startsAt of [past, last, third, second, first]) {
        await insertEvent({
          code: randomUUID(),
          name: "Developer Conference",
          venue: "New Delhi",
          category: "conference",
          ticketPrice: 49900,
          availableSeats: 100,
          startsAt,
        });
      }

      const { body } = await search().query(filters).expect(200);
      expect(body.events).toEqual(
        expected.map((date) =>
          expect.objectContaining({ startsAt: new Date(date).toISOString() }),
        ),
      );
    });

    it.each([
      { startDate: "invalid" },
      { endDate: "2027-02-30T12:00:00Z" },
      { startDate: "2027-01-01" },
      { endDate: "2027-01-01T12:00:00" },
      { startDate: "" },
      { endDate: "" },
      { startDate: [first, second] },
      { endDate: [second, third] },
      { startDate: third, endDate: second },
      {
        startDate: "2027-01-01T12:00:00.000002Z",
        endDate: "2027-01-01T12:00:00.000001Z",
      },
      { startDate: "2027-01-01T12:00:00+18:00" },
      { endDate: "0000-01-01T12:00:00Z" },
      { startDate: second, endDate: `${year}-01-02T10:00:00+02:00` },
    ])("rejects invalid date filters %j", async (filters) => {
      await search()
        .query(filters)
        .expect(400, { error: "Invalid search parameters" });
    });
  });

  describe("price filters", () => {
    it.each([
      ["minimum only", { minPrice: 50000 }, [50000, 50001]],
      ["maximum only", { maxPrice: 10000 }, [0, 10000]],
      ["both boundaries", { minPrice: 10000, maxPrice: 50000 }, [10000, 50000]],
      ["equal bounds", { minPrice: 10000, maxPrice: 10000 }, [10000]],
      ["zero minimum", { minPrice: 0 }, [0, 10000, 50000, 50001]],
      ["free events only", { maxPrice: 0 }, [0]],
    ] as const)(
      "filters prices in paise with %s",
      async (_, filters, expected) => {
        for (const [index, ticketPrice] of [0, 10000, 50000, 50001].entries()) {
          await insertEvent({
            code: randomUUID(),
            name: "Developer Conference",
            venue: "New Delhi",
            category: "Technology",
            startsAt: new Date(
              Date.now() + (index + 1) * 86400000,
            ).toISOString(),
            ticketPrice,
            availableSeats: 100,
          });
        }

        const { body } = await search().query(filters).expect(200);
        expect(body.events).toEqual(
          expected.map((ticketPrice) =>
            expect.objectContaining({ ticketPrice }),
          ),
        );
      },
    );

    it.each([
      { minPrice: "-1" },
      { maxPrice: "1.5" },
      { minPrice: "free" },
      { maxPrice: "1e3" },
      { minPrice: "" },
      { maxPrice: " " },
      { minPrice: "2147483648" },
      { minPrice: "10", maxPrice: "2" },
      { minPrice: "1", maxPrice: "0" },
      { minPrice: ["1", "2"] },
      { maxPrice: ["1", "2"] },
    ])("rejects invalid price filters %j", async (filters) => {
      await search()
        .query(filters)
        .expect(400, { error: "Invalid search parameters" });
    });
  });

  it("requires all seven filters to match the same event", async () => {
    const day = (days: number) =>
      new Date(Date.now() + days * 86400000).toISOString();
    const event = {
      name: "Developer Conference",
      venue: "New Delhi",
      category: "Technology",
      startsAt: day(3),
      ticketPrice: 49900,
      availableSeats: 0,
    };
    const fixtures = [
      { code: "MATCH" },
      { code: "NAME", name: "Design Workshop" },
      { code: "VENUE", venue: "Mumbai" },
      { code: "CATEGORY", category: "Technology Expo" },
      { code: "EARLY", startsAt: day(1) },
      { code: "LATE", startsAt: day(5) },
      { code: "CHEAP", ticketPrice: 9999 },
      { code: "EXPENSIVE", ticketPrice: 50001 },
    ];
    for (const fixture of fixtures) {
      await insertEvent({ ...event, ...fixture });
    }

    const { body } = await search()
      .query({
        name: "developer",
        venue: "delhi",
        category: "technology",
        startDate: day(2),
        endDate: day(4),
        minPrice: 10000,
        maxPrice: 50000,
      })
      .expect(200);
    expect(body.events).toEqual([expect.objectContaining({ code: "MATCH" })]);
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
