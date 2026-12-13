import { authenticate } from "@/modules/auth/auth.middleware";
import { Router } from "express";
import { listUserBookings } from "./bookings.repository";

const bookingsRouter = Router();

bookingsRouter.get("/me", authenticate, async (req, res) => {
  const bookings = await listUserBookings(req.user!.id);
  res.json({ bookings });
});

export { bookingsRouter };
