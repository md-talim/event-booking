import { useAuth } from "@/features/auth/AuthProvider";
import { CalendarDays, Ticket } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";

export function AppLayout() {
  const { user, logout } = useAuth();
  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-10 lg:px-16">
      <header className="flex flex-wrap gap-4 items-center justify-between border-b border-primary/20 py-5 sm:py-7">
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

        {user && (
          <nav
            aria-label="Main"
            className="flex flex-wrap items-center gap-2 text-sm font-semibold text-primary"
          >
            <NavLink
              to="/events"
              className="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-primary hover:bg-mint aria-[current=page]:bg-accent"
            >
              <CalendarDays size={17} aria-hidden /> Events
            </NavLink>
            <NavLink
              to="/bookings"
              className="rounded-full px-3 py-2 hover:bg-mint aria-[current=page]:bg-accent"
            >
              My bookings
            </NavLink>
            {user.role === "admin" && (
              <NavLink
                className="rounded-full px-3 py-2 hover:bg-mint aria-[current=page]:bg-accent"
                to="/admin/events"
              >
                Manage events
              </NavLink>
            )}
            <button
              className="cursor-pointer px-2 py-2 hover:underline"
              onClick={logout}
            >
              Log out
            </button>
          </nav>
        )}
      </header>
      <main className="py-10 sm:py-16">
        <Outlet />
      </main>
    </div>
  );
}
