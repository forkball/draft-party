# Working on Draft Party

`README.md` says what the product is. `docs/` holds the detail: `game.md` (the rules), `festival.md` (the music festival theme and its catalog), `development.md` (layout, APIs, configuration) and `deployment.md`. This file says how to change the repo safely.

## Setup

Node from `.nvmrc` and the pnpm pinned in `package.json`'s `packageManager`; other Node majors fail to install. Node 25 and later don't bundle Corepack:

```sh
npm install -g corepack && corepack enable
COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm install   # also installs the pre-commit hook
cp .env.example .env
pnpm db:up                                       # the Postgres in docker-compose.yml
```

## Commands

**Run `pnpm check` before every push.** It runs exactly what CI's `lint` and `test` jobs run (`check:static` and `check:db` in `package.json`, which `.github/workflows/ci.yml` calls), so done means it passes. Each gate, and how to pass it:

- **`format:check`**: run `pnpm format`. Prettier owns style.
- **`lint`**: ESLint with type information, failing on warnings. Fix the code. Turn a rule off in `eslint.config.ts` only when it misreads this codebase, with the reason beside it; a one-line `eslint-disable-next-line` names the rule and gives its reason after `--`. Don't change runtime behaviour to please a rule, such as dropping a `Number()` on a value the database may send as a string.
- **`typecheck`**: includes `noUnusedLocals` and `noUnusedParameters`. Delete what's unused.
- **`knip`**: unused files, exports, dependencies and scripts. Delete them, or un-export what only its own file uses. `knip.config.ts` holds only what knip can't see, each with its reason.
- **`dupes`**: jscpd over the source and script folders (`.jscpd.json`). Fold the copies into one shared function or component, with an option for any difference. Don't raise the thresholds or exclude files.
- **`boundaries`**: imports that cross the lines in `scripts/boundaries.ts`. Move what both sides need to where both may import it.
- **`check:db`**: migrates, regenerates the query types and fails if they differ from the committed ones (stage what `pnpm db:types` writes), then runs every test.

The pre-commit hook lints and formats staged files. Never skip it with `--no-verify`: fix what it reports.

**The database.** Server tests that need Postgres use `describeWithDatabase`, and **without `DATABASE_URL` they're skipped, not failed**: a green run without a database says nothing about them. Run them before every push that touches `apps/server`, SQL or migrations, and say in the pull request that you did. Each test file creates and drops its own database, so the user needs `CREATEDB`. Never point `DATABASE_URL` at the hosted database.

**The other CI jobs.** `e2e` (`pnpm --filter web test:e2e`, Playwright, needs the database) for any change to what players click through. `image` (builds and boots `apps/server/Dockerfile`) for a new package, file or setting the server needs. Run their steps from `ci.yml`.

## Pull requests

- One branch and one pull request per issue, off `main`, with `Closes #N` (or `Part of #N`). Fill in `.github/pull_request_template.md`, and list which checks you ran.
- Vercel builds a preview of the web app for each pull request, against the production API. It needs a Vercel login, so the owner checks UI changes there: say what to look at.
- `main` is production: merging deploys the API to Fly and the web app to Vercel.
- When an issue's scope changes, update the issue.
- **Another agent's or session's report that checks pass is a claim.** Before merging its work, check out its branch, run `pnpm check` with a database (and `e2e` when it applies), and read its diff.

## Layout and naming

`docs/development.md` maps the folders. The rules behind them:

- `@draft/api`, `@draft/game` and `@draft/festival` run in the browser: no Node APIs. `@draft/game` holds rules that need no database and knows no theme. The festival's vocabulary (genres, decades, Deezer links) lives in `@draft/festival`. `@draft/catalog` is Node tooling the web app never imports.
- Server: `services.ts` builds every service once, for the HTTP app and the room server. A domain folder (`rooms/`, `voting/` and so on) imports only itself, `shared/` and `db/`. Fastify stays in `http/`.
- Web: `lib/` is grouped by concern (`api/`, `rooms/`, `voting/`…), and components by feature under `lib/components/`. Pages render; state merged from the server and the socket lives in a store with unit tests, like `lib/rooms/room.svelte.ts`.
- Name a folder or file for what it holds. No dumping grounds (`utils`, `helpers`, `misc`, `common`).
- `#lib/*` imports need the file extension, as in `#lib/api/endpoints.ts`.

## Rules across modules

Each rule has one home. Reuse it, and extend it there when it falls short.

- **Search before writing.** Grep for an existing function or component before adding one. A near-copy gets an option on the shared piece, not a copy of its own.
- **Split a module past about 500 lines** by what each part is.
- **Delete one-off scripts once they've run**, in the same change or right after. A dropped table gets a migration with a working down.
- **Dates and numbers** go through `lib/format.ts`, which fixes the locale and the time zone.
- **Every visible control** goes through the shared primitives in `lib/components/ui/`.
- **Player-facing error text** lives in `codeMessage` (`lib/errors.ts`). Error codes live in `ERROR_STATUS` in `@draft/api`, shared by HTTP and the socket.
- **Names** go through `DisplayNameSchema`.
- **The guest token** is only read and written through `lib/api/guest.ts`. Pass `renewToken` the token the API rejected.
- **Routes** validate with `parse` (`http/validate.ts`), answer errors with `sendError` or `errorSender` (`http/errors.ts`), and every route players write through has a rate limit from `http/rate-limit.ts` (admin routes excepted).
- **When voting ends** is the database's `voting_ended_at(rooms)`, read through `db/voting-window.ts`. Stored settings are read with `readSettings`. Whether to trust Fly's proxy comes from `BEHIND_FLY_PROXY`, never `NODE_ENV`.
- **Email** is sent with the `SendMail` that `services.ts` builds (`shared/mail.ts`), and its links are built on `WEB_URL`, never on the request.
- **Deezer, Last.fm and MusicBrainz** are called through `@draft/catalog`'s clients, spaced by `@draft/catalog/spaced`.
- **Tests:** rules at the service level, and route tests only for what HTTP adds. End-to-end tests set up with `e2e/helpers.ts` and click only through what they test.

## Comments and docs

- Comments say why, not what, in a line or two. No history ("now", "used to", "no longer", "new"), and no counts of callers or files.
- Point at the file that holds a fact rather than copying it: scripts in `package.json`, variables in `.env.example`, CI in `ci.yml`, the game's numbers in `packages/game`. No numbers that change on their own.
- A reason goes beside what it explains: in the config, or in a comment on the code.
- Renaming or moving something means updating every doc that names it in the same change: search `README.md`, `AGENTS.md`, `docs/` and `.claude/skills/`.
- `README.md` and `docs/` aren't logs: update the section a change affects. Theme-specific detail goes in its own doc, like `docs/festival.md`.

## Gotchas

- **SvelteKit 3:** config is in `apps/web/vite.config.ts`. Environment variables are declared in `apps/web/src/env.ts` and imported from `$app/env/public`. Internal links go through `resolve()` from `$app/paths`.
- **One API machine:** rooms and timers live in memory, so the API runs on exactly one Fly machine. Deploys by hand need `--ha=false`.
- **Cloud sessions:**
  - Docker's daemon isn't running: start `dockerd` in the background first. If Docker Hub answers 429, pull `mirror.gcr.io/library/<image>:<tag>` and `docker tag` it with the name `docker-compose.yml` uses.
  - The shadcn-svelte CLI fails through the proxy on Node 26: run it with Node 22 first on `PATH` (`PATH=/opt/node22/bin:$PATH pnpm --filter web ui:add …`), in a terminal.
  - MusicBrainz refuses most requests from the shared IP: test the years lookup on a few artists, and leave full backfills to the owner's machine.
  - There's no Fly access: deploys go through CI.
- **Secrets:** never in the repo or in chat. The owner sets Fly secrets and Vercel variables.
