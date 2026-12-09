import { ExternalApiError } from "@/lib/errors";
import { fetchWithTimeout } from "@/lib/http";
import type { FixtureRecord } from "@/lib/types";

export interface GoalFixture extends FixtureRecord {
  matchStadium: string | null;
}

interface GoalFixtureResponseItem {
  id?: string;
  apiId?: string | number;
  leagueName?: string;
  kickoffUtc?: string;
  matchDate?: string;
  matchTime?: string;
  matchStatus?: string;
  matchStadium?: string | null;
  homeTeamId?: string;
  homeTeamName?: string;
  awayTeamId?: string;
  awayTeamName?: string;
}

interface GoalListResponse {
  success?: boolean;
  data?: unknown;
  pagination?: {
    total?: number;
    limit?: number;
    offset?: number;
    hasMore?: boolean;
  };
}

export function isNonLeagueCompetition(competition: string): boolean {
  return (
    competition === "National League" ||
    competition.startsWith("National League N / S") ||
    competition.startsWith("Non League")
  );
}

export async function fetchGoalFixtures(
  from: string,
  to: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GoalFixture[]> {
  const key = process.env.GOAL_API_KEY?.trim();
  if (!key) {
    throw new ExternalApiError(
      "GOAL",
      "GOAL_API_KEY is not configured.",
    );
  }

  const fixtures: GoalFixture[] = [];
  const seenFixtureIds = new Set<string>();
  const limit = 100;
  const maxPages = 20;

  for (let page = 0, offset = 0; page < maxPages; page += 1, offset += limit) {
    const url = new URL("https://api.goal-api.com/v1/fixtures");
    url.searchParams.set("from", from);
    url.searchParams.set("to", to);
    url.searchParams.set("status", "SCHEDULED");
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("offset", String(offset));

    let response: Response;
    try {
      response = await fetchWithTimeout(
        fetchImpl,
        url.toString(),
        {
          headers: {
            accept: "application/json",
            authorization: `Bearer ${key}`,
          },
          cache: "no-store",
        },
        {
          timeoutMilliseconds: 12_000,
          retries: 1,
          retryStatusCodes: [500, 502, 503, 504],
        },
      );
    } catch (error) {
      throw new ExternalApiError(
        "GOAL",
        `Could not reach GOAL API: ${error instanceof Error ? error.message : "unknown error"}`,
      );
    }

    if (!response.ok) {
      throw new ExternalApiError(
        "GOAL",
        "GOAL API returned an unsuccessful fixture response.",
        response.status,
      );
    }

    let body: GoalListResponse;
    try {
      body = (await response.json()) as GoalListResponse;
    } catch {
      throw new ExternalApiError("GOAL", "GOAL API returned invalid JSON.");
    }

    if (body.success !== true || !Array.isArray(body.data)) {
      throw new ExternalApiError(
        "GOAL",
        "GOAL API returned an unexpected fixture payload.",
      );
    }

    for (const item of body.data as GoalFixtureResponseItem[]) {
      if (
        typeof item.id !== "string" &&
        typeof item.apiId !== "string" &&
        typeof item.apiId !== "number"
      ) {
        continue;
      }
      if (
        typeof item.leagueName !== "string" ||
        !isNonLeagueCompetition(item.leagueName)
      ) {
        continue;
      }
      if (
        typeof item.kickoffUtc !== "string" &&
        (typeof item.matchDate !== "string" || typeof item.matchTime !== "string")
      ) {
        continue;
      }
      if (
        typeof item.homeTeamName !== "string" ||
        typeof item.awayTeamName !== "string"
      ) {
        continue;
      }

      const kickoffUtc =
        typeof item.kickoffUtc === "string"
          ? item.kickoffUtc
          : `${item.matchDate}T${item.matchTime}:00Z`;
      if (Number.isNaN(Date.parse(kickoffUtc))) continue;
      const id =
        typeof item.id === "string"
          ? item.id
          : String(item.apiId);
      if (seenFixtureIds.has(id)) continue;

      fixtures.push({
        id,
        competition: item.leagueName,
        kickoffUtc,
        status: typeof item.matchStatus === "string" ? item.matchStatus : "SCHEDULED",
        matchStadium:
          typeof item.matchStadium === "string" ? item.matchStadium : null,
        homeTeam: {
          id: typeof item.homeTeamId === "string" ? item.homeTeamId : item.homeTeamName,
          name: item.homeTeamName,
        },
        awayTeam: {
          id: typeof item.awayTeamId === "string" ? item.awayTeamId : item.awayTeamName,
          name: item.awayTeamName,
        },
      });
      seenFixtureIds.add(id);
    }

    if (body.pagination?.hasMore !== true) break;
  }

  return fixtures;
}
