import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(1),
  email: z.email(),
  password: z
    .string()
    .min(1)
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "Password must fit within bcrypt's 72-byte limit",
    ),
});

export type RegisterInput = z.infer<typeof registerSchema>;
