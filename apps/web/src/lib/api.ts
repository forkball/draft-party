/** An error response from the API, or a failure to reach it (`status` 0). */
export class ApiError extends Error {
  override name = "ApiError";

  constructor(
    readonly status: number,
    /** The API's error code when it sends one, otherwise `http_<status>` or `network_error`. */
    readonly code: string,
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
  getToken?: () => string | null | undefined;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ApiClient {
  request<T>(method: Method, path: string, body?: unknown): Promise<T>;
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
}

export function createApiClient({
  baseUrl,
  fetch = globalThis.fetch,
  getToken,
}: ApiClientOptions): ApiClient {
  const base = baseUrl.replace(/\/+$/, "");

  async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
    const url = base + (path.startsWith("/") ? path : `/${path}`);
    const headers = new Headers({ accept: "application/json" });
    if (body !== undefined) headers.set("content-type", "application/json");
    const token = getToken?.();
    if (token) headers.set("authorization", `Bearer ${token}`);

    let response: Response;
    try {
      response = await fetch(url, {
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

/** Reads `{ error: "code" }` or `{ error: { code: "code" } }`. */
function errorCode(data: unknown): string | undefined {
  if (!isRecord(data)) return undefined;
  if (typeof data.error === "string") return data.error;
  if (isRecord(data.error) && typeof data.error.code === "string") return data.error.code;
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
