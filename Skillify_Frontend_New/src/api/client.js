import axios from "axios";
import { normalizePhoneFields, validatePhoneFields } from "../utils/phone";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "https://resparkbackend-production-ba7b.up.railway.app/api/v1";

export const api = axios.create({ baseURL: API_BASE });

let getSession = () => null;
let updateSession = () => {};
let clearSession = () => {};
let refreshPromise = null;

let sessionBlocked = false;

// Global double-submit guard + automatic button loading spinner for all mutating API requests
const inFlightMutations = new Map();
let lastTriggeredButton = null;
let lastTriggeredAt = 0;

if (typeof document !== "undefined") {
  document.addEventListener(
    "click",
    (event) => {
      const btn = event.target?.closest?.("button");
      if (btn && !btn.disabled) {
        lastTriggeredButton = btn;
        lastTriggeredAt = Date.now();
      }
    },
    true
  );
  document.addEventListener(
    "submit",
    (event) => {
      const btn = event.submitter || event.target?.querySelector?.('button[type="submit"], button:not([type])');
      if (btn && !btn.disabled) {
        lastTriggeredButton = btn;
        lastTriggeredAt = Date.now();
      }
    },
    true
  );
}

const lockButton = (btn) => {
  if (!btn || !btn.isConnected) return null;
  const count = Number(btn.dataset.savingLocks || 0);
  if (count === 0) {
    btn.dataset.wasDisabled = btn.disabled ? "1" : "0";
    btn.disabled = true;
    btn.classList.add("btn-saving-active");
    btn.setAttribute("aria-busy", "true");
  }
  btn.dataset.savingLocks = String(count + 1);
  return btn;
};

const unlockButton = (btn) => {
  if (!btn) return;
  const next = Math.max(0, Number(btn.dataset.savingLocks || 1) - 1);
  if (next === 0) {
    delete btn.dataset.savingLocks;
    if (btn.dataset.wasDisabled !== "1") btn.disabled = false;
    delete btn.dataset.wasDisabled;
    btn.classList.remove("btn-saving-active");
    btn.removeAttribute("aria-busy");
  } else {
    btn.dataset.savingLocks = String(next);
  }
};

const releaseMutationLock = (config) => {
  if (!config) return;
  if (config.__mutationKey) {
    inFlightMutations.delete(config.__mutationKey);
    delete config.__mutationKey;
  }
  if (config.__lockedButton) {
    unlockButton(config.__lockedButton);
    delete config.__lockedButton;
  }
};

export const unblockSession = () => {
  sessionBlocked = false;
};

export const setToken = (token) => {
  if (token) api.defaults.headers.common.Authorization = `Bearer ${token}`;
  else delete api.defaults.headers.common.Authorization;
};

export const setAuthSessionHandlers = ({ getCurrentSession, onRefreshSuccess, onAuthFailure }) => {
  getSession = getCurrentSession;
  updateSession = onRefreshSuccess;
  clearSession = onAuthFailure;
};

api.interceptors.request.use((config) => {
  const url = config.url || "";
  const method = String(config.method || "get").toUpperCase();
  const isAuthEndpoint = url.includes("/auth/login") || url.includes("/auth/register") || url.includes("/auth/forgot-password") || url.includes("/auth/reset-password") || url.includes("/auth/refresh");
  if (sessionBlocked && !isAuthEndpoint) {
    return Promise.reject(Object.assign(new Error("Session expired"), { __sessionBlocked: true }));
  }

  const isMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(method) && !url.includes("/auth/refresh") && !url.includes("/analytics/event");
  if (isMutation && !config._retry) {
    const mutationKey = `${method}:${url}`;
    if (inFlightMutations.has(mutationKey)) {
      return Promise.reject(Object.assign(new Error("Request already in progress"), { __duplicateMutation: true }));
    }
    inFlightMutations.set(mutationKey, true);
    config.__mutationKey = mutationKey;
    if (lastTriggeredButton && Date.now() - lastTriggeredAt < 400) {
      config.__lockedButton = lockButton(lastTriggeredButton);
      lastTriggeredButton = null;
    }
  }

  const session = getSession?.();
  const accessToken = session?.accessToken;
  config.headers = config.headers || {};
  if (accessToken && !config.headers.Authorization && !isAuthEndpoint) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  if (config.data && typeof config.data === "object" && !(config.data instanceof FormData)) {
    try {
      validatePhoneFields(config.data);
      config.data = normalizePhoneFields(config.data);
    } catch (err) {
      releaseMutationLock(config);
      throw err;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    releaseMutationLock(response.config);
    return response;
  },
  async (error) => {
    if (error?.__duplicateMutation) {
      return Promise.reject(error);
    }
    if (error?.__sessionBlocked) {
      releaseMutationLock(error.config);
      return Promise.reject(error);
    }

    const originalRequest = error.config;
    if (!error.response || error.response.status !== 401 || originalRequest?._retry) {
      releaseMutationLock(originalRequest);
      if (error.response?.status === 401 && !originalRequest?._retry) {
        sessionBlocked = true;
        clearSession?.();
      }
      return Promise.reject(error);
    }

    const session = getSession?.();
    const refreshToken = session?.refreshToken;
    if (!refreshToken) {
      releaseMutationLock(originalRequest);
      sessionBlocked = true;
      clearSession?.();
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      if (!refreshPromise) {
        refreshPromise = axios.post(`${API_BASE}/auth/refresh`, { refreshToken });
      }
      const refreshResponse = await refreshPromise;
      refreshPromise = null;
      const nextAccessToken = refreshResponse.data.accessToken;
      updateSession?.(nextAccessToken);
      originalRequest.headers = originalRequest.headers || {};
      originalRequest.headers.Authorization = `Bearer ${nextAccessToken}`;
      return api(originalRequest);
    } catch (refreshError) {
      refreshPromise = null;
      releaseMutationLock(originalRequest);
      sessionBlocked = true;
      clearSession?.();
      return Promise.reject(refreshError);
    }
  }
);
