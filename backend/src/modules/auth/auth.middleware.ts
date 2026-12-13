import jwt from "jsonwebtoken";
import type { RequestHandler } from "express";
import { tokenPayloaddSchema } from "./auth.model";

export function createAuthenticate(message = "Unauthorized"): RequestHandler {
  return (req, res, next) => {
    const unauthorized = () => {
      res.status(401).json({ error: message });
    };

    const authorization = req.get("Authorization");
    const match = authorization?.match(/^Bearer +(\S+)$/i);
    if (!match) {
      return unauthorized();
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error("JWT_SECRET must be set");
    }

    const token = match[1];

    try {
      const payload = jwt.verify(token, secret, {
        algorithms: ["HS256"],
      });

      const result = tokenPayloaddSchema.safeParse(payload);
      if (!result.success) {
        return unauthorized();
      }

      req.user = {
        id: result.data.sub,
        role: result.data.role,
      };
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        return unauthorized();
      }

      throw error;
    }

    next();
  };
}

export const authenticate = createAuthenticate();

export const requireAdmin: RequestHandler = (req, res, next) => {
  if (!req.user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  if (req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  next();
};
