# syntax=docker/dockerfile:1

# ---- build stage ----
FROM oven/bun:1-alpine AS builder
WORKDIR /app

# Install all dependencies first. The layer stays cached until the manifests change.
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Build the SvelteKit app. svelte-adapter-bun emits a standalone server in /app/build.
COPY . .
RUN bun run build

# Remove the dev dependencies for a smaller runtime image.
RUN bun install --frozen-lockfile --production

# ---- runtime stage ----
FROM oven/bun:1-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

COPY --from=builder /app/build ./build
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

EXPOSE 3000
USER bun
CMD ["bun", "./build/index.js"]
