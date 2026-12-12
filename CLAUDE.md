# Working on Draft Party

Read `README.md` first: it says what the product is, how it works and what it's built on. The detail is in `docs/`: `game.md` (the full rules), `festival.md` (the music festival theme and its artist catalog), `development.md` (layout, commands, APIs, configuration) and `deployment.md`. This file only adds how to work in this repo.

## Setup

Node 26 (from `.nvmrc`) and the pnpm version pinned in `package.json`. Installs fail on other Node majors. Node 25 and later don't bundle Corepack, so install it from npm:

```sh
npm install -g corepack && corepack enable
COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm install
cp .env.example .env
```

## Before pushing

Run what CI runs: `pnpm lint && pnpm typecheck && pnpm test`. `pnpm format` fixes formatting.

## Pull requests

- Branch off `main` and open one pull request per issue, with `Closes #N` (or `Part of #N` when the issue isn't finished).
- Vercel builds a preview of the web app for each pull request, against the production API. Previews need a Vercel login, so you can't open them from a cloud session: the owner checks UI changes there. Say in the pull request what to look at.
- `main` is production. Merging deploys the API to Fly (the `deploy` job in CI) and the web app to Vercel.
- When the scope of an issue changes, update the issue itself so it stays the source of truth.

## Writing

- The README is a short overview for a newcomer, and `docs/` is the structured reference. Neither is a log: update the section a change affects, and leave out history.
- Music festivals are the first theme, not the whole product. Keep theme-specific detail in its own doc, like `docs/festival.md`.
- Comments explain why, not what.

## Conventions

Each rule has one home. Reuse it rather than writing a second copy, and if it's missing something, extend it there.

**Packages**

- `@draft/api`, `@draft/game` and `@draft/festival` run in the browser, so they can't use Node APIs. `@draft/api` never depends on `@draft/catalog`, so the web app doesn't bundle the catalog's tooling.
- Game rules that don't need a database, such as pool sizing, tiers and filters, go in `@draft/game`, with tests that need none. Server code keeps only the database work.
- The theme's vocabulary (genres, decades, Deezer links) lives in `@draft/festival`.
- Calls to Deezer, Last.fm and MusicBrainz go through `@draft/catalog`'s clients, with requests spaced by `@draft/catalog/spaced`. Don't call `fetch` on them directly.

**Server**

- `services.ts` builds every service once, and the HTTP app and room server share them. Fastify stays in `http/`, which a lint rule enforces.
- Cross-domain helpers go in `shared/` (`Result`, `ok`, `fail`) or `db/` (`withTransaction`, `withLockedRoom`, `RoomRow`, `readSettings`). A domain doesn't import them from another domain.
- Routes validate with `parse` from `http/validate.ts` and answer errors with `sendError` or `errorSender` from `http/errors.ts`.
- Every route players write through has a rate limit from `http/rate-limit.ts`. Admin routes, behind `requireAdmin`, are the exception.
- Error codes live in one list, `ERROR_STATUS` in `@draft/api`, shared by HTTP and the socket.
- When voting ends is decided by the database's `voting_ended_at(rooms)`. Read it through a query and `voting/window.ts`; don't recompute it.
- Stored room settings are read with `readSettings`, which falls back to defaults setting by setting. Requests are validated strictly.
- Whether to trust Fly's proxy comes from `BEHIND_FLY_PROXY`, never from `NODE_ENV`.
- Test rules at the service level. Route tests cover only what HTTP adds.

**Web**

- Player-facing error text lives in one table, `codeMessage` in `lib/errors.ts`, typed so a new error code without text fails typecheck.
- Names go through `DisplayNameSchema`, which rejects control and invisible format characters.
- The guest token is only read and written through the guest session in `lib/api/guest.ts`. Pass `renewToken` the token the API rejected, so a late 401 can't replace a token that was just renewed.
- Pages render. Merging server and socket state belongs in a store, like `lib/rooms/room.svelte.ts`, with unit tests.
- Code in `lib/` is grouped by concern (`api/`, `session/`, `rooms/`, `voting/` and so on), not added flat.

**Tests and CI**

- End-to-end tests set up guests, rooms and drafts with `e2e/helpers.ts` over the API and socket. They only click through what the test is about.
- CI builds and boots the production image. If a change affects what the image needs (a new package, file or setting), check the `image` job, not just the tests.

## Gotchas

- **SvelteKit 3:** its config lives in `apps/web/vite.config.ts`. Environment variables are declared in `apps/web/src/env.ts` and imported from `$app/env/public`, because `$env/dynamic/public` no longer exists. Internal links go through `resolve()` from `$app/paths`, which a lint rule enforces.
- **Imports:** the `#lib/*` alias needs the file extension, as in `#lib/api/endpoints.ts`.
- **One API machine:** rooms and timers live in memory, so the API runs on exactly one Fly machine. Deploys by hand need `--ha=false`.
- **shadcn-svelte CLI in cloud sessions:** on Node 26 it fails to fetch through the session's proxy ("invalid onError method"). Run it with Node 22 first on `PATH` (`PATH=/opt/node22/bin:$PATH pnpm --filter web ui:add …`), and it needs a terminal for its prompts.
- **No long MusicBrainz runs from cloud sessions:** the shared IP gets most requests refused or timed out, so the years backfill crawls (about 100 seconds an artist) and background jobs stop after 2 hours. Test the lookup on a few artists here, and leave full backfills to the owner's machine.
- **No Fly access from cloud sessions:** deploys go through CI, so there's no need to run `fly` yourself.
- **Secrets:** never put secrets in the repo or in chat. The owner sets Fly secrets and Vercel variables.
