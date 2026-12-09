import { describe, expect, it, vi } from "vitest";
import {
  fetchGoalFixtures,
  isNonLeagueCompetition,
} from "@/lib/external/goal";

const englishLeagues = [
  { id: "league-national", name: "National League" },
  { id: "league-cup", name: "National League Cup" },
  { id: "league-north-south", name: "National League N / S" },
  { id: "league-step-three", name: "Non League Premier" },
];

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function makeFixture(
  id: string,
  leagueName: string,
  homeTeamName: string,
  awayTeamName: string,
) {
  return {
    id,
    leagueName,
    kickoffUtc: "2026-12-12T15:00:00.000Z",
    matchStatus: "SCHEDULED",
    homeTeamName,
    awayTeamName,
  };
}

function getUrl(input: RequestInfo | URL): URL {
  return new URL(input instanceof Request ? input.url : input.toString());
}

function createFetchMock(
  fixtureHandler: (url: URL) => Response,
  leagues: unknown[] = englishLeagues,
) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = getUrl(input);
    if (url.pathname === "/v1/countries") {
      return jsonResponse({
        success: true,
        data: [{ id: "england-id", name: "England" }],
        pagination: { hasMore: false },
      });
    }
    if (url.pathname === "/v1/leagues") {
      return jsonResponse({
        success: true,
        data: leagues,
        pagination: { hasMore: false },
      });
    }
    if (url.pathname === "/v1/fixtures") {
      return fixtureHandler(url);
    }

    throw new Error(`Unexpected GOAL API request: ${url.pathname}`);
  });
}

describe("GOAL fixtures", () => {
  it("recognizes National League and Non League competition names", () => {
    expect(isNonLeagueCompetition("National League")).toBe(true);
    expect(
      isNonLeagueCompetition("National League N / S - National League South"),
    ).toBe(true);
    expect(
      isNonLeagueCompetition("Non League Premier - Isthmian League Premier Division"),
    ).toBe(true);
    expect(isNonLeagueCompetition("National League Cup")).toBe(false);
    expect(isNonLeagueCompetition("Premier League")).toBe(false);
  });

  it("queries only catalogued English non-league competitions", async () => {
    process.env.GOAL_API_KEY = "test-key";
    const fetchMock = createFetchMock((url) => {
      const leagueId = url.searchParams.get("leagueId");
      if (leagueId === "league-national") {
        return jsonResponse({
          success: true,
          data: [
            makeFixture(
              "fixture-national",
              "National League",
              "Southend",
              "Hartlepool",
            ),
          ],
          pagination: { hasMore: false },
        });
      }
      if (leagueId === "league-north-south") {
        return jsonResponse({
          success: true,
          data: [
            makeFixture(
              "fixture-north-south",
              "National League N / S - National League South",
              "Weston-super-Mare",
              "Billericay",
            ),
          ],
          pagination: { hasMore: false },
        });
      }
      if (leagueId === "league-step-three") {
        return jsonResponse({
          success: true,
          data: [
            makeFixture(
              "fixture-step-three",
              "Non League Premier - NPL Premier Division",
              "Heaton Stannington",
              "West Auckland Town",
            ),
            makeFixture(
              "fixture-major-league",
              "Premier League",
              "Manchester City",
              "Chelsea",
            ),
          ],
          pagination: { hasMore: false },
        });
      }
      throw new Error(`Unexpected league ID: ${leagueId}`);
    });

    const fixtures = await fetchGoalFixtures(
      "2026-12-12",
      "2026-12-12",
      fetchMock,
    );
    const requestUrls = fetchMock.mock.calls.map(([input]) => getUrl(input));
    const fixtureUrls = requestUrls.filter(
      (url) => url.pathname === "/v1/fixtures",
    );

    expect(fixtures.map((fixture) => fixture.id)).toEqual([
      "fixture-national",
      "fixture-north-south",
      "fixture-step-three",
    ]);
    expect(
      fixtureUrls.map((url) => url.searchParams.get("leagueId")),
    ).toEqual([
      "league-national",
      "league-north-south",
      "league-step-three",
    ]);
    expect(
      requestUrls.find((url) => url.pathname === "/v1/leagues")
        ?.searchParams.get("countryId"),
    ).toBe("england-id");
    expect(fixtureUrls.every((url) => url.searchParams.get("status") === "SCHEDULED"))
      .toBe(true);
  });

  it("follows fixture pagination for each selected league", async () => {
    process.env.GOAL_API_KEY = "test-key";
    const fetchMock = createFetchMock(
      (url) =>
        jsonResponse({
          success: true,
          data: [
            makeFixture(
              `fixture-${url.searchParams.get("offset")}`,
              "National League",
              "Southend",
              "Hartlepool",
            ),
          ],
          pagination: {
            hasMore: url.searchParams.get("offset") === "0",
          },
        }),
      [englishLeagues[0]],
    );

    const fixtures = await fetchGoalFixtures(
      "2026-12-12",
      "2026-12-12",
      fetchMock,
    );
    const fixtureOffsets = fetchMock.mock.calls
      .map(([input]) => getUrl(input))
      .filter((url) => url.pathname === "/v1/fixtures")
      .map((url) => url.searchParams.get("offset"));

    expect(fixtures.map((fixture) => fixture.id)).toEqual([
      "fixture-0",
      "fixture-100",
    ]);
    expect(fixtureOffsets).toEqual(["0", "100"]);
  });

  it("fails rather than returning a partial fixture set at the page limit", async () => {
    process.env.GOAL_API_KEY = "test-key";
    const fetchMock = createFetchMock(
      (url) =>
        jsonResponse({
          success: true,
          data: [
            makeFixture(
              `fixture-${url.searchParams.get("offset")}`,
              "National League",
              "Southend",
              "Hartlepool",
            ),
          ],
          pagination: { hasMore: true },
        }),
      [englishLeagues[0]],
    );

    await expect(
      fetchGoalFixtures("2026-12-12", "2026-12-12", fetchMock),
    ).rejects.toThrow("more fixture pages than can be safely retrieved");

    const fixtureCalls = fetchMock.mock.calls.filter(
      ([input]) => getUrl(input).pathname === "/v1/fixtures",
    );
    expect(fixtureCalls).toHaveLength(20);
  });

  it("skips malformed fixture payload fields and malformed kickoffs", async () => {
    process.env.GOAL_API_KEY = "test-key";
    const fetchMock = createFetchMock(
      () =>
        jsonResponse({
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
      [englishLeagues[0]],
    );

    await expect(
      fetchGoalFixtures("2026-12-12", "2026-12-12", fetchMock),
    ).resolves.toEqual([]);
  });
});
