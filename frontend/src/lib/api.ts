import axios, { type InternalAxiosRequestConfig } from "axios";

/*
 * The one place that talks to the API. The access token lives only in this module's
 * memory, so scripts can't read it from storage. The refresh token is an HTTP-only cookie.
 */
const baseURL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3500";
export const api = axios.create({ baseURL, withCredentials: true });

let accessToken: string | null = null;
let notify: (token: string | null) => void = () => {};

export const setAccessToken = (token: string | null) => {
  accessToken = token;
  notify(token);
};
export const onAccessTokenChange = (listener: typeof notify) => { notify = listener; };

let refreshing: Promise<string> | null = null;
/** Shared, so several expired requests cause only one refresh. */
export const refreshAccessToken = () =>
  (refreshing ??= axios
    .get<{ accessToken: string }>(`${baseURL}/auth/refresh`, { withCredentials: true })
    .then(({ data }) => { setAccessToken(data.accessToken); return data.accessToken; })
    .finally(() => { refreshing = null; }));

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(undefined, async (error) => {
  const config = error.config as (InternalAxiosRequestConfig & { retried?: boolean }) | undefined;
  if (error.response?.status !== 401 || !config || config.retried || !accessToken) throw error;
  config.retried = true;
  try {
    await refreshAccessToken();
  } catch {
    setAccessToken(null);
    throw error;
  }
  return api(config);
});

/** The API's own message when there is one, otherwise something useful. */
export const errorMessage = (error: unknown, fallback = "Something went wrong. Please try again.") => {
  if (!axios.isAxiosError(error)) return fallback;
  if (!error.response) return "Can't reach the shop right now. Check your connection and try again.";
  const data = error.response.data as { message?: string; fields?: { message: string }[] } | undefined;
  return data?.fields?.[0]?.message ?? data?.message ?? fallback;
};
