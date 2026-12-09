# Non-League Near Me

Non-League Near Me is a web app that helps users discover English non-league football matches within a chosen distance of a UK postcode. It combines football fixture data from GOAL API and several official league websites with club and ground information from Non-League Grounds API, using Postcodes.io to resolve user locations.

## Technology

- Next.js App Router
- TypeScript
- React
- GOAL API for football fixtures
- Non-League Grounds API for clubs and ground coordinates
- The NPL, Isthmian and Southern League official fixture pages for additional Step 3/4 fixtures
- Postcodes.io for UK postcode coordinates

## Local setup

### Prerequisites

- Git, to clone the repository.
- Node.js 20.9.0 or later (required by the installed Next.js 16.5.1).
- npm 9 or later is recommended. The committed lockfile uses format v3; the project does
  not declare a separate npm engine.

### Clone and install

```sh
git clone https://github.com/gcaselton/non-league-near-me.git
cd non-league-near-me
npm ci
```

### Configure the GOAL API key

Fixture searches require a GOAL API key. Create a free account at
[goal-api.com](https://goal-api.com/) and generate a key from its dashboard. Copy
`.env.example` to `.env.local` (use `cp .env.example .env.local` in macOS/Linux or
`Copy-Item .env.example .env.local` in PowerShell), then set:

```text
GOAL_API_KEY=your_api_key
```

Keep this key server-side: do not prefix it with `NEXT_PUBLIC_` or commit `.env.local`.
Postcodes.io, Non-League Grounds, and the NPL, Isthmian and Southern League fixture pages
are accessed without credentials. `GOAL_API_KEY` is the only environment variable used by the application; `.env.example` documents it.

### Run locally

```sh
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To verify the project, run:

```sh
npm test
npm run typecheck
npm run build
```

## Backend endpoint

`GET /api/fixtures`

Required parameters:

- `postcode`: a UK postcode
- `date=YYYY-MM-DD`, or `from=YYYY-MM-DD&to=YYYY-MM-DD`

Optional parameters:

- `radius`: distance in miles, default 25, maximum 250

Example:

```text
/api/fixtures?postcode=SW1A%201AA&date=2026-12-15&radius=25
```

The endpoint validates input, resolves the postcode, combines scheduled GOAL fixtures with
the current-month fixture lists from the NPL, Isthmian and Southern League websites,
matches teams to the Non-League Grounds catalogue, calculates haversine distances, filters
by radius and sorts nearest-first. Duplicate fixtures are collapsed by normalized home and
away names and kick-off time; the Trident League record is preferred when both sources
provide a match. GOAL requests are scoped to catalogued English non-league competitions;
fixture pagination is bounded, and searches fail explicitly rather than returning an
incomplete GOAL result if that bound is reached.

## Data model

External API structures are kept inside server-side API clients. Presentation code should
consume the fixture model in `src/lib/types.ts`.

Matching policy:

- Exact normalized team names
- Short-name aliases such as `Sutton` / `Sutton United`
- Non-League Grounds catalogue ground coordinates
- GOAL stadium fields are descriptive only and are not used for coordinates

Unmatched teams are returned in `unmatchedTeams` so missing mappings are visible.

## Caching

The server caches:

- Fixture search responses for 5 minutes
- The NLG club/ground catalogue for 24 hours
- Individual NLG club JSON-LD records for 24 hours
- Parsed Trident League fixture pages for 15 minutes

GOAL has a 1000-request/day free allowance. The application should be kept server-side,
and result/catalogue caching should be retained in production rather than querying external
APIs on every render.

The current caches are process-local JavaScript maps. They reduce repeated calls on warm
instances, but separate Vercel serverless instances do not share entries and cold instances
start with empty caches. At this app's scale a shared external cache is not required; browser
and warm-function caching should cover repeated searches, while cold or cold-region searches
will count against upstream allowances.

## Verification

```text
npm test
npm run typecheck
npm run build
npm run dev
```

## External API attribution

- Football fixtures: GOAL API, https://goal-api.com/
- Supplemental fixtures: Northern Premier League, https://www.thenpl.co.uk/fixtures;
  Isthmian League, https://www.isthmian.co.uk/fixtures; Southern League,
  https://southern-football-league.co.uk/fixtures
- UK postcode coordinates: Postcodes.io, https://postcodes.io/
- Club and ground data: Non-League Grounds, https://www.nonleaguegrounds.com/

Please credit and link to Non-League Grounds when displaying club or ground data.

## Known limitations

- GOAL club and competition IDs are provider-specific and require name/alias mapping.
- GOAL competition coverage is broad but can contain incomplete stadium or league data.
- GOAL fixture searches have a 20-page request budget across eligible English competitions.
- The public fixtures endpoint has no rate limit; high or abusive traffic can consume the
  GOAL API quota. Add durable rate limiting before wider public use.
- Postcode lookup provides a postcode centroid, not an exact street-level location.
- The Trident League feeds use only the bare `/fixtures` pages, which show the current
  calendar month's fixtures. Searches outside the current month therefore rely on GOAL
  alone; the Trident sites' query-parameter month navigation is intentionally not used.
- The NLG catalogue covers National League, Isthmian, Northern Premier and Southern
  divisions down to Step 4. Clubs missing from the NLG catalogue cannot be mapped to a
  ground and are omitted from fixture results.
- Match distance is straight-line haversine distance, not road/travel distance.