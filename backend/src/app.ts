import express from "express";
import { authRouter } from "@/modules/auth/auth.routes";
import { bookingsRouter } from "@/modules/bookings/bookings.routes";
import { eventsRouter } from "@/modules/events/events.routes";

export const app = express();

app.use(express.json());

app.use("/api/auth", authRouter);
app.use("/api/bookings", bookingsRouter);
app.use("/api/events", eventsRouter);
