import { z } from "zod";

export const bookTicketsSchema = z.strictObject({
  tickets: z.int().positive(),
});
