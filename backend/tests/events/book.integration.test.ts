import { app } from "@/app";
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
});
