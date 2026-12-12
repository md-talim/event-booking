import { describe, expect, it } from "vitest";
import { registerSchema } from "@/modules/auth/auth.model";

describe("registration validation", () => {
  const valid = {
    name: "Talim",
    email: "talim@example.com",
    password: "a long password",
  };

  it.each([
    { name: "   " },
    { name: "a".repeat(101) },
    { password: "a".repeat(7) },
    { password: "💡".repeat(18) + "a" },
  ])("rejects invalid fields: %o", (fields) => {
    expect(registerSchema.safeParse({ ...valid, ...fields }).success).toBe(
      false,
    );
  });

  it.each([" pass ok", "💡".repeat(18)])(
    "accepts boundary-length passwords and preserves their contents",
    (password) => {
      const name = "é".repeat(100);
      expect(
        registerSchema.parse({ ...valid, name: ` ${name} `, password }),
      ).toEqual({
        ...valid,
        name,
        password,
      });
    },
  );
});
