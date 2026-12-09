import { parse, type HTMLElement as HtmlElement } from "node-html-parser";
import { TtlCache } from "@/lib/cache";
import { ExternalApiError } from "@/lib/errors";
import { fetchWithTimeout } from "@/lib/http";
import type { FixtureRecord } from "@/lib/types";

interface TridentFixture extends FixtureRecord {
  localDate: string;
}

interface LeagueSource {
  id: string;
  name: string;
  fixturesUrl: string;
}

const leagueSources: LeagueSource[] = [
  {
    id: "npl",
    name: "Northern Premier League",
    fixturesUrl: "https://www.thenpl.co.uk/fixtures",
  },
  {
    id: "isthmian",
    name: "Isthmian League",
    fixturesUrl: "https://www.isthmian.co.uk/fixtures",
  },
  {
    id: "southern",
    name: "Southern League",
    fixturesUrl: "https://southern-football-league.co.uk/fixtures",
  },
];

const feedCache = new TtlCache<TridentFixture[]>(15 * 60 * 1000);
const londonDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const londonTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const monthNumbers: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

function getPart(
  parts: Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
): string | undefined {
  return parts.find((part) => part.type === type)?.value;
}

function getLondonDate(date: Date): string {
  const parts = londonDateFormatter.formatToParts(date);
  const year = getPart(parts, "year");
  const month = getPart(parts, "month");
  const day = getPart(parts, "day");
  if (!year || !month || !day) {
    throw new Error("Could not determine the current UK date.");
  }
  return `${year}-${month}-${day}`;
}

export function getCurrentLondonMonthRange(now = new Date()): {
  from: string;
  to: string;
} {
  const currentDate = getLondonDate(now);
  const [year, month] = currentDate.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    from: `${year}-${String(month).padStart(2, "0")}-01`,
    to: `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
  };
}

function dateRangeOverlapsMonth(
  from: string,
  to: string,
  month: { from: string; to: string },
): boolean {
  return from <= month.to && to >= month.from;
}

function parseLocalDate(dateTitle: string): string | null {
  const match = dateTitle.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+),?\s+(\d{4})\b/i,
  );
  if (!match) return null;

  const day = Number(match[1]);
  const month = monthNumbers[match[2].toLowerCase()];
  const year = Number(match[3]);
  if (!month || day < 1 || day > 31) return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function localKickoffToUtc(localDate: string, localTime: string): string | null {
  const [year, month, day] = localDate.split("-").map(Number);
  const [hour, minute] = localTime.split(":").map(Number);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  const targetUtcValue = Date.UTC(year, month - 1, day, hour, minute);
  const matchingCandidates = [-2, -1, 0, 1, 2]
    .map((hourOffset) => targetUtcValue + hourOffset * 60 * 60 * 1000)
    .filter((candidateUtcValue) => {
      const parts = londonTimeFormatter.formatToParts(
        new Date(candidateUtcValue),
      );
      return (
        Number(getPart(parts, "year")) === year &&
        Number(getPart(parts, "month")) === month &&
        Number(getPart(parts, "day")) === day &&
        Number(getPart(parts, "hour")) === hour &&
        Number(getPart(parts, "minute")) === minute
      );
    });

  if (matchingCandidates.length !== 1) return null;
  return new Date(matchingCandidates[0]).toISOString();
}

function getTeamName(wrapper: HtmlElement | null): string | null {
  if (!wrapper) return null;
  const imageName = wrapper.querySelector("img")?.getAttribute("alt")?.trim();
  const visibleName = wrapper
    .querySelector(".fixture-match__team-name")
    ?.textContent.trim();
  const name = imageName || visibleName;
  return name || null;
}

export function parseTridentFixturePage(
  html: string,
  source: LeagueSource,
): TridentFixture[] {
  const document = parse(html);
  const dateContainers = document.querySelectorAll(
    "div.fixture-match-list-by-competition.matches-list__matches-container",
  );

  if (dateContainers.length === 0 && !html.includes("fixture-match-list")) {
    throw new ExternalApiError(
      "Trident League websites",
      `${source.name} returned an unexpected fixtures page.`,
    );
  }

  const fixtures: TridentFixture[] = [];
  for (const dateContainer of dateContainers) {
    const dateTitle = dateContainer
      .querySelector(".fixture-match-list-by-competition__date-title")
      ?.textContent.trim();
    const localDate = dateTitle ? parseLocalDate(dateTitle) : null;
    if (!localDate) continue;

    const competitionGroups = dateContainer.querySelectorAll("li").filter(
      (element) =>
        element.querySelector(
          ".fixture-match-list-by-competition__competition-title",
        ) !== null,
    );

    for (const group of competitionGroups) {
      const competitionTitle = group
        .querySelector(".fixture-match-list-by-competition__competition-title")
        ?.textContent.trim();
      if (!competitionTitle) continue;

      for (const item of group.querySelectorAll("li.fixture-match-list__item")) {
        const time = item
          .querySelector(".fixture-match__time")
          ?.textContent.trim();
        if (!time || !/^\d{1,2}:\d{2}$/.test(time)) continue;

        const homeName = getTeamName(
          item.querySelector(".fixture-match__home-team-wrapper"),
        );
        const awayName = getTeamName(
          item.querySelector(".fixture-match__away-team-wrapper"),
        );
        const matchPath = item
          .querySelector("a.fixture-match__score-link")
          ?.getAttribute("href")
          ?.match(/\/match\/([^/?#]+)/)?.[1];
        const kickoffUtc = localKickoffToUtc(localDate, time);

        if (!homeName || !awayName || !matchPath || !kickoffUtc) continue;

        fixtures.push({
          id: `trident:${source.id}:${matchPath}`,
          competition: `${source.name} - ${competitionTitle}`,
          kickoffUtc,
          status: "SCHEDULED",
          homeTeam: { id: homeName, name: homeName },
          awayTeam: { id: awayName, name: awayName },
          localDate,
        });
      }
    }
  }

  return fixtures;
}

async function fetchTridentFeed(
  fetchImpl: typeof fetch,
  currentMonth: string,
): Promise<TridentFixture[]> {
  const cacheKey = `trident-fixtures-v1-${currentMonth}`;
  const cached = feedCache.get(cacheKey);
  if (cached) return cached;

  const feeds = await Promise.all(
    leagueSources.map(async (source) => {
      let response: Response;
      try {
        response = await fetchWithTimeout(
          fetchImpl,
          source.fixturesUrl,
          {
            headers: { accept: "text/html" },
            cache: "no-store",
          },
          { timeoutMilliseconds: 12_000, retries: 1 },
        );
      } catch (error) {
        throw new ExternalApiError(
          "Trident League websites",
          `Could not reach ${source.name}: ${error instanceof Error ? error.message : "unknown error"}`,
        );
      }

      if (!response.ok) {
        throw new ExternalApiError(
          "Trident League websites",
          `${source.name} returned an unsuccessful fixtures response.`,
          response.status,
        );
      }

      let html: string;
      try {
        html = await response.text();
      } catch {
        throw new ExternalApiError(
          "Trident League websites",
          `${source.name} returned an unreadable fixtures page.`,
        );
      }

      return parseTridentFixturePage(html, source);
    }),
  );
  const fixtures = feeds.flat();
  feedCache.set(cacheKey, fixtures);
  return fixtures;
}

export async function fetchTridentFixtures(
  from: string,
  to: string,
  fetchImpl: typeof fetch = fetch,
  now = new Date(),
): Promise<FixtureRecord[]> {
  const currentMonth = getCurrentLondonMonthRange(now);
  if (!dateRangeOverlapsMonth(from, to, currentMonth)) return [];

  const fixtures = await fetchTridentFeed(fetchImpl, currentMonth.from);
  return fixtures
    .filter((fixture) => fixture.localDate >= from && fixture.localDate <= to)
    .map(({ localDate: _localDate, ...fixture }) => fixture);
}
