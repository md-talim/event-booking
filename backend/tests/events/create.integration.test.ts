import { app } from "@/app";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { beforeAll, describe, it } from "vitest";

describe("POST /api/events", () => {
  const event = {
    code: `CONF-${randomUUID()}`,
    name: "Developer Conference",
    venue: "New Delhi",
    category: "conference",
    startsAt: "2027-01-15T10:00:00+05:30",
    ticketPrice: 49900,
    availableSeats: 100,
  };

  let adminToken: string;
  let userToken: string;

  beforeAll(async () => {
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
