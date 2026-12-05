import { describe, expect, it } from "vitest";
import { easeInOutCubic, glideDuration, scrollTargetY } from "./smooth-scroll";

describe("glideDuration", () => {
  it("starts at half a second for no distance", () => {
    expect(glideDuration(0)).toBe(500);
  });

  it("grows with the distance, either way", () => {
    expect(glideDuration(400)).toBe(640);
    expect(glideDuration(-400)).toBe(640);
  });

  it("stops growing at one second", () => {
    expect(glideDuration(1428)).toBeCloseTo(999.8);
    expect(glideDuration(5000)).toBe(1000);
  });
});

describe("easeInOutCubic", () => {
  it("runs from 0 to 1 through the middle", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
  });

  it("starts and ends slower than a straight line", () => {
    expect(easeInOutCubic(0.25)).toBeLessThan(0.25);
    expect(easeInOutCubic(0.75)).toBeGreaterThan(0.75);
  });

  it("is a cubic at each end", () => {
    expect(easeInOutCubic(0.25)).toBeCloseTo(0.0625);
    expect(easeInOutCubic(0.75)).toBeCloseTo(0.9375);
  });
});

describe("scrollTargetY", () => {
  const base = { elementTop: 777, scrollY: 0, scrollMargin: 0, scrollPadding: 0, maxScroll: 5000 };

  it("puts the target's top at the window's top", () => {
    expect(scrollTargetY(base)).toBe(777);
  });

  it("counts from the current scroll position", () => {
    expect(scrollTargetY({ ...base, elementTop: 277, scrollY: 500 })).toBe(777);
  });

  it("leaves the scroll margin and padding above the target", () => {
    expect(scrollTargetY({ ...base, scrollMargin: 450, scrollPadding: 20 })).toBe(307);
  });

  it("stays within the page", () => {
    expect(scrollTargetY({ ...base, scrollMargin: 1000 })).toBe(0);
    expect(scrollTargetY({ ...base, maxScroll: 600 })).toBe(600);
    expect(scrollTargetY({ ...base, maxScroll: -10 })).toBe(0);
  });

  it("rounds to whole pixels", () => {
    expect(scrollTargetY({ ...base, elementTop: 777.6 })).toBe(778);
  });
});
