import bcrypt from "bcrypt";
import type { RegisterInput } from "./auth.model";
import { insertUser } from "./auth.repository";

export async function registerUser({ name, email, password }: RegisterInput) {
  const passwordHash = await bcrypt.hash(password, 12);
  return insertUser({ name, email, passwordHash });
}
