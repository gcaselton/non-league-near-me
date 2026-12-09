import { ExternalApiError } from "@/lib/errors";
import { TtlCache } from "@/lib/cache";
import type { Ground } from "@/lib/types";
import { fetchWithTimeout } from "@/lib/http";

interface GeoJsonResponse {
  type?: string;
  features?: Array<{
    type?: string;
    properties?: {
      id?: string;
      name?: string;
      path?: string;
    };
    geometry?: {
      type?: string;
      coordinates?: [number, number];
    };
  }>;
}

interface ClubJsonLdResponse {
  name?: string;
  alternateName?: string;
  location?: {
    "@id"?: string;
    name?: string;
    mainEntityOfPage?: string;
  };
  mainEntityOfPage?: string;
}

const catalogueCache = new TtlCache<Ground[]>(24 * 60 * 60 * 1000);
const clubCache = new TtlCache<Ground | null>(24 * 60 * 60 * 1000);

const leaguePaths = [
  "/geojson/league/national-league",
  "/geojson/league/national-league-north",
  "/geojson/league/national-league-south",
  "/geojson/league/isthmian/premier-division",
  "/geojson/league/isthmian/north-division",
  "/geojson/league/isthmian/south-central-division",
  "/geojson/league/isthmian/south-east-division",
  "/geojson/league/northern-premier/premier-division",
  "/geojson/league/northern-premier/division-one/east",
  "/geojson/league/northern-premier/division-one/midlands",
  "/geojson/league/northern-premier/division-one/west",
  "/geojson/league/southern/premier-division/central",
  "/geojson/league/southern/premier-division/south",
  "/geojson/league/southern/division-one/central",
  "/geojson/league/southern/division-one/south",
];

export function getGroundCatalogueCacheKey(): string {
  return "ground-catalogue-v2";
}

export async function fetchGroundCatalogue(
  fetchImpl: typeof fetch = fetch,
): Promise<Ground[]> {
  const cacheKey = getGroundCatalogueCacheKey();
  const cached = catalogueCache.get(cacheKey);
  if (cached) return cached;

  const grounds = new Map<string, Ground>();

  for (const path of leaguePaths) {
    let response: Response;
    try {
      response = await fetchWithTimeout(
        fetchImpl,
        `https://www.nonleaguegrounds.com/api/v1${path}`,
        { headers: { accept: "application/geo+json" } },
        { timeoutMilliseconds: 10_000, retries: 1 },
      );
    } catch (error) {
      throw new ExternalApiError(
        "Non-League Grounds",
        `Could not reach Non-League Grounds: ${error instanceof Error ? error.message : "unknown error"}`,
      );
    }

    if (response.status === 404) continue;
    if (!response.ok) {
      throw new ExternalApiError(
        "Non-League Grounds",
        "Non-League Grounds returned an unsuccessful catalogue response.",
        response.status,
      );
    }

    let body: GeoJsonResponse;
    try {
      body = (await response.json()) as GeoJsonResponse;
    } catch {
      throw new ExternalApiError(
        "Non-League Grounds",
        "Non-League Grounds returned invalid GeoJSON.",
      );
    }

    if (body.type !== "FeatureCollection" || !Array.isArray(body.features)) {
      throw new ExternalApiError(
        "Non-League Grounds",
        "Non-League Grounds returned an unexpected GeoJSON payload.",
      );
    }

    for (const feature of body.features) {
      const clubId = feature.properties?.id;
      const clubName = feature.properties?.name;
      const coordinates = feature.geometry?.coordinates;

      if (
        typeof clubId !== "string" ||
        typeof clubName !== "string" ||
        !Array.isArray(coordinates) ||
        coordinates.length !== 2 ||
        !Number.isFinite(coordinates[0]) ||
        !Number.isFinite(coordinates[1])
      ) {
        continue;
      }

      grounds.set(clubId, {
        clubId,
        clubName,
        groundId: "",
        groundName: "",
        groundUrl: "",
        coordinates: {
          latitude: coordinates[1],
          longitude: coordinates[0],
        },
      });
    }
  }

  const catalogue = [...grounds.values()];
  catalogueCache.set(cacheKey, catalogue);
  return catalogue;
}

export async function fetchClubGround(
  clubId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Ground | null> {
  const cacheKey = clubId;
  const cached = clubCache.get(cacheKey);
  if (cached !== undefined) return cached;

  let response: Response;
  try {
    response = await fetchWithTimeout(
      fetchImpl,
      `https://www.nonleaguegrounds.com/api/v1/jsonld/club/${encodeURIComponent(clubId)}`,
      { headers: { accept: "application/ld+json" } },
      { timeoutMilliseconds: 10_000, retries: 1 },
    );
  } catch (error) {
    throw new ExternalApiError(
      "Non-League Grounds",
      `Could not reach Non-League Grounds: ${error instanceof Error ? error.message : "unknown error"}`,
    );
  }

  if (response.status === 404) {
    clubCache.set(cacheKey, null);
    return null;
  }
  if (!response.ok) {
    throw new ExternalApiError(
      "Non-League Grounds",
      "Non-League Grounds returned an unsuccessful club response.",
      response.status,
    );
  }

  let body: ClubJsonLdResponse;
  try {
    body = (await response.json()) as ClubJsonLdResponse;
  } catch {
    throw new ExternalApiError(
      "Non-League Grounds",
      "Non-League Grounds returned invalid club JSON-LD.",
    );
  }

  if (typeof body.location?.["@id"] !== "string") return null;

  const groundId =
    body.location["@id"].split("/").filter(Boolean).at(-1) ?? "";
  const groundUrl = body.location.mainEntityOfPage;

  const catalogue = await fetchGroundCatalogue(fetchImpl);
  const catalogueGround = catalogue.find((ground) => ground.clubId === clubId);
  if (!catalogueGround) return null;

  const ground: Ground = {
    ...catalogueGround,
    clubName: typeof body.name === "string" ? body.name : catalogueGround.clubName,
    groundId,
    groundName:
      typeof body.location.name === "string"
        ? body.location.name
        : "",
    groundUrl:
      typeof groundUrl === "string"
        ? groundUrl
        : `https://www.nonleaguegrounds.com/grounds/${groundId}`,
  };

  clubCache.set(cacheKey, ground);
  return ground;
}
