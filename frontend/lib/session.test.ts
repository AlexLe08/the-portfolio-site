import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSession, deleteSession, getSessionToken, verifySession } from "./session";

// The admin session cookie. Only Next's cookie store and redirect are
// mocked; redirect() throws, as the real one does.
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
}));

const store = { get: vi.fn(), set: vi.fn(), delete: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(cookies).mockResolvedValue(store as never);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createSession", () => {
  it("sets admin_session httpOnly, strict, under /admin, expiring with the token", async () => {
    const expiresAt = new Date("2027-01-01T00:00:00Z");
    await createSession("token-1", expiresAt);
    expect(store.set).toHaveBeenCalledTimes(1);
    expect(store.set).toHaveBeenCalledWith(
      "admin_session",
      "token-1",
      expect.objectContaining({ httpOnly: true, sameSite: "strict", path: "/admin", expires: expiresAt }),
    );
  });

  // Secure only in production: localhost is plain http.
  it.each([
    ["production", true],
    ["development", false],
  ])("with NODE_ENV %s, sets secure to %s", async (env, secure) => {
    vi.stubEnv("NODE_ENV", env);
    await createSession("token-1", new Date());
    expect(store.set.mock.calls[0][2]).toMatchObject({ secure });
  });
});

describe("deleteSession", () => {
  it("deletes admin_session on the /admin path", async () => {
    await deleteSession();
    expect(store.delete).toHaveBeenCalledWith({ name: "admin_session", path: "/admin" });
  });
});

describe("getSessionToken", () => {
  it("returns the cookie's value, or undefined with no cookie", async () => {
    store.get.mockReturnValueOnce({ name: "admin_session", value: "token-1" });
    expect(await getSessionToken()).toBe("token-1");
    expect(store.get).toHaveBeenLastCalledWith("admin_session");

    store.get.mockReturnValueOnce(undefined);
    expect(await getSessionToken()).toBeUndefined();
  });
});

describe("verifySession", () => {
  it("returns the token when the cookie exists", async () => {
    store.get.mockReturnValue({ name: "admin_session", value: "token-1" });
    expect(await verifySession()).toBe("token-1");
    expect(redirect).not.toHaveBeenCalled();
  });

  it("redirects to the login page with no cookie", async () => {
    store.get.mockReturnValue(undefined);
    await expect(verifySession()).rejects.toThrow("NEXT_REDIRECT /admin/login");
    expect(redirect).toHaveBeenCalledWith("/admin/login");
  });
});
