import { haversineMiles } from "@/lib/distance";
import { TtlCache } from "@/lib/cache";
import { fetchGoalFixtures } from "@/lib/external/goal";
import {
  fetchGroundCatalogue,
} from "@/lib/external/nonLeagueGrounds";
import { fetchTridentFixtures } from "@/lib/external/tridentLeagues";
import {
  enrichGround,
  matchTeamToGround,
  normalizeTeamName,
} from "@/lib/matching";
import type {
  Coordinates,
  Fixture,
  FixtureRecord,
  FixtureSearchResult,
  Ground,
} from "@/lib/types";

const resultCache = new TtlCache<FixtureSearchResult>(5 * 60 * 1000);

function getFixtureKey(fixture: FixtureRecord): string {
  return [
    normalizeTeamName(fixture.homeTeam.name),
    normalizeTeamName(fixture.awayTeam.name),
    new Date(fixture.kickoffUtc).toISOString(),
  ].join("|");
}

export function mergeFixtureSources(
  goalFixtures: FixtureRecord[],
  tridentFixtures: FixtureRecord[],
): FixtureRecord[] {
  const fixtures = new Map<string, FixtureRecord>();
  for (const fixture of goalFixtures) {
    fixtures.set(getFixtureKey(fixture), fixture);
  }
  for (const fixture of tridentFixtures) {
    fixtures.set(getFixtureKey(fixture), fixture);
  }
  return [...fixtures.values()];
}

export async function searchFixtures(
  postcode: string,
  normalizedPostcode: string,
  origin: Coordinates,
  from: string,
  to: string,
  radiusMiles: number,
  fetchImpl: typeof fetch = fetch,
): Promise<FixtureSearchResult> {
  const cacheKey = JSON.stringify({
    normalizedPostcode,
    from,
    to,
    radiusMiles,
  });
  const cached = resultCache.get(cacheKey);
  if (cached) return cached;

  const [goalFixtures, tridentFixtures, catalogue] = await Promise.all([
    fetchGoalFixtures(from, to, fetchImpl),
    fetchTridentFixtures(from, to, fetchImpl),
    fetchGroundCatalogue(fetchImpl),
  ]);

  const groundCache = new Map<string, Ground | null>();
  const unmatchedTeams = new Set<string>();
  const fixtures: Fixture[] = [];

  for (const fixture of mergeFixtureSources(goalFixtures, tridentFixtures)) {
    const catalogueHomeGround = matchTeamToGround(
      fixture.homeTeam.name,
      catalogue,
    );
    const awayGround = matchTeamToGround(fixture.awayTeam.name, catalogue);

    if (!catalogueHomeGround) {
      unmatchedTeams.add(fixture.homeTeam.name);
    }
    if (!awayGround) {
      unmatchedTeams.add(fixture.awayTeam.name);
    }

    if (!catalogueHomeGround) continue;

    const distanceMiles = haversineMiles(
      origin,
      catalogueHomeGround.coordinates,
    );
    if (distanceMiles > radiusMiles) continue;

    if (!groundCache.has(catalogueHomeGround.clubId)) {
      const enriched = await enrichGround(catalogueHomeGround, fetchImpl);
      groundCache.set(catalogueHomeGround.clubId, enriched);
    }
    const homeGround =
      groundCache.get(catalogueHomeGround.clubId) ?? catalogueHomeGround;

    fixtures.push({
      id: fixture.id,
      competition: fixture.competition,
      kickoffUtc: fixture.kickoffUtc,
      status: fixture.status,
      homeTeam: fixture.homeTeam,
      awayTeam: fixture.awayTeam,
      ground: homeGround,
      distanceMiles,
    });
  }

  fixtures.sort((left, right) =>
    (left.distanceMiles ?? Number.POSITIVE_INFINITY) -
    (right.distanceMiles ?? Number.POSITIVE_INFINITY),
  );

  const result: FixtureSearchResult = {
    search: {
      postcode: normalizedPostcode,
      origin,
      from,
      to,
      radiusMiles,
    },
    fixtures,
    unmatchedTeams: [...unmatchedTeams].sort((left, right) =>
      left.localeCompare(right),
    ),
  };

  resultCache.set(cacheKey, result);
  return result;
}
