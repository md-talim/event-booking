import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { Link, MemoryRouter, useLocation } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { AuthProvider, useAuth } from "@/features/auth/AuthProvider";

const id = "492ae7b9-9bdf-4a18-bcff-3857973c862b";

const credentials = { email: "alex@example.com", password: "password1" };

function jwt(role = "user", seconds = 3600) {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value))
      .replaceAll("=", "")
      .replaceAll("+", "-")
      .replaceAll("/", "_");
  const iat = Math.floor(Date.now() / 1000);

  return [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({ sub: id, role, iat, exp: iat + seconds }),
    "test",
  ].join(".");
}

const fetchMock = vi.fn<typeof fetch>();

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fetchMock.mockReset();
  vi.useRealTimers();
});

function Probe() {
  const { authenticatedRequest } = useAuth();
  const { pathname } = useLocation();
  return (
    <>
      <Link to="/admin/events">Try admin</Link>
      <output data-testid="path">{pathname}</output>
      <button onClick={() => authenticatedRequest("/events").catch(() => {})}>
        Fetch events
      </button>
    </>
  );
}

function setup(path = "/login") {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(async () => Response.json({ events: [] }));
  vi.stubEnv("VITE_API_URL", "/api");
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <App />
          <Probe />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

function submit(register = false) {
  if (register)
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Alex" },
    });
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: credentials.email },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: credentials.password },
  });
  fireEvent.click(
    screen.getByRole("button", {
      name: register ? "Create account" : "Log in",
    }),
  );
}

async function login(token = jwt()) {
  fetchMock.mockResolvedValueOnce(Response.json({ token }));
  submit();
  await screen.findByRole("heading", { name: "Discover events" });
  expect(screen.getByTestId("path")).toHaveTextContent("/events");
}

it.each(["/", "/events", "/bookings", "/admin/events"])(
  "redirects signed-out visitors from %s",
  async (path) => {
    setup(path);
    await screen.findByRole("heading", { name: "Log in" });

    expect(screen.getByTestId("path")).toHaveTextContent("/login");
  },
);

it("logs in, clears previous data and attaches the token to protected requests", async () => {
  const client = setup();
  client.setQueryData(["bookings"], ["previous"]);
  const token = jwt();
  await login(token);

  expect(client.getQueryData(["bookings"])).toBeUndefined();
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/auth/login",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify(credentials),
    }),
  );

  fetchMock.mockResolvedValueOnce(Response.json({ events: [] }));
  fireEvent.click(screen.getByText("Fetch events"));
  expect(
    new Headers(fetchMock.mock.calls[1][1]?.headers).get("Authorization"),
  ).toBe("Bearer " + token);
});

it("disables pending login and displays the backend credentials error", async () => {
  setup();
  fetchMock.mockResolvedValueOnce(
    Response.json({ error: "Invalid email or password" }, { status: 401 }),
  );
  submit();

  expect(
    screen.getByLabelText("Password").closest("form")?.querySelector("button"),
  ).toBeDisabled();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Invalid email or password",
  );
  expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
});

it("registers and redirects to login without signing in", async () => {
  setup();
  fireEvent.click(screen.getByRole("link", { name: "Create account" }));
  fetchMock.mockResolvedValueOnce(
    Response.json(
      { id, name: "Alex", email: credentials.email },
      { status: 201 },
    ),
  );
  submit(true);

  await screen.findByRole("heading", { name: "Log in" });
  expect(screen.getByTestId("path")).toHaveTextContent("/login");
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/auth/register",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ name: "Alex", ...credentials }),
    }),
  );
});

it("displays duplicate email errors", async () => {
  setup("/register");
  fetchMock.mockResolvedValueOnce(
    Response.json({ error: "Email is already registered" }, { status: 409 }),
  );
  submit(true);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Email is already registered",
  );
});

it("rejects incomplete registration before submitting", () => {
  setup("/register");
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("keeps regular users out of admin routes", async () => {
  setup();
  await login();
  expect(screen.queryByText("Manage events")).toBeNull();
  fireEvent.click(screen.getByText("Try admin"));
  expect(screen.getByTestId("path")).toHaveTextContent("/events");
});

it("allows admins to navigate from discovery to management", async () => {
  setup();
  await login(jwt("admin"));
  fireEvent.click(screen.getByRole("link", { name: "Manage events" }));
  expect(screen.getByRole("heading", { name: "Manage events" })).toBeVisible();
  expect(screen.getByTestId("path")).toHaveTextContent("/admin/events");
});

it.each(["logout", "401"])(
  "ends the session and clears cached bookings on %s",
  async (reason) => {
    const client = setup();
    await login();
    client.setQueryData(["bookings"], ["personal"]);
    if (reason === "logout")
      fireEvent.click(screen.getByRole("button", { name: "Log out" }));

    if (reason === "401") {
      fetchMock.mockResolvedValueOnce(
        Response.json({ error: "Unauthorized" }, { status: 401 }),
      );
      fireEvent.click(screen.getByText("Fetch events"));
    }

    await screen.findByRole("heading", { name: "Log in" });
    expect(client.getQueryData(["bookings"])).toBeUndefined();
  },
);

it("logs out at token expiry even without a request", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  const client = setup();
  fetchMock.mockResolvedValueOnce(Response.json({ token: jwt() }));
  await act(async () => {
    submit();
  });
  client.setQueryData(["bookings"], ["personal"]);
  act(() => vi.advanceTimersByTime(3599999));
  expect(screen.getByTestId("path")).toHaveTextContent("/events");
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByTestId("path")).toHaveTextContent("/login");
  expect(client.getQueryData(["bookings"])).toBeUndefined();
});

it("ignores a late 401 from a previous session", async () => {
  setup();
  await login();
  let respond!: (response: Response) => void;
  fetchMock.mockReturnValueOnce(
    new Promise((resolve) => {
      respond = resolve;
    }),
  );
  fireEvent.click(screen.getByText("Fetch events"));
  fireEvent.click(screen.getByRole("button", { name: "Log out" }));
  await login(jwt("admin"));
  await act(async () => {
    respond(Response.json({ error: "Unauthorized" }, { status: 401 }));
  });
  expect(screen.getByRole("link", { name: "Manage events" })).toBeVisible();
});

it.each(["bad-token", jwt("user", -60)])(
  "rejects malformed or expired sessions",
  async (token) => {
    setup();
    fetchMock.mockResolvedValueOnce(Response.json({ token }));
    submit();
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(screen.getByTestId("path")).toHaveTextContent("/login");
  },
);

it("offers a route back from an unknown URL", () => {
  setup("/unknown");
  expect(screen.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Back to events" })).toHaveAttribute(
    "href",
    "/events",
  );
});
