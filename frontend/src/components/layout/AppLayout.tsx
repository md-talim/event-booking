import { CalendarDays, Ticket } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";

export function AppLayout() {
  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-10 lg:px-16">
      <header className="flex items-center justify-between border-b border-primary/20 py-5 sm:py-7">
        <Link
          to="/"
          className="flex items-center gap-2 text-lg font-bold tracking-tight text-primary sm:text-2xl"
        >
          <Ticket
            aria-hidden
            className="size-7 -rotate-12 fill-accent sm:size-9"
          />
          Event Booking
        </Link>
        <nav aria-label="Main">
          <NavLink
            to="/events"
            className="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-primary hover:bg-mint aria-[current=page]:bg-accent"
          >
            <CalendarDays size={17} aria-hidden /> Events
          </NavLink>
        </nav>
      </header>
      <main className="py-10 sm:py-16">
        <Outlet />
      </main>
    </div>
  );
}
