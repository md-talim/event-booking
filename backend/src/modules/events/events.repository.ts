import { DatabaseError } from "pg";
import { pool } from "@/db/pool";
import type { EventInput } from "./events.model";

type CreatedEvent = Omit<EventInput, "startsAt"> & {
  id: string;
  startsAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export class DuplicateEventCodeError extends Error {
  constructor(cause: DatabaseError) {
    super("Event code already exists", { cause });
    this.name = "DuplicateEventCodeError";
  }
}

export async function insertEvent(event: EventInput): Promise<CreatedEvent> {
  try {
    const { rows } = await pool.query<CreatedEvent>(
      `INSERT INTO events
         (code, name, venue, category, starts_at, ticket_price, available_seats)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, code, name, venue, category,
                 starts_at AS "startsAt", ticket_price AS "ticketPrice",
                 available_seats AS "availableSeats",
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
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
    if (
      error instanceof DatabaseError &&
      error.code === "23505" &&
      error.constraint === "events_code_key"
    ) {
      throw new DuplicateEventCodeError(error);
    }

    throw error;
  }
}
