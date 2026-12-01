import { describe, expect, it } from "vitest";
import { isSameSite, readTheme, requestHosts, themeFromCookieString, themeReturnUrl } from "./theme";

describe("readTheme", () => {
  it("accepts the two themes", () => {
    expect(readTheme("light")).toBe("light");
    expect(readTheme("dark")).toBe("dark");
  });

  it("treats anything else as no choice", () => {
    for (const value of [undefined, null, "", "Dark", " dark", "system", "auto", ["dark"], 1]) {
      expect(readTheme(value)).toBeUndefined();
    }
  });
});

describe("themeFromCookieString", () => {
  it("finds the theme among other cookies", () => {
    expect(themeFromCookieString("theme=dark")).toBe("dark");
    expect(themeFromCookieString("a=1; theme=light; b=2")).toBe("light");
  });

  it("matches the whole name only", () => {
    expect(themeFromCookieString("colortheme=dark; theme_old=dark")).toBeUndefined();
  });

  it("treats a missing or unknown value as no choice", () => {
    for (const value of ["", "a=1", "theme=", "theme=system", "theme"]) {
      expect(themeFromCookieString(value)).toBeUndefined();
    }
  });
});

describe("requestHosts", () => {
  it("takes the first forwarded host and the Host header", () => {
    const headers = new Headers({ "x-forwarded-host": "site.example, proxy.internal", host: "app.internal:3000" });
    expect(requestHosts(headers)).toEqual(["site.example", "app.internal:3000"]);
  });

  it("is the Host header alone without a proxy, and empty without either", () => {
    expect(requestHosts(new Headers({ host: "localhost:3000" }))).toEqual(["localhost:3000"]);
    expect(requestHosts(new Headers())).toEqual([]);
  });
});

describe("isSameSite", () => {
  it("compares the URL's host, port included, with the request's", () => {
    expect(isSameSite("https://site.example/page", ["site.example"])).toBe(true);
    expect(isSameSite("http://localhost:3000", ["localhost:3000"])).toBe(true);
    expect(isSameSite("http://localhost:3001", ["localhost:3000"])).toBe(false);
    expect(isSameSite("https://site.example.evil.test", ["site.example"])).toBe(false);
  });

  it("accepts any of the request's hosts", () => {
    expect(isSameSite("http://app.internal:3000/", ["site.example", "app.internal:3000"])).toBe(true);
  });

  it("rejects a malformed URL or a request with no host", () => {
    expect(isSameSite("not a url", ["site.example"])).toBe(false);
    expect(isSameSite("null", ["site.example"])).toBe(false);
    expect(isSameSite("https://site.example/", [])).toBe(false);
  });
});

describe("themeReturnUrl", () => {
  it("keeps this site's page and query, without the fragment", () => {
    expect(themeReturnUrl("https://site.example/admin?job=a#top", ["site.example"])).toBe(
      "https://site.example/admin?job=a",
    );
  });

  // Absolute, so a //host path can't become a protocol-relative redirect.
  it("returns a // path as an absolute URL on this site", () => {
    const url = themeReturnUrl("https://site.example//evil.test/x", ["site.example"]);
    expect(new URL(url).host).toBe("site.example");
  });

  it("falls back to the home page", () => {
    expect(themeReturnUrl(null, ["site.example"])).toBe("/");
    expect(themeReturnUrl("https://evil.test/", ["site.example"])).toBe("/");
    expect(themeReturnUrl("garbage", ["site.example"])).toBe("/");
  });
});
