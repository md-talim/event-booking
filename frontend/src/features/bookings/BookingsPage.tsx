import { Dialog, primaryButton } from "@/components/ui/Dialog";
import { useAuth } from "@/features/auth/AuthProvider";
import { formatDate, formatPrice, useHasStarted } from "@/features/events/eventDetails";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { useBookingMutation, type PersonalBooking } from "./booking";

export function BookingsPage() {
  const { authenticatedRequest } = useAuth();
  const [selected, setSelected] = useState<PersonalBooking | null>(null);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["bookings", "me"],
    queryFn: ({ signal }) =>
      authenticatedRequest<{ bookings: PersonalBooking[] }>("/bookings/me", {
        signal,
      }),
    retry: false,
  });

  return (
    <>
      <h1 className="mb-7 text-[clamp(2.25rem,5vw,4rem)]">My bookings</h1>
      {isPending && <p role="status">Loading bookings…</p>}
      {error && (
        <p role="alert">
          {error.message}{" "}
          <button
            className="cursor-pointer underline"
            onClick={() => refetch()}
          >
            Retry
          </button>
        </p>
      )}
      {data?.bookings.length === 0 && (
        <p>
          No bookings yet.{" "}
          <Link className="underline" to="/events">
            Discover events
          </Link>
        </p>
      )}
      <ul className="grid gap-5">
        {data?.bookings.map((booking) => (
          <BookingRow
            key={booking.id}
            booking={booking}
            onCancel={() => setSelected(booking)}
          />
        ))}
      </ul>
      {selected && (
        <CancelDialog
          booking={
            data?.bookings.find((item) => item.id === selected.id) ?? selected
          }
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}

function BookingRow({
  booking,
  onCancel,
}: {
  booking: PersonalBooking;
  onCancel: () => void;
}) {
  const { event, status, tickets } = booking;
  const started = useHasStarted(event.startsAt);
  const confirmed = status === "confirmed";

  return (
    <li className="grid items-center gap-5 rounded-2xl border border-primary/20 bg-surface p-5 text-primary sm:grid-cols-[1fr_auto] sm:p-7 wrap-anywhere">
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
          <span
            className={
              "rounded-full px-3 py-1 font-bold " +
              (confirmed ? "bg-accent" : "bg-mint")
            }
          >
            {confirmed ? "Confirmed" : "Cancelled"}
          </span>
          {event.category}
        </div>
        <h2 className="font-display text-2xl">{event.name}</h2>
        <p className="mt-2">
          {event.venue} · {formatDate(event.startsAt)}
        </p>
        <p className="mt-2 text-sm">Booked {formatDate(booking.bookedAt)}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-primary/20 pt-4 sm:grid sm:justify-items-end sm:border-0 sm:pt-0">
        <span>
          {tickets} {tickets === 1 ? "ticket" : "tickets"}
        </span>
        <strong className="text-xl">{formatPrice(booking.totalPrice)}</strong>
        {confirmed && !started && (
          <button
            onClick={onCancel}
            className="cursor-pointer text-sm font-semibold underline underline-offset-4"
          >
            Cancel booking
          </button>
        )}
      </div>
    </li>
  );
}

function CancelDialog({
  booking,
  onClose,
}: {
  booking: PersonalBooking;
  onClose: () => void;
}) {
  const started = useHasStarted(booking.event.startsAt);
  const mutation = useBookingMutation("/bookings/" + booking.id + "/cancel");

  return (
    <Dialog
      title="Cancel booking?"
      pending={mutation.isPending}
      onClose={onClose}
    >
      <p className="mb-4 rounded-2xl bg-mint p-4">
        {booking.event.name} · {formatDate(booking.event.startsAt)}
        <br />
        {booking.tickets} {booking.tickets === 1 ? "ticket" : "tickets"} ·{" "}
        {formatPrice(booking.totalPrice)}
      </p>
      {mutation.error && (
        <p role="alert" className="text-red-800">
          {mutation.error.message}
        </p>
      )}
      {started && <p>This event has started.</p>}
      {booking.status === "confirmed" && !started && (
        <div className="mt-5 flex flex-wrap justify-between gap-3">
          <button
            className="cursor-pointer text-sm font-semibold underline"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Keep booking
          </button>
          <button
            className={primaryButton}
            disabled={mutation.isPending}
            onClick={() => mutation.mutate(undefined, { onSuccess: onClose })}
          >
            {mutation.isPending ? "Cancelling…" : "Confirm cancellation"}
          </button>
        </div>
      )}
    </Dialog>
  );
}
