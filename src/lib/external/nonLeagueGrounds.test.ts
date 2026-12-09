import { describe, expect, it, vi } from "vitest";
import { fetchGroundCatalogue } from "@/lib/external/nonLeagueGrounds";

describe("fetchGroundCatalogue", () => {
  it("loads the verified Step 3/4 endpoints and converts GeoJSON coordinates", async () => {
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.endsWith("/national-league")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                properties: {
                  id: "maidstone-united",
                  name: "Maidstone United",
                  path: "/clubs/maidstone-united",
                },
                geometry: {
                  type: "Point",
                  coordinates: [0.516098, 51.280011],
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/northern-premier/division-one/east")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                properties: {
                  id: "heaton-stannington",
                  name: "Heaton Stannington",
                },
                geometry: {
                  type: "Point",
                  coordinates: [-1.590489, 54.999025],
                },
              },
              {
                type: "Feature",
                properties: {
                  id: "west-auckland-town",
                  name: "West Auckland Town",
                },
                geometry: {
                  type: "Point",
                  coordinates: [-1.7195528, 54.6292028],
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(null, { status: 404 });
    });

    const catalogue = await fetchGroundCatalogue(fetchMock as typeof fetch);
    expect(catalogue.find((ground) =>
      ground.clubId === "maidstone-united",
    )).toMatchObject({
      clubName: "Maidstone United",
      coordinates: { latitude: 51.280011, longitude: 0.516098 },
    });
    expect(catalogue).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          clubId: "heaton-stannington",
          coordinates: { latitude: 54.999025, longitude: -1.590489 },
        }),
        expect.objectContaining({
          clubId: "west-auckland-town",
          coordinates: { latitude: 54.6292028, longitude: -1.7195528 },
        }),
      ]),
    );

    const expectedStepThreeAndFourPaths = [
      "/isthmian/north-division",
      "/isthmian/south-central-division",
      "/isthmian/south-east-division",
      "/northern-premier/division-one/east",
      "/northern-premier/division-one/midlands",
      "/northern-premier/division-one/west",
      "/southern/division-one/central",
      "/southern/division-one/south",
    ];
    for (const path of expectedStepThreeAndFourPaths) {
      expect(requestedUrls).toContain(
        `https://www.nonleaguegrounds.com/api/v1/geojson/league${path}`,
      );
    }
  });
});
