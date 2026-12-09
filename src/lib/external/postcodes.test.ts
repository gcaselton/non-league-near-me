import { describe, expect, it, vi } from "vitest";
import { resolvePostcode } from "@/lib/external/postcodes";

describe("resolvePostcode", () => {
  it("extracts normalized postcode and WGS84 coordinates", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          status: 200,
          result: {
            postcode: "SW1A 1AA",
            latitude: 51.50101,
            longitude: -0.141563,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    await expect(resolvePostcode("sw1a1aa", fetchMock)).resolves.toEqual({
      normalizedPostcode: "SW1A 1AA",
      origin: { latitude: 51.50101, longitude: -0.141563 },
    });
  });

  it("maps a 404 to a user input error", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 404 }));
    await expect(
      resolvePostcode("ZZ99 9ZZ", fetchMock),
    ).rejects.toMatchObject({ name: "UserInputError" });
  });
});
