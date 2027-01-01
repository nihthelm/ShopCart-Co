import * as Sentry from "@sentry/node-core/light";
import { env } from "./env.js";

/*
 * Sends unexpected errors to Sentry when SENTRY_DSN is set. The default integrations are left out because
 * they attach addresses and request details, which can hold reset tokens or customer data.
 */
if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    release: process.env.RENDER_GIT_COMMIT,
    sendDefaultPii: false,
    defaultIntegrations: false,
    integrations: [
      Sentry.onUncaughtExceptionIntegration(),
      Sentry.linkedErrorsIntegration(),
      Sentry.contextLinesIntegration(),
      Sentry.nodeContextIntegration(),
    ],
  });
}

export const alerts = {
  /** `tags` must never hold personal details. */
  send: (error: unknown, tags: Record<string, string>) => { Sentry.captureException(error, { tags }); },
  flush: () => Sentry.flush(2000),
};
