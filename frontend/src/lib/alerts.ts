/*
 * Sends unexpected errors to Sentry when VITE_SENTRY_DSN is set. It loads after the page, so it never slows the shop
 * down, and leaves out the history and page details Sentry would normally add, because addresses can hold reset tokens.
 */
const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;

const load = async () => {
  const Sentry = await import("@sentry/browser");
  if (!Sentry.getClient()) {
    Sentry.init({
      dsn,
      environment: import.meta.env.MODE,
      dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
      defaultIntegrations: false,
      integrations: [Sentry.globalHandlersIntegration(), Sentry.linkedErrorsIntegration(), Sentry.dedupeIntegration()],
    });
  }
  return Sentry;
};

export const startAlerts = () => {
  if (dsn) window.addEventListener("load", () => { load().catch(() => { /* blocked or offline: the shop works without it */ }); });
};

export const sendAlert = (error: unknown) => {
  if (dsn) load().then((Sentry) => Sentry.captureException(error)).catch(() => { /* as above */ });
};
