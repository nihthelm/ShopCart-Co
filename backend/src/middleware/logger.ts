import { randomUUID } from "node:crypto";
import { pinoHttp } from "pino-http";
import { logger } from "../config/logger.js";

/** Logs each request with an ID that is also returned to the client. */
export const requestLogger = pinoHttp({
  logger,
  genReqId: (_req, res) => {
    const id = randomUUID();
    res.setHeader("X-Request-Id", id);
    return id;
  },
  customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
  autoLogging: { ignore: (req) => req.url?.includes("/health") ?? false },
  serializers: {
    // No query strings or reset tokens, since both can hold private data.
    req: (req: { id: unknown; method: string; url: string }) => ({
      id: req.id, method: req.method,
      url: req.url.split("?")[0]!.replace(/(reset-password\/).+/, "$1[hidden]"),
    }),
    res: (res: { statusCode: number }) => ({ status: res.statusCode }),
  },
});
