import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "@/App";
import { request } from "@/api/client";

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { role: "user" }, authenticatedRequest: request }),
}));

const event = {
  id: "d58cb9d2-44b9-4103-b557-661feebd1edc",
  name: "Jazz night",
  venue: "Town Hall",
  category: "Music",
  startsAt: new Date(2099, 1, 3, 19).toISOString(),
  availableSeats: 2,
  ticketPrice: 12505,
};

const booking = {
  id: "87694dd8-5370-4ff7-bfde-7ca58d318ad4",
  eventId: event.id,
  userId: "user",
  tickets: 2,
  totalPrice: 28000,
  status: "confirmed",
  bookedAt: new Date(2025, 0, 4, 10).toISOString(),
  cancelledAt: null,
};

const cancelled = {
  ...booking,
  status: "cancelled",
  cancelledAt: new Date().toISOString(),
};

const http = vi.fn<typeof fetch>();

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  http.mockReset();
});

function setup(path = "/events") {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = true;
      },
    },
    close: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = false;
      },
    },
  });
  vi.stubEnv("VITE_API_URL", "/api");
  vi.stubGlobal("fetch", http);

  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

async function open() {
  http.mockResolvedValueOnce(Response.json({ events: [event] }));
  setup();
  fireEvent.click(await screen.findByRole("button", { name: "Book tickets" }));
  return within(screen.getByRole("dialog"));
}

it("shows event details and bounds the total and quantity", async () => {
  const modal = await open();
  for (const label of [
    "Jazz night",
    "Town Hall",
    /3 Feb 2099/,
    /2 seats available/,
    /₹125.05 per ticket/,
  ]) {
    expect(modal.getByText(label)).toBeVisible();
  }

  expect(modal.getByLabelText("Ticket quantity")).toHaveTextContent("1");
  expect(
    modal.getByRole("button", { name: "Decrease quantity" }),
  ).toBeDisabled();
  click("Increase quantity");

  expect(
    modal.getByRole("button", { name: "Increase quantity" }),
  ).toBeDisabled();
  expect(modal.getByText("₹250.10")).toBeVisible();
  click("Decrease quantity");
  expect(modal.getByText("₹125.05")).toBeVisible();
});

it("submits once and retains the server total when the last seats sell out", async () => {
  const modal = await open();
  click("Increase quantity");
  let finish!: (r: Response) => void;

  http
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ events: [{ ...event, availableSeats: 0 }] }),
    );

  const submit = modal.getByRole("button", { name: "Confirm booking" });
  fireEvent.click(submit);
  await waitFor(() => expect(http).toHaveBeenCalledTimes(2));

  expect(submit).toBeDisabled();
  fireEvent.click(submit);
  expect(http).toHaveBeenLastCalledWith(
    "/api/events/" + event.id + "/book",
    expect.objectContaining({ method: "POST", body: '{"tickets":2}' }),
  );
  finish(Response.json({ booking }, { status: 201 }));

  await modal.findByText("Booking confirmed");

  expect(modal.getByText("₹280.00")).toBeVisible();
  expect(await screen.findByText("Sold out")).toBeVisible();
  expect(modal.getByRole("link", { name: "My bookings" })).toHaveAttribute(
    "href",
    "/bookings",
  );
  expect(http).toHaveBeenCalledTimes(3);
});

it("refreshes availability on conflict without confirming", async () => {
  const modal = await open();
  http
    .mockResolvedValueOnce(
      Response.json({ error: "Not enough seats available" }, { status: 409 }),
    )
    .mockResolvedValueOnce(
      Response.json({ events: [{ ...event, availableSeats: 0 }] }),
    );
  click("Confirm booking");
  expect(await modal.findByRole("alert")).toHaveTextContent(
    "Not enough seats available",
  );
  await screen.findByText("Sold out");
  expect(modal.queryByText("Booking confirmed")).toBeNull();
});

async function history() {
  http.mockResolvedValueOnce(
    Response.json({ bookings: [{ ...booking, event }] }),
  );
  setup("/bookings");
  fireEvent.click(
    await screen.findByRole("button", { name: "Cancel booking" }),
  );
}

it("shows historical prices and excludes past and cancelled tickets from cancellation", async () => {
  http.mockResolvedValueOnce(
    Response.json({
      bookings: [
        { ...cancelled, event },
        {
          ...booking,
          id: "past",
          event: { ...event, name: "Past", startsAt: "2020-01-01T00:00:00Z" },
        },
      ],
    }),
  );
  setup("/bookings");

  await screen.findByText("Jazz night");

  expect(screen.getAllByText("₹280.00")).toHaveLength(2);
  expect(screen.getAllByText("2 tickets")).toHaveLength(2);
  expect(screen.getAllByText(/Booked.*4 Jan 2025/)).toHaveLength(2);
  expect(screen.getByText("Cancelled")).toBeVisible();
  expect(screen.getByText("Confirmed")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Cancel booking" })).toBeNull();
});

it("dismisses without cancelling", async () => {
  await history();
  click("Keep booking");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(http).toHaveBeenCalledTimes(1);
});

it("cancels after confirmation and refreshes status", async () => {
  await history();

  http
    .mockResolvedValueOnce(Response.json({ booking: cancelled }))
    .mockResolvedValueOnce(
      Response.json({ bookings: [{ ...cancelled, event }] }),
    );
  click("Confirm cancellation");

  await screen.findByText("Cancelled");

  expect(http.mock.calls[0][0]).toBe("/api/bookings/me");
  expect(http.mock.calls[1]).toEqual([
    "/api/bookings/" + booking.id + "/cancel",
    expect.objectContaining({ method: "POST", body: undefined }),
  ]);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("reports concurrent cancellation and refreshes the booking", async () => {
  await history();
  http
    .mockResolvedValueOnce(
      Response.json({ error: "Booking is already cancelled" }, { status: 409 }),
    )
    .mockResolvedValueOnce(
      Response.json({ bookings: [{ ...cancelled, event }] }),
    );
  click("Confirm cancellation");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Booking is already cancelled",
  );
  await screen.findByText("Cancelled");
});
