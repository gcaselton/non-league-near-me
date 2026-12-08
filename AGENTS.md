# Project Context: Non-League Match Radar

This is a Next.js (App Router, TypeScript, Tailwind CSS) application built for an API integration technical challenge. It pairs **API-Football** (match fixtures) with **Non-League Grounds API** (stadium GeoJSON) and **Postcodes.io** (UK postcode geocoding) to find nearby non-league football matches in England and Wales.

## Architecture & Coding Rules
- **Keep API keys server-side:** All external API calls must happen inside Next.js Route Handlers (`src/app/api/**`) or `src/lib/**`. Never expose `API_FOOTBALL_KEY` to client components.
- **No black-box magic:** Prefer clean, readable TypeScript functions over heavy dependencies. Keep business logic (geocoding, caching, entity matching, Haversine distance) isolated in `src/lib/`.
- **Strict TypeScript:** Define explicit interfaces for external API responses and internal normalized domain models in `src/types/matches.ts`. Never use `any` without runtime validation.

## External APIs We Will Be Using
1. **API-Football (`https://www.api-football.com`)**
   - Auth header: `x-apisports-key: process.env.API_FOOTBALL_KEY`
   - Free tier limit is **100 requests/day**. Always cache responses in memory by `date` (TTL: 30 minutes) and never make per-team or per-league loops per user search.

2. **Non-League Grounds API (`https://nonleaguegrounds.com`)**
   - Public, no auth required. There is NO `/grounds` "fetch all" endpoint.
   - Fetch GeoJSON by region: `GET /api/v1/geojson/region/{slug}`.
   - Valid slugs: `north-east`, `north-west`, `yorkshire-and-the-humber`, `east-midlands`, `west-midlands`, `east-of-england`, `london`, `south-east`, `south-west`, `wales`, `channel-islands`.
   - Cache region GeoJSON responses in memory for 24 hours.

3. **Postcodes.io (`https://postcodes.io`)**
   - Public, no auth required.
   - English postcodes populate `result.region` (e.g. `"North East"`), whereas Welsh/Channel Island postcodes set `result.region = null` and populate `result.country` (`"Wales"`, `"Channel Islands"`). Handle both.
   - Support both full postcodes (`/postcodes/{code}`) and outcodes (`/outcodes/{code}`).

## Testing & Verification
- Never mock external API responses in production routes; always make live requests with graceful error handling (`400` for bad postcodes, `502` if an upstream API fails, `429` awareness).

