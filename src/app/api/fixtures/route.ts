import { NextRequest, NextResponse } from "next/server";
import { ExternalApiError, UserInputError } from "@/lib/errors";
import { resolvePostcode } from "@/lib/external/postcodes";
import { searchFixtures } from "@/lib/searchFixtures";
import {
  parseDateRange,
  parseRadiusMiles,
} from "@/lib/validation";

export async function GET(request: NextRequest) {
  try {
    const postcode = request.nextUrl.searchParams.get("postcode");
    const date = request.nextUrl.searchParams.get("date");
    const fromInput =
      request.nextUrl.searchParams.get("from") ??
      date;
    const toInput =
      request.nextUrl.searchParams.get("to") ??
      date;
    const radius = parseRadiusMiles(
      request.nextUrl.searchParams.get("radius"),
    );

    if (!postcode) {
      throw new UserInputError("A UK postcode is required.");
    }

    if (!fromInput) {
      throw new UserInputError(
        "A date or a from/to date range is required.",
      );
    }

    const { from, to } = parseDateRange(fromInput, toInput);
    const resolved = await resolvePostcode(postcode);
    const result = await searchFixtures(
      postcode,
      resolved.normalizedPostcode,
      resolved.origin,
      from,
      to,
      radius,
    );

    return NextResponse.json(result, {
      headers: {
        "cache-control": "public, s-maxage=300, stale-while-revalidate=900",
      },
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

    console.error("Unexpected fixture search error", error);
    return NextResponse.json(
      { error: "An unexpected server error occurred.", code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }
}
