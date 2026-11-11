# Build from the repo root:
#   docker build -f apps/server/Dockerfile .

FROM node:26-slim AS build
# Corepack provides the pnpm version pinned in package.json's packageManager.
# Node 25+ no longer bundles it, so it's installed from npm.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN npm install -g corepack && corepack enable
WORKDIR /repo
COPY . .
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
