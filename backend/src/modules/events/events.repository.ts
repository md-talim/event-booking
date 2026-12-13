import { pool } from "@/db/pool";
import { DatabaseError } from "pg";
import type {
  EventInput,
  EventSearchFilters,
  EventUpdate,
} from "./events.model";

type EventRow = Omit<EventInput, "startsAt"> & {
  id: string;
  startsAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

const eventColumns = `id, code, name, venue, category,
  starts_at AS "startsAt", ticket_price AS "ticketPrice",
  available_seats AS "availableSeats",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function listUpcomingEvents(
  filters: EventSearchFilters = {},
): Promise<EventRow[]> {
  const conditions = ["deleted_at IS NULL", "starts_at >= NOW()"];
  const values: (string | number)[] = [];
  const bind = (value: string | number) => `$${values.push(value)}`;

  // strpos treats percent signs and underscores as literal characters.
  if (filters.name) {
    conditions.push(`strpos(lower(name), lower(${bind(filters.name)})) > 0`);
  }
  if (filters.venue) {
    conditions.push(`strpos(lower(venue), lower(${bind(filters.venue)})) > 0`);
  }
  if (filters.category) {
    conditions.push(`lower(category) = lower(${bind(filters.category)})`);
  }
  if (filters.startDate) {
    conditions.push(`starts_at >= ${bind(filters.startDate)}`);
  }
  if (filters.endDate) {
    conditions.push(`starts_at <= ${bind(filters.endDate)}`);
  }
  if (filters.minPrice !== undefined) {
    conditions.push(`ticket_price >= ${bind(filters.minPrice)}`);
  }
  if (filters.maxPrice !== undefined) {
    conditions.push(`ticket_price <= ${bind(filters.maxPrice)}`);
  }

  const { rows } = await pool.query<EventRow>(
    `SELECT ${eventColumns}
     FROM events
     WHERE ${conditions.join(" AND ")}
     ORDER BY starts_at ASC`,
    values,
  );

  return rows;
}

export class DuplicateEventCodeError extends Error {
  constructor(cause: DatabaseError) {
    super("Event code already exists", { cause });
    this.name = "DuplicateEventCodeError";
  }
}

export async function insertEvent(event: EventInput): Promise<EventRow> {
  try {
    const { rows } = await pool.query<EventRow>(
      `INSERT INTO events
         (code, name, venue, category, starts_at, ticket_price, available_seats)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${eventColumns}`,
      [
        event.code,
        event.name,
        event.venue,
        event.category,
        event.startsAt,
        event.ticketPrice,
        event.availableSeats,
      ],
    );

    return rows[0];
  } catch (error) {
    throw mapEventError(error);
  }
}

export async function updateEvent(
  id: string,
  event: EventUpdate,
): Promise<EventRow | undefined> {
  try {
    const { rows } = await pool.query<EventRow>(
      `UPDATE events
       SET code = $2, name = $3, venue = $4, category = $5,
           starts_at = $6, ticket_price = $7, updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING ${eventColumns}`,
      [
        id,
        event.code,
        event.name,
        event.venue,
        event.category,
        event.startsAt,
        event.ticketPrice,
      ],
    );

    return rows[0];
  } catch (error) {
    throw mapEventError(error);
  }
}

export async function softDeleteEvent(id: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `UPDATE events
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL`,
    [id],
  );

  return rowCount === 1;
}

function mapEventError(error: unknown) {
  if (
    error instanceof DatabaseError &&
    error.code === "23505" &&
    error.constraint === "events_code_key"
  ) {
    return new DuplicateEventCodeError(error);
  }

  return error;
}

export async function addSeats(
  id: string,
  seats: number,
): Promise<EventRow | "started" | "overflow" | undefined> {
  const { rows } = await pool.query<EventRow>(
    `UPDATE events
     SET available_seats = available_seats + $1, updated_at = NOW()
     WHERE id = $2 AND deleted_at IS NULL AND starts_at > NOW()
       AND available_seats <= 2147483647 - $1
     RETURNING ${eventColumns}`,
    [seats, id],
  );
  if (rows[0]) return rows[0];

  // Only query the reason after a failed increment.
  const result = await pool.query<{ started: boolean }>(
    `SELECT starts_at <= NOW() AS started FROM events
     WHERE id = $1 AND deleted_at IS NULL`,
    [id],
  );
  if (!result.rows[0]) return undefined;
  return result.rows[0].started ? "started" : "overflow";
}
