import { describe, expect, it } from "vitest";
import { createEventSchema } from "@/modules/events/events.model";

describe("createEventSchema", () => {
  const validEvent = {
    code: "CONF-001",
    name: "Developer Conference",
    venue: "New Delhi",
    category: "conference",
    startsAt: "2027-01-15T10:00:00+05:30",
    ticketPrice: 49900,
    availableSeats: 100,
  };

  it("accepts a valid event", () => {
    const result = createEventSchema.safeParse(validEvent);

    expect(result.success).toBe(true);
  });

  it("accepts zero ticket price and zero available seats", () => {
    const result = createEventSchema.safeParse({
      ...validEvent,
      ticketPrice: 0,
      availableSeats: 0,
    });

    expect(result.success).toBe(true);
  });

  it("accepts a UTC datetime", () => {
    const result = createEventSchema.safeParse({
      ...validEvent,
      startsAt: "2027-01-15T04:30:00.000Z",
    });

    expect(result.success).toBe(true);
  });

  it("trims surrounding whitespace from text fields", () => {
    const result = createEventSchema.parse({
      ...validEvent,
      code: " CONF-001 ",
      name: " Developer Conference ",
      venue: " New Delhi ",
      category: " conference ",
    });

    expect(result).toEqual(validEvent);
  });

  it.each(["code", "name", "venue", "category"])(
    "rejects an empty or whitespace-only %s",
    (field) => {
      for (const value of ["", "   "]) {
        const result = createEventSchema.safeParse({
          ...validEvent,
          [field]: value,
        });

        expect(result.success).toBe(false);
      }
    },
  );

  it.each([
    "invalid-date",
    "2027-01-15",
    "2027-01-15T10:00:00",
    "2027-02-30T10:00:00Z",
  ])("rejects invalid startsAt value %s", (startsAt) => {
    const result = createEventSchema.safeParse({
      ...validEvent,
      startsAt,
    });

    expect(result.success).toBe(false);
  });

  it.each([
    { field: "ticketPrice", value: -1 },
    { field: "ticketPrice", value: 99.5 },
    { field: "ticketPrice", value: "49900" },
    { field: "availableSeats", value: -1 },
    { field: "availableSeats", value: 1.5 },
    { field: "availableSeats", value: "100" },
  ])("rejects $field with value $value", ({ field, value }) => {
    const result = createEventSchema.safeParse({
      ...validEvent,
      [field]: value,
    });

    expect(result.success).toBe(false);
  });

  it.each(Object.keys(validEvent))("rejects a missing %s", (field) => {
    const input: Record<string, unknown> = { ...validEvent };
    delete input[field];

    expect(createEventSchema.safeParse(input).success).toBe(false);
  });

  it("rejects unexpected fields", () => {
    const result = createEventSchema.safeParse({
      ...validEvent,
      id: "unexpected-id",
    });

    expect(result.success).toBe(false);
  });
});
