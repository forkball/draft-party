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

## Gotchas

- **SvelteKit 3:** its config lives in `apps/web/vite.config.ts`. Environment variables are declared in `apps/web/src/env.ts` and imported from `$app/env/public`, because `$env/dynamic/public` no longer exists. Internal links go through `resolve()` from `$app/paths`, which a lint rule enforces.
- **Imports:** the `#lib/*` alias needs the file extension, as in `#lib/api/endpoints.ts`.
- **One API machine:** rooms and timers live in memory, so the API runs on exactly one Fly machine. Deploys by hand need `--ha=false`.
- **shadcn-svelte CLI in cloud sessions:** on Node 26 it fails to fetch through the session's proxy ("invalid onError method"). Run it with Node 22 first on `PATH` (`PATH=/opt/node22/bin:$PATH pnpm --filter web ui:add …`), and it needs a terminal for its prompts.
- **No long MusicBrainz runs from cloud sessions:** the shared IP gets most requests refused or timed out, so the years backfill crawls (about 100 seconds an artist) and background jobs stop after 2 hours. Test the lookup on a few artists here, and leave full backfills to the owner's machine.
- **No Fly access from cloud sessions:** deploys go through CI, so there's no need to run `fly` yourself.
- **Secrets:** never put secrets in the repo or in chat. The owner sets Fly secrets and Vercel variables.
