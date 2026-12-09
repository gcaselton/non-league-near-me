import { ExternalApiError, UserInputError } from "@/lib/errors";
import type { Coordinates } from "@/lib/types";
import { normalizePostcode } from "@/lib/validation";
import { TtlCache } from "@/lib/cache";
import { fetchWithTimeout } from "@/lib/http";

interface PostcodeResponse {
  status: number;
  result?: {
    postcode: string;
    latitude: number | null;
    longitude: number | null;
  } | null;
  error?: string;
}

const postcodeCache = new TtlCache<{
  normalizedPostcode: string;
  origin: Coordinates;
}>(24 * 60 * 60 * 1000);

export async function resolvePostcode(
  postcode: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ normalizedPostcode: string; origin: Coordinates }> {
  const normalizedPostcode = normalizePostcode(postcode);
  const cached = postcodeCache.get(normalizedPostcode);
  if (cached) return cached;

  const postcodeForUrl = encodeURIComponent(normalizedPostcode);

  let response: Response;
  try {
    response = await fetchWithTimeout(
      fetchImpl,
      `https://api.postcodes.io/postcodes/${postcodeForUrl}`,
      { headers: { accept: "application/json" } },
      { timeoutMilliseconds: 8_000, retries: 1 },
    );
  } catch (error) {
    throw new ExternalApiError(
      "Postcodes.io",
      `Could not reach Postcodes.io: ${error instanceof Error ? error.message : "unknown error"}`,
    );
  }

  if (response.status === 404) {
    throw new UserInputError("That postcode could not be found.");
  }

  if (!response.ok) {
    throw new ExternalApiError(
      "Postcodes.io",
      "Postcodes.io returned an unsuccessful response.",
      response.status,
    );
  }

  let body: PostcodeResponse;
  try {
    body = (await response.json()) as PostcodeResponse;
  } catch {
    throw new ExternalApiError("Postcodes.io", "Postcodes.io returned invalid JSON.");
  }

  const latitude = body.result?.latitude;
  const longitude = body.result?.longitude;
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    throw new ExternalApiError(
      "Postcodes.io",
      "Postcodes.io did not return coordinates for this postcode.",
      response.status,
    );
  }

  const result = {
    normalizedPostcode: body.result?.postcode ?? normalizedPostcode,
    origin: { latitude, longitude },
  };
  postcodeCache.set(normalizedPostcode, result);
  return result;
}
