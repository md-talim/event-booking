import { z } from "zod";

export const registerSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .refine(
      (name) => [...name].length <= 100,
      "Name must be at most 100 characters",
    ),
  email: z.email(),
  password: z
    .string()
    .refine(
      (password) => [...password].length >= 8,
      "Password must be at least 8 characters",
    )
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "Password must fit within bcrypt's 72-byte limit",
    ),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.strictObject({
  email: z.email(),
  password: z
    .string()
    .min(1, "Password is required")
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "Password must fit within bcrypt's 72-byte limit",
    ),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const tokenPayloaddSchema = z.object({
  sub: z.uuid(),
  role: z.enum(["user", "admin"]),
  exp: z.number().int(),
});

export type AuthenticatedUser = {
  id: string;
  role: z.infer<typeof tokenPayloaddSchema>["role"];
};
