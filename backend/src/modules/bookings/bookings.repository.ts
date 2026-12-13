import { pool } from "@/db/pool";

export async function checkAvailability(eventId: string, tickets: number) {
  const { rows } = await pool.query<{
    started: boolean;
    available_seats: number;
  }>(
    `SELECT starts_at <= NOW() AS started, available_seats
     FROM events WHERE id = $1 AND deleted_at IS NULL`,
    [eventId],
  );
  const event = rows[0];
  if (!event) return "missing";
  if (event.started) return "started";
  if (event.available_seats < tickets) return "insufficient";
}
