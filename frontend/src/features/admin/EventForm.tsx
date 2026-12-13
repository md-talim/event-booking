import { primaryButton } from "@/components/ui/Dialog";
import type { EventSummary } from "@/features/events/EventCard";
import { parsePrice } from "@/features/events/filters";
import { type SubmitEvent, useState } from "react";

export type ManagedEvent = EventSummary & { code: string };
type EventInput = Omit<ManagedEvent, "id" | "availableSeats"> & {
  availableSeats?: number;
};
const input =
  "mt-1 block w-full min-w-0 rounded-lg border border-primary/30 bg-white px-3 py-2 text-base font-normal";
const maxSeats = 2147483647;

export function SeatsField({ additional = false }: { additional?: boolean }) {
  return (
    <label>
      {additional ? "Additional seats" : "Available seats"}
      <input
        className={input}
        name="seats"
        type="number"
        required
        min={additional ? 1 : 0}
        max={maxSeats}
        step="1"
        inputMode="numeric"
      />
    </label>
  );
}

function normalizeTime(value: string) {
  return value
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "")
    .replace(/(T\d{2}:\d{2}):00$/, "$1");
}

function localTime(iso: string) {
  const date = new Date(iso);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return normalizeTime(local.toISOString().slice(0, -1));
}

const fields = [
  ["code", "Event code"],
  ["name", "Event name"],
  ["category", "Category"],
  ["venue", "Venue"],
] as const;

export function EventForm({
  event,
  pending,
  onSave,
}: {
  event?: ManagedEvent;
  pending: boolean;
  onSave: (input: EventInput) => void;
}) {
  const [error, setError] = useState("");
  const initialTime = event ? localTime(event.startsAt) : "";

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    const read = (key: string) => String(data.get(key) ?? "").trim();

    for (const [key, label] of fields) {
      if (!read(key)) {
        setError(label + " is required.");
        return;
      }
    }

    const local = normalizeTime(read("startsAt"));
    const start = new Date(local);

    if (
      !Number.isFinite(start.getTime()) ||
      !/^\d{4}-/.test(local) ||
      localTime(start.toISOString()) !== local
    ) {
      setError("Enter a valid local date and time.");
      return;
    }

    let ticketPrice: number;

    try {
      ticketPrice = parsePrice(read("price"));
    } catch (cause) {
      setError((cause as Error).message);
      return;
    }

    setError("");
    const values = {
      code: read("code"),
      name: read("name"),
      venue: read("venue"),
      category: read("category"),
      ticketPrice,
      startsAt:
        event && local === initialTime ? event.startsAt : start.toISOString(),
    };

    onSave(
      event ? values : { ...values, availableSeats: Number(read("seats")) },
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4 text-sm font-semibold">
      <fieldset
        disabled={pending}
        className="grid min-w-0 gap-3 sm:grid-cols-2"
      >
        {fields.map(([key, label]) => (
          <label key={key} className="min-w-0">
            {label}
            <input
              required
              className={input}
              name={key}
              defaultValue={event?.[key]}
            />
          </label>
        ))}
        <label className="col-span-full min-w-0">
          Date and time
          <input
            type="datetime-local"
            step="any"
            name="startsAt"
            required
            className={input}
            defaultValue={initialTime}
          />
        </label>
        <label className="min-w-0">
          Ticket price (₹)
          <input
            name="price"
            inputMode="decimal"
            required
            className={input}
            defaultValue={
              event ? (event.ticketPrice / 100).toFixed(2) : undefined
            }
          />
        </label>
        {!event && <SeatsField />}
      </fieldset>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      <button className={primaryButton} disabled={pending}>
        {event ? "Save changes" : "Create event"}
      </button>
    </form>
  );
}
