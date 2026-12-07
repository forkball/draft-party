import { beforeEach, describe, expect, test, vi } from "vitest";
import { createGuestSession, GUEST_TOKEN_KEY } from "./guest.ts";

beforeEach(() => localStorage.clear());

function session(storage: () => Storage | undefined = () => localStorage) {
  let issued = 0;
  const issueToken = vi.fn(async () => `token-${++issued}`);
  return { guest: createGuestSession({ storage, issueToken }), issueToken };
}

describe("createGuestSession", () => {
  test("the first visit gets a token from the API and stores it", async () => {
    const { guest, issueToken } = session();
    await expect(guest.getToken()).resolves.toBe("token-1");
    expect(localStorage.getItem(GUEST_TOKEN_KEY)).toBe("token-1");
    expect(issueToken).toHaveBeenCalledOnce();
  });

  test("later visits reuse the stored token", async () => {
    localStorage.setItem(GUEST_TOKEN_KEY, "stored");
    const { guest, issueToken } = session();
    await expect(guest.getToken()).resolves.toBe("stored");
    await expect(guest.getToken()).resolves.toBe("stored");
    expect(issueToken).not.toHaveBeenCalled();
  });

  test("requests that start together share one new token", async () => {
    const { guest, issueToken } = session();
    const tokens = await Promise.all([guest.getToken(), guest.getToken(), guest.getToken()]);
    expect(tokens).toEqual(["token-1", "token-1", "token-1"]);
    expect(issueToken).toHaveBeenCalledOnce();
  });

  test("renewing replaces the stored token", async () => {
    localStorage.setItem(GUEST_TOKEN_KEY, "corrupted");
    const { guest } = session();
    await expect(guest.renewToken()).resolves.toBe("token-1");
    expect(localStorage.getItem(GUEST_TOKEN_KEY)).toBe("token-1");
    await expect(guest.getToken()).resolves.toBe("token-1");
  });

  test("works in memory when storage throws", async () => {
    const blocked = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    const { guest, issueToken } = session(blocked);
    await expect(guest.getToken()).resolves.toBe("token-1");
    await expect(guest.getToken()).resolves.toBe("token-1");
    expect(issueToken).toHaveBeenCalledOnce();
  });

  test("tries again after the API fails to issue a token", async () => {
    const issueToken = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce("token-2");
    const guest = createGuestSession({ storage: () => localStorage, issueToken });
    await expect(guest.getToken()).rejects.toThrow("down");
    await expect(guest.getToken()).resolves.toBe("token-2");
  });

  test("an account token replaces the guest's, and signing out goes back to a new guest", async () => {
    const { guest } = session();
    await guest.getToken();

    guest.setToken("account");
    await expect(guest.getToken()).resolves.toBe("account");
    expect(localStorage.getItem(GUEST_TOKEN_KEY)).toBe("account");

    await expect(guest.renewToken()).resolves.toBe("token-2");
  });

  test("asks for the new guest with the token it replaces, so signing out is remembered", async () => {
    const { guest, issueToken } = session();
    await guest.getToken();
    expect(issueToken).toHaveBeenLastCalledWith(null);

    guest.setToken("account");
    await guest.renewToken();
    expect(issueToken).toHaveBeenLastCalledWith("account");
  });

  describe("renewing a token the API rejected", () => {
    test("a late rejection of an old token keeps the token that replaced it", async () => {
      localStorage.setItem(GUEST_TOKEN_KEY, "expired");
      const { guest, issueToken } = session();
      await expect(guest.renewToken("expired")).resolves.toBe("token-1");

      // A second request that was sent with the same expired token gets its 401 afterwards.
      await expect(guest.renewToken("expired")).resolves.toBe("token-1");
      expect(issueToken).toHaveBeenCalledOnce();
      expect(localStorage.getItem(GUEST_TOKEN_KEY)).toBe("token-1");
    });

    test("rejections that arrive while a new token is being issued share it", async () => {
      localStorage.setItem(GUEST_TOKEN_KEY, "expired");
      const { guest, issueToken } = session();
      const tokens = await Promise.all([guest.renewToken("expired"), guest.renewToken("expired")]);
      expect(tokens).toEqual(["token-1", "token-1"]);
      expect(issueToken).toHaveBeenCalledOnce();
    });

    test("uses a token another tab stored since this one last looked", async () => {
      localStorage.setItem(GUEST_TOKEN_KEY, "expired");
      const { guest, issueToken } = session();
      await guest.getToken();

      localStorage.setItem(GUEST_TOKEN_KEY, "from-another-tab");
      await expect(guest.renewToken("expired")).resolves.toBe("from-another-tab");
      await expect(guest.getToken()).resolves.toBe("from-another-tab");
      expect(issueToken).not.toHaveBeenCalled();
    });

    test("still replaces the token when it is the one that was rejected", async () => {
      localStorage.setItem(GUEST_TOKEN_KEY, "expired");
      const { guest, issueToken } = session();
      await expect(guest.renewToken("expired")).resolves.toBe("token-1");
      await expect(guest.renewToken("token-1")).resolves.toBe("token-2");
      expect(issueToken).toHaveBeenLastCalledWith("token-1");
    });
  });
});
