import { app } from "@/app";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, it } from "vitest";

describe("POST /api/events/:id/book", () => {
  it("rejects unauthenticated booking requests", async () => {
    await request(app)
      .post(`/api/events/${randomUUID()}/book`)
      .send({ tickets: 2 })
      .expect(401, { error: "Authentication required" });
  });

  function book(id = randomUUID()) {
    const token = jwt.sign({ role: "user" }, process.env.JWT_SECRET!, {
      subject: randomUUID(),
      expiresIn: "1h",
    });
    return request(app)
      .post(`/api/events/${id}/book`)
      .auth(token, { type: "bearer" });
  }

  it("rejects malformed event IDs", async () => {
    await book("invalid")
      .send({ tickets: 1 })
      .expect(400, { error: "Invalid event ID" });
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
  });

  it.each(["userId", "eventId", "totalPrice", "ticketPrice", "status"])(
    "rejects client-provided %s",
    async (key) => {
      await book()
        .send({ tickets: 1, [key]: "override" })
        .expect(400);
    },
  );
});
