# The whole game on one port. Build: docker build -t dreadmates .   Run: docker run -p 8080:8080 -v dreadmates-log:/log dreadmates
FROM node:26-slim AS base
WORKDIR /game
RUN npm install -g pnpm@12.31.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY client/package.json client/
COPY server/package.json server/
COPY shared/package.json shared/

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY client client
COPY shared shared
RUN pnpm build

# Only what the server itself needs.
FROM base AS needs
RUN pnpm install --frozen-lockfile --prod --filter @dreadmates/server...

FROM node:26-slim
WORKDIR /game
COPY --from=needs /game ./
COPY server/src server/src
COPY shared/src shared/src
COPY --from=build /game/client/dist client/dist
RUN mkdir /log && chown node:node /log
VOLUME /log
USER node
ENV NODE_ENV=production PORT=8080 SITE=/game/client/dist DM_LOG=/log/voyages.jsonl
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD ["node", "-e", "fetch(`http://localhost:${process.env.PORT}/__healthcheck`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server/src/main.ts"]
