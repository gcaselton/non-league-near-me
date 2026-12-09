import { describe, expect, it } from "vitest";
import { mergeFixtureSources } from "@/lib/searchFixtures";
import type { FixtureRecord } from "@/lib/types";

function fixture(
  id: string,
  competition: string,
  homeName = "Heaton Stannington",
): FixtureRecord {
  return {
    id,
    competition,
    kickoffUtc: "2026-12-11T19:45:00.000Z",
    status: "SCHEDULED",
    homeTeam: { id: homeName, name: homeName },
    awayTeam: { id: "west-auckland-town", name: "West Auckland Town" },
  };
}

describe("mergeFixtureSources", () => {
  it("keeps Trident's more specific competition when the same kickoff is in GOAL", () => {
    const merged = mergeFixtureSources(
      [
        fixture(
          "goal-match",
          "Non League - Northern Premier East",
          "Heaton Stannington",
        ),
      ],
      [
        fixture(
          "trident:npl:match",
          "Northern Premier League - East Division",
          "Heaton Stannington",
        ),
      ],
    );

    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      id: "trident:npl:match",
      competition: "Northern Premier League - East Division",
    });
  });

  it("normalizes team punctuation but preserves distinct fixtures and home-away order", () => {
    const merged = mergeFixtureSources(
      [fixture("goal-match", "GOAL", "Club & Town")],
      [
        fixture("trident-duplicate", "Trident", "Club and Town"),
        {
          ...fixture("reverse-fixture", "Trident", "West Auckland Town"),
          awayTeam: {
            id: "club-and-town",
            name: "Club and Town",
          },
        },
      ],
    );

    expect(merged.map((item) => item.id)).toEqual([
      "trident-duplicate",
      "reverse-fixture",
    ]);
  });
});
