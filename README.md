# weather-app

An animated weather station at `weather.vanillauys.com`. The whole page is
the weather: the sky, the light, and the motion follow the live conditions.
Rain falls when it rains. Trees sway when the wind blows.

## Stack

- SvelteKit 2 + Svelte 5 (runes), Tailwind v4, GSAP as the one motion system.
- `svelte-adapter-bun` emits a standalone Bun server in `build/`.
- The server calls the OpenWeather API. The browser never sees the key.

## Configuration

All configuration is runtime environment variables. See `.env.example`.

| Variable | What |
|----------|------|
| `LOCATIONS` | The locations the station serves. `;`-separated entries with `slug\|label\|query\|backdrop` fields. |
| `OPENWEATHER_API_KEY` | The OpenWeather API key. Server-side only. |

Each location gets its own page at `/{slug}`. The floating island selector
at the top switches between them. The `backdrop` field picks the scene
drawn behind the weather: `table-mountain`, `farm`, `wine-farm`, `city`,
`beachfront`, or `forest`.

## Develop

```sh
bun install
bun run dev:op   # op run injects the OpenWeather key from 1Password
bun run check    # type-check - the verification gate
```

## Deploy

Dokploy builds the repo `Dockerfile` and serves the container on port 3000
behind Traefik. The service is declared in `vanillauys-tf/services.tf`.
