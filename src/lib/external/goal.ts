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
  success?: unknown;
  data?: unknown;
  pagination?: unknown;
}

interface GoalLeague {
  id: string;
  name: string;
}

interface GoalFixturePage {
  leagueId: string;
  offset: number;
  fixtures: unknown[];
  hasMore: boolean;
}

const GOAL_API_BASE_URL = "https://api.goal-api.com/v1";
const PAGE_LIMIT = 100;
const MAX_CATALOGUE_PAGES = 20;
const MAX_FIXTURE_PAGES = 20;

export function isNonLeagueCompetition(competition: string): boolean {
  return (
    competition === "National League" ||
    competition.startsWith("National League N / S") ||
    competition.startsWith("Non League")
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function fetchGoalListPage(
  fetchImpl: typeof fetch,
  key: string,
  url: URL,
  resource: string,
): Promise<GoalListResponse> {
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
      `GOAL API returned an unsuccessful ${resource} response.`,
      response.status,
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = await response.json();
  } catch {
    throw new ExternalApiError("GOAL", "GOAL API returned invalid JSON.");
  }

  if (
    !isRecord(parsedBody) ||
    parsedBody.success !== true ||
    !Array.isArray(parsedBody.data)
  ) {
    throw new ExternalApiError(
      "GOAL",
      `GOAL API returned an unexpected ${resource} payload.`,
    );
  }

  return parsedBody as GoalListResponse;
}

function getHasMore(
  body: GoalListResponse,
  offset: number,
  resource: string,
): boolean {
  if (!isRecord(body.pagination)) {
    throw new ExternalApiError(
      "GOAL",
      `GOAL API returned invalid pagination metadata for the ${resource} response.`,
    );
  }

  const { hasMore, total } = body.pagination;
  const dataLength = (body.data as unknown[]).length;
  if (
    total !== undefined &&
    (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0)
  ) {
    throw new ExternalApiError(
      "GOAL",
      `GOAL API returned invalid pagination metadata for the ${resource} response.`,
    );
  }

  if (typeof hasMore === "boolean" && typeof total === "number") {
    const hasMoreFromTotal = offset + dataLength < total;
    if (hasMore !== hasMoreFromTotal) {
      throw new ExternalApiError(
        "GOAL",
        `GOAL API returned inconsistent pagination metadata for the ${resource} response.`,
      );
    }
  }

  if (typeof hasMore === "boolean") {
    if (hasMore && dataLength === 0) {
      throw new ExternalApiError(
        "GOAL",
        `GOAL API returned an empty ${resource} page while reporting more data.`,
      );
    }
    return hasMore;
  }

  if (typeof total === "number") {
    const hasMoreFromTotal = offset + dataLength < total;
    if (hasMoreFromTotal && dataLength === 0) {
      throw new ExternalApiError(
        "GOAL",
        `GOAL API returned an empty ${resource} page while reporting more data.`,
      );
    }
    return hasMoreFromTotal;
  }

  throw new ExternalApiError(
    "GOAL",
    `GOAL API returned invalid pagination metadata for the ${resource} response.`,
  );
}

async function findEnglandCountryId(
  fetchImpl: typeof fetch,
  key: string,
): Promise<string> {
  for (let page = 0; page < MAX_CATALOGUE_PAGES; page += 1) {
    const offset = page * PAGE_LIMIT;
    const url = new URL(`${GOAL_API_BASE_URL}/countries`);
    url.searchParams.set("limit", String(PAGE_LIMIT));
    url.searchParams.set("offset", String(offset));

    const body = await fetchGoalListPage(
      fetchImpl,
      key,
      url,
      "country catalogue",
    );
    for (const country of body.data as unknown[]) {
      if (
        isRecord(country) &&
        country.name === "England" &&
        typeof country.id === "string"
      ) {
        return country.id;
      }
    }

    if (!getHasMore(body, offset, "country catalogue")) {
      break;
    }
    if (page === MAX_CATALOGUE_PAGES - 1) {
      throw new ExternalApiError(
        "GOAL",
        "GOAL API country catalogue exceeded the safe pagination limit.",
      );
    }
  }

  throw new ExternalApiError(
    "GOAL",
    "GOAL API did not list England in its country catalogue.",
  );
}

async function fetchGoalLeagues(
  fetchImpl: typeof fetch,
  key: string,
  countryId: string,
): Promise<GoalLeague[]> {
  const leagues = new Map<string, GoalLeague>();

  for (let page = 0; page < MAX_CATALOGUE_PAGES; page += 1) {
    const offset = page * PAGE_LIMIT;
    const url = new URL(`${GOAL_API_BASE_URL}/leagues`);
    url.searchParams.set("countryId", countryId);
    url.searchParams.set("limit", String(PAGE_LIMIT));
    url.searchParams.set("offset", String(offset));

    const body = await fetchGoalListPage(
      fetchImpl,
      key,
      url,
      "league catalogue",
    );
    for (const league of body.data as unknown[]) {
      if (
        isRecord(league) &&
        typeof league.id === "string" &&
        typeof league.name === "string" &&
        isNonLeagueCompetition(league.name)
      ) {
        leagues.set(league.id, { id: league.id, name: league.name });
      }
    }

    if (!getHasMore(body, offset, "league catalogue")) {
      return [...leagues.values()];
    }
    if (page === MAX_CATALOGUE_PAGES - 1) {
      throw new ExternalApiError(
        "GOAL",
        "GOAL API league catalogue exceeded the safe pagination limit.",
      );
    }
  }

  throw new ExternalApiError(
    "GOAL",
    "GOAL API league catalogue exceeded the safe pagination limit.",
  );
}

async function fetchGoalFixturePage(
  fetchImpl: typeof fetch,
  key: string,
  from: string,
  to: string,
  leagueId: string,
  offset: number,
): Promise<GoalFixturePage> {
  const url = new URL(`${GOAL_API_BASE_URL}/fixtures`);
  url.searchParams.set("from", from);
  url.searchParams.set("to", to);
  url.searchParams.set("status", "SCHEDULED");
  url.searchParams.set("leagueId", leagueId);
  url.searchParams.set("limit", String(PAGE_LIMIT));
  url.searchParams.set("offset", String(offset));

  const body = await fetchGoalListPage(
    fetchImpl,
    key,
    url,
    "fixture",
  );

  return {
    leagueId,
    offset,
    fixtures: body.data as unknown[],
    hasMore: getHasMore(body, offset, "fixture"),
  };
}

function parseGoalFixture(rawItem: unknown): GoalFixture | null {
  if (!isRecord(rawItem)) return null;

  const item = rawItem as GoalFixtureResponseItem;
  if (
    typeof item.id !== "string" &&
    typeof item.apiId !== "string" &&
    typeof item.apiId !== "number"
  ) {
    return null;
  }
  if (
    typeof item.leagueName !== "string" ||
    !isNonLeagueCompetition(item.leagueName)
  ) {
    return null;
  }
  if (
    typeof item.kickoffUtc !== "string" &&
    (typeof item.matchDate !== "string" || typeof item.matchTime !== "string")
  ) {
    return null;
  }
  if (
    typeof item.homeTeamName !== "string" ||
    typeof item.awayTeamName !== "string"
  ) {
    return null;
  }

  const kickoffUtc =
    typeof item.kickoffUtc === "string"
      ? item.kickoffUtc
      : `${item.matchDate}T${item.matchTime}:00Z`;
  if (Number.isNaN(Date.parse(kickoffUtc))) return null;

  return {
    id: typeof item.id === "string" ? item.id : String(item.apiId),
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
  };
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

  const countryId = await findEnglandCountryId(fetchImpl, key);
  const leagues = await fetchGoalLeagues(fetchImpl, key, countryId);
  if (leagues.length === 0) return [];
  if (leagues.length > MAX_FIXTURE_PAGES) {
    throw new ExternalApiError(
      "GOAL",
      "GOAL API returned more eligible leagues than can be safely searched.",
    );
  }

  const firstPages = await Promise.all(
    leagues.map((league) =>
      fetchGoalFixturePage(fetchImpl, key, from, to, league.id, 0),
    ),
  );
  let pagesFetched = firstPages.length;
  const fixtures: GoalFixture[] = [];
  const seenFixtureIds = new Set<string>();

  const collectFixtures = (page: GoalFixturePage) => {
    for (const item of page.fixtures) {
      const fixture = parseGoalFixture(item);
      if (fixture && !seenFixtureIds.has(fixture.id)) {
        fixtures.push(fixture);
        seenFixtureIds.add(fixture.id);
      }
    }
  };

  firstPages.forEach(collectFixtures);
  let pendingPages = firstPages.filter((page) => page.hasMore);

  while (pendingPages.length > 0) {
    const availablePageBudget = MAX_FIXTURE_PAGES - pagesFetched;
    if (availablePageBudget <= 0) {
      throw new ExternalApiError(
        "GOAL",
        "GOAL API has more fixture pages than can be safely retrieved. Narrow the date range and try again.",
      );
    }

    const pagesToFetch = pendingPages.slice(0, availablePageBudget);
    const deferredPages = pendingPages.slice(availablePageBudget);
    const nextPages = await Promise.all(
      pagesToFetch.map((page) =>
        fetchGoalFixturePage(
          fetchImpl,
          key,
          from,
          to,
          page.leagueId,
          page.offset + PAGE_LIMIT,
        ),
      ),
    );
    pagesFetched += nextPages.length;
    nextPages.forEach(collectFixtures);
    pendingPages = [
      ...nextPages.filter((page) => page.hasMore),
      ...deferredPages,
    ];
  }

  return fixtures;
}
