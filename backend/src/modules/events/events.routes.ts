import { authenticate, requireAdmin } from "@/modules/auth/auth.middleware";
import { Router } from "express";
import { createEventSchema } from "./events.model";

const eventsRouter = Router();

eventsRouter.post("/", authenticate, requireAdmin, async (req, res) => {
  const result = createEventSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: "Invalid event details" });
    return;
  }

  res.sendStatus(501);
});

export { eventsRouter };
