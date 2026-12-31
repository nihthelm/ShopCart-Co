import type { AuthUser } from "./utils/route.js";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      /** The exact bytes received. Webhook signatures are checked against these. */
      rawBody?: Buffer;
    }
  }
}
