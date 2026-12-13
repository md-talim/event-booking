import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Dialog, primaryButton } from "@/components/ui/Dialog";
import { useAuth } from "../auth/AuthProvider";
import { formatDate, formatPrice } from "../events/eventDetails";
import { EventForm, SeatsField, type ManagedEvent } from "./EventForm";

type Action =
  | { kind: "create"; event?: never }
  | { kind: "edit" | "seats" | "delete"; event: ManagedEvent };

const titles = {
  create: "New event",
  edit: "Edit event",
  seats: "Add seats",
  delete: "Delete event?",
};

const actionStyle =
  "cursor-pointer rounded-lg px-2 py-2 font-semibold hover:bg-mint hover:underline";

export function AdminEvents() {
  const { authenticatedRequest } = useAuth();
  const [action, setAction] = useState<Action | null>(null);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["events", ""],
    queryFn: ({ signal }) =>
      authenticatedRequest<{ events: ManagedEvent[] }>("/events", { signal }),
    retry: false,
  });

  return (
    <section className="text-primary sm:-mt-5">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-4xl sm:text-5xl">Manage events</h1>
          <p className="mt-2 text-sm">
            Upcoming events across your organization
          </p>
        </div>
        <button
          className={primaryButton + " flex items-center gap-2"}
          onClick={() => setAction({ kind: "create" })}
        >
          <Plus aria-hidden size={16} />
          New event
        </button>
      </div>
      {isPending && <p role="status">Loading events…</p>}
      {error && (
        <p role="alert">
          {error.message}{" "}
          <button className={actionStyle} onClick={() => refetch()}>
            Retry
          </button>
        </p>
      )}
      {data?.events.length === 0 && (
        <p className="rounded-xl bg-mint p-6">No upcoming events</p>
      )}
      {data && data.events.length > 0 && (
        <table
          aria-label="Upcoming events"
          className="block w-full text-left text-sm lg:table lg:table-fixed lg:overflow-hidden lg:rounded-xl lg:bg-white"
        >
          <thead className="max-lg:sr-only bg-mint">
            <tr className="*:px-3 *:py-4">
              <th>Event</th>
              <th>Category</th>
              <th>Venue</th>
              <th>Date and time</th>
              <th className="w-28">Price</th>
              <th className="w-16">Seats</th>
              <th className="w-60">Actions</th>
            </tr>
          </thead>
          <tbody className="max-lg:grid gap-4 sm:grid-cols-2">
            {data.events.map((event) => (
              <tr
                key={event.id}
                className="wrap-anywhere border-primary/15 max-lg:grid max-lg:grid-cols-2 max-lg:gap-3 max-lg:rounded-xl max-lg:border max-lg:bg-white max-lg:p-4 lg:border-b lg:*:px-3 lg:*:py-4"
              >
                <th scope="row" className="col-span-full">
                  <span className="block text-xs font-normal">
                    {event.code}
                  </span>
                  <span className="text-base">{event.name}</span>
                </th>
                <td>
                  <span className="block text-xs lg:hidden">Category</span>
                  {event.category}
                </td>
                <td>
                  <span className="block text-xs lg:hidden">Venue</span>
                  {event.venue}
                </td>
                <td className="col-span-full">
                  <span className="block text-xs lg:hidden">Date and time</span>
                  {formatDate(event.startsAt)}
                </td>
                <td>
                  <span className="block text-xs lg:hidden">Price</span>
                  {formatPrice(event.ticketPrice)}
                </td>
                <td>
                  <span className="block text-xs lg:hidden">Seats</span>
                  <span>{event.availableSeats}</span>
                </td>
                <td className="col-span-full">
                  <div className="flex flex-wrap max-lg:border-t max-lg:border-primary/15 max-lg:pt-2">
                    <button
                      className={actionStyle}
                      onClick={() => setAction({ kind: "edit", event })}
                    >
                      Edit
                    </button>
                    <button
                      className={actionStyle}
                      onClick={() => setAction({ kind: "seats", event })}
                    >
                      Add seats
                    </button>
                    <button
                      className={actionStyle + " text-red-800"}
                      onClick={() => setAction({ kind: "delete", event })}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {action && (
        <ManagementDialog action={action} onClose={() => setAction(null)} />
      )}
    </section>
  );
}

function ManagementDialog({
  action,
  onClose,
}: {
  action: Action;
  onClose: () => void;
}) {
  const { authenticatedRequest } = useAuth();
  const client = useQueryClient();
  const { kind, event } = action;

  const mutation = useMutation({
    mutationFn: async (body: unknown) => {
      const path = event ? "/events/" + event.id : "/events";
      if (kind === "delete")
        return authenticatedRequest<void>(path, { method: "DELETE" });
      return authenticatedRequest<{ event: ManagedEvent }>(
        kind === "seats" ? path + "/add-seats" : path,
        { method: kind === "edit" ? "PUT" : "POST", body },
      );
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["events"] });
      if (kind === "edit")
        void client.invalidateQueries({ queryKey: ["bookings"] });
      onClose();
    },
  });

  const pending = mutation.isPending;

  return (
    <Dialog title={titles[kind]} onClose={onClose} pending={pending}>
      {mutation.error && (
        <p role="alert" className="mb-3 text-red-800">
          {mutation.error.message}
        </p>
      )}
      {(kind === "create" || kind === "edit") && (
        <EventForm event={event} pending={pending} onSave={mutation.mutate} />
      )}
      {kind === "seats" && (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const seats = Number(new FormData(e.currentTarget).get("seats"));
            if (!pending) mutation.mutate({ seats });
          }}
        >
          <p>
            {event.name} · {event.availableSeats} seats available
          </p>
          <SeatsField additional />
          <button disabled={pending} className={primaryButton}>
            Confirm addition
          </button>
        </form>
      )}
      {kind === "delete" && (
        <>
          <p>
            <strong>{event.name}</strong> will disappear from upcoming events
            and stop accepting bookings. Existing bookings will remain
            unchanged. The event code will stay reserved.
          </p>
          <div className="mt-6 flex flex-wrap justify-between gap-3">
            <button
              disabled={pending}
              className={actionStyle}
              onClick={onClose}
            >
              Keep event
            </button>
            <button
              disabled={pending}
              className={primaryButton}
              onClick={() => mutation.mutate(undefined)}
            >
              Delete event
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
