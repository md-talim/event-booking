import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { app } from "@/app";
import { pool } from "@/db/pool";

describe("POST /api/auth/register", () => {
  const email = `registration-${randomUUID()}@example.com`;
  const password = "example-password";
  let usingTestDatabase = false;

  beforeAll(async () => {
    const { rows } = await pool.query<{ database: string }>(
      "SELECT current_database() AS database",
    );
    expect(rows[0]?.database).toBe("event_booking_test");
    usingTestDatabase = true;
  });

  afterEach(async () => {
    if (usingTestDatabase) {
      await pool.query("DELETE FROM users WHERE email = $1", [email]);
    }
  });

  afterAll(async () => {
    await pool.end();
  });

  it("registers a user with valid details", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Talim",
        email,
        password,
      })
      .expect(201)
      .expect("Content-Type", /json/);

    expect(response.body).toEqual({
      id: expect.any(String),
      name: "Talim",
      email,
    });

    const { rows } = await pool.query<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE id = $1 AND email = $2",
      [response.body.id, email],
    );
    expect(rows).toHaveLength(1);
    expect(await bcrypt.compare(password, rows[0]!.password_hash)).toBe(true);
  });

  it("rejects registration with an email that is already registered", async () => {
    const details = { name: "Talim", email, password };

    await request(app).post("/api/auth/register").send(details).expect(201);

    await request(app)
      .post("/api/auth/register")
      .send(details)
      .expect(409, { error: "Email is already registered" });
  });

  it("rejects a short password", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ name: "Talim", email, password: "shortpw" })
      .expect(400, { error: "Invalid registration details" });
  });
});
