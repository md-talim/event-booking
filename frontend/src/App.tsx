import { AdminEvents } from "@/features/admin/AdminEvents";
import { BookingsPage } from "@/features/bookings/BookingsPage";
import { AuthPage } from "@/features/auth/AuthPage";
import { useAuth } from "@/features/auth/AuthProvider";
import { Link, Navigate, Route, Routes } from "react-router";
import { AppLayout } from "@/components/layout/AppLayout";
import { EventsPage } from "@/features/events/EventsPage";

export function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/events" replace />} />
        <Route
          path="bookings"
          element={user ? <BookingsPage /> : <Navigate to="/login" replace />}
        />
        <Route
          path="login"
          element={
            user ? (
              <Navigate to="/events" replace />
            ) : (
              <AuthPage key="login" mode="login" />
            )
          }
        />
        <Route
          path="register"
          element={
            user ? (
              <Navigate to="/events" replace />
            ) : (
              <AuthPage key="register" mode="register" />
            )
          }
        />
        <Route
          path="events"
          element={user ? <EventsPage /> : <Navigate to="/login" replace />}
        />
        <Route
          path="admin/events"
          element={
            user?.role === "admin" ? (
              <AdminEvents />
            ) : (
              <Navigate to={user ? "/events" : "/login"} replace />
            )
          }
        />
        <Route
          path="*"
          element={
            <>
              <h1>Page not found</h1>
              <Link
                className="mt-8 inline-block underline underline-offset-4"
                to="/events"
              >
                Back to events
              </Link>
            </>
          }
        />
      </Route>
    </Routes>
  );
}
