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

// PostgreSQL rejects year zero and numeric offsets beyond 15:59.
const searchDateSchema = createEventSchema.shape.startsAt.refine(
  (value) =>
    !value.startsWith("0000-") && !/[+-](1[6-9]|2\d):\d{2}$/.test(value),
);

function isOrderedRange(start: string, end: string) {
  const difference = Date.parse(start) - Date.parse(end);
  if (difference !== 0) return difference < 0;

  // Date.parse drops sub-millisecond digits. Compare the full fractions on ties.
  const fraction = (value: string) =>
    value.match(/\.(\d+)/)?.[1].replace(/0+$/, "") ?? "";
  return fraction(start) <= fraction(end);
}

const searchPriceSchema = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(createEventSchema.shape.ticketPrice);

export const searchEventsSchema = createEventSchema
  .pick({ name: true, venue: true, category: true })
  .extend({
    startDate: searchDateSchema,
    endDate: searchDateSchema,
    minPrice: searchPriceSchema,
    maxPrice: searchPriceSchema,
  })
  .partial()
  .refine(
    ({ startDate, endDate }) =>
      !startDate || !endDate || isOrderedRange(startDate, endDate),
  )
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice,
  );

export type EventSearchFilters = z.infer<typeof searchEventsSchema>;

export const updateEventSchema = createEventSchema.omit({
  availableSeats: true,
});

export type EventUpdate = z.infer<typeof updateEventSchema>;

export const addSeatsSchema = z.strictObject({
  seats: z.int32().positive(),
});
