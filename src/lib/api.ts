import { getSupabase } from "@/lib/supabase";

/** Error body of the API: `{ statusCode, statusMessage, data }`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly statusMessage: string,
    readonly data?: unknown,
  ) {
    super(statusMessage);
    this.name = "ApiError";
  }
}

type ApiOptions = Omit<RequestInit, "body"> & { body?: unknown };

/** Calls the app's own API with the signed-in user's token. Plain objects are sent as JSON. */
export async function api<T>(path: `/api/${string}`, { body, headers, ...init }: ApiOptions = {}): Promise<T> {
  // Asked on every call: getSession() refreshes an expired token, so a tab left
  // open does not keep sending a stale one.
  const { data } = await getSupabase().auth.getSession();
  const requestHeaders = new Headers(headers);
  if (data.session) requestHeaders.set("Authorization", `Bearer ${data.session.access_token}`);

  const raw = body === undefined || body instanceof FormData;
  if (!raw) requestHeaders.set("Content-Type", "application/json");

  const response = await fetch(path, {
    ...init,
    headers: requestHeaders,
    body: raw ? (body as FormData | undefined) : JSON.stringify(body),
  });

  const isJson = response.headers.get("content-type")?.includes("application/json");
  const payload: unknown = isJson ? await response.json() : await response.text();
  if (!response.ok) {
    const error = (isJson ? payload : {}) as { statusMessage?: string; data?: unknown };
    throw new ApiError(response.status, error.statusMessage || "No se pudo completar la petición", error.data);
  }
  return payload as T;
}
