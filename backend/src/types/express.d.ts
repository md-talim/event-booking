import type { AuthenticatedUser } from "@/modules/auth/auth.model";

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}
