# Mr.bot on Hugging Face Spaces (Docker)
# Build from repository root: docker build -f deploy/huggingface/Dockerfile .
FROM node:24-bookworm-slim AS build
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
WORKDIR /src

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/phone-protocol/package.json packages/phone-protocol/
COPY apps/docs/package.json apps/docs/
RUN pnpm install --frozen-lockfile --ignore-scripts

COPY . .
ENV NODE_OPTIONS="--max-old-space-size=4096"
RUN pnpm build && pnpm build:server && pnpm build:duckdb

FROM node:24-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates tini curl ffmpeg fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY --from=build /src/dist-native/duckdb/target ./duckdb
COPY --from=build /src/dist-server ./dist-server
COPY --from=build /src/dist ./dist
COPY --from=build /src/skills ./skills

RUN mkdir -p /data && chmod 777 /data

ENV HOME=/data \
    OMB_PORT=7860 \
    OMB_BIND_HOST=0.0.0.0 \
    OMB_SERVER_NAME=mrbot-hf \
    OMB_CLI_PREFIX="openmausbot"

EXPOSE 7860

ENTRYPOINT ["/usr/bin/tini", "-s", "--"]
CMD ["node", "dist-server/server-launcher.js"]
