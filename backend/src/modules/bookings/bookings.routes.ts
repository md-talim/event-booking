import {
  authenticate,
  createAuthenticate,
} from "@/modules/auth/auth.middleware";
import { Router } from "express";
import { z } from "zod";
import { cancelBooking, listUserBookings } from "./bookings.repository";

const bookingsRouter = Router();

bookingsRouter.get("/me", authenticate, async (req, res) => {
  const bookings = await listUserBookings(req.user!.id);
  res.json({ bookings });
});

bookingsRouter.post(
  "/:id/cancel",
  createAuthenticate("Authentication required"),
  async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) {
      res.status(400).json({ error: "Invalid booking ID" });
      return;
    }

    const booking = await cancelBooking(id.data, req.user!.id);
    if (booking === "missing") {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    if (booking === "forbidden") {
      res.status(403).json({ error: "You cannot cancel this booking" });
      return;
    }
    if (booking === "cancelled") {
      res.status(409).json({ error: "Booking is already cancelled" });
      return;
    }
    if (booking === "started") {
      res
        .status(409)
        .json({ error: "Cannot cancel a booking after the event has started" });
      return;
    }

    res.json({ booking });
  },
);

export { bookingsRouter };
