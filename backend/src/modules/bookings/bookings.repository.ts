import { pool } from "@/db/pool";

export async function bookTickets(
  eventId: string,
  userId: string,
  tickets: number,
) {
  const { rows } = await pool.query<{
    started: boolean;
    available_seats: number;
    ticket_price: number;
  }>(
    `SELECT starts_at <= NOW() AS started, available_seats, ticket_price
     FROM events WHERE id = $1 AND deleted_at IS NULL`,
    [eventId],
  );
  const event = rows[0];
  if (!event) return "missing";
  if (event.started) return "started";
  if (event.available_seats < tickets) return "insufficient";

  const totalPrice = event.ticket_price * tickets;
  if (!Number.isSafeInteger(totalPrice)) {
    throw new RangeError("Booking total exceeds the safe integer range");
  }

  await pool.query(
    `UPDATE events
     SET available_seats = available_seats - $1, updated_at = NOW()
     WHERE id = $2`,
    [tickets, eventId],
  );

  const result = await pool.query<{
    id: string;
    status: string;
    bookedAt: Date;
    cancelledAt: Date | null;
  }>(
    `INSERT INTO bookings (event_id, user_id, ticket_count, total_price)
     VALUES ($1, $2, $3, $4)
     RETURNING id, status, booked_at AS "bookedAt", cancelled_at AS "cancelledAt"`,
    [eventId, userId, tickets, totalPrice],
  );
  return { ...result.rows[0], userId, eventId, tickets, totalPrice };
}
