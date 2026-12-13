import { ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import "./artwork.css";
import { formatDate, formatPrice, useHasStarted } from "./eventDetails";

export type EventSummary = {
  id: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: number;
  availableSeats: number;
};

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

type CardProps = { event: EventSummary; onBook: () => void };

function BookingAction({ event, onBook }: CardProps) {
  const soldOut = event.availableSeats === 0;
  const started = useHasStarted(event.startsAt);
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
        onClick={onBook}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-bold text-primary hover:bg-primary hover:text-white"
      >
        Book tickets <ArrowUpRight aria-hidden size={16} />
      </button>
    </div>
  );
}

export function EventCard({ event, onBook }: CardProps) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-primary/20 bg-surface text-primary wrap-anywhere">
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
            {formatDate(event.startsAt)}
          </time>
          <p className="flex items-center gap-2">
            <MapPin aria-hidden size={16} className="shrink-0 text-primary" />
            {event.venue}
          </p>
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-primary/15 pt-4">
          <div>
            <p className="text-lg font-bold">
              {formatPrice(event.ticketPrice)}
            </p>
            <p className="text-xs">
              {event.availableSeats}{" "}
              {event.availableSeats === 1 ? "seat" : "seats"} available
            </p>
          </div>
          <BookingAction event={event} onBook={onBook} />
        </div>
      </div>
    </article>
  );
}
