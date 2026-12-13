import { BookingDialog } from "../bookings/BookingDialog";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/AuthProvider";
import { EventCard, type EventSummary } from "./EventCard";
import { EventFilters } from "./EventFilters";

export function EventsPage() {
  const [search, setSearch] = useState("");
  return (
    <section className="sm:-mt-5">
      <h1 className="text-[clamp(2.25rem,5vw,4rem)]">Discover events</h1>
      <EventFilters search={search} onApply={setSearch} />
      <EventResults search={search} />
    </section>
  );
}

function EventResults({ search }: { search: string }) {
  const { authenticatedRequest } = useAuth();
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["events", search],
    queryFn: ({ signal }) =>
      authenticatedRequest<{ events: EventSummary[] }>(
        search ? "/events/search?" + search : "/events",
        { signal },
      ),
    retry: false,
  });

  const [selected, setSelected] = useState<EventSummary | null>(null);
  const current = data?.events.find((event) => event.id === selected?.id);
  return (
    <>
      {selected && (
        <BookingDialog
          event={current ?? selected}
          unavailable={!current}
          onClose={() => setSelected(null)}
        />
      )}
      <Results
        pending={isPending}
        error={error}
        retry={() => refetch()}
        events={data?.events ?? []}
        search={search}
        onBook={setSelected}
      />
    </>
  );
}
function Results({
  pending,
  error,
  retry,
  events,
  search,
  onBook,
}: {
  pending: boolean;
  error: Error | null;
  retry: () => void;
  events: EventSummary[];
  search: string;
  onBook: (event: EventSummary) => void;
}) {
  if (pending) return <p role="status">Loading events…</p>;

  if (error)
    return (
      <div role="alert" className="rounded-2xl bg-mint p-6">
        <p>Couldn’t load events. {error.message}</p>
        <button
          className="mt-3 cursor-pointer font-bold underline"
          onClick={retry}
        >
          Retry
        </button>
      </div>
    );

  if (!events.length)
    return (
      <div
        role="status"
        className="rounded-2xl bg-mint px-5 py-12 text-center text-primary"
      >
        <h2 className="font-display text-3xl">
          {search ? "No matching events" : "No upcoming events"}
        </h2>
        <p className="mt-2">
          {search
            ? "Try different filters or clear them to see all events."
            : "Check back later for new dates."}
        </p>
      </div>
    );

  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((event) => (
        <li className="min-w-0" key={event.id}>
          <EventCard event={event} onBook={() => onBook(event)} />
        </li>
      ))}
    </ul>
  );
}
