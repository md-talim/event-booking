import bcrypt from "bcrypt";
import { registerSchema } from "@/modules/auth/auth.model";
import { pool } from "./pool";

async function seedAdmin() {
  const { ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
  if (!ADMIN_USERNAME || !ADMIN_PASSWORD || !ADMIN_NAME) {
    throw new Error("ADMIN_USERNAME, ADMIN_PASSWORD, and ADMIN_NAME must be set");
  }

  const result = registerSchema.safeParse({
    email: ADMIN_USERNAME,
    password: ADMIN_PASSWORD,
    name: ADMIN_NAME,
  });
  if (!result.success) {
    const issues = result.error.issues.map(
      ({ path, message }) => `${path.join(".")}: ${message}`,
    );
    throw new Error(`Invalid admin credentials. ${issues.join(". ")}`);
  }

  const { name, email, password } = result.data;
  const passwordHash = await bcrypt.hash(password, 12);
  const { rowCount } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email) DO NOTHING`,
    [name, email, passwordHash],
  );

  if (rowCount === 0) {
    throw new Error("A user with the admin email already exists");
  }

  console.log("Admin user created");
}

seedAdmin()
  .finally(() => pool.end())
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Admin seed failed");
    process.exitCode = 1;
  });
