import { DatabaseError } from "pg";
import { pool } from "@/db/pool";

type NewUser = {
  name: string;
  email: string;
  passwordHash: string;
};

type RegisteredUser = {
  id: string;
  name: string;
  email: string;
};

type ExistingUser = {
  id: string;
  password_hash: string;
  role: "user" | "admin";
};

export class DuplicateEmailError extends Error {
  constructor(cause: DatabaseError) {
    super("Email is already registered", { cause });
    this.name = "DuplicateEmailError";
  }
}

export async function insertUser(user: NewUser): Promise<RegisteredUser> {
  try {
    const { rows } = await pool.query<RegisteredUser>(
      `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id, name, email`,
      [user.name, user.email, user.passwordHash],
    );

    return rows[0];
  } catch (error) {
    if (
      error instanceof DatabaseError &&
      error.code === "23505" &&
      error.constraint === "users_email_key"
    ) {
      throw new DuplicateEmailError(error);
    }

    throw error;
  }
}

export async function findUserByEmail(email: string) {
  const { rows } = await pool.query<ExistingUser>(
    "SELECT id, password_hash, role FROM users WHERE email = $1",
    [email],
  );

  return rows[0] ?? null;
}
