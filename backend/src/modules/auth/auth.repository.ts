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

export async function insertUser(user: NewUser): Promise<RegisteredUser> {
  const { rows } = await pool.query<RegisteredUser>(
    `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id, name, email`,
    [user.name, user.email, user.passwordHash],
  );

  return rows[0];
}

export async function findUserByEmail(email: string) {
  const { rows } = await pool.query<ExistingUser>(
    "SELECT id, password_hash, role FROM users WHERE email = $1",
    [email],
  );

  return rows[0] ?? null;
}
