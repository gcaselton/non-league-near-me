import { describe, expect, it, vi } from "vitest";
import { ExternalApiError } from "@/lib/errors";
import {
  fetchTridentFixtures,
  getCurrentLondonMonthRange,
  parseTridentFixturePage,
} from "@/lib/external/tridentLeagues";

const nplSource = {
  id: "npl",
  name: "Northern Premier League",
  fixturesUrl: "https://www.thenpl.co.uk/fixtures",
};

function fixturePage(dateTitle: string, time = "19:45"): string {
  return `
    <div class="fixture-match-list-by-competition matches-list__matches-container">
      <h4 class="fixture-match-list-by-competition__date-title">${dateTitle}</h4>
      <ul class="fixture-match-list-by-competition__competitions-list">
        <li>
          <h4 class="fixture-match-list-by-competition__competition-title">
            <span>East Division</span>
          </h4>
          <ul>
            <li class="fixture-match-list__item">
              <a class="fixture-match__score-link" href="/match/example-match">
                <div class="fixture-match__time">${time}</div>
              </a>
              <div class="fixture-match__home-team-wrapper">
                <span class="fixture-match__team-name">Heaton Stannington</span>
                <img alt="Heaton Stannington" />
              </div>
              <div class="fixture-match__away-team-wrapper">
                <img alt="West Auckland Town" />
                <span class="fixture-match__team-name">West Auckland Town</span>
              </div>
            </li>
            <li class="fixture-match-list__item">
              <div class="fixture-match__time">P-P</div>
            </li>
          </ul>
        </li>
      </ul>
    </div>
  `;
}

describe("Trident League fixtures", () => {
  it("parses the known NPL match and converts winter kick-off time to UTC", () => {
    const fixtures = parseTridentFixturePage(
      fixturePage("Friday 11th December 2026"),
      nplSource,
    );

    expect(fixtures).toEqual([
      {
        id: "trident:npl:example-match",
        competition: "Northern Premier League - East Division",
        kickoffUtc: "2026-12-11T19:45:00.000Z",
        status: "SCHEDULED",
        homeTeam: {
          id: "Heaton Stannington",
          name: "Heaton Stannington",
        },
        awayTeam: {
          id: "West Auckland Town",
          name: "West Auckland Town",
        },
        localDate: "2026-12-11",
      },
    ]);
  });

  it("converts summer kick-off times using British Summer Time", () => {
    const fixtures = parseTridentFixturePage(
      fixturePage("Saturday 11 July 2026", "15:00"),
      nplSource,
    );

    expect(fixtures[0].kickoffUtc).toBe("2026-07-11T14:00:00.000Z");
  });

  it("skips local kick-off times that are ambiguous or nonexistent at clock changes", () => {
    expect(
      parseTridentFixturePage(
        fixturePage("Sunday 25 October 2026", "01:30"),
        nplSource,
      ),
    ).toEqual([]);
    expect(
      parseTridentFixturePage(
        fixturePage("Sunday 29 March 2026", "01:30"),
        nplSource,
      ),
    ).toEqual([]);
  });

  it("reports pages that do not contain the expected fixture markup", () => {
    expect(() => parseTridentFixturePage("<html><body>Unavailable</body></html>", nplSource))
      .toThrow(ExternalApiError);
  });

  it("skips Trident requests when the range is outside the current UK month", async () => {
    const fetchMock = vi.fn();
    const now = new Date("2026-12-11T12:00:00.000Z");

    await expect(
      fetchTridentFixtures(
        "2027-01-01",
        "2027-01-31",
        fetchMock as typeof fetch,
        now,
      ),
    ).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requests only the bare fixture pages and filters by their local match date", async () => {
    const now = new Date("2026-12-11T12:00:00.000Z");
    const range = getCurrentLondonMonthRange(now);
    const html = fixturePage("Friday 11th December 2026");
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      requestedUrls.push(String(input));
      return new Response(html, { status: 200 });
    });

    const fixtures = await fetchTridentFixtures(
      "2026-12-11",
      "2026-12-11",
      fetchMock as typeof fetch,
      now,
    );

    expect(range).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(requestedUrls).toEqual(
      expect.arrayContaining([
        "https://www.thenpl.co.uk/fixtures",
        "https://www.isthmian.co.uk/fixtures",
        "https://southern-football-league.co.uk/fixtures",
      ]),
    );
    expect(requestedUrls.every((url) => !url.includes("?"))).toBe(true);
    expect(fixtures).toHaveLength(3);
    expect(fixtures[0].id).toBe("trident:npl:example-match");
  });
});
