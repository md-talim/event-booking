import { useEffect, useState } from "react";
import { ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import "./artwork.css";

export type EventSummary = {
  id: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: number;
  availableSeats: number;
};

const priceFormat = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function artwork(category: string) {
  const key = category.trim().toLowerCase();
  if (/music|concert|jazz/.test(key)) return "record";
  if (/sport|fitness|run/.test(key)) return "track";
  if (/art|theatre|comedy/.test(key)) return "stage";
  if (/tech|design|workshop/.test(key)) return "tiles";
  const sum = Array.from(key).reduce(
    (total, letter) => total + letter.charCodeAt(0),
    0,
  );
  return ["record", "track", "stage", "tiles"][sum % 4];
}

function BookingAction({
  startsAt,
  soldOut,
}: {
  startsAt: number;
  soldOut: boolean;
}) {
  const [notice, setNotice] = useState(false);
  const [now, setNow] = useState(Date.now);
  const started = startsAt <= now;
  useEffect(() => {
    if (started || soldOut) return;
    // Recheck distant dates within the browser timeout limit.
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(startsAt - Date.now(), 2147483647),
    );
    return () => clearTimeout(timer);
  }, [now, startsAt, soldOut, started]);
  if (soldOut || started)
    return (
      <button
        disabled
        className="rounded-full bg-mint px-4 py-2 text-sm font-semibold text-primary"
      >
        {soldOut ? "Sold out" : "Started"}
      </button>
    );
  return (
    <div className="text-right">
      <button
        onClick={() => setNotice(true)}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-bold text-primary hover:bg-primary hover:text-white"
      >
        Book tickets <ArrowUpRight aria-hidden size={16} />
      </button>
      {notice && (
        <p role="status" className="mt-2 text-sm">
          Booking isn’t available yet.
        </p>
      )}
    </div>
  );
}

export function EventCard({ event }: { event: EventSummary }) {
  const date = new Date(event.startsAt);
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-primary/20 bg-surface text-primary [overflow-wrap:anywhere]">
      <div className="relative isolate flex min-h-28 items-start p-4">
        <div aria-hidden className={"event-art " + artwork(event.category)} />
        <span className="rounded-full bg-background px-3 py-1 text-xs font-bold">
          {event.category}
        </span>
      </div>
      <div className="flex grow flex-col gap-3 p-5">
        <h2 className="font-display text-2xl font-medium leading-tight">
          {event.name}
        </h2>
        <div className="mb-2 space-y-2 text-sm text-ink">
          <time dateTime={event.startsAt} className="flex items-center gap-2">
            <CalendarDays
              aria-hidden
              size={16}
              className="shrink-0 text-primary"
            />
            {dateFormat.format(date)} · {timeFormat.format(date)}
          </time>
          <p className="flex items-center gap-2">
            <MapPin aria-hidden size={16} className="shrink-0 text-primary" />
            {event.venue}
          </p>
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-primary/15 pt-4">
          <div>
            <p className="text-lg font-bold">
              {priceFormat.format(event.ticketPrice / 100)}
            </p>
            <p className="text-xs">
              {event.availableSeats}{" "}
              {event.availableSeats === 1 ? "seat" : "seats"} available
            </p>
          </div>
          <BookingAction
            startsAt={date.getTime()}
            soldOut={event.availableSeats === 0}
          />
        </div>
      </div>
    </article>
  );
}
