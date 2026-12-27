import axios from 'axios';

/**
 * API client for the CivicPulse backend.
 *
 * Security model:
 *  - The short-lived access token lives ONLY in this module's memory (never in
 *    localStorage/sessionStorage, so XSS cannot exfiltrate a persisted token).
 *  - The refresh token lives in an HttpOnly, SameSite=Lax cookie scoped to
 *    /api/auth/ and is sent automatically (withCredentials) on refresh/logout.
 *  - On a 401, one shared refresh request is attempted and the original request
 *    is retried once. Concurrent 401s share the same in-flight refresh call.
 */
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

let accessToken = null;
let refreshPromise = null;
let onAuthFailure = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function setOnAuthFailure(handler) {
  onAuthFailure = handler;
}

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 25000,
});

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers = config.headers || {};
    if (!config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
  }
  return config;
});

/** Ask the backend for a new access token using the HttpOnly refresh cookie. */
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_BASE}/auth/refresh/`, {}, { withCredentials: true, timeout: 15000 })
      .then((response) => {
        accessToken = response.data.access;
        return response.data;
      })
      .catch((error) => {
        accessToken = null;
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const AUTH_FLOW_URL = /\/auth\/(login|register|refresh|logout)\/?$/;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const url = original?.url || '';

    if (
      status === 401 &&
      original &&
      !original._retry &&
      !AUTH_FLOW_URL.test(url) &&
      !original.skipAuthRefresh
    ) {
      original._retry = true;
      try {
        const data = await refreshSession();
        original.headers = original.headers || {};
        original.headers.Authorization = `Bearer ${data.access}`;
        return api(original);
      } catch {
        accessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    }
    return Promise.reject(error);
  },
);

/** Turn an axios/DRF error into a single human-readable message. */
export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  const data = error.response?.data;

  if (typeof data === 'string' && data.trim() && !data.trim().startsWith('<')) {
    return data.length > 300 ? fallback : data;
  }
  if (data && typeof data === 'object') {
    if (typeof data.detail === 'string') return data.detail;
    for (const key of ['non_field_errors', 'email', 'password', 'error', 'message']) {
      if (Array.isArray(data[key]) && data[key].length) return String(data[key][0]);
      if (typeof data[key] === 'string') return data[key];
    }
    for (const [key, value] of Object.entries(data)) {
      if (Array.isArray(value) && value.length) {
        return `${prettifyField(key)}: ${value[0]}`;
      }
      if (typeof value === 'string') return `${prettifyField(key)}: ${value}`;
    }
  }
  if (error.code === 'ECONNABORTED') return 'The request timed out. Please try again.';
  if (error.message === 'Network Error') {
    return 'Unable to reach the CivicPulse server. Check your connection and try again.';
  }
  return fallback;
}

/** Extract DRF field errors as `{ field: 'message' }` for inline form errors. */
export function getFieldErrors(error) {
  const data = error?.response?.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const result = {};
  for (const [key, value] of Object.entries(data)) {
    result[key] = Array.isArray(value) ? String(value[0]) : String(value);
  }
  return result;
}

function prettifyField(key) {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Build URLSearchParams from an object, skipping empty values. */
export function toQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, value);
    }
  });
  const query = search.toString();
  return query ? `?${query}` : '';
}

export default api;
