import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    env: {
      DATABASE_URL:
        "postgres://event_booking:event_booking@127.0.0.1:5433/event_booking_test?sslmode=disable",
      JWT_SECRET: "SFLkJRYiaxdugXeXIQoLfftIK/vIu+pGw+dsQi56G3w=",
    },
  },
});
