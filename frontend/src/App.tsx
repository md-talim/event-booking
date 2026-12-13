import { Link, Navigate, Route, Routes } from "react-router";
import { AppLayout } from "@/components/layout/AppLayout";
import { EventsPage } from "@/features/events/EventsPage";

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/events" replace />} />
        <Route path="events" element={<EventsPage />} />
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
