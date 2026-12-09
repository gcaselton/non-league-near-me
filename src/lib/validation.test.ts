import { describe, expect, it } from "vitest";
import { UserInputError } from "@/lib/errors";
import {
  normalizePostcode,
  parseDateRange,
  parseRadiusMiles,
} from "@/lib/validation";

describe("normalizePostcode", () => {
  it("normalizes case and whitespace", () => {
    expect(normalizePostcode(" sw1a1aa ")).toBe("SW1A 1AA");
  });

  it("rejects malformed input", () => {
    expect(() => normalizePostcode("not a postcode")).toThrow(
      UserInputError,
    );
  });
});

describe("parseDateRange", () => {
  it("allows a single date", () => {
    expect(parseDateRange("2026-12-12", null)).toEqual({
      from: "2026-12-12",
      to: "2026-12-12",
    });
  });

  it("rejects an inverted or excessive range", () => {
    expect(() =>
      parseDateRange("2026-12-20", "2026-12-10"),
    ).toThrow(UserInputError);
    expect(() =>
      parseDateRange("2026-01-01", "2026-03-01"),
    ).toThrow(UserInputError);
  });
});

describe("parseRadiusMiles", () => {
  it("uses the default and validates boundaries", () => {
    expect(parseRadiusMiles(null)).toBe(25);
    expect(parseRadiusMiles("50")).toBe(50);
    expect(() => parseRadiusMiles("251")).toThrow(UserInputError);
  });
});
