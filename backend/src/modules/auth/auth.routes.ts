import { Router } from "express";
import { loginSchema, registerSchema } from "./auth.model";
import { DuplicateEmailError } from "./auth.repository";
import { loginUser, registerUser } from "./auth.service";

const authRouter = Router();

authRouter.post("/register", async (req, res) => {
  const result = registerSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: "Invalid registration details" });
    return;
  }

  try {
    const user = await registerUser(result.data);
    res.status(201).json(user);
  } catch (error) {
    if (error instanceof DuplicateEmailError) {
      res.status(409).json({ error: error.message });
      return;
    }
    throw error;
  }
});

authRouter.post("/login", async (req, res) => {
  const result = loginSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: "Invalid login details" });
    return;
  }

  const token = await loginUser(result.data);
  if (!token) {
    res.status(401).json({ error: "Invalid email or password" });
  }

  res.status(200).json({ token });
});

export { authRouter };
