import {
  authenticate,
  createAuthenticate,
  requireAdmin,
} from "@/modules/auth/auth.middleware";
import { bookTicketsSchema } from "@/modules/bookings/bookings.model";
import { bookTickets } from "@/modules/bookings/bookings.repository";
import { Router, type ErrorRequestHandler } from "express";
import { z } from "zod";
import {
  addSeatsSchema,
  createEventSchema,
  searchEventsSchema,
  updateEventSchema,
} from "./events.model";
import {
  addSeats,
  DuplicateEventCodeError,
  insertEvent,
  listUpcomingEvents,
  softDeleteEvent,
  updateEvent,
} from "./events.repository";

const eventsRouter = Router();

eventsRouter.post(
  "/:id/book",
  createAuthenticate("Authentication required"),
  async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) {
      res.status(400).json({ error: "Invalid event ID" });
      return;
    }

    const result = bookTicketsSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: "Tickets must be a positive integer" });
      return;
    }

    const booking = await bookTickets(
      id.data,
      req.user!.id,
      result.data.tickets,
    );
    if (booking === "missing") {
      res.status(404).json({ error: "Event not found" });
      return;
    }
    if (booking === "started") {
      res
        .status(409)
        .json({ error: "Cannot book an event that has already started" });
      return;
    }
    if (booking === "insufficient") {
      res.status(409).json({ error: "Not enough seats available" });
      return;
    }

    res.status(201).json({ booking });
  },
);

eventsRouter.get(["/", "/search"], authenticate, async (req, res) => {
  const result = searchEventsSchema.safeParse(
    req.path === "/" ? {} : req.query,
  );
  if (!result.success) {
    res.status(400).json({ error: "Invalid search parameters" });
    return;
  }

  const events = await listUpcomingEvents(result.data);
  res.json({ events });
});

eventsRouter.post("/", authenticate, requireAdmin, async (req, res) => {
  const result = createEventSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: "Invalid event details" });
    return;
  }

  const event = await insertEvent(result.data);
  res.status(201).json({ event });
});

eventsRouter.post(
  "/:id/add-seats",
  authenticate,
  requireAdmin,
  async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) {
      res.status(400).json({ error: "Invalid event ID" });
      return;
    }

    const result = addSeatsSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: "Expected a positive integer for seats" });
      return;
    }

    const event = await addSeats(id.data, result.data.seats);
    if (!event) {
      res.status(404).json({ error: "Event not found" });
      return;
    }
    if (event === "started") {
      res.status(409).json({ error: "Event has already started" });
      return;
    }
    if (event === "overflow") {
      res.status(409).json({ error: "Seat count exceeds the maximum" });
      return;
    }

    res.json({ event });
  },
);

eventsRouter.put("/:id", authenticate, requireAdmin, async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  const result = updateEventSchema.safeParse(req.body);
  if (!id.success || !result.success) {
    res.status(400).json({ error: "Invalid event details" });
    return;
  }

  const event = await updateEvent(id.data, result.data);
  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  res.json({ event });
});

eventsRouter.delete("/:id", authenticate, requireAdmin, async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "Invalid event ID" });
    return;
  }

  const deleted = await softDeleteEvent(id.data);
  if (!deleted) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  res.status(204).end();
});

const handleEventError: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof DuplicateEventCodeError) {
    res.status(409).json({ error: error.message });
    return;
  }

  next(error);
};

eventsRouter.use(handleEventError);

export { eventsRouter };
