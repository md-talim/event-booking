import { authenticate, requireAdmin } from "@/modules/auth/auth.middleware";
import { Router } from "express";
import { createEventSchema } from "./events.model";
import { insertEvent } from "./events.repository";

const eventsRouter = Router();

eventsRouter.post("/", authenticate, requireAdmin, async (req, res) => {
  const result = createEventSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: "Invalid event details" });
    return;
  }

  const event = await insertEvent(result.data);
  if (!event) {
    res.status(409).json({ error: "Event code already exists" });
    return;
  }

  res.status(201).json({ event });
});

export { eventsRouter };
