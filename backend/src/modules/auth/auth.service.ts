import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import type { LoginInput, RegisterInput } from "./auth.model";
import { findUserByEmail, insertUser } from "./auth.repository";

export async function registerUser({ name, email, password }: RegisterInput) {
  const passwordHash = await bcrypt.hash(password, 12);
  return insertUser({ name, email, passwordHash });
}

export async function loginUser({ email, password }: LoginInput) {
  const user = await findUserByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return null;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET must be set");
  }

  return jwt.sign({ role: user.role }, secret, {
    subject: user.id,
    expiresIn: "1h",
    algorithm: "HS256",
  });
}
