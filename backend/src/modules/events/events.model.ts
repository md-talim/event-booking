import { z } from "zod";

export const createEventSchema = z.strictObject({
  code: z.string().trim().min(1),
  name: z.string().trim().min(1),
  venue: z.string().trim().min(1),
  category: z.string().trim().min(1),
  startsAt: z.iso.datetime({ offset: true }),
  ticketPrice: z.int32().nonnegative(),
  availableSeats: z.int32().nonnegative(),
});

export type EventInput = z.infer<typeof createEventSchema>;

export const updateEventSchema = createEventSchema.omit({
  availableSeats: true,
});

export type EventUpdate = z.infer<typeof updateEventSchema>;

export const addSeatsSchema = z.strictObject({
  seats: z.int32().positive(),
});
