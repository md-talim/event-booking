import { authenticate, requireAdmin } from "@/modules/auth/auth.middleware";
import { Router } from "express";
import { createEventSchema } from "./events.model";
import { DuplicateEventCodeError, insertEvent, listUpcomingEvents } from "./events.repository";

const eventsRouter = Router();

eventsRouter.get("/", authenticate, async (_req, res) => {
  const events = await listUpcomingEvents();
  res.json({ events });
});

eventsRouter.post("/", authenticate, requireAdmin, async (req, res) => {
  const result = createEventSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: "Invalid event details" });
    return;
  }

  try {
    const event = await insertEvent(result.data);
    res.status(201).json({ event });
  } catch (error) {
    if (error instanceof DuplicateEventCodeError) {
      res.status(409).json({ error: error.message });
      return;
    }

    throw error;
  }
});

export { eventsRouter };
