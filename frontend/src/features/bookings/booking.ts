import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { useAuth } from "../auth/AuthProvider";

export type Booking = {
  id: string;
  tickets: number;
  totalPrice: number;
  status: "confirmed" | "cancelled";
  bookedAt: string;
};
export type PersonalBooking = Booking & {
  event: { name: string; venue: string; startsAt: string; category: string };
};

export function useBookingMutation(path: string) {
  const { authenticatedRequest } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { tickets: number } | undefined) =>
      authenticatedRequest<{ booking: Booking }>(path, {
        method: "POST",
        body,
      }),
    onSettled: (_, error) => {
      if (
        !error ||
        (error instanceof ApiError && [404, 409].includes(error.status))
      ) {
        void client.invalidateQueries({ queryKey: ["events"] });
        void client.invalidateQueries({ queryKey: ["bookings"] });
      }
    },
  });
}
