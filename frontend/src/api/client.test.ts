import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { request, ApiError } from "./client";

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("VITE_API_URL", "/api/");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fetchMock.mockReset();
});

it("returns JSON and sends bearer credentials for authenticated requests", async () => {
  fetchMock.mockResolvedValue(Response.json({ events: [] }));
  const result = await request<{ events: unknown[] }>("/events", {
    token: "jwt",
  });
  expect(result.events).toEqual([]);
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe("/api/events");
  expect(new Headers(options?.headers).get("Authorization")).toBe("Bearer jwt");
});

it("posts JSON without adding credentials to public requests", async () => {
  vi.stubEnv("VITE_API_URL", "https://example.org/api");
  fetchMock.mockResolvedValue(Response.json({ token: "jwt" }));
  const body = { email: "test@example.org", password: "test" };
  await request("/auth/login", { method: "POST", body });
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe("https://example.org/api/auth/login");
  expect(options).toMatchObject({ method: "POST", body: JSON.stringify(body) });
  const headers = new Headers(options?.headers);
  expect(headers.get("Content-Type")).toBe("application/json");
  expect(headers.has("Authorization")).toBe(false);
});

it("preserves the API error and status", async () => {
  fetchMock.mockResolvedValue(
    Response.json({ error: "Unauthorized" }, { status: 401 }),
  );
  const result = request("/events");
  await expect(result).rejects.toBeInstanceOf(ApiError);
  await expect(result).rejects.toMatchObject({
    message: "Unauthorized",
    status: 401,
  });
});

it("handles empty successful deletion", async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
  await expect(
    request<void>("/events/1", { method: "DELETE" }),
  ).resolves.toBeUndefined();
});

it("does not display HTML from proxy errors", async () => {
  fetchMock.mockResolvedValue(
    new Response("<html>Failure</html>", { status: 502 }),
  );
  await expect(request("/events")).rejects.toMatchObject({
    message: "Request failed (502)",
    status: 502,
  });
});

it("reports network failures", async () => {
  fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
  await expect(request("/events")).rejects.toThrow(
    "Unable to reach the server",
  );
});
