# Project Instructions

## Project Overview

Build a web application that helps users discover non-league football fixtures near a given UK postcode or location on a selected date or weekend.

Users should be able to:
- Enter a UK postcode.
- Select a date or weekend.
- Choose a search radius.
- View upcoming non-league fixtures within that radius, ordered by distance.
- See fixture details including teams, competition, kick-off time, ground and distance.

The primary purpose of this project is to demonstrate the integration of multiple external APIs that were not designed to work together. Therefore, we want to prioritise integration quality and technical decisions over frontend complexity.

## Technology Stack

- Next.js (App Router)
- TypeScript
- React
- Tailwind CSS
- Vercel for deployment

Use Next.js server-side functionality for external API requests where appropriate. Avoid unnecessary dependencies and infrastructure.

## External APIs

Three external APIs are used:

### GOAL API
Documentation: https://goal-api.com/documentation

Used to retrieve football fixtures, including teams, competitions, dates and kick-off times.

### Non-League Grounds
Documentation: https://www.nonleaguegrounds.com/api

Used to retrieve non-league clubs, grounds and geographical coordinates.

- Prefer GeoJSON endpoints for geographical information.
- Understand the relationship between clubs and grounds.
- Remember that GeoJSON coordinates are ordered longitude, latitude.
- Credit the data source in the application and README.

### Postcodes.io
Documentation: https://api.postcodes.io/docs/overview/

Used to convert UK postcodes into geographical coordinates.

- Normalise and validate postcode input.
- Handle invalid or unavailable postcodes.
- Extract latitude and longitude for distance calculations.

## Integration Architecture

The intended data flow is:

1. User submits a postcode and date/date range.
2. Postcodes.io resolves the postcode into coordinates.
3. API-Football retrieves fixtures for the selected date/date range.
4. Non-League Grounds provides club and ground information.
5. Fixtures are matched to their corresponding clubs and grounds.
6. Distances are calculated between the user's location and each ground.
7. Results are filtered by search radius and sorted by distance.

Create a consistent internal data model rather than exposing external API response structures directly to frontend components.

Keep API clients, data transformation and business logic separate from presentation components.

Do not assume that the APIs share identifiers or consistent data structures.

## Development Conventions

- Use TypeScript throughout.
- Prefer explicit types and interfaces.
- Avoid `any` wherever reasonably possible.
- Use async/await for asynchronous operations.
- Handle errors explicitly.
- Keep components and functions focused.
- Use environment variables for credentials and configuration.
- Never expose API keys through `NEXT_PUBLIC_` variables.
- Avoid unnecessary abstractions and dependencies.

## AI Collaboration

Work collaboratively and incrementally. Do not attempt to build the entire application in one step.

- Before implementing significant functionality, explain the proposed approach and identify relevant technical decisions.
- **Raise API integration challenges, ambiguities and potential issues with me before implementing a solution.** Do not independently resolve significant integration problems or make assumptions without discussing them first.
- When multiple approaches are possible, explain the trade-offs and let me decide which approach to take.
- Pay particular attention to mismatched identifiers, data structures, missing information, API limitations and rate limits.
- Do not invent API endpoints, parameters or response properties. Consult official documentation and inspect actual API responses.
- Distinguish between routine implementation decisions, which you can make independently, and significant architectural or integration decisions, which should be discussed with me first.
- Do not proceed with a materially different implementation from the agreed approach without explaining why.
- Prefer explaining problems and proposing solutions over silently working around them.

## Testing and Verification

- Verify external API behaviour against actual responses.
- Test integrations independently before combining them.
- Handle invalid input, empty responses, missing data and external API failures.
- Verify distance calculations and coordinate ordering.
- Do not treat successful compilation as proof that an integration works correctly.

## Documentation

Maintain a README containing:
- Project overview and technology stack.
- External API dependencies and attribution.
- Environment variable configuration.
- Local installation instructions.
- Known limitations and assumptions.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
