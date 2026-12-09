import { describe, expect, it, vi } from "vitest";
import {
  fetchGoalFixtures,
  isNonLeagueCompetition,
} from "@/lib/external/goal";

describe("GOAL fixtures", () => {
  it("recognizes National League and Non League competition names", () => {
    expect(isNonLeagueCompetition("National League")).toBe(true);
    expect(
      isNonLeagueCompetition("National League N / S - National League South"),
    ).toBe(true);
    expect(
      isNonLeagueCompetition("Non League Premier - Isthmian League Premier Division"),
    ).toBe(true);
    expect(isNonLeagueCompetition("Premier League")).toBe(false);
  });

  it("filters major-league fixtures and parses kickoff UTC", async () => {
    process.env.GOAL_API_KEY = "test-key";
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: [
            {
              id: "fixture-1",
              leagueName: "National League",
              kickoffUtc: "2026-12-12T15:00:00.000Z",
              matchStatus: "SCHEDULED",
              matchStadium: "Roots Hall",
              homeTeamId: "team-1",
              homeTeamName: "Southend",
              awayTeamId: "team-2",
              awayTeamName: "Hartlepool",
            },
            {
              id: "fixture-2",
              leagueName: "Premier League",
              kickoffUtc: "2026-12-12T17:30:00.000Z",
              matchStatus: "SCHEDULED",
              homeTeamName: "Manchester City",
              awayTeamName: "Chelsea",
            },
          ],
          pagination: { hasMore: false },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    await expect(
      fetchGoalFixtures("2026-12-12", "2026-12-12", fetchMock),
    ).resolves.toMatchObject([
      {
        id: "fixture-1",
        competition: "National League",
        kickoffUtc: "2026-12-12T15:00:00.000Z",
        homeTeam: { id: "team-1", name: "Southend" },
        awayTeam: { id: "team-2", name: "Hartlepool" },
      },
    ]);
  });

  it("skips malformed fixture payload fields and malformed kickoffs", async () => {
    process.env.GOAL_API_KEY = "test-key";
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: [
            {
              id: "bad-date",
              leagueName: "National League",
              kickoffUtc: "not-a-date",
              homeTeamName: "Southend",
              awayTeamName: "Hartlepool",
            },
            {
              id: "missing-team",
              leagueName: "National League",
              kickoffUtc: "2026-12-12T15:00:00.000Z",
              awayTeamName: "Hartlepool",
            },
          ],
          pagination: { hasMore: false },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    await expect(
      fetchGoalFixtures("2026-12-12", "2026-12-12", fetchMock),
    ).resolves.toEqual([]);
  });
});
