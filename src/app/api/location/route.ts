import { NextRequest, NextResponse } from "next/server";
import { ExternalApiError, UserInputError } from "@/lib/errors";

interface NearestPostcodeResponse {
  status: number;
  result?: Array<{
    postcode?: string;
    country?: string;
    latitude?: number;
    longitude?: number;
  }>;
}

export async function GET(request: NextRequest) {
  try {
    const latitudeValue = request.nextUrl.searchParams.get("latitude");
    const longitudeValue = request.nextUrl.searchParams.get("longitude");
    const latitude = Number(latitudeValue);
    const longitude = Number(longitudeValue);

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      throw new UserInputError("Valid latitude and longitude values are required.");
    }

    const url = new URL("https://api.postcodes.io/postcodes");
    url.searchParams.set("lon", String(longitude));
    url.searchParams.set("lat", String(latitude));
    url.searchParams.set("limit", "1");

    let response: Response;
    try {
      response = await fetch(url.toString(), {
        headers: { accept: "application/json" },
      });
    } catch (error) {
      throw new ExternalApiError(
        "Postcodes.io",
        `Could not reach Postcodes.io: ${error instanceof Error ? error.message : "unknown error"}`,
      );
    }

    if (!response.ok) {
      throw new ExternalApiError(
        "Postcodes.io",
        "Postcodes.io could not resolve the current location.",
        response.status,
      );
    }

    let body: NearestPostcodeResponse;
    try {
      body = (await response.json()) as NearestPostcodeResponse;
    } catch {
      throw new ExternalApiError(
        "Postcodes.io",
        "Postcodes.io returned invalid JSON.",
      );
    }

    const nearest = body.result?.[0];
    if (!nearest?.postcode) {
      throw new UserInputError(
        "No UK postcode was found near your current location.",
      );
    }

    if (nearest.country && !["England", "Scotland", "Wales", "Northern Ireland"].includes(nearest.country)) {
      throw new UserInputError(
        "Your current location is outside the supported UK area.",
      );
    }

    return NextResponse.json({
      postcode: nearest.postcode,
      latitude: nearest.latitude ?? latitude,
      longitude: nearest.longitude ?? longitude,
    });
  } catch (error) {
    if (error instanceof UserInputError) {
      return NextResponse.json(
        { error: error.message, code: "INVALID_INPUT" },
        { status: 400 },
      );
    }

    if (error instanceof ExternalApiError) {
      return NextResponse.json(
        {
          error: error.message,
          code: "EXTERNAL_API_ERROR",
          service: error.service,
          upstreamStatus: error.status ?? null,
        },
        { status: 502 },
      );
    }

    console.error("Unexpected location resolution error", error);
    return NextResponse.json(
      { error: "An unexpected server error occurred.", code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }
}
