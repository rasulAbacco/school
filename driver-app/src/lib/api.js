import { fromServer, t } from "./strings";
import { load, save } from "./store";

export const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const TIMEOUT_MS = 20000;
const PHOTO_TIMEOUT_MS = 90000; // slow village internet

let token = null;
let onLoggedOut = () => {};

export const getToken = () => token;
export const loadToken = async () => (token = await load("token"));
export const setToken = async (value) => {
  token = value;
  await save("token", value);
};
export const whenLoggedOut = (fn) => {
  onLoggedOut = fn;
};

/** Throws { message, status, code, offline } */
export async function api(method, path, body) {
  const file = body instanceof Blob; // a photo
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), file ? PHOTO_TIMEOUT_MS : TIMEOUT_MS);
  const usedToken = token;
  let res, data;
  try {
    res = await fetch(`${API_URL}/api/driver${path}`, {
      method,
      signal: ctl.signal,
      headers: {
        ...(body ? { "Content-Type": file ? body.type : "application/json" } : {}),
        ...(usedToken ? { Authorization: `Bearer ${usedToken}` } : {}),
      },
      body: file || !body ? body : JSON.stringify(body),
    });
    data = await res.json().catch(() => ({}));
  } catch {
    throw { offline: true, message: t("errOffline") };
  } finally {
    clearTimeout(timer);
  }
  if (res.ok) return data;
  if (data.code === "LOGIN_REQUIRED" && usedToken === token) onLoggedOut();
  throw {
    status: res.status,
    code: data.code,
    message: (res.status < 500 && fromServer(data.message)) || t("errServer"),
  };
}
