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

## Configuration

The app needs one runtime environment variable: `OPENWEATHER_API_KEY`.

## Agents

- `/llms.txt` tells an agent how to use the site.
- `/{place}.md` gives the report of a place as Markdown. The place pages give
  the same Markdown for a request with `Accept: text/markdown`.
- `/openapi.json` describes the JSON API under `/api`.

## Develop

```sh
bun install
bun run dev:op   # op run injects the OpenWeather key from 1Password
bun run check    # type-check - the verification gate
```

## Deploy

Dokploy builds the repo `Dockerfile` and serves the container on port 3000
behind Traefik. `wihan-dev-tf/weather.tf` declares the service: the `master`
branch goes to `weather.wihan.dev`, and `dev` goes to `dev-weather.wihan.dev`.
