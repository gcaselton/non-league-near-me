import { describe, expect, it } from "vitest";
import {
  normalizeTeamName,
  matchTeamToGround,
} from "@/lib/matching";
import type { Ground } from "@/lib/types";

const catalogue: Ground[] = [
  {
    clubId: "maidstone-united",
    clubName: "Maidstone United",
    groundId: "",
    groundName: "",
    groundUrl: "",
    coordinates: { latitude: 51.280011, longitude: 0.516098 },
  },
  {
    clubId: "st-albans-city",
    clubName: "St Albans City",
    groundId: "clarence-park",
    groundName: "Clarence Park Stadium",
    groundUrl: "",
    coordinates: { latitude: 51.754281, longitude: -0.325156 },
  },
];

describe("team matching", () => {
  it("normalizes punctuation and separators", () => {
    expect(normalizeTeamName("Dagenham & Redbridge")).toBe(
      "dagenham and redbridge",
    );
  });

  it("matches a GOAL shortened name through an alias", () => {
    expect(matchTeamToGround("Maidstone", catalogue)?.clubId).toBe(
      "maidstone-united",
    );
  });

  it("returns null for an unknown club", () => {
    expect(matchTeamToGround("Unknown FC", catalogue)).toBeNull();
  });

  it("matches live GOAL-style shortened names", () => {
    expect(matchTeamToGround("St. Albans", catalogue)?.clubId).toBe(
      "st-albans-city",
    );
  });
});
