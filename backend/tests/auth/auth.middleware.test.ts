import { randomUUID } from "node:crypto";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { authenticate, requireAdmin } from "@/modules/auth/auth.middleware";

const secret = process.env.JWT_SECRET;

if (!secret) {
  throw new Error("Set JWT_SECRET in the Vitest config");
}

const app = express();

app.get("/protected", authenticate, (req, res) => {
  res.status(200).json({ user: req.user });
});

app.get("/admin", authenticate, requireAdmin, (req, res) => {
  res.status(200).json({ user: req.user });
});

const userId = randomUUID();
const adminId = randomUUID();

const userToken = jwt.sign({ role: "user" }, secret, {
  subject: userId,
  expiresIn: "1h",
  algorithm: "HS256",
});

const adminToken = jwt.sign({ role: "admin" }, secret, {
  subject: adminId,
  expiresIn: "1h",
  algorithm: "HS256",
});

describe("authenticate", () => {
  it("allows a valid token and attaches the authenticated user", async () => {
    const response = await request(app)
      .get("/protected")
      .set("Authorization", `Bearer ${userToken}`)
      .expect(200);

    expect(response.body).toEqual({
      user: {
        id: userId,
        role: "user",
      },
    });
  });

  it("rejects a missing authorization header", async () => {
    await request(app).get("/protected").expect(401, { error: "Unauthorized" });
  });

  it.each([
    "Bearer",
    "Bearer invalid-token",
    `Basic ${userToken}`,
    `Bearer ${userToken} extra`,
  ])("rejects malformed authorization header %s", async (header) => {
    await request(app)
      .get("/protected")
      .set("Authorization", header)
      .expect(401, { error: "Unauthorized" });
  });

  it("rejects an expired token", async () => {
    const expiredToken = jwt.sign({ role: "user" }, secret, {
      subject: userId,
      expiresIn: "-1h",
      algorithm: "HS256",
    });

    await request(app)
      .get("/protected")
      .set("Authorization", `Bearer ${expiredToken}`)
      .expect(401, { error: "Unauthorized" });
  });

  it("rejects a token signed with a different secret", async () => {
    const token = jwt.sign({ role: "admin" }, randomUUID(), {
      subject: userId,
      expiresIn: "1h",
      algorithm: "HS256",
    });

    await request(app)
      .get("/protected")
      .set("Authorization", `Bearer ${token}`)
      .expect(401, { error: "Unauthorized" });
  });

  it.each([
    { label: "missing subject", payload: { role: "user" } },
    { label: "missing role", payload: { sub: userId } },
    {
      label: "invalid role",
      payload: { sub: userId, role: "superadmin" },
    },
    {
      label: "invalid subject",
      payload: { sub: "invalid-id", role: "admin" },
    },
  ])("rejects a token with $label", async ({ payload }) => {
    const token = jwt.sign(payload, secret, {
      expiresIn: "1h",
      algorithm: "HS256",
    });

    await request(app)
      .get("/protected")
      .set("Authorization", `Bearer ${token}`)
      .expect(401, { error: "Unauthorized" });
  });

  it("rejects a token without an expiration", async () => {
    const token = jwt.sign({ role: "user" }, secret, {
      subject: userId,
      algorithm: "HS256",
    });

    await request(app)
      .get("/protected")
      .set("Authorization", `Bearer ${token}`)
      .expect(401, { error: "Unauthorized" });
  });
});

describe("requireAdmin", () => {
  it("allows an authenticated admin", async () => {
    const response = await request(app)
      .get("/admin")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body).toEqual({
      user: {
        id: adminId,
        role: "admin",
      },
    });
  });

  it("rejects an authenticated regular user", async () => {
    await request(app)
      .get("/admin")
      .set("Authorization", `Bearer ${userToken}`)
      .expect(403, { error: "Forbidden" });
  });

  it("rejects an unauthenticated request", async () => {
    await request(app).get("/admin").expect(401, { error: "Unauthorized" });
  });
});
