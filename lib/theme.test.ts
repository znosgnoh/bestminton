import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isSkin,
  isSkinPreference,
  resolveSkin,
  seasonalSkin,
  themeBootScript,
} from "./theme";

describe("seasonalSkin", () => {
  it("uses Christmas from Dec 1 through Dec 26 in Singapore", () => {
    assert.equal(seasonalSkin("2026-12-01T00:00:00+08:00"), "christmas");
    assert.equal(seasonalSkin("2026-12-22T12:00:00+08:00"), "christmas");
    assert.equal(seasonalSkin("2026-12-26T23:59:00+08:00"), "christmas");
  });

  it("uses New Year from Dec 27 through Jan 7 in Singapore", () => {
    assert.equal(seasonalSkin("2026-12-27T00:00:00+08:00"), "newyear");
    assert.equal(seasonalSkin("2027-01-01T08:00:00+08:00"), "newyear");
    assert.equal(seasonalSkin("2027-01-07T23:00:00+08:00"), "newyear");
  });

  it("returns arena outside the holiday windows", () => {
    assert.equal(seasonalSkin("2026-11-30T23:00:00+08:00"), "arena");
    assert.equal(seasonalSkin("2027-01-08T00:00:00+08:00"), "arena");
    assert.equal(seasonalSkin("2026-07-15T12:00:00+08:00"), "arena");
  });

  it("respects the Singapore calendar day across the UTC boundary", () => {
    // 2026-11-30 16:30 UTC = 2026-12-01 00:30 SGT
    assert.equal(seasonalSkin("2026-11-30T16:30:00.000Z"), "christmas");
    // 2027-01-07 16:30 UTC = 2027-01-08 00:30 SGT
    assert.equal(seasonalSkin("2027-01-07T16:30:00.000Z"), "arena");
  });
});

describe("resolveSkin", () => {
  it("honors an explicit skin over the calendar", () => {
    assert.equal(resolveSkin("arena", "2026-12-22T12:00:00+08:00"), "arena");
    assert.equal(resolveSkin("newyear", "2026-07-15T12:00:00+08:00"), "newyear");
  });

  it("falls back to the seasonal skin for auto or unknown values", () => {
    assert.equal(resolveSkin("auto", "2026-12-22T12:00:00+08:00"), "christmas");
    assert.equal(resolveSkin(null, "2027-01-02T12:00:00+08:00"), "newyear");
    assert.equal(resolveSkin("nope", "2026-07-15T12:00:00+08:00"), "arena");
  });
});

describe("skin guards", () => {
  it("accepts known skins and preferences", () => {
    assert.equal(isSkin("christmas"), true);
    assert.equal(isSkin("auto"), false);
    assert.equal(isSkinPreference("auto"), true);
    assert.equal(isSkinPreference("newyear"), true);
    assert.equal(isSkinPreference("tet"), false);
  });
});

describe("themeBootScript", () => {
  it("includes skin storage keys and seasonal cutovers", () => {
    const script = themeBootScript();
    assert.match(script, /bestminton_skin/);
    assert.match(script, /christmas/);
    assert.match(script, /newyear/);
    assert.match(script, /Asia\/Singapore/);
  });
});
