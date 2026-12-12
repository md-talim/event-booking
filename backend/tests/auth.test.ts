import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../src/app";

describe("POST /api/auth/register", () => {
  it("registers a user with valid details", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Talim",
        email: "talim@example.com",
        password: "example-password",
      })
      .expect(201)
      .expect("Content-Type", /json/);

    expect(response.body).toEqual({
      id: expect.any(String),
      name: "Talim",
      email: "talim@example.com",
    });
  });
});
