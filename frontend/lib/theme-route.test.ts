import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/theme/route";
import { THEME_COOKIE, THEME_COOKIE_MAX_AGE } from "./theme";

// POST /theme, the toggle's form target (replaced the setTheme Server
// Action; the same cases, plus the redirect and the origin check).

const SITE = "http://localhost:3000";

function post(
  fields: Record<string, string> = {},
  headers: Record<string, string> = { origin: SITE, referer: `${SITE}/contact` },
) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  return POST(new NextRequest(`${SITE}/theme`, { method: "POST", body, headers: { host: "localhost:3000", ...headers } }));
}

describe("POST /theme", () => {
  it.each(["light", "dark"])("saves %s for the whole site, for a year, readable in the browser", async (theme) => {
    const response = await post({ theme });
    // NextResponse adds expires from maxAge.
    expect(response.cookies.getAll()).toHaveLength(1);
    expect(response.cookies.get(THEME_COOKIE)).toMatchObject({
      value: theme,
      httpOnly: false,
      secure: false,
      sameSite: "lax",
      path: "/",
      maxAge: THEME_COOKIE_MAX_AGE,
    });
  });

  // Secure only in production: localhost is plain http.
  it.each([
    ["production", true],
    ["development", false],
  ])("with NODE_ENV %s, sets secure to %s", async (env, secure) => {
    vi.stubEnv("NODE_ENV", env);
    try {
      const response = await post({ theme: "dark" });
      expect(response.cookies.get(THEME_COOKIE)).toMatchObject({ secure });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.each<Record<string, string>>([{}, { theme: "" }, { theme: "system" }, { theme: "DARK" }])(
    "leaves the setting alone for %j",
    async (fields) => {
      const response = await post(fields);
      expect(response.cookies.getAll()).toEqual([]);
      expect(response.status).toBe(303);
    },
  );

  // A GET after the post, so a reload doesn't resubmit the form.
  it("sends the browser back to the page it came from, without the fragment", async () => {
    const response = await post({ theme: "dark" }, { origin: SITE, referer: `${SITE}/?job=teacher&tab=gear#projects` });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${SITE}/?job=teacher&tab=gear`);
  });

  it.each([
    ["no Referer", {}],
    ["another site's Referer", { referer: "https://example.com/page" }],
    ["a Referer path starting with //", { referer: `${SITE}//example.com/page` }],
    ["a malformed Referer", { referer: "not a url" }],
  ])("with %s, goes back to a page on this site", async (_, headers) => {
    const response = await post({ theme: "dark" }, { origin: SITE, ...headers });
    const location = response.headers.get("location")!;
    expect(new URL(location, SITE).host).toBe("localhost:3000");
  });

  it("refuses another site's form, saving nothing", async () => {
    const response = await post({ theme: "dark" }, { origin: "https://example.com" });
    expect(response.status).toBe(403);
    expect(response.cookies.getAll()).toEqual([]);
  });

  it("checks the forwarded host behind a proxy", async () => {
    const proxied = { "x-forwarded-host": "portfolio.example", referer: "https://portfolio.example/" };
    expect((await post({ theme: "dark" }, { ...proxied, origin: "https://portfolio.example" })).status).toBe(303);
    expect((await post({ theme: "dark" }, { ...proxied, origin: "https://other.example" })).status).toBe(403);
  });

  // As Next's Server Action check: the first hop of a proxy chain, or Host.
  it("accepts the first forwarded host of a chain, or the Host header", async () => {
    const chain = { "x-forwarded-host": "portfolio.example, edge.internal" };
    expect((await post({ theme: "dark" }, { ...chain, origin: "https://portfolio.example" })).status).toBe(303);
    expect((await post({ theme: "dark" }, { ...chain, origin: SITE })).status).toBe(303);
    expect((await post({ theme: "dark" }, { ...chain, origin: "https://edge.internal" })).status).toBe(403);
  });
});
