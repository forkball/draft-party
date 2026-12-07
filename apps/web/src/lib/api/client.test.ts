import { describe, expect, test, vi } from "vitest";
import { ApiError, createApiClient } from "./client.ts";
import { createGuestSession, GUEST_TOKEN_KEY } from "./guest.ts";

function fakeFetch(response: Response | Error) {
  return vi.fn<typeof fetch>(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** An error response shaped like the API's: `{ error: { code, message } }`. */
const apiError = (code: string, status: number) =>
  json({ error: { code, message: `${code} message` } }, status);

describe("createApiClient", () => {
  test("joins the base URL and path, and parses JSON", async () => {
    const fetch = fakeFetch(json({ status: "ok" }));
    const api = createApiClient({ baseUrl: "https://api.example.com/", fetch });

    await expect(api.get("/health")).resolves.toEqual({ status: "ok" });
    expect(fetch.mock.calls[0]?.[0]).toBe("https://api.example.com/health");
  });

  test("sends JSON bodies", async () => {
    const fetch = fakeFetch(json({ id: 1 }, 201));
    const api = createApiClient({ baseUrl: "https://api.example.com", fetch });

    await api.post("/rooms", { name: "Friday" });
    const init = fetch.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe('{"name":"Friday"}');
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
  });

  test.each([
    { token: "abc123", expected: "Bearer abc123" },
    { token: null, expected: null },
    { token: undefined, expected: null },
  ])("authorization header is $expected for token $token", async ({ token, expected }) => {
    const fetch = fakeFetch(json({}));
    const api = createApiClient({
      baseUrl: "https://api.example.com",
      fetch,
      getToken: () => token,
    });

    await api.get("/me");
    expect(new Headers(fetch.mock.calls[0]?.[1]?.headers).get("authorization")).toBe(expected);
  });

  test.each([
    { response: apiError("unauthorized", 401), status: 401, code: "unauthorized" },
    { response: apiError("room_full", 409), status: 409, code: "room_full" },
    // Not the API's error shape (a proxy's JSON, say): fall back to the status.
    { response: json({ error: "unauthorized" }, 401), status: 401, code: "http_401" },
    { response: new Response("oops", { status: 500 }), status: 500, code: "http_500" },
    { response: new Response(null, { status: 503 }), status: 503, code: "http_503" },
    { response: new TypeError("fetch failed"), status: 0, code: "network_error" },
  ])("maps failures to ApiError $status $code", async ({ response, status, code }) => {
    const api = createApiClient({ baseUrl: "https://api.example.com", fetch: fakeFetch(response) });

    const error = await api.get("/health").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status, code });
  });

  test("names the full URL when the API can't be reached", async () => {
    const api = createApiClient({
      baseUrl: "https://api.example.com",
      fetch: fakeFetch(new TypeError("fetch failed")),
    });

    const error = await api.get("/health").catch((e: unknown) => e);
    expect(error).toMatchObject({
      message: "Could not reach the API: GET https://api.example.com/health",
    });
  });

  describe("when the API rejects the token", () => {
    function responses(...list: Response[]) {
      return vi.fn<typeof fetch>(async () => list.shift()!);
    }
    const authOf = (fetch: ReturnType<typeof responses>, call: number) =>
      new Headers(fetch.mock.calls[call]?.[1]?.headers).get("authorization");

    test("renews the token and retries once", async () => {
      const fetch = responses(apiError("unauthorized", 401), json({ playerId: "g" }));
      const api = createApiClient({
        baseUrl: "https://api.example.com",
        fetch,
        getToken: () => "corrupted",
        renewToken: async () => "fresh",
      });

      await expect(api.get("/api/me")).resolves.toEqual({ playerId: "g" });
      expect(authOf(fetch, 0)).toBe("Bearer corrupted");
      expect(authOf(fetch, 1)).toBe("Bearer fresh");
    });

    test("gives up after one retry", async () => {
      const fetch = responses(apiError("unauthorized", 401), apiError("unauthorized", 401));
      const renewToken = vi.fn(async () => "fresh");
      const api = createApiClient({
        baseUrl: "https://api.example.com",
        fetch,
        getToken: () => "corrupted",
        renewToken,
      });

      await expect(api.get("/api/me")).rejects.toMatchObject({ status: 401 });
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(renewToken).toHaveBeenCalledOnce();
    });

    test("a late 401 doesn't replace a token that was just renewed", async () => {
      // Two requests go out with the same expired token. The first one's 401
      // renews it. The second one's 401 arrives after that.
      let issued = 0;
      const guest = createGuestSession({
        storage: () => localStorage,
        issueToken: async () => `fresh-${++issued}`,
      });
      localStorage.setItem(GUEST_TOKEN_KEY, "expired");
      let answerLate: (response: Response) => void = () => {};
      const late = new Promise<Response>((resolve) => (answerLate = resolve));
      let sentExpired = 0;
      const fetch = vi.fn<typeof globalThis.fetch>(async (_url, init) => {
        if (new Headers(init?.headers).get("authorization") !== "Bearer expired") {
          return json({ playerId: "g" });
        }
        return ++sentExpired === 1 ? apiError("unauthorized", 401) : late;
      });
      const api = createApiClient({
        baseUrl: "https://api.example.com",
        fetch,
        getToken: () => guest.getToken(),
        renewToken: (rejected) => guest.renewToken(rejected),
      });

      const a = api.get("/api/me");
      const b = api.get("/api/rooms");
      await expect(a).resolves.toEqual({ playerId: "g" });
      expect(localStorage.getItem(GUEST_TOKEN_KEY)).toBe("fresh-1");

      answerLate(apiError("unauthorized", 401));
      await expect(b).resolves.toEqual({ playerId: "g" });
      expect(localStorage.getItem(GUEST_TOKEN_KEY)).toBe("fresh-1");
      expect(issued).toBe(1);
    });

    test("doesn't retry a request that had no token", async () => {
      const fetch = responses(apiError("unauthorized", 401));
      const renewToken = vi.fn(async () => "fresh");
      const api = createApiClient({ baseUrl: "https://api.example.com", fetch, renewToken });

      await expect(api.get("/api/me")).rejects.toMatchObject({ status: 401 });
      expect(renewToken).not.toHaveBeenCalled();
    });

    test("resends the body on the retry", async () => {
      const fetch = responses(apiError("unauthorized", 401), json({}, 201));
      const api = createApiClient({
        baseUrl: "https://api.example.com",
        fetch,
        getToken: () => "old",
        renewToken: () => "new",
      });

      await api.post("/api/rooms", { displayName: "Ana" });
      expect(fetch.mock.calls[1]?.[1]?.body).toBe('{"displayName":"Ana"}');
    });
  });
});
