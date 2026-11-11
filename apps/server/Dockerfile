# Build from the repo root:
#   docker build -f apps/server/Dockerfile .

FROM node:26-slim AS build
WORKDIR /repo
COPY . .
# Node 26 doesn't ship Corepack. packageManager ("pnpm@x.y.z") is a valid npm
# package spec, so package.json stays the only place the version is written.
RUN npm install -g "$(node -p "require('./package.json').packageManager")"
RUN pnpm install --frozen-lockfile
RUN pnpm --filter server build
# Copies only what package.json's "files" lists, plus production dependencies.
# --legacy: the workspace doesn't use injectWorkspacePackages, and @draft/*
# packages are bundled into dist, so they aren't needed at runtime.
RUN pnpm --filter server deploy --prod --legacy /out

FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out ./
USER node
EXPOSE 8080
CMD ["node", "--enable-source-maps", "dist/index.mjs"]
