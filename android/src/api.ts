import type { Booking, NewBooking, Role } from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

// Thrown when the request never reached the server (offline, DNS, timeout).
export class NetworkError extends Error {}

async function request<T>(
  apiUrl: string,
  path: string,
  options: { method?: string; token?: string | null; body?: unknown; login?: boolean } = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let response: Response;
  try {
    response = await fetch(`${apiUrl.replace(/\/+$/, "")}${path}`, {
      method: options.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        ...(options.login ? { "x-client": "royal-dot-app" } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
  } catch {
    throw new NetworkError("Unable to reach the server.");
  } finally {
    clearTimeout(timer);
  }

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new ApiError(
      typeof data.error === "string" ? data.error : `Request failed (${response.status}).`,
      response.status,
    );
  }
  return data as T;
}

export const login = (apiUrl: string, email: string, password: string) =>
  request<{ token: string; role: Role; staff: { id: string; name: string; email: string; role: Role } }>(
    apiUrl,
    "/api/auth/login",
    { method: "POST", body: { email, password }, login: true },
  );

export const fetchBookings = (apiUrl: string, token: string) =>
  request<{ bookings: Booking[] }>(apiUrl, "/api/admin/bookings", { token });

export const patchBooking = (
  apiUrl: string,
  token: string,
  id: string,
  fields: Record<string, unknown>,
) => request<{ success: boolean }>(apiUrl, `/api/admin/bookings/${id}`, { method: "PATCH", token, body: fields });

export const createBooking = (apiUrl: string, token: string, clientRequestId: string, draft: NewBooking) =>
  request<{ id: string }>(apiUrl, "/api/bookings", {
    method: "POST",
    token,
    body: { ...draft, clientRequestId },
  });
