import { describe, expect, it } from "vitest";
import { haversineMiles } from "@/lib/distance";

describe("haversineMiles", () => {
  it("calculates the known Maidstone to Gallagher Stadium distance as zero", () => {
    const ground = { latitude: 51.280011, longitude: 0.516098 };
    expect(haversineMiles(ground, ground)).toBe(0);
  });

  it("calculates London to Maidstone approximately", () => {
    const london = { latitude: 51.50101, longitude: -0.141563 };
    const maidstone = { latitude: 51.280011, longitude: 0.516098 };
    const miles = haversineMiles(london, maidstone);

    expect(miles).toBeGreaterThan(25);
    expect(miles).toBeLessThan(35);
  });
});
