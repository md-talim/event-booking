import { app } from "@/app";
import { pool } from "@/db/pool";
import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

describe("POST /api/auth/login", () => {
  const email = `login-${randomUUID()}@example.com`;
  const password = "correct-password";
  let userInserted = false;

  beforeAll(async () => {
    const { rows } = await pool.query<{ database: string }>(
      "SELECT current_database() AS database",
    );
    expect(rows[0]?.database).toBe("event_booking_test");

    const passwordHash = await bcrypt.hash(password, 12);
    await pool.query(
      `INSERT INTO users (name, email, password_hash)
            VALUES ($1, $2, $3)`,
      ["Login Test User", email, passwordHash],
    );
    userInserted = true;
  });

  afterAll(async () => {
    try {
      if (userInserted) {
        await pool.query("DELETE FROM users WHERE email = $1", [email]);
      }
    } finally {
      await pool.end();
    }
  });

  it("returns a token for valid credentials", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email, password })
      .expect(200)
      .expect("Content-Type", /json/);

    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.token).not.toBe("");
  });
});
