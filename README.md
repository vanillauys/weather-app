# weather-app

A weather station at `weather.wihan.dev`. The page shows a live 3D model of
the real land around a place. The sun, the moon, the clouds, the rain, the
snow, and the wind on the model follow the live conditions. Drag the timeline
to move the model through the next five days.

## Use

- The home page shows Cape Town. Each other place has its own page, for
  example `/kyoto-1857910`. The number is the GeoNames id. A place that
  GeoNames does not have uses its position: `/eiffel-tower@48.858,2.294`.
- The search finds towns, parks, mountains, regions, and landmarks. A region
  or a country can follow the name: `worcester western cape`.
- The button with the name of the place opens the list of places. The browser
  keeps the places of the visitor in `localStorage`.
- The solid line is the path of the sun. The dashed line is the path of the
  moon. A label shows the next sunrise or moonrise.
- On a phone, "Open map" or a tap on the model opens the map on the full
  screen. Drag to turn and tilt. Pinch to zoom. The Back button closes it.
- "Still scene" stops all motion. The page also follows the
  `prefers-reduced-motion` setting of the device.

## Surf

- `/surf` shows the wave height at 26 beaches in South Africa. The map and the
  list follow each other. One timeline changes both.
- The list starts with the best beach for a beginner on that day.
  `src/lib/surf/answer.ts` chooses it: gentle waves and good wind for the
  longest time.
- `/surf/{id}` shows one beach, for example `/surf/muizenberg-beach`. The list
  of the beaches is in `src/lib/surf/spots.ts`.
- The wave height is an estimate for the beach. `scripts/coast/rays.ts` follows
  the waves back from each beach to the open sea, around the land and over the
  sea floor. It writes how much of each wave gets to the beach into
  `src/lib/server/rays.json`. The server uses this table with the forecast for
  the open sea (`src/lib/server/surf.ts`).
- The heights at each depth come from `heightAtDepth` in
  `src/lib/surf/waves.ts`. The map of the sea floor has one depth for each
  450 m, so the distances from the sand are estimates.
- The picture shows a typical wave for the type of beach.
- The mountains behind each beach are the real ones. The scripts below calculate
  them, and the pictures of the map, from height data. Run them again only when
  a beach changes.
- The browser puts the light of the real sun on the mountains
  (`src/lib/surf/land.ts`). The forecast wind moves the clouds, the spray, and
  the lines in the air (`src/lib/surf/life.ts`). Only the pictures in view move.

```sh
# src/lib/server/rays.json
bun scripts/coast/rays.ts
# src/lib/surf/skylines.json and static/surf/land/*.webp
nix shell nixpkgs#libwebp -c bun scripts/coast/skylines.ts
# static/surf/*.webp
nix shell nixpkgs#libwebp -c bun scripts/coast/map.ts
```

## Stack

- SvelteKit 2 + Svelte 5 (runes), Tailwind v4.
- three.js draws the model (`src/lib/stage`). GSAP moves it.
- `svelte-adapter-bun` emits a standalone Bun server in `build/`.
- The server calls the OpenWeather API. The browser never sees the key.

| Data | Source | Key |
|------|--------|-----|
| Current weather, five days, air quality | OpenWeather | `OPENWEATHER_API_KEY` |
| Week ahead | Open-Meteo | none |
| Search for a town, a park, or a mountain | Open-Meteo geocoding (GeoNames) | none |
| Search for a landmark or a region | Wikipedia, directly from the browser | none |
| Shape of the land | Terrain Tiles on AWS | none |
| Surf: waves, wind, water, UV | Open-Meteo | none |
| Surf: tide | Saltr | none |
| Surf: depth of the sea | GEBCO 2025 Grid (public domain) | none |
| Surf: coastline | OpenStreetMap (ODbL) | none |
| Surf: photo of a beach from above | Google Maps, directly from the browser | `PUBLIC_GOOGLE_MAPS_API_KEY` |

## Configuration

The app needs two runtime environment variables:

- `OPENWEATHER_API_KEY`: only the server uses this key.
- `PUBLIC_GOOGLE_MAPS_API_KEY`: the browser gets this key, so the Google Cloud
  project must restrict it to the websites of this app. Without the key, the
  button "See from above" does not show.

## Agents

- `/llms.txt` tells an agent how to use the site.
- `/{place}.md` gives the report of a place as Markdown. The place pages give
  the same Markdown for a request with `Accept: text/markdown`.
- `/openapi.json` describes the JSON API under `/api`.

## Develop

```sh
bun install
bun run dev:1password   # op run injects the two keys from 1Password
bun run check    # type-check - the verification gate
```

## Deploy

Dokploy builds the repo `Dockerfile` and serves the container on port 3000
behind Traefik. `wihan-dev-tf/weather.tf` declares the service: the `master`
branch goes to `weather.wihan.dev`, and `dev` goes to `dev-weather.wihan.dev`.
