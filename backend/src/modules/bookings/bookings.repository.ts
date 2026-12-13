import { pool } from "@/db/pool";
import type { PoolClient } from "pg";

export async function bookTickets(
  eventId: string,
  userId: string,
  tickets: number,
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const booking = await createBooking(client, eventId, userId, tickets);
    await client.query("COMMIT");
    return booking;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function createBooking(
  client: PoolClient,
  eventId: string,
  userId: string,
  tickets: number,
) {
  const { rows } = await client.query<{
    started: boolean;
    available_seats: number;
    ticket_price: number;
  }>(
    `WITH locked_event AS (
       SELECT starts_at, available_seats, ticket_price
       FROM events WHERE id = $1 AND deleted_at IS NULL
       FOR UPDATE
     )
     SELECT starts_at <= clock_timestamp() AS started,
            available_seats, ticket_price
     FROM locked_event`,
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

  await client.query(
    `UPDATE events
     SET available_seats = available_seats - $1, updated_at = clock_timestamp()
     WHERE id = $2`,
    [tickets, eventId],
  );

  const result = await client.query<{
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

type BookingRow = {
  name: string;
  code: string;
  venue: string;
  category: string;
  startsAt: Date;
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: string;
  status: "confirmed" | "cancelled";
  bookedAt: Date;
  cancelledAt: Date | null;
};

export async function listUserBookings(userId: string) {
  const { rows } = await pool.query<BookingRow>(
    `SELECT b.id, b.user_id AS "userId", b.event_id AS "eventId",
            b.ticket_count AS tickets, b.total_price AS "totalPrice", b.status,
            b.booked_at AS "bookedAt", b.cancelled_at AS "cancelledAt",
            e.name, e.code, e.venue, e.category, e.starts_at AS "startsAt"
     FROM bookings b
     INNER JOIN events e ON e.id = b.event_id
     WHERE b.user_id = $1
     ORDER BY b.booked_at DESC`,
    [userId],
  );

  return rows.map((row) => {
    const totalPrice = Number(row.totalPrice);
    if (!Number.isSafeInteger(totalPrice)) {
      throw new RangeError("Booking total exceeds the safe integer range");
    }
    const { name, code, venue, category, startsAt, ...booking } = row;
    return {
      ...booking,
      totalPrice,
      event: { name, code, venue, category, startsAt },
    };
  });
}
