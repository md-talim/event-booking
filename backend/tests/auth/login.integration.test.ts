import { app } from "@/app";
import { pool } from "@/db/pool";
import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

describe("POST /api/auth/login", () => {
  const userId = randomUUID();
  const email = `login-${randomUUID()}@example.com`;
  const password = "correct-password";

  const adminId = randomUUID();
  const adminEmail = `admin-${randomUUID()}@example.com`;
  const mixedCaseEmail = `Mixed-${randomUUID()}@example.com`;

  let userInserted = false;

  beforeAll(async () => {
    const { rows } = await pool.query<{ database: string }>(
      "SELECT current_database() AS database",
    );
    expect(rows[0]?.database).toBe("event_booking_test");

    const passwordHash = await bcrypt.hash(password, 12);
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, 'user'),
              ($5, $6, $7, $4, 'admin')`,
      [
        userId,
        "Login Test User",
        email,
        passwordHash,
        adminId,
        "Login Test Admin",
        adminEmail,
      ],
    );
    userInserted = true;
  });

  afterAll(async () => {
    try {
      if (userInserted) {
        await pool.query("DELETE FROM users WHERE email = ANY($1::text[])", [
          [email, adminEmail, mixedCaseEmail, mixedCaseEmail.toLowerCase()],
        ]);
      }
    } finally {
      await pool.end();
    }
  });

  it.each([
    { loginEmail: email, id: userId, role: "user" },
    { loginEmail: adminEmail, id: adminId, role: "admin" },
  ])(
    "issues a signed token with the $role role",
    async ({ loginEmail, id, role }) => {
      const response = await request(app)
        .post("/api/auth/login")
        .send({ email: loginEmail, password })
        .expect(200)
        .expect("Content-Type", /json/);

      expect(response.body).toEqual({ token: expect.any(String) });

      const secret = process.env.JWT_SECRET;
      if (!secret) throw new Error("Set JWT_SECRET in the Vitest config");

      const claims = jwt.verify(response.body.token, secret, {
        algorithms: ["HS256"],
      });

      expect(claims).toEqual({
        sub: id,
        role,
        iat: expect.any(Number),
        exp: expect.any(Number),
      });

      if (
        typeof claims === "string" ||
        claims.iat == null ||
        claims.exp == null
      ) {
        throw new Error("Expected JWT claims with iat and exp");
      }

      expect(claims.exp - claims.iat).toBe(3600);
    },
  );
});
