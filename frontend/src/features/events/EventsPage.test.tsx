import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { request } from "@/api/client";
import { EventsPage } from "./EventsPage";

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({
    authenticatedRequest: (path: string, options: RequestInit) =>
      request(path, { ...options, token: "jwt" }),
  }),
}));

const event = {
  id: "1353de74-c2a6-404d-b372-2915a07ac293",
  code: "JS1",
  name: "Jazz & Soul",
  category: "Music",
  venue: "Town Hall",
  startsAt: new Date(2099, 0, 3, 19, 5).toISOString(),
  ticketPrice: 123405,
  availableSeats: 12,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const fetchMock = vi.fn<typeof fetch>();
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fetchMock.mockReset();
});

function setup() {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("VITE_API_URL", "/api");
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EventsPage />
    </QueryClientProvider>,
  );
}

async function listing() {
  fetchMock.mockResolvedValueOnce(Response.json({ events: [event] }));
  setup();
  await screen.findByText(event.name);
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

it("loads upcoming events with prices in rupees and local start times", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ events: [event] }));
  setup();
  expect(screen.getByRole("status")).toHaveTextContent(/loading/i);

  await screen.findByText(event.name);
  expect(fetchMock.mock.calls[0][0]).toBe("/api/events");

  for (const label of [
    event.category,
    event.venue,
    "₹1,234.05",
    "12 seats available",
  ]) {
    expect(screen.getByText(label)).toBeVisible();
  }

  expect(screen.getByText(/3 Jan 2099.*7:05 pm/i)).toBeVisible();
  expect(screen.getByRole("button", { name: /Book tickets/ })).toBeEnabled();
});

it("searches by name alone, omits blanks and clears back to the listing", async () => {
  await listing();

  fill("Event name", "  Jazz & Soul ");
  click("Filters");
  fill("Venue", "   ");
  expect(fetchMock).toHaveBeenCalledTimes(1);

  fetchMock.mockResolvedValueOnce(Response.json({ events: [] }));
  click("Apply filters");
  expect(await screen.findByText("No matching events")).toBeVisible();
  expect(fetchMock.mock.calls[1][0]).toBe(
    "/api/events/search?name=Jazz+%26+Soul",
  );
  fetchMock.mockResolvedValueOnce(Response.json({ events: [event] }));
  click("Clear filters");

  await screen.findByText(event.name);

  expect(screen.getByLabelText("Event name")).toHaveValue("");
  expect(fetchMock.mock.calls[2][0]).toBe("/api/events");
});

it("combines all seven filters with inclusive local days and exact paise", async () => {
  await listing();

  click("Filters");
  fill("Event name", "Jazz");
  fill("Category", "Music");
  fill("Venue", "Hall");
  fill("Start date", "2099-01-03");
  fill("End date", "2099-01-03");
  fill("Minimum price (₹)", "0.29");
  fill("Maximum price (₹)", "1234.05");
  fetchMock.mockResolvedValueOnce(Response.json({ events: [event] }));
  click("Apply filters");

  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  const url = new URL(String(fetchMock.mock.calls[1][0]), "http://localhost");

  expect(url.pathname).toBe("/api/events/search");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    name: "Jazz",
    venue: "Hall",
    category: "Music",
    minPrice: "29",
    maxPrice: "123405",
    startDate: new Date(2099, 0, 3).toISOString(),
    endDate: new Date(2099, 0, 3, 23, 59, 59, 999)
      .toISOString()
      .replace("999Z", "999999Z"),
  });
});

it("keeps zero as a standalone maximum price", async () => {
  await listing();

  click("Filters");
  fill("Maximum price (₹)", "0");
  fetchMock.mockResolvedValueOnce(Response.json({ events: [] }));
  click("Apply filters");

  await screen.findByText("No matching events");

  expect(fetchMock.mock.calls[1][0]).toBe("/api/events/search?maxPrice=0");
});

it.each([
  ["0.001", ""],
  ["-1", ""],
  ["21474836.48", ""],
  ["10", "9"],
])("rejects invalid prices %s to %s", async (min, max) => {
  await listing();
  click("Filters");
  fill("Minimum price (₹)", min);
  fill("Maximum price (₹)", max);
  click("Apply filters");

  expect(screen.getByRole("alert")).toBeVisible();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("rejects reversed dates", async () => {
  await listing();
  click("Filters");
  fill("Start date", "2099-01-03");
  fill("End date", "2099-01-02");
  click("Apply filters");

  expect(screen.getByRole("alert")).toBeVisible();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("offers retry after failure and distinguishes an empty listing", async () => {
  fetchMock
    .mockResolvedValueOnce(
      Response.json({ error: "Service unavailable" }, { status: 503 }),
    )
    .mockResolvedValueOnce(Response.json({ events: [] }));
  setup();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Service unavailable",
  );
  click("Retry");
  expect(await screen.findByText("No upcoming events")).toBeVisible();
});

it("disables booking for sold-out and started events", async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json({
      events: [
        { ...event, availableSeats: 0 },
        { ...event, id: "second", startsAt: "2000-01-01T00:00:00Z" },
      ],
    }),
  );
  setup();

  expect(
    await screen.findByRole("button", { name: /Sold out/ }),
  ).toBeDisabled();
  expect(screen.getByRole("button", { name: /Started/ })).toBeDisabled();
});

it("disables booking when an upcoming event starts on the open page", async () => {
  vi.useFakeTimers();
  try {
    const startsAt = new Date(Date.now() + 60000).toISOString();
    fetchMock.mockResolvedValueOnce(
      Response.json({ events: [{ ...event, startsAt }] }),
    );
    setup();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    expect(screen.getByRole("button", { name: /Book tickets/ })).toBeEnabled();
    act(() => vi.advanceTimersByTime(60000));
    expect(screen.getByRole("button", { name: /Started/ })).toBeDisabled();
  } finally {
    vi.useRealTimers();
  }
});
