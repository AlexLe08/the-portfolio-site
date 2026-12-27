import createClient from "openapi-fetch";
import { notFound, redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { adminApi, adminLoad, adminRequest } from "./admin-api";
import { apiBaseUrl } from "./api";

// The client every admin backend call goes through. The session and the
// openapi-fetch client are mocked, so no request is ever sent; redirect()
// and notFound() throw, as the real ones do.
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
vi.mock("./session", () => ({ verifySession: vi.fn(async () => "token-1") }));
vi.mock("openapi-fetch", () => ({ default: vi.fn() }));

const client = { GET: vi.fn() };

function reply(status: number, data?: unknown) {
  return { data, response: new Response(null, { status }) };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createClient).mockReturnValue(client as never);
});

describe("adminApi", () => {
  it("creates the client for the backend with the session token as a Bearer header", async () => {
    expect(await adminApi()).toBe(client);
    expect(createClient).toHaveBeenCalledWith({
      baseUrl: apiBaseUrl,
      headers: { Authorization: "Bearer token-1" },
    });
  });
});

describe("adminRequest", () => {
  it("returns the call's result on a 2xx response, called with the client", async () => {
    const result = reply(200, { ok: true });
    const call = vi.fn(async () => result);
    expect(await adminRequest(call)).toBe(result);
    expect(call).toHaveBeenCalledWith(client);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("returns null when the call throws", async () => {
    expect(await adminRequest(() => Promise.reject(new TypeError("fetch failed")))).toBeNull();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("redirects to the login page with ?expired=1 on a 401", async () => {
    await expect(adminRequest(async () => reply(401))).rejects.toThrow("NEXT_REDIRECT /admin/login?expired=1");
    expect(redirect).toHaveBeenCalledWith("/admin/login?expired=1");
  });
});

describe("adminLoad", () => {
  it("returns data on success", async () => {
    const data = { items: [] };
    expect(await adminLoad("projects", async () => reply(200, data))).toBe(data);
  });

  it("redirects to the login page with ?expired=1 on a 401", async () => {
    await expect(adminLoad("projects", async () => reply(401))).rejects.toThrow(
      "NEXT_REDIRECT /admin/login?expired=1",
    );
    expect(redirect).toHaveBeenCalledWith("/admin/login?expired=1");
  });

  it("shows the not-found page on a 404 only with notFoundOn404", async () => {
    await expect(adminLoad("project", async () => reply(404), { notFoundOn404: true })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(notFound).toHaveBeenCalledTimes(1);

    await expect(adminLoad("project", async () => reply(404))).rejects.toThrow("Loading project failed (HTTP 404)");
    expect(notFound).toHaveBeenCalledTimes(1);
  });

  it("throws naming what failed and the status on a 500 with no data", async () => {
    await expect(adminLoad("media", async () => reply(500))).rejects.toThrow("Loading media failed (HTTP 500)");
    expect(notFound).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });
});
