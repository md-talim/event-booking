import "dotenv/config";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL must be set before importing the app");
  throw new Error("DATABASE_URL must be set before importing the app");
}

export const pool = new Pool({ connectionString });
