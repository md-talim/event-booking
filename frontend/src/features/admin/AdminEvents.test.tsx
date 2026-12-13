import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "@/App";
import { request } from "@/api/client";

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { role: "admin" }, authenticatedRequest: request }),
}));

const fields = {
  code: "JAZZ",
  name: "Jazz night",
  venue: "Town Hall",
  category: "Music",
  startsAt: new Date(2099, 1, 3, 19, 30).toISOString(),
  ticketPrice: 12505,
};

const event = {
  ...fields,
  id: "d58cb9d2-44b9-4103-b557-661feebd1edc",
  availableSeats: 2,
};

const path = "/api/events/" + event.id;
const http = vi.fn<typeof fetch>();

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  http.mockReset();
});

async function setup() {
  vi.stubEnv("VITE_API_URL", "/api");
  vi.stubGlobal("fetch", http);
  http.mockResolvedValueOnce(Response.json({ events: [event] }));

  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/admin/events"]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText(event.name);
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function expectRequest(url: string, method: string, body?: unknown) {
  const [target, options] = http.mock.calls[1];
  expect(target).toBe(url);
  expect(options?.method).toBe(method);
  expect(options?.body ? JSON.parse(String(options.body)) : undefined).toEqual(
    body,
  );
}

it("creates an event with local time, exact paise and zero seats", async () => {
  await setup();

  click("New event");
  fill("Event code", "NEW");
  fill("Event name", "New show");
  fill("Venue", "Town Hall");
  fill("Category", "Music");
  fill("Date and time", "2099-02-03T19:30");
  fill("Ticket price (₹)", "0.29");
  fill("Available seats", "0");

  const input = {
    ...fields,
    code: "NEW",
    name: "New show",
    ticketPrice: 29,
    availableSeats: 0,
  };
  const created = { ...input, id: "second" };

  http
    .mockResolvedValueOnce(Response.json({ event: created }, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ events: [event, created] }));
  click("Create event");

  await screen.findByText("New show");
  expectRequest("/api/events", "POST", input);
});

it("edits prefilled fields without sending seats", async () => {
  await setup();

  click("Edit");
  expect(screen.getByLabelText("Ticket price (₹)")).toHaveValue("125.05");
  expect(screen.getByLabelText("Date and time")).toHaveValue(
    "2099-02-03T19:30",
  );
  expect(screen.queryByLabelText("Available seats")).toBeNull();
  fill("Venue", "Opera House");

  const updated = { ...event, venue: "Opera House" };
  http
    .mockResolvedValueOnce(Response.json({ event: updated }))
    .mockResolvedValueOnce(Response.json({ events: [updated] }));

  click("Save changes");
  await screen.findByText("Opera House");
  expectRequest(path, "PUT", { ...fields, venue: "Opera House" });
});

it("keeps edits after duplicate code errors", async () => {
  await setup();

  click("Edit");
  fill("Event code", "TAKEN");
  http.mockResolvedValueOnce(
    Response.json({ error: "Event code already exists" }, { status: 409 }),
  );
  click("Save changes");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Event code already exists",
  );
  expect(screen.getByLabelText("Event code")).toHaveValue("TAKEN");
});

it("rejects invalid increments and sends only seats once while pending", async () => {
  await setup();
  click("Add seats");

  for (const value of ["0", "-2", "2.5", "2147483648"]) {
    fill("Additional seats", value);
    click("Confirm addition");
    expect(http).toHaveBeenCalledTimes(1);
  }

  let finish!: (response: Response) => void;
  http.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );

  fill("Additional seats", "3");
  const button = screen.getByRole("button", { name: "Confirm addition" });
  fireEvent.click(button);

  await waitFor(() => expect(button).toBeDisabled());
  fireEvent.click(button);
  expectRequest(path + "/add-seats", "POST", { seats: 3 });

  const updated = { ...event, availableSeats: 5 };
  http.mockResolvedValueOnce(Response.json({ events: [updated] }));
  finish(Response.json({ event: updated }));

  await screen.findByText("5");
  expect(http).toHaveBeenCalledTimes(3);
});

it("requires explicit confirmation to delete and refreshes on 204", async () => {
  await setup();

  click("Delete");
  click("Keep event");
  expect(http).toHaveBeenCalledTimes(1);
  click("Delete");
  http
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ events: [] }));
  click("Delete event");

  await screen.findByText("No upcoming events");

  expectRequest(path, "DELETE");
  expect(screen.queryByText(event.name)).toBeNull();
});
