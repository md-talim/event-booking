import { Dialog, primaryButton } from "@/components/ui/Dialog";
import type { EventSummary } from "@/features/events/EventCard";
import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { formatDate, formatPrice, useHasStarted } from "@/features/events/eventDetails";
import { useBookingMutation } from "./booking";

export function BookingDialog({
  event,
  onClose,
  unavailable,
}: {
  event: EventSummary;
  onClose: () => void;
  unavailable: boolean;
}) {
  const [quantity, setQuantity] = useState(1);
  const started = useHasStarted(event.startsAt);
  const mutation = useBookingMutation("/events/" + event.id + "/book");
  const confirmed = mutation.data?.booking;
  const tickets = Math.min(quantity, event.availableSeats);
  const pending = mutation.isPending;
  const step =
    "rounded-full bg-accent p-3 enabled:cursor-pointer disabled:opacity-40";

  return (
    <Dialog
      title={confirmed ? "Booking confirmed" : "Book tickets"}
      pending={pending}
      onClose={onClose}
    >
      <div className="mb-5 rounded-2xl bg-mint p-4">
        <h3 className="font-display text-xl">{event.name}</h3>
        <p>{event.venue}</p>
        <p>{formatDate(event.startsAt)}</p>
      </div>
      {confirmed ? (
        <div role="status" className="grid gap-4">
          <p>
            {confirmed.tickets} {confirmed.tickets === 1 ? "ticket" : "tickets"}{" "}
            confirmed
          </p>
          <p className="flex justify-between">
            Booking total <strong>{formatPrice(confirmed.totalPrice)}</strong>
          </p>
          <Link className={primaryButton + " text-center"} to="/bookings">
            My bookings
          </Link>
        </div>
      ) : (
        <div className="grid gap-4">
          {mutation.error && (
            <p role="alert" className="text-red-800">
              {mutation.error.message}
            </p>
          )}
          {unavailable || started || !tickets ? (
            <p>This event is no longer available.</p>
          ) : (
            <>
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <span>{formatPrice(event.ticketPrice)} per ticket</span>
                <span>
                  {event.availableSeats}{" "}
                  {event.availableSeats === 1 ? "seat" : "seats"} available
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                Tickets
                <div className="flex items-center gap-4">
                  <button
                    aria-label="Decrease quantity"
                    className={step}
                    disabled={pending || tickets <= 1}
                    onClick={() => setQuantity(tickets - 1)}
                  >
                    <Minus size={18} />
                  </button>
                  <output aria-label="Ticket quantity">{tickets}</output>
                  <button
                    aria-label="Increase quantity"
                    className={step}
                    disabled={pending || tickets >= event.availableSeats}
                    onClick={() => setQuantity(tickets + 1)}
                  >
                    <Plus size={18} />
                  </button>
                </div>
              </div>
              <p className="flex justify-between border-t border-primary/20 pt-4">
                Total{" "}
                <strong>
                  {formatPrice(BigInt(tickets) * BigInt(event.ticketPrice))}
                </strong>
              </p>
              <button
                disabled={pending}
                className={primaryButton}
                onClick={() => mutation.mutate({ tickets })}
              >
                {pending ? "Booking…" : "Confirm booking"}
              </button>
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}
