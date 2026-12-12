import { Router } from "express";
import { registerSchema } from "./auth.model";
import { registerUser } from "./auth.service";

const authRouter = Router();

authRouter.post("/register", async (req, res) => {
  const result = registerSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: "Invalid registration details" });
    return;
  }

  const user = await registerUser(result.data);
  res.status(201).json(user);
});

export { authRouter };
