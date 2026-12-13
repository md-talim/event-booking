import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import { App } from "./App";

it("redirects home to the discovery shell", async () => {
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  expect(
    await screen.findByRole("heading", { name: "Discover events" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Events" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

it("offers a route back from an unknown URL", () => {
  render(
    <MemoryRouter initialEntries={["/unknown"]}>
      <App />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Back to events" })).toHaveAttribute(
    "href",
    "/events",
  );
});
