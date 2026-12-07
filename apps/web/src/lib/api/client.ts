import type { ErrorCode } from "@draft/api";

/**
 * The API's error code, `http_<status>` when a response carries none (a proxy's
 * 502, say), or `network_error` when the API couldn't be reached.
 */
export type ApiErrorCode = ErrorCode | `http_${number}` | "network_error";

/** An error response from the API, or a failure to reach it (`status` 0). */
export class ApiError extends Error {
  override name = "ApiError";

  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  /** Pass SvelteKit's `fetch` inside `load` functions. */
  fetch?: typeof globalThis.fetch;
  /** Returns the guest token to send as a bearer token, if there is one. */
  getToken?: () => MaybePromise<string | null | undefined>;
  /**
   * Called when the API rejects the token that was sent (401), with that token.
   * Returns a new token, and the request is retried once with it. It's the
   * current token when that one has already been replaced.
   */
  renewToken?: (rejected: string) => MaybePromise<string | null | undefined>;
}

type MaybePromise<T> = T | Promise<T>;

type Method = "GET" | "POST" | "PATCH" | "DELETE";

export interface ApiClient {
  request<T>(method: Method, path: string, body?: unknown): Promise<T>;
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
}

export function createApiClient({
  baseUrl,
  fetch = globalThis.fetch,
  getToken,
  renewToken,
}: ApiClientOptions): ApiClient {
  const base = baseUrl.replace(/\/+$/, "");

  async function send(
    method: Method,
    url: string,
    body: unknown,
    token: string | null | undefined,
  ) {
    const headers = new Headers({ accept: "application/json" });
    if (body !== undefined) headers.set("content-type", "application/json");
    if (token) headers.set("authorization", `Bearer ${token}`);
    try {
      return await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (cause) {
      // The full URL, so a wrong base URL shows up in the logs.
      throw new ApiError(0, "network_error", `Could not reach the API: ${method} ${url}`, {
        cause,
      });
    }
  }

  async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
    const url = base + (path.startsWith("/") ? path : `/${path}`);
    const token = await getToken?.();
    let response = await send(method, url, body, token);

    // A stored token can go bad (corrupted, expired, or signed with an old
    // secret). Get a new one and try once more.
    if (response.status === 401 && token && renewToken) {
      const renewed = await renewToken(token);
      if (renewed) response = await send(method, url, body, renewed);
    }

    const data = await readJson(response);
    if (!response.ok) {
      const code = errorCode(data) ?? `http_${response.status}`;
      throw new ApiError(
        response.status,
        code,
        `${method} ${path} failed: ${response.status} ${code}`,
      );
    }
    return data as T;
  }

  return {
    request,
    get: (path) => request("GET", path),
    post: (path, body) => request("POST", path, body),
    patch: (path, body) => request("PATCH", path, body),
    delete: (path) => request("DELETE", path),
  };
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Reads the API's `{ error: { code } }`. Trusts the API to send only codes from
 * `@draft/api`: an unknown one still reaches the UI, which shows a generic
 * message for it.
 */
function errorCode(data: unknown): ErrorCode | undefined {
  if (!isRecord(data) || !isRecord(data.error)) return undefined;
  const { code } = data.error;
  return typeof code === "string" ? (code as ErrorCode) : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
