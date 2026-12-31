import { useEffect } from "react";
import { axiosPrivate } from "../api/axios";
import { refresh } from "../api/auth.api";
import useAuth from "./useAuth";

// Shared by every caller, so several expired requests cause one refresh.
let refreshing: Promise<string> | null = null;
const refreshOnce = () =>
  (refreshing ??= refresh()
    .then((data: { accessToken: string }) => data.accessToken)
    .finally(() => { refreshing = null; }));

/** Adds the access token to requests, and renews it once if it has expired. */
const useAxiosPrivate = () => {
  const { auth, setAuth } = useAuth();

  useEffect(() => {
    const requestIntercept = axiosPrivate.interceptors.request.use((config) => {
      if (!config.headers.Authorization && auth?.accessToken) {
        config.headers.Authorization = `Bearer ${auth.accessToken}`;
      }
      return config;
    });

    const responseIntercept = axiosPrivate.interceptors.response.use(
      (response) => response,
      async (error) => {
        const request = error?.config;
        if (error?.response?.status !== 401 || !request || request.sent) return Promise.reject(error);
        request.sent = true;
        try {
          const accessToken = await refreshOnce();
          setAuth((prev) => ({ ...prev, accessToken }));
          request.headers.Authorization = `Bearer ${accessToken}`;
          return axiosPrivate(request);
        } catch {
          setAuth({});
          return Promise.reject(error);
        }
      }
    );

    return () => {
      axiosPrivate.interceptors.request.eject(requestIntercept);
      axiosPrivate.interceptors.response.eject(responseIntercept);
    };
  }, [auth, setAuth]);

  return axiosPrivate;
};

export default useAxiosPrivate;
