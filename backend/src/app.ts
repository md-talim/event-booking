import express from "express";
import { authRouter } from "@/modules/auth/auth.routes";
import { eventsRouter } from "@/modules/events/events.routes";

export const app = express();

app.use(express.json());

app.use("/api/auth", authRouter);
app.use("/api/events", eventsRouter);
