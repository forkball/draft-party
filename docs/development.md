# Development

What each part is built with and where it runs is in the [README](../README.md#what-its-built-on).

## Getting started

You need **Node** of the major version in `.nvmrc` (installs fail on others), **pnpm** (pinned in `package.json`, provided by Corepack) and **Docker**, for the local database.

```sh
nvm install                # the Node version in .nvmrc
npm install -g corepack    # Node 25 and later no longer bundle it
corepack enable            # `pnpm` now runs the pinned version
pnpm install               # also installs the pre-commit hook (see AGENTS.md)
cp .env.example .env       # DATABASE_URL for the API, PUBLIC_API_URL for the web app
pnpm db:up                 # Postgres in Docker (docker-compose.yml)
pnpm db:migrate            # create the tables
pnpm --filter server dev   # API at http://localhost:8080/health
pnpm --filter web dev      # web app at http://localhost:5173
```

## Project layout

| Folder      | What goes there                                                                           |
| ----------- | ----------------------------------------------------------------------------------------- |
| `apps/`     | Things that run or get deployed: `server`, `web`                                          |
| `packages/` | Libraries the apps import, named `@draft/<name>`: `api`, `catalog`, `festival` and `game` |

Apps may import packages, and packages may import each other. Packages never import apps, and apps never import each other.

| Package           | What it holds                                                                                                                                       | Runs in                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `@draft/api`      | The HTTP and room-server contract: Zod schemas and the types both apps share                                                                        | The browser and server |
| `@draft/game`     | The draft and vote rules, with no I/O                                                                                                               | The browser and server |
| `@draft/festival` | The music festival theme's vocabulary that players see: its genres and decades, and Deezer artist links. `@draft/api` builds room settings from it  | The browser and server |
| `@draft/catalog`  | The festival's artist catalog: `artists.yml`, the YAML source, the Last.fm, Deezer and MusicBrainz clients the server calls, and the import scripts | The server only        |

`@draft/api` depends on `@draft/game` and `@draft/festival`, never on `@draft/catalog`, so the web app doesn't bundle the catalog's tooling.

**Shared packages have no build step.** Their `exports` point at `src/index.ts`, and each app's tooling compiles them. A new package needs:

- a `package.json` named `@draft/<name>`, with `"exports": { ".": "./src/index.ts" }`. Dependencies that other packages also use (`typescript`, `vitest`, `zod`, `@types/node`) take their version from the workspace catalog: write `"catalog:"` instead of a version, and change the version once, in `pnpm-workspace.yaml`
- a `tsconfig.json` that extends `../../tsconfig.base.json`
- a `vitest.config.ts` using `defineProject`, if it has tests
- to be added to apps as a **dev dependency** (`"@draft/<name>": "workspace:*"`). The app's build bundles it, so it shouldn't be installed in the production image.

**`@draft/api`, `@draft/festival` and `@draft/game` run in the browser and on the server**, so their source can't use Node or DOM APIs. Their `tsconfig.json` covers only `src`, without the tests, and has no Node types (`"types": []`) and no DOM lib, so `process`, `Buffer` or `document` fail the typecheck. ESLint blocks Node imports in their `src`. The tests and `vitest.config.ts` have their own `tsconfig.test.json`, because Vitest's types bring in Node's, and types are global to a TypeScript program. The `typecheck` script runs both. `@draft/catalog` is server-only and keeps Node types.

**Inside `apps/server/src`**, the API is split by whether code knows about HTTP:

| Path                                                                                               | What it holds                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `services.ts`                                                                                      | `createServices(config)`: the pool, guest tokens, origin check, catalog, account, artist, room and voting services, room events, live rooms, the draft store and the clock and scheduler, created once                                  |
| `auth/`, `accounts/`, `rooms/`, `voting/`, `results/`, `history/`, `artists/`, `db/`, `origins.ts` | The rules and the data, as plain functions. They never import Fastify, so the room server can use them too. `db/rooms.ts` holds what several of them read of a room: its row, its stored settings (`readSettings`) and `withLockedRoom` |
| `shared/`                                                                                          | Helpers every domain uses and none owns, like `Result` with `ok` and `fail`, so domains don't import them from each other                                                                                                               |
| `live/`                                                                                            | Running drafts: `LiveRoom` (`room.ts`), the registry, the draft store (`store.ts`), and `toDraftView`, which decides what players see of a draft                                                                                        |
| `socket/`                                                                                          | The room server (Socket.IO): auth, `room:join`, `room:start`, the draft actions, lobby updates, presence and draft updates                                                                                                              |
| `http/`                                                                                            | The Fastify app (`buildApp(services)`), auth preHandlers, rate limits, error replies and the routes (`http/routes/`)                                                                                                                    |
| `index.ts`                                                                                         | Creates the services, checks the catalog, builds the app, listens, and on shutdown closes the app before the services                                                                                                                   |
| `test/`                                                                                            | Test helpers, such as `database.ts` (a database per test file), `http.ts` (`buildTestApp`), `time.ts` (a fake clock and scheduler) and `voting.ts` (`finishDraft`, which moves a room to voting without playing the draft)              |

ESLint is type-aware (typescript-eslint's `projectService` and its type-checked rules), so a promise nobody awaits or handles fails the lint, which makes `pnpm lint` several times slower than a syntax-only lint. Which rules are off, and why, is in `eslint.config.ts`.

A lint rule keeps `fastify` imports inside `http/` (and test helpers). Route plugins get the services and the HTTP pieces as their options (`RouteDeps`). `buildApp` also attaches the room server to Fastify's HTTP server, so both share one port.

**Inside `apps/web/src/lib`**, code is grouped by concern, with tests next to the files they cover. Import it with the `#lib/*` alias and the file extension, as in `#lib/api/endpoints.ts`.

| Path                                  | What it holds                                                                                                                                   |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `api/`                                | Talking to the HTTP API: the client (`client.ts`), a function per endpoint (`endpoints.ts`), the guest token and the API URL check              |
| `session/`                            | State about the person using the browser: their account, display name, the room to go back to after signing in, and the site header             |
| `rooms/`                              | Room labels and settings: status and settings labels, changed-settings diffs and counting what a choice of genres and decades has               |
| `draft/`                              | What the draft screen shows: the view's rules, bid messages and feedback text, and the `/dev/draft` sandbox                                     |
| `voting/`, `results/`                 | The vote page's state, ballot helpers, and loading the results and building their meta tags                                                     |
| `artists/`, `samples/`                | Searching the catalog in the suggestion form, and the player for artist samples                                                                 |
| `display/`                            | A shared display's state: the room and draft from the room server, the current lot's bids, and whether the sound is on                          |
| `server/`                             | The web server's JSON logs. Server only                                                                                                         |
| `errors.ts`, `format.ts`, `toggle.ts` | Player-facing error messages for any API or room-server error, the pinned date and number formatter, and adding or removing a value from a list |
| `diagnostics/`                        | What the error page's "For nerds" section shows, redacted                                                                                       |
| `components/`                         | Svelte components, a folder per feature, with the shared controls under `components/ui/` (see [UI components](#ui-components))                  |
| `live/`                               | The room server connection: the socket, `LiveRoom`, the draft's actions and the clock offset                                                    |
| `forms/`                              | What forms share: whether the page has hydrated, and a request's busy and error state                                                           |
| `fixtures/`                           | Test data and stand-ins: rooms, results, a played draft, a fake socket and SvelteKit's `$app` modules                                           |

## Commands

| Command             | What it does                                           |
| ------------------- | ------------------------------------------------------ |
| `pnpm dev`          | Runs every app in watch mode                           |
| `pnpm check`        | Everything CI's lint and test jobs run (see AGENTS.md) |
| `pnpm test`         | Runs all tests (`pnpm test:watch` to rerun on save)    |
| `pnpm lint`         | ESLint, with type information                          |
| `pnpm format`       | Fixes formatting (Prettier)                            |
| `pnpm format:check` | Checks formatting without changing files               |
| `pnpm typecheck`    | Type-checks every app and package                      |
| `pnpm build`        | Builds every app                                       |

For one app or package, filter by name: `pnpm --filter server test`.

`pnpm --filter web test:e2e` runs the end-to-end tests (`apps/web/e2e/`) in Chromium with Playwright. It starts the API and the web app against the database in `DATABASE_URL` (or `.env`), or reuses ones already running. The API it starts differs from the usual in two ways. Every browser a test opens is a new guest, so it allows 100 new guests per IP per minute (`GUEST_RATE_LIMIT`) instead of 10. And the break between lots is half a second (`LOT_BREAK_MS`) instead of 3, so a whole draft takes seconds. Tests that need a finished draft play it over the room server with `playDraft` in `e2e/helpers.ts`, rather than clicking through every lot. An API that's already running keeps its own settings: running the tests several times in a row against `pnpm dev`'s API gets rate limited. Restarting the API resets the limits. To add a dependency: `pnpm --filter server add <pkg>` (with `-D` if it's only needed in development).

## Database

The API talks to Postgres with [`pg`](https://node-postgres.com) and hand-written SQL. There's no ORM, and Supabase is only the host: no Supabase client libraries. Locally, and in CI, it's a `postgres:17` container, the same version as Supabase.

| Command                        | What it does                                                   |
| ------------------------------ | -------------------------------------------------------------- |
| `pnpm db:up`                   | Starts the local database (`docker-compose.yml`, port 55432)   |
| `pnpm db:down`                 | Stops it. Data is kept in a Docker volume                      |
| `pnpm db:migrate`              | Applies new migrations                                         |
| `pnpm db:migrate:down`         | Reverts the last migration                                     |
| `pnpm db:migration:new <name>` | Creates an empty SQL migration                                 |
| `pnpm db:types`                | Regenerates query types from the SQL files and the live schema |

All of them read `DATABASE_URL` from `.env`. **Never point it at the hosted database.**

**Migrations** are plain SQL files in `apps/server/db/migrations/`, run by [node-pg-migrate](https://salsita.github.io/node-pg-migrate/). Each file has an `-- Up Migration` and a `-- Down Migration` section. Never edit a migration that's on `main`: add a new one. Migrations take an advisory lock, so two migrators can't apply the same one twice. Every new table needs `enable row level security`, like the existing ones (see [Supabase's Data API](#supabases-data-api)).

**Queries** live in `apps/server/src/db/queries/*.sql`, one name per query:

```sql
/* @name FindRoomByCode */
SELECT id, code, status FROM rooms WHERE code = :code!;
```

`pnpm db:types` runs [PgTyped](https://pgtyped.dev) against the migrated local database and writes a typed function next to each file (`rooms.queries.ts`, committed, never edited by hand). Call it with the pool: `await findRoomByCode.run({ code }, pool)`. Rows keep the database's snake_case column names. `int8` and `numeric` come back as numbers, not strings. CI regenerates the types and fails if they differ from the committed ones, so a renamed column breaks the build instead of production.

To add a query: write it in a `.sql` file, run `pnpm db:migrate` if the schema changed, then `pnpm db:types`.

**Tests** that need the database create their own: a test run migrates one template database, and each test file gets a fresh copy of it (`useTestDatabase()` in `apps/server/src/test/database.ts`), which is dropped afterwards. They use the server `DATABASE_URL` points at, and never touch the database it names. Without `DATABASE_URL`, they're skipped with a message. CI always runs them.

Test each rule where it lives. The lobby rules (who can join, leave or change settings, and when) are tested against the room service (`src/rooms/service.test.ts`), so the room server can rely on them too. The voting rules are tested against the voting service (`src/voting/service.test.ts`). Route tests (`src/http/routes/`) cover what HTTP adds: parsing and validation, auth, rate limits, the status and message each error maps to, and the response shapes.

### Supabase's Data API

Supabase serves the `public` schema over a REST API to the `anon` and `authenticated` roles. Only our API may touch the database, so the **Data API is turned off** in the Supabase project settings. As a backstop, migrations enable row-level security with no policies on every table, and revoke all privileges from those two roles when they exist (they don't on plain Postgres).

## Guest identity and accounts

Everyone starts as a guest. The first time a browser calls the API, it gets a **guest token** from `POST /api/guests`: a JWT signed with `GUEST_TOKEN_SECRET`, whose `sub` is a new **player ID**, valid for a year. The web app keeps it in `localStorage` (`apps/web/src/lib/api/guest.ts`) and sends it as `Authorization: Bearer <token>`. When the API rejects it with a 401, the web app gets a new one and retries once. The retry says which token was rejected, so a late 401 for a token that has already been replaced (by this tab or another one) reuses the newer token instead of minting a second guest.

On the API, a route that needs a player adds `preHandler: auth` (see `apps/server/src/http/routes/accounts.ts`), and reads the player with `requirePlayer(request)`. `request.signedIn` says whether the token is an account's. Tokens aren't stored anywhere, and they're never logged.

**Accounts** let a player be the same player on any device. They sign up with a **username** (3–16 letters, numbers, `.`, `_` or `-`, unique ignoring case), an **email** and a **password** (at least 8 characters), and sign in with the username or the email. The email isn't verified: it's where a forgotten password's reset link goes.

- **Signing up** (`POST /api/auth/sign-up`, with the guest token) creates the account with the **guest's player ID**, so their rooms and lineups come with them, without moving any data. A player who's already signed in gets a new player ID instead.
- **Signing in** (`POST /api/auth/sign-in`) works without a token. With a guest token, whose player isn't an account, the guest's rooms in the **lobby** or **finished** (voting or closed) move to the account's player ID, in one transaction (`keepGuestRooms` in `apps/server/src/accounts/service.ts`). Each room moves whole: the seat and lineup (`lineup_picks` follows its seat with `on update cascade`), ownership, the guest's ballots and abstentions, the guest's player ID in everyone's rankings, and in the draft's `room_state` and `room_events`. The guest's artist suggestions stay with the guest. If the move fails, the sign-in still succeeds: the rooms stay with the guest, the failure is logged with both player IDs, and the response says `guestRoomsMoved: false`, so the sign-in page tells the player (retrying is #127). Some rooms stay with the guest:
  - Rooms mid-draft, because the room server holds those in memory by player ID.

  A room the guest hosts from its shared display, without a seat, moves like one they play in.
  - Rooms the account is already in, as a player or as a voter: two seats or two ballots don't merge into one, and a player's ballot gives their own lineup no points. That includes the guest's crowd ballot in a room the account plays in.

  After the move, each lobby room that moved is announced as changed, so the room server pushes it to its players and drops any connection still open as the old guest. A lobby change or a draft starting at the same time is ordered by the room's row lock: a draft that starts first keeps its room with the guest.

  A bad token, or an account's, is ignored rather than refused, so the browser keeps its guest.

- **Saving a draft:** a guest who played in a room sees **Save this draft**, the footer of the vote page's card, once they've voted or abstained (or once there's nothing left to vote on: voting closed, or their head-to-head opponent conceded), linking to `/sign-up?room=<code>` and `/sign-in?room=<code>`, since both keep the draft. After either, the web app goes back to that room's vote page (`#lib/session/return-room.ts`), and the links between the two pages keep `?room=`. It takes only a room code, not a path, so the link can't send anyone off the site.
- Both answer with an **account token**: the same JWT, with `typ: "user"`, valid for 90 days, which replaces the guest token in `localStorage`. Tokens can't be revoked, which is why they don't last a year. Signing out forgets the token and gets a new guest, sending the account token along to `POST /api/guests`. That guest's token then carries `out`, the account's player ID, signed in so it can't be edited off. It can't vote with the crowd in the rooms that player plays in: the ballot says `signedOutPlayer: true`, the vote page offers signing back in instead, and a crowd ballot gets `not_eligible`. A private window, another browser or another device is a stranger again.
- `GET /api/me` returns `{ playerId, account }`, where `account` (`{ username, email, displayName, color, isAdmin }`) is only looked up for an account token: guest tokens never touch the database. The display name pre-fills the room forms, and the color is the one creating or joining a room asks for.

**Passwords** are hashed with scrypt (`apps/server/src/accounts/password.ts`), stored as `scrypt$N=…,r=…,p=…$<salt>$<key>`. The parameters travel with the hash, so the cost can be raised later: a sign-in rehashes a password made at a lower cost. Each hash takes 64 MiB, and they run one at a time, so a burst of sign-ins can't run the machine out of memory. Tests use a lower cost. A sign-in that names no account still checks a decoy hash, so it takes as long as a wrong password and doesn't reveal which usernames exist. A wrong password is a **400**, not a 401: the web app reads a 401 as its own token being rejected, and would swap the player's guest for a new one.

**Forgotten passwords** reset with an emailed link. `/sign-in` links to `/forgot-password`, which takes the username or email and calls `POST /api/auth/forgot-password`. It answers 202 without waiting for the account lookup, and the page says the same whatever was typed, so neither the answer nor its timing tells anyone which addresses have accounts. If the login names an account, `apps/server/src/accounts/password-reset.ts` stores the SHA-256 of a random token in `password_reset_tokens` and emails a link to `/reset-password?token=…` on `WEB_URL`, a fixed origin rather than one read off the request, so a forged header can't send someone's token to another site. Only so many links go to one account an hour (`apps/server/src/accounts/reset-tokens.ts`, with how long a link lasts). The page checks the link first (`POST /api/auth/reset-password/check`), and offers a new one if it's used, expired or unknown, which all answer `reset_link_expired`. Otherwise `POST /api/auth/reset-password` spends the link, sets the password, spends any other link still out for the account, and signs in, bringing the guest's rooms like signing in does. Tokens travel in request bodies, never API URLs, so they stay out of the request log, and the reset page sends no referrer.

Email goes through Resend (`apps/server/src/shared/mail.ts`). Without `RESEND_API_KEY` nothing is sent: in development the email, link and all, is logged instead, so the flow can be followed locally. Account tokens can't be revoked, so a reset doesn't sign out other devices.

Every error response has the same shape: `{ "error": { "code": "unauthorized", "message": "…" } }`. The codes, with their statuses, are one list in `@draft/api` (`ERROR_STATUS` in `packages/api/src/errors.ts`), shared with the room server's socket. The `message` is for API callers: each code has one (`ERROR_MESSAGES` in `apps/server/src/http/errors.ts`), and a route replaces it only to say more, like which field failed validation. The web app never shows it.

## HTTP API

Everything before the draft starts is plain HTTP, and so are the artist catalog and signing in. The request schemas, response types and error codes live in `packages/api` (`@draft/api`): the API validates requests with the schemas, and the web app imports the types.

| Endpoint                                  | Token    | What it does                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/rooms`                         | Required | Creates a room (`{ displayName?, color?, settings? }`). The creator is owner and first player, with the color they ask for, or the first. Without `displayName`, the creator owns the room without a seat, hosting it from its shared display, which is turned on                                                    |
| `GET /api/rooms/:code`                    | Optional | The room. With a token, `you` says whether you've joined and whether you're the owner                                                                                                                                                                                                                                |
| `GET /api/me/rooms`                       | Required | The rooms you're in or host that aren't closed, most recent first, at most 20. `hosting` marks a room you own without a seat                                                                                                                                                                                         |
| `GET /api/lobbies`                        | None     | Public rooms in the lobby with a free seat, newest first, at most 20                                                                                                                                                                                                                                                 |
| `POST /api/rooms/:code/players`           | Required | Joins the lobby (`{ displayName, color? }`), with the color asked for, or the first free one when someone has it. Joining a room you're already in changes nothing                                                                                                                                                   |
| `PATCH /api/rooms/:code/players/me`       | Required | Sets whether you're ready and your color (`{ ready?, color? }`, at least one). Lobby only. A settings change clears everyone's ready; a color change doesn't                                                                                                                                                         |
| `DELETE /api/rooms/:code/players/me`      | Required | Leaves the lobby. The owner can't leave                                                                                                                                                                                                                                                                              |
| `PATCH /api/rooms/:code/settings`         | Required | Changes some settings. Owner only, lobby only. An owner without a seat can't turn the shared display off                                                                                                                                                                                                             |
| `DELETE /api/rooms/:code`                 | Required | Deletes the room and its players, cancelling the draft if it has started. Owner only, until the draft finishes                                                                                                                                                                                                       |
| `GET /api/artists`                        | None     | The catalog as `{ id, name, tier, genres }`, headliners first                                                                                                                                                                                                                                                        |
| `GET /api/artists/:id/sample`             | None     | `{ previewUrl, track, trackUrl, source, next }`: the preview of the artist's top track on Deezer or iTunes (`source`), and in `next` those of their next top tracks, to play in turn. Deezer's links expire within minutes (see [Samples](festival.md#samples)). 404 `no_sample`, 502 when the source doesn't answer |
| `GET /api/filters`                        | None     | `{ artists }`: every artist in the catalog as `{ genres, decades }`, without names, for the room settings to count what each choice of genres and decades has enough artists for                                                                                                                                     |
| `POST /api/artist-suggestions`            | Required | Saves a suggestion (see [Suggestions](festival.md#suggestions)). 10 per guest per hour                                                                                                                                                                                                                               |
| `GET /api/admin/artist-suggestions`       | Admin    | `?status=open` (the default), `accepted` or `declined`: that status's suggestions, newest first, at most 200. Accepted ones say whether their change is still in effect                                                                                                                                              |
| `PATCH /api/admin/artist-suggestions/:id` | Admin    | Sets a suggestion's status (`{ status, tier? }`), applying or undoing its catalog edit (see [Reviewing](festival.md#reviewing))                                                                                                                                                                                      |
| `GET /api/admin/artists`                  | Admin    | Every artist, in the catalog or not, as drafts use them (genres, tier, Deezer ID, popularity, decades, and their top tracks' decades), with the import's data and admins' decisions, and the genre list                                                                                                              |
| `GET /api/admin/artists/:id/edits`        | Admin    | An artist's edits, newest first (see [Editing artists](festival.md#editing-artists))                                                                                                                                                                                                                                 |
| `PATCH /api/admin/artists/:id`            | Admin    | Edits an artist (`{ name?, genres?, decades?, tier?, deezerId?, listed? }`), returning them as they end up                                                                                                                                                                                                           |
| `POST /api/admin/artists`                 | Admin    | Adds an artist (`{ name, tier? }`, where `name` can be a link to their Last.fm page), returning them. Without a tier, their Last.fm listeners set it, or it's `tier_required`                                                                                                                                        |
| `GET /api/me`                             | Required | `{ playerId, account }`. `account` is null for a guest                                                                                                                                                                                                                                                               |
| `PATCH /api/me`                           | Account  | Sets the display name and the color to ask for in rooms (`{ displayName?, color? }`, at least one; `null` clears one)                                                                                                                                                                                                |
| `GET /api/me/history`                     | Account  | Every room you drafted in, newest first, with who played and the vote's winners. See [Draft history](#draft-history)                                                                                                                                                                                                 |
| `POST /api/auth/sign-up`                  | Required | Turns the guest into an account (`{ username, email, password }`). 5 per guest per hour                                                                                                                                                                                                                              |
| `POST /api/auth/sign-in`                  | Optional | `{ login, password }`, where `login` is the username or email. Brings a guest token's lobby and finished rooms. 10 tries per account and 20 per IP per 15 minutes                                                                                                                                                    |
| `POST /api/auth/forgot-password`          | None     | `{ login }`. Emails a reset link if it names an account, and answers 202 either way. 5 per login and 10 per IP per hour                                                                                                                                                                                              |
| `POST /api/auth/reset-password/check`     | None     | `{ token }`. 204 if the link can be used, otherwise `reset_link_expired`. 30 per IP per 15 minutes                                                                                                                                                                                                                   |
| `POST /api/auth/reset-password`           | Optional | `{ token, password }`. Sets the password and answers like signing in, bringing a guest token's rooms. 10 per IP per 15 minutes                                                                                                                                                                                       |
| `POST /api/client-errors`                 | None     | Logs an error from a player's browser (`ClientErrorReport` in `@draft/api`) as a warning, `browser error reported`, and answers 204. 10 per IP per minute, 8 KB at most                                                                                                                                              |

| Error                  | Status | When                                                                                              |
| ---------------------- | ------ | ------------------------------------------------------------------------------------------------- |
| `validation_failed`    | 400    | A bad request body. The message names each bad field                                              |
| `invalid_credentials`  | 400    | A wrong username, email or password. The same for each, so it doesn't reveal which accounts exist |
| `reset_link_expired`   | 410    | A reset link that's used, expired or unknown                                                      |
| `unauthorized`         | 401    | A missing or invalid guest token                                                                  |
| `not_owner`            | 403    | Someone other than the owner changed settings or deleted the room                                 |
| `not_signed_in`        | 403    | A guest tried to change an account, or to review submissions                                      |
| `not_admin`            | 403    | An account that isn't an admin tried to review submissions                                        |
| `room_not_found`       | 404    | No room has that code                                                                             |
| `artist_not_found`     | 404    | A suggestion names an artist id that isn't in the catalog                                         |
| `suggestion_not_found` | 404    | An admin updated a suggestion that doesn't exist                                                  |
| `room_locked`          | 409    | The draft has started, so the lobby is closed                                                     |
| `room_full`            | 409    | The room already has as many players as its limit allows                                          |
| `already_in_room`      | 409    | Creating a room while you're in one, as owner or player, that's in the lobby or drafting          |
| `too_many_players`     | 409    | The owner set the player limit below how many have joined                                         |
| `too_few_artists`      | 409    | The room's genres and decades have too few artists for its player limit                           |
| `name_taken`           | 409    | Someone in the room has that name, ignoring case                                                  |
| `color_taken`          | 409    | Changing your color to one someone in the room has                                                |
| `owner_cannot_leave`   | 409    | The owner tried to leave                                                                          |
| `display_required`     | 409    | An owner hosting from the shared display, without a seat, tried to turn the display off           |
| `draft_finished`       | 409    | The owner tried to delete a room whose draft has finished                                         |
| `artist_exists`        | 409    | Adding an artist who's already in the catalog, or renaming one to another catalog artist's name   |
| `artist_changed`       | 409    | An admin's undo would lose a later change to the same artist                                      |
| `already_in_tier`      | 409    | A suggestion to move an artist to the tier they're already in                                     |
| `same_genres`          | 409    | A suggestion to give an artist the genres they already have                                       |
| `catalog_too_small`    | 409    | An admin's review would leave a catalog tier with too few artists for a full room                 |
| `tier_required`        | 409    | Adding an artist without a tier whom Last.fm doesn't know, so their listeners can't set one       |
| `username_taken`       | 409    | Signing up with a username someone has, ignoring case                                             |
| `email_taken`          | 409    | Signing up with an email that already has an account                                              |
| `rate_limited`         | 429    | Too many requests from one IP or player                                                           |

Room and voting routes are rate limited per minute. Writes count per player and per IP, since friends often share one: 10 per player for joining, leaving and deleting, 60 for settings and ready/color changes, and 30 for the voting controls (ballots are in [Voting](#voting-api)). Reads count per IP only, loosely enough for polling: 600 for a room (the page polls it every 3 seconds until its live connection is up), 240 for ballots, votes and results, and 120 for a player's room lists. The limits are in the route files.

Codes are case-insensitive in URLs. Joins and leaves lock the room's row, so two people can't both take the last seat. In `apps/server`, routes (`src/http/routes/`) validate requests and call the room service (`src/rooms/service.ts`), which applies the lobby rules and runs the queries. Its errors are in `src/rooms/errors.ts`. After each join, leave, ready or settings change, the service emits `roomChanged` on `services.roomEvents`, and the room server pushes the new room to its sockets.

## Results API

Once a draft finishes, `GET /api/rooms/:code/results` returns every lineup (a `ResultsResponse` from `@draft/api`, `src/results.ts`), with the genres and decades the room drafted from and the budget: each player's name, the name they gave their lineup (`lineupName`, or `null`), what they spent and have left, and their artists billed as on the poster, by tier and then by price paid, using `@draft/game`'s `compareBilling` (the same order as `lineupFor`). Players come in draft order. The token is optional: the lineups are visible to whoever can vote on them, so anyone in `link` and `public` rooms, and only the players in `players` rooms. The service is `apps/server/src/results/service.ts`.

| Error                | Status | When                                                       |
| -------------------- | ------ | ---------------------------------------------------------- |
| `not_a_player`       | 403    | Anyone but a player, in a room where only the players vote |
| `room_not_found`     | 404    | No room has that code                                      |
| `draft_not_finished` | 409    | The room is still in the lobby or drafting                 |

## Voting API

Once a draft finishes, the room moves to `voting`, and voting is plain HTTP too. The schemas and types are in `@draft/api` (`src/voting.ts`). The ballot checks and the tally are in `@draft/game` (see [Game rules](#game-rules)). The voting service (`apps/server/src/voting/service.ts`) decides who may vote and who sees what, and stores the ballots.

| Endpoint                             | Token    | What it does                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/rooms/:code/ballot`        | Optional | The server's clock (`serverNow`), the format, the window, the lineups (by festival name or label, with `anonymous`, while names are hidden from you), and for you: how you'd vote (`player`, `crowd` or `null`), what you rank, your ballot, whether you abstained, whether your opponent conceded, whether this browser signed out of a player here |
| `POST /api/rooms/:code/ballot`       | Required | Casts your ballot (`{ ranking }`: player IDs, best first; one for head-to-head, the top 3 in a big room). Final. Replaces your abstention                                                                                                                                                                                                            |
| `POST /api/rooms/:code/abstention`   | Required | Abstains: **204**. Final. Players only, before they've voted, while voting is open. Abstaining again changes nothing                                                                                                                                                                                                                                 |
| `GET /api/rooms/:code/votes`         | Optional | The ballot count, and the tally for those who may see it, with `final`                                                                                                                                                                                                                                                                               |
| `PATCH /api/rooms/:code/voting`      | Required | Changes `{ audience?, windowHours? }`. Owner only, while voting is open                                                                                                                                                                                                                                                                              |
| `PATCH /api/rooms/:code/lineups/me`  | Required | Names your lineup, `{ lineupName }` (`LineupNameSchema`, or `null` to skip), and returns it as stored. Players only (`not_a_player`), while naming is open (`naming_closed`). In the results service                                                                                                                                                 |
| `POST /api/rooms/:code/voting/close` | Required | Ends voting now. Owner only, while voting is open                                                                                                                                                                                                                                                                                                    |
| `GET /api/me/results`                | Required | Your rooms whose vote ended in the past week, most recently ended first, at most 5, each with the winners' names and whether you won                                                                                                                                                                                                                 |

`GET /votes` returns the `tally`, counting every ballot together, to anyone who has voted (crowd voters included), to players who have abstained or whose head-to-head opponent conceded, while voting is open, and to everyone once it closes. Everyone else gets `tally: null` and the count. The tally has the `standings` (score, spend and `places` per lineup, best first: `places[0]` is how many ballots put it 1st), the `winners` and the `tiebreak` (`none`, `spend` or `shared`).

**Hidden names:** while voting is open, anyone who isn't a player in the room gets the lineups without names, from the ballot, the results (`GET /api/rooms/:code/results`) and the room (`GET /api/rooms/:code`) alike. Each `displayName` is the lineup's own name, or else a label like "Lineup A" (lettered among the unnamed lineups), `lineupName` and `color` are `null`, the lineups come in label order, and the ballot and the results say `anonymous: true`. The rule and the labels are `hidesNames` and `anonymize` in `@draft/game`; the order is seeded with the room's ID, so it's the same on every request. The room server's own updates only go to players, so they keep the names. The vote and results pages render on the server without a token, so they start without names, and a player's browser then loads the names with its own token.

**Closed** means the owner closed voting early, or the window ran out. The API works this out whenever it checks, so nothing runs when the window ends: a room whose window has run out reads as `closed` everywhere, even though its row still says `voting`. The window is stored as `rooms.voting_closes_at`, set when the draft completes and moved when the owner changes the window, which always counts from when voting opens (`rooms.voting_opens_at`, see Naming below). A shorter window that has already run out ends voting at once. Closing early sets `rooms.voting_closed_at`, which a constraint requires on every `closed` row.

The rule lives in one place: the database function `voting_ended_at(rooms)`, which gives `voting_closed_at`, or else `voting_closes_at`. Voting is closed once that time has passed. Every query that needs the rule calls the function, and the server reads its result rather than working it out from the columns. `apps/server/src/db/voting-window.test.ts` checks that the queries and the server agree.

**Naming:** between the draft and the vote, the players name their lineups. When the draft completes, `rooms.voting_opens_at` is set `NAMING_SEC` (`@draft/game`) later, and the window counts from it. Like closing, it's worked out whenever the API checks: before it, the ballot's `voting.naming` is true and ballots and abstentions get `naming_open`. Each name is stored in `room_players.lineup_name`, and `named_at` marks a player who saved or skipped; once every player has, `nameLineup` (in the results service) moves `voting_opens_at` and the window to now. Names come with each lineup on the ballot and the results, names hidden or not: `anonymize` keeps them. Naming emits `votesChanged`, so the vote page reads the ballot again.

After each ballot, abstention or owner's change is committed, the voting service emits `votesChanged` on `services.roomEvents`, and the room server sends `voting:changed` to the vote's watchers (see [Room server](#room-server)).

Ballots are stored in `ballots`, whose primary key is `(room_id, voter_player_id)`, so each voter has one ballot even if two submissions race. Submitting also locks the room's row, so a ballot and the owner closing voting can't interleave. Ballot submissions are limited to 20 a minute per IP and 5 per guest. Abstentions are stored in `abstentions`, keyed by `(room_id, player_id)`. Both lock the room's row, so a ballot and an abstention from the same player can't both get in.

| Error                | Status | When                                                                                                       |
| -------------------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| `own_lineup`         | 400    | A player's head-to-head vote or top 3 includes their own lineup                                            |
| `incomplete_ranking` | 400    | A ranking with lineups missing, repeated or not in the room                                                |
| `not_eligible`       | 403    | An outsider voting when only the players vote, or abstaining, or a signed-out player voting with the crowd |
| `not_owner`          | 403    | Someone other than the owner changed or closed voting                                                      |
| `voting_not_open`    | 409    | The room is still in the lobby or drafting                                                                 |
| `already_voted`      | 409    | A second ballot from the same voter, or abstaining after voting                                            |
| `already_abstained`  | 409    | A ballot from a player who abstained                                                                       |
| `opponent_conceded`  | 409    | A head-to-head player voting or abstaining after their opponent conceded                                   |
| `voting_closed`      | 409    | Voting, or changing it, after it closed                                                                    |
| `naming_open`        | 409    | Voting or abstaining while the players are still naming their lineups                                      |
| `naming_closed`      | 409    | Naming a lineup once voting has opened                                                                     |

## Draft history

`GET /api/me/history` (a `HistoryResponse` from `@draft/api`, `src/history.ts`) is the signed-in player's record, shown under **Your drafts** on `/account`. A guest gets `not_signed_in`: their rooms only live on one device, where the home page already lists them. The service is `apps/server/src/history/service.ts`.

- **Rooms:** every room the player drafted in, newest draft first, with the date the draft finished, everyone's names in draft order, and the player's own name. A cancelled draft deletes its room, so it never shows. The page shows each room as one card linked to its voting page, which has the lineups.
- **Place:** once a room's vote has ended (see [When voting ends](game.md#when-voting-ends)), each room says where the player's lineup finished in the vote, and whether another lineup shares that place. Lineups are ranked by votes, then by who spent less, so lineups level on both share a place. While voting is open, it's `null`, so a win can't be taken back. With no ballots, spend alone decides, the same as on the home page. The card shows only the place ("1st", "Tied for 1st", "3rd"), or "Voting open".
- **Visibility:** whether the room was public or private, shown as an icon beside its code.
- **Genres and decades:** what the room drafted from, each empty when it drafted from any (as in the results). The card shows them as pills after the visibility icon, the same as the room's genres elsewhere: the decades first, then the genres, "Any genre" when it picked neither, and up to two pills and a "+N" pill for the rest. A pill that doesn't fit whole on a narrow screen joins the count, and the full list is in a tooltip, so every card stays two lines.
- **Totals:** finished drafts, and wins: rooms where the player placed 1st, alone or tied.
- **Cost:** three queries per request, one for each kind of row (rooms, lineups, the players' ballots), however many rooms the player has.

## Room server

Everything live goes over [Socket.IO](https://socket.io), on the API's own port: lobby updates, who's online, the draft, and changes to the vote. The event maps, payload schemas and the draft view are in `@draft/api` (`src/socket.ts` and `src/draft.ts`), so the server and the web app share them. The server is `apps/server/src/socket/server.ts`.

**Connecting:** clients pass their guest token as `auth: { token }`. A missing or bad token fails with `connect_error` and the message `unauthorized`. The origin must pass the same check as CORS (`ALLOWED_ORIGINS` and `ALLOWED_ORIGIN_PATTERN`), on WebSockets too, so a request with no `Origin` header is rejected.

**Client → server:** every event takes a payload and an acknowledgement. The server validates the payload and always answers, with `{ ok: true, … }` or `{ ok: false, code }`.

| Event                             | Who        | Acknowledgement                                                                                 |
| --------------------------------- | ---------- | ----------------------------------------------------------------------------------------------- |
| `room:join { code }`              | Players    | `{ room, draft, connectedPlayerIds }`. `draft` is a `DraftSnapshot` while drafting, else `null` |
| `room:display { code }`           | Anyone     | The same as `room:join`, for a shared display (see below)                                       |
| `room:start { code }`             | Room owner | `{}`. Everyone in the room then gets `draft:started`                                            |
| `draft:setOffer { code, amount }` | The opener | `{}`. The offer field, sent as they type                                                        |
| `draft:open { code, amount }`     | The opener | `{}`. Opens the lot at `amount`                                                                 |
| `draft:bid { code, amount }`      | Players    | `{}`. A bid on the current lot                                                                  |
| `draft:pass { code }`             | Players    | `{}`. Sits out the rest of the current lot                                                      |
| `draft:skip { code }`             | Players    | `{}`. The opener passes on opening, so the next player opens instead                            |
| `voting:watch { code }`           | Anyone     | `{}`. Subscribes to the room's `voting:changed`, once its draft has finished                    |

`room:join` subscribes the socket to the room's events, and `voting:watch` to its vote's. Clients call them again after reconnecting. Anyone can watch a vote, as anyone can read its ballot counts over HTTP, so a vote has its own Socket.IO room, apart from the players'.

**Server → client,** to every socket that joined the room:

| Event                                               | When                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------------------- |
| `room:updated { room }`                             | A join, leave, ready or settings change (the service's `roomChanged`)        |
| `room:deleted { code }`                             | The owner deleted the room, or cancelled its draft. Nothing more comes       |
| `presence { code, connectedPlayerIds }`             | A player's first socket joins the room, or their last one disconnects        |
| `draft:started { room, draft }`                     | The draft started. `draft` is each player's own `DraftSnapshot`              |
| `draft:update { version, view, events, serverNow }` | After every saved change to the draft: an action, or a countdown running out |
| `voting:changed { code }`                           | To the vote's watchers, after a ballot, an abstention or an owner's change   |

A player who leaves the lobby gets the `room:updated` that shows them gone, then nothing more from that room. Presence counts sockets per player, so a second tab doesn't announce them again. A disconnect only changes presence: the draft carries on.

| Error                | When                                                          |
| -------------------- | ------------------------------------------------------------- |
| `validation_failed`  | The payload doesn't match its schema                          |
| `room_not_found`     | No room has that code                                         |
| `not_a_player`       | `room:join` from someone who hasn't joined the room over HTTP |
| `display_off`        | `room:display` for a room drafting without a shared display   |
| `not_owner`          | `room:start` from anyone but the owner                        |
| `room_locked`        | `room:start` once the draft has started                       |
| `not_enough_players` | `room:start` with fewer than 2 players                        |
| `players_not_ready`  | `room:start` before every other player is ready               |
| `pool_too_small`     | A tier of the room's pool has too few artists for the players |
| `draft_not_running`  | A draft action for a room that's in the lobby, or voting      |
| `voting_not_open`    | `voting:watch` for a room that's in the lobby, or drafting    |
| `internal_error`     | Something unexpected failed, like the database                |

A draft action can also fail with any of the rules' reasons (`too_low`, `lot_closed`, … from `@draft/game`), or with `server_error` when saving it failed: nothing changed, and nobody was told it happened. The player is always the socket's guest: clients never send a player ID.

**Shared displays** (`room:display`) join a Socket.IO room of their own, apart from the players', so they have no presence and a player's room updates never reach them. Anyone with the code can join one, in the lobby, or while the room drafts with `settings.display` on; once the draft is over, they get its `room:updated` like the players. They see the room as `GET /api/rooms/:code` shows it to anyone (names hidden while voting is open), and the draft as nobody in particular: the view and events for no player, so never an opener's offer field. Each change to the draft is built once for all of a room's displays. A draft that starts without a display sends its displays a `room:updated`, then nothing more.

**Starting the draft** (`startDraft` in the room service) runs in one transaction, with the room's row locked, so two starts at once start it once: check the owner, the status, the player count and that everyone else is ready, load the catalog, call `startDraft` from `@draft/game` with a random 32-bit seed, then save the pool with its tiers (`room_artists`), each player's `draft_position` (1 is first in the draft order), `status = drafting` and `started_at`, the state as `room_state` version 1, and a `draftStarted` event holding the seed and options, so the draft can be replayed. After the commit, the room server adds a `LiveRoom` to `services.liveRooms` and sends `draft:started`.

**What players see:** never the `DraftState` itself. `toDraftView(code, state, viewerId)` (`src/live/view.ts`) builds a `DraftView`: the same field names, minus `rngState` and `pool`, which would let a client work out which artists come next, and minus `artists`, which never changes during a draft and is most of its size. It adds `artistsLeftByTier`, the number of artists left in each tier. The opener's in-progress offer (`lot.offerField`) is only in the opener's own view. A `DraftSnapshot` wraps a view with the state's `version`, the server's clock (`serverNow`, to correct countdowns) and `artists`, every artist's name and tier, which is only sent on join and at the start.

**Running the draft** (`LiveRoom`, `src/live/room.ts`): each room takes players' actions and its own countdown ticks **one at a time**, through one promise chain, so the first bid at an amount is the one that counts and an equal bid after it is `too_low`. Each step:

1. reads the clock (`now`) and calls `apply(state, action, now)`. A rejection is acknowledged with its reason, and nothing is saved.
2. **saves** in one transaction (`src/live/store.ts`): `room_state` moves to the next version, but only from the version it was made from; a `room_events` row holds the action, `now` and the events, so the draft can be replayed from the log; a `lineup_picks` row for each lot won; and when the draft completes, `status = voting`, `draft_completed_at`, `voting_opens_at` (after naming) and `ballot_format`, which the vote keeps to the end, so a change to `ballotFormat` leaves votes already held as they were.
3. swaps in the new state, sends `draft:update` to each socket in the room, re-arms the timer, and acknowledges.

If the save fails, the room keeps its old state, sends nothing, acknowledges `server_error` and logs the room code and version. A failed tick is retried a second later. A step never rejects: one that throws is logged as `draft step failed`, with the room code, version and action, acknowledged `server_error`, and retried a second later when a timer started it, so a draft never stalls on one bad tick.

**Slow steps** are logged as warnings, `slow draft step`, when a step takes `SLOW_DRAFT_STEP_MS` or more from being queued to being answered. The line has the room code, version, action and result, and where the time went: `queuedMs` behind earlier steps, `saveMs`, `broadcastMs` and `totalMs`. A step that was refused before saving has no `saveMs`. So when a draft feels laggy, `fly logs` shows whether the database, the broadcast or a backed-up queue was slow.

Each room has **one timer**, aimed at `nextDeadline(state)`: the end of the opening or bidding countdown, or of the break between lots. When it fires, it queues a `tick` behind any actions already queued. Every change re-arms it, so nobody has to act for the draft to move on: an opener who never acts opens at their offer field (the minimum if they never touched it), and the high bidder wins when the bid countdown runs out. The clock and the scheduler are services, so tests run the countdowns on fake time (`src/test/time.ts`).

**Updates are per player:** every `draft:update` carries the whole view (with at most 8 players it's small, and clients can't drift), the events that drive feedback like "Outbid!", and `serverNow`. The opener's view and events include their offer field, and nobody else's do, so each socket gets its own.

**The end of the draft:** once the change that completes it is saved and sent, the room leaves `services.liveRooms` and the room server sends `room:updated` with `status: voting`. Later actions get `draft_not_running`.

**Cancelling the draft:** the owner deletes the room over HTTP. `deleteRoom` in `src/live/registry.ts` runs the delete through the live room's queue (`LiveRoom.endWith`), behind the actions already queued, so nothing is saved for a room that's gone. If the delete succeeds, the live room stops for good and leaves `services.liveRooms`, later actions get `draft_not_running`, and everyone gets `room:deleted`. If it fails, as it does for anyone but the owner, the draft carries on. A room whose draft couldn't be picked back up after a restart (see below) is deleted the same way.

**Shutdown:** on `SIGTERM`, the room server stops the live rooms taking new actions (they get `server_error`), waits up to 10 seconds for what they've queued to be saved and sent, then disconnects the sockets.

Live rooms are in memory, which is why the API runs on one machine.

**Restart recovery:** every change is saved before anyone hears about it, so a restart (a deploy or a crash) loses nothing. When the API starts, before it takes traffic (Fastify's `onReady`, which `listen` waits for), the room server loads every drafting room's `room_state` and creates a `LiveRoom` for it at its saved version. Each one saves a `resume` action first (`LiveRoom.resume`), which gives a countdown that ran out, or nearly, while the server was down `RESUME_GRACE_MS` (default 5 seconds) from now, so nothing is awarded before players have reconnected. Until that `resume` is saved, the room refuses players' actions with `server_error`, and a failed save is retried. Socket.IO clients reconnect by themselves and call `room:join` again, which returns the current snapshot.

A snapshot that can't be read (`src/live/snapshot.ts` dry-runs it) is logged with the room code and skipped: the other rooms still recover, and `room:join` returns `draft: null` for that room, so its owner can delete it. If the drafts can't be loaded at all, as when the database is down, the API starts anyway and retries every 2 seconds. Until recovery finishes, `/health` returns `503 { status: "recovering" }`, and `room:join` and draft actions fail with `internal_error` rather than say the draft isn't running.

## Game rules

Every game rule lives in `packages/game` (`@draft/game`), so the server and the browser agree on them exactly: the server enforces them, and the web app uses them to show which bids are valid. Apps don't hard-code rules.

The fixed numbers are in `src/rules.ts`: room size, the longest player name, lineup size, tier count, pool depth, the break between lots, and the limits and defaults for the budget, the two countdowns and the skips per player. `@draft/api` builds its room settings schema from them.

A draft starts with `startDraft({ players, pool, settings, seed, now, order? })`. It splits the pool into tiers, shuffles the draft order and puts the first lot up, and returns `{ ok: true, state, events }` or `{ ok: false, reason }`. It checks all of its input, even though `@draft/api` validates it too: 2–8 players with unique IDs, settings within their limits, a pool with unique IDs and enough artists in every tier. `pool` is `{ id, name, popularity }[]`, the same shape as the catalog's `Artist`, but `@draft/game` doesn't depend on `@draft/catalog`. `order` sets the draft order instead of shuffling it, for tests and replays only.

**Randomness is seeded.** The draft order and every artist pick come from a small seeded generator (`src/random.ts`) whose state is stored in the draft state, never from `Math.random`. The same seed and the same actions give the same draft, so a draft can be replayed from its event log.

After that, the draft goes through `apply(state, action, now)`, which returns `{ ok: true, state, events }` or `{ ok: false, reason }`. It's a plain function call: no I/O, and it never mutates `state`. It doesn't read the clock either, so the time comes in as `now` (epoch ms). Money is integer dollars.

| Action                          | What it does                                                           |
| ------------------------------- | ---------------------------------------------------------------------- |
| `setOffer { playerId, amount }` | The opener edits their offer field                                     |
| `open { playerId, amount }`     | The opener makes the opening offer, at least `minOpening(state, lot)`  |
| `bid { playerId, amount }`      | A bid. It must beat the high bid by $1 and fit the bidder's budget     |
| `pass { playerId }`             | Sits out the rest of the lot                                           |
| `skip { playerId }`             | The opener passes on opening, so the next player opens instead         |
| `tick`                          | Tells the rules what time it is, so a countdown that ran out ends      |
| `resume { graceMs }`            | After a restart: the current deadline becomes at least `now + graceMs` |

Players send offers and bids. Only the server sends `tick`: it sets a timer for `nextDeadline(state)` and calls `apply` with a `tick` when it fires. When the open countdown runs out, the offer field is submitted. When the bid countdown runs out, the high bidder wins. The next lot starts after the break, `settings.lotBreakMs` (3 seconds unless the server's `LOT_BREAK_MS` says otherwise), so `nextDeadline` is the end of the break until then, and `undefined` once the draft is complete. Actions during the break are rejected with `lot_closed`.

Only the server sends `resume`, once, when it picks a draft back up after a restart. It moves the lot's deadline, or the end of the break, to at least `now + graceMs`, leaves a later one alone, and emits `resumed { deadline }`. Unlike every other action, it doesn't resolve what was due first, so it never awards a lot.

Every call checks the time first, so a bid after the deadline is rejected with `lot_closed` even if the timer hasn't fired yet. A rejection returns no state, so the lot is still awarded by the server's `tick`. A countdown ends at its deadline, not at `now`, and the break is counted from the moment the lot was won, so a late timer gives the same result.

A skip hands the opening to the next player in draft order who has room and hasn't skipped this lot, with a fresh open countdown (`skipped { playerId, openerId, deadline }`). The lot keeps who skipped (`skipped`). When nobody's left, the artist is dropped (`lotDiscarded`) and the break starts then. A player who skipped is out of the lot, like one who passed (`skipped` from `canBid` and `canPass`), so when everyone who could outbid the opener has skipped, the opening (or their offer field at the deadline) wins the lot at once. `state.openerIndex` stays on the lot's first opener, so the rotation doesn't change. A skip that would drop the last artist in the pool is rejected with `last_artist`. `openerAfterSkip(state)` says who'd open next, or `undefined` if a skip drops the artist.

An opening offer, bid or pass that leaves nobody able to outbid the high bidder awards the lot at `now`, and the break starts then. The lot keeps who passed (`passed`).

The events (`lotStarted`, `offerChanged`, `opened`, `skipped`, `lotDiscarded`, `bidAccepted`, `passed`, `lotWon`, `draftCompleted`, `resumed`) are what the server broadcasts. `canBid(state, playerId, amount, now)` returns `"ok"` or the reason `apply` would reject the bid, for the web app's bid button, `canPass(state, playerId, now)` does the same for passing, and `canSkip(state, playerId, now)` for skipping. `lineupFor(state, playerId)` returns a lineup as it's billed, by tier and then by price paid, and `isComplete(state)` says whether the draft is over. The reasons for both `apply` and `startDraft` are in `src/reasons.ts`.

**Voting** is in `src/voting.ts`. `ballotFormat(lineupCount)` is `head_to_head` for 2 lineups, `ranked` for a few and `top_picks` from `TOP_PICKS_FROM` (in `src/rules.ts`); the server stores it on the room when the draft ends, and every other function takes it. `ballotCandidates` gives who a voter chooses from: everyone on a ranked ballot, and everyone but a player themselves otherwise. `ballotSize` gives how many lineups a ballot names: one head-to-head, all of them ranked, `TOP_PICKS` in a top-picks vote. `checkBallot(format, lineupIds, voterId, ranking)` returns `"ok"`, `own_lineup` or `incomplete_ranking`. `tallyVotes(format, lineups, ballots)` counts every ballot into one result, from each lineup's spend and each ballot's `ranking`, each place worth `placePoints`: the same on every ballot, so a player's own place on a ranked ballot scores nothing rather than shifting the others. `anonymousOrder(seed, lineupIds)` and `anonymousLabel(index)` give the shuffled order and the "Lineup A" labels that hide names from outside voters.

The single-lot auction is in `src/auction.ts`, and `src/draft.ts` builds the draft on it: picking each lot's tier and artist, rotating the opener, the break between lots, and completion.

## Web app

`apps/web` is a SvelteKit app with Svelte 5 runes.

| Route               | Rendering                                       | What's there                                                                                                                                                                                                                             |
| ------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                 | Prerendered, served by the CDN                  | Create a room, join one by code, and the lists of your rooms, recent results and open lobbies                                                                                                                                            |
| `/r/[code]`         | The head on the server, the room in the browser | The join form, the lobby (code and share link, players with their colors and your color picker, the Ready or Start button under them, a rundown of how the draft works, settings), or the draft screen                                   |
| `/r/[code]/display` | In the browser only                             | A room's shared display: the lobby, the draft, then the vote, with no ballot. For a screen across the room, it scales the page up and has no header                                                                                      |
| `/r/[code]/results` | On the server                                   | Every finished lineup, for sharing. In players-only rooms, a shell that loads the lineups in the browser                                                                                                                                 |
| `/vote/[code]`      | Lineups on the server, the vote in the browser  | The ballot, then your vote and the standings you may see, then the results. The owner's voting controls (share and who can vote, window, end)                                                                                            |
| `/account`          | In the browser only                             | A card with your username, your display name and a cog for settings, then **Your drafts**: totals, then a card per finished draft with who won and whether it was public, linked to its voting page. A guest gets links to sign up or in |
| `/account/settings` | In the browser only                             | Your display name and color, and signing out. A guest gets links to sign up or in                                                                                                                                                        |
| `/dev/draft`        | In the browser only                             | The draft screen's fixtures. Only in development and Vercel preview builds: a 404 in production                                                                                                                                          |

The other pages are signing in and up (`/sign-in`, `/sign-up`), resetting a forgotten password (`/forgot-password`, `/reset-password`), the feedback pages (`/submissions` and the festival's `/festival/artists/…`) and the admin pages (`/admin/…`), all in the browser only (see [Suggestions](festival.md#suggestions)).

- **Calling the API:** `#lib/api/endpoints.ts` has a typed function for each endpoint, like `rooms().get(code)`, which returns a `RoomView`. It's built on `#lib/api/client.ts`, which sends requests, adds the guest token, and throws an `ApiError` whose `code` is an `ErrorCode` from `@draft/api`. Per-user data, such as your rooms, loads in the browser, because the server side has no guest token.
- **Error messages:** `#lib/errors.ts` turns any API error into a sentence for players. It maps every `ErrorCode`, from HTTP or the room server, so a new code fails the typecheck until it has a message. `errorMessage` takes an `ApiError` or a `RoomSocketError`, and `codeMessage` takes a bare code. A draft action can also fail with one of the rules' reasons: `#lib/draft/messages.ts` has those (`BID_REASONS`, also shown on the disabled bid controls), and `actionFailureMessage` falls back to `codeMessage` for the rest. Tests check that every code has its own sentence.
- **Unexpected errors:** the `handleError` hooks (`src/hooks.server.ts`, `src/hooks.client.ts`) give every error page a "For nerds" section, closed by default, that players can copy and send: an id, where it happened (server or browser), the time, the path without its query, the build version, the status and, for unexpected errors, the name, message and top of the stack. `#lib/diagnostics/details.ts` redacts it first (query strings, tokens, emails). The browser reports its own errors (crashes, and failures with a status of 500 or more, as well as uncaught errors and rejections from the app's own scripts) to `POST /api/client-errors` under that id, a few per page at most (`#lib/diagnostics/report.ts`). Every server error with a status of 500 or more is logged under the same id, and names the failed API call's request id when there is one (see [Finding an error in the logs](deployment.md#finding-an-error-in-the-logs)).
- **The display name and color** the player last used are remembered in `localStorage` (`#lib/session/`), and an account's replace them when it loads. Creating and joining a room ask for the remembered color.
- **Player colors:** the API only knows each color's name (`PLAYER_COLORS` in `@draft/api`). What each looks like is a CSS variable in `src/app.css` (`--player-blue` and so on), for light and dark. `PlayerSwatch` shows a color as a dot next to a name, and nothing for `null`, which is what the API sends while names are hidden. `ColorPicker` is the lobby's and the account settings' picker, which draws each color as a vinyl record labelled in it (`VinylRecord`, an SVG). The draft's player cards fill their lineup bar in the player's color, and ring the high bidder's card and fill its crown in theirs, and the vote's results fill the winner's trophy with theirs and circle a player's own vote in theirs (a tint and ring, since no one text color reads on all eight). The draft view has no colors, so the room page passes `DraftScreen` the room's, by player ID.
- **Live connection:** a player's room page connects to the room server with Socket.IO (`#lib/live/connect.ts`) and keeps the room, the draft, presence and the clock offset in a `LiveRoom` (`#lib/live/live-room.svelte.ts`). It calls `room:join` on every connect, so a reconnect picks up the current snapshot, and it skips stale versions: a snapshot older than the draft it has, or an update that isn't newer, so a late message can't roll the draft back. `#lib/live/live-draft-events.ts` sends the draft actions and waits up to 10 seconds for each acknowledgement. The room page's state lives in a `RoomPage` (`#lib/rooms/room.svelte.ts`): it loads the room over HTTP, opens the live connection once you've joined, merges the two (the live room wins, with `you` from HTTP since broadcasts leave it out), and moves on to voting when the draft ends, so the page only renders. Until the connection is up, it asks for the room over HTTP every 3 seconds while the tab is visible.
- **Link previews:** pages people share set their title and meta tags with `PageMeta` (`#lib/components/site/`): the site's description (`#lib/site/meta.ts`), the same on every page so no preview gives away whose lineup is whose, the site name and the preview image, `static/og.png`, as a large card. The image's URL is absolute, on the production site's origin, which `vite.config.ts` takes from Vercel's build, since a prerendered page has no request to take one from. A card can have its own title (`cardTitle`), since previews name no room: the tab's title keeps the code. The room page (`/r/[code]`) renders its head on the server, so an invite link previews as an invitation, and sends "Loading room…" in place of the room.
- **Results page:** `/r/[code]/results` is rendered on the server, so a shared link previews in chat apps (see Link previews). The server has no guest token, so for a players-only room the API answers `not_a_player`, and the page renders a shell whose `ResultsView` loads the lineups in the browser with the player's token. Every room but a `public` one gets `noindex`.
- **Vote page:** `/vote/[code]` renders the lineups and meta tags on the server, the same way as the results page (both use `loadResults` in `#lib/results/load.ts`). `VoteView` (`#lib/components/voting/`) renders it; its state lives in a `VotePage` (`#lib/voting/vote-page.svelte.ts`), which loads the ballot, the votes and the room in the browser with the guest token and keeps them fresh. One card holds the whole vote and changes as it goes on: the ballot, then a line with your vote above the live standings, then the results, with the save-draft offer as its footer. The lineups are listed in full under the card, except while there's a ballot to fill in, which shows each lineup's artists itself: a head-to-head ballot (`HeadToHeadBallot`) shows both lineups open, with the player's own beside their opponent's, and the rows of a ranked or top-picks ballot open each lineup. The server always renders the list, and the page drops it once the ballot loads. It shows the ballot with a "Votes are final" confirmation before submitting. After you vote, your ballot is read-only, with the live standings below it; anyone who hasn't voted sees only the ballot count. A player can **Abstain** from under the ballot, with an "Abstaining is final" confirmation, and then sees the live standings. A head-to-head player whose opponent conceded gets no ballot, only the live standings. While voting is open, the page watches the vote on the room server (`voting:watch`, `openVoteWatch` in `#lib/live/connect.ts`), and reads the ballot and the votes again over HTTP whenever it hears `voting:changed`, so other people's ballots and the owner's changes show up at once. `voting:changed` says only that something changed, so each viewer still sees only what the HTTP API shows them. Changes that come in while a read is under way get one more read after it. The page also reads them when the tab comes back into view, after a reconnect, and every 60 seconds in case a change went missing, or every 15 seconds while the connection is down. A ballot that turns out to be stale, like conceding after your opponent did, refreshes the page's view at once. Once voting closes, everyone sees the result, with names, and how any tie was broken. A closed vote with ballots shows `PlaceBreakdown` in place of the standings list: one table with your ballot highlighted. On a ranked or top-picks vote it has each lineup's points and how many ballots put it in each place; on a head-to-head vote, one column of votes. About 5 places fit a phone; more scroll sideways, with the names and points pinned. When a tie at the top was decided on spend, or shared, the tied lineups show what they spent under their names. The owner also gets `OwnerVotingPanel`: who can vote, the window, sharing, and closing voting early. While the players are naming their lineups, a player's card counts down to voting, with `LineupNameForm` (Save or Skip) and their own lineup in place of the ballot, and the page's heading is just the room's code; anyone else gets one line with the countdown and no card. Sharing, the owner's controls and the list of lineups wait for voting to open; the results say `naming` too, so the server-rendered page holds the list back as well. When the countdown runs out the page reads the ballot again. Every time on the page is the server's: each ballot carries `serverNow`, which corrects the device's clock (`#lib/live/clock.ts`). `LineupTitle` shows each name over the player's on the lineups, the ballot rows and the standings. The ranked ballot keeps the voter's order but reads each lineup from the ballot as it is now. Each row of a ranked or top-picks ballot shows what its place is worth, and opens to show the lineup's artists (`BallotRow`). A ranked ballot (`RankedBallot`) reorders by dragging a row's handle, using pointer events, so touch works, or with the arrow keys on the handle, and announces each move to screen readers. A top-picks ballot (`TopPicksBallot`) picks with a button on each row, in order, and tapping a pick takes it off; the rows don't move. Its API calls come in as a `VoteApi` (`#lib/voting/ballot.ts`), so tests pass fakes.
- **Site menu:** the header, and the home page's own header, have one menu button instead of links (`SiteMenu`, built on bits-ui's `DropdownMenu`). It holds Feedback, plus Account and Sign out for an account (Settings is linked from the account page), or Login for a guest (the sign-in page links to sign-up). The account items wait until it's known who the browser is, so "Login" never flashes for a signed-in player. A draft hides the menu.
- **Mobile first:** pages work from 320px wide, in light and dark mode (dark follows the system setting). On screens under 600px tall, such as an iPhone SE once the browser's bars are counted, the `short:` variant tightens the draft screen so its controls stay on the first screen.

### Draft screen

The draft screen (`src/lib/components/draft/`) shows a `DraftView` from the room server, and never offers a bid the server would reject: the bid controls ask `@draft/game`'s `canBid`, through `bidCheck` in `#lib/draft/view.ts`, which adapts the view. Actions wait for the server's acknowledgement, with no optimistic updates.

| Component       | What it shows                                                                                                                                                                                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `LotCard`       | The artist, their tier, the opener, the high bid and who skipped                                                                                                                                                                                                                                                                                       |
| `Countdown`     | The time left until a server-time deadline, corrected by the clock offset. Urgent under 3s                                                                                                                                                                                                                                                             |
| `AmountControl` | The amount control `OpenPanel` and `BidPanel` share: the amount and what it would leave you, with the panel's button joined on. Drag the amount sideways or use the arrow keys. In place of the amount, it can show why there's none to choose                                                                                                         |
| `OpenPanel`     | The opener's offer, `minOpening` up to their budget, sent as it moves (debounced 300 ms), with Open. Skip by `canSkip`, on its own row: it says who opens instead (or that nobody gets the artist) and how many skips are left. Claim for free when nobody else could bid                                                                              |
| `BidPanel`      | The bid and Bid, then Pass under them. It starts $1 over the high bid and moves up when someone outbids it. With no bid to make (you're winning, you passed, you can't beat the high bid), it says so instead of showing an amount. Bid and Pass are always there, on or off by `canBid` and `canPass`, with the reason as their tooltip               |
| `PlayerStrip`   | One line a player, in draft order: their name and budget (which pops when it changes), with their lineup as a thin bar under it, filled in their color. The crown on the high bidder, the opener while the opening offer is due, who's out of the lot and why (passed, skipped, can't afford, full) in place of their budget, and a dot for who's away |
| `MyLineup`      | Your lineup, billed by tier, then price                                                                                                                                                                                                                                                                                                                |
| `DraftScreen`   | All of the above, plus how much you have left (on the countdown's row while someone else opens; the amount control shows it when you're opening or bidding), "Outbid!", the `aria-live` announcements, and the break and the end                                                                                                                       |

- **Clock:** deadlines are in server time. Every snapshot and update carries `serverNow`, and the offset from the device's clock (`#lib/live/clock.ts`) corrects every countdown.
- **The end:** when the draft completes in front of a player, the screen shows "The draft is over" for 3 seconds, then the room page takes them to the vote page (`/vote/[code]`), where naming comes first. The card keeps a **Name your festival** link there. A player who opens the room after the draft finished gets a **Continue** link to the same page, which may be on naming, voting or the results by then.
- **Cancelling:** below the draft screen, the owner gets **Cancel draft** (`DeleteRoomButton`, the same confirm-and-delete as the lobby's Delete room). Everyone else then sees that the owner cancelled the draft.
- **Shared display:** in a room with `settings.display` on, the room page passes `DraftScreen` `sound={false}`: no play button, no auto-play option, and nothing plays. The display page (`/r/[code]/display`) keeps its state in a `DisplayPage` (`#lib/display/display.svelte.ts`), which opens a `LiveRoom` as a display (`openDisplayRoom` in `#lib/live/connect.ts`, which sends `room:display` in place of `room:join`) and keeps the current lot's bids. `DisplayScreen` (`#lib/components/display/`) fills the screen: the lobby, then `DisplayDraft` (the artist and a `large` `Countdown` across the top with the bids beside them in a card of their own, the high bid first, and `DisplayPlayers` underneath, every player's lineup in full, tighter from 5 players so two rows fit), then `DisplayVoting`, a `VotePage` with the count and time left large, no ballot, and `VoteProgress` once voting closes. When this browser owns the room without a seat (`DisplayPage.hosting`, from `GET /api/rooms/:code`), `DisplayHostControls` adds the owner's controls under the lobby, built from the lobby's own (`StartDraftButton`, `large`, and `RoomSettingsForm` in a dialog), the header has `DeleteRoomButton` beside the sound toggle, as Delete room and then Cancel draft, and `DisplayVoting` adds `OwnerVotingPanel` for the owner. The room page sends such an owner to the display, and so does their entry in "your rooms". The page scales its root font by the screen's long side, capped by its short side, and on a portrait screen (Tailwind's `portrait:` variant) each stage stacks: the lobby's code above the players, the draft's bids under the artist in one row and the lineups two to a row. The player cards and `PlayerStrip` say who is out of a lot with `outOfLot` (`#lib/draft/view.ts`). Both the draft screen and the display start each lot's sample with `playEachLot` (`#lib/samples/player.svelte.ts`). Any press on the display plays an instant of silence first (`SamplePlayer.unlock`), because Safari only lets an audio element start on its own once it has played during a press. The vote page and the display build their `VoteApi` with `voteApi` (`#lib/voting/api.ts`).
- **Feedback:** `describeUpdate` (`#lib/draft/feedback.ts`) turns an update's `GameEvent`s into sentences for the `aria-live` region, and says whether you were outbid.
- **Fixtures:** `#lib/fixtures/draft.ts` plays a 3-player draft with the real rules to each state the screen has to show, and a full room's first lot, before and after the opening offer. Component tests use them, and so does `/dev/draft`, which runs them in the browser against a pretend server with bots (`#lib/draft/sandbox.svelte.ts`). Vercel previews can't reach a live draft, so that's how to try the screen there. `vite.config.ts` builds it only when `VERCEL_ENV` is `preview`, and in development.

### UI components

The UI is built with [shadcn-svelte](https://shadcn-svelte.com): [Tailwind CSS](https://tailwindcss.com) v4 (through its Vite plugin) and [Bits UI](https://bits-ui.com) components, copied into the repo rather than installed as a package.

| Path                              | What it holds                                                                                                                                                                                                                    |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app.css`                     | Tailwind and the theme: colors as CSS variables, for light and dark                                                                                                                                                              |
| `src/lib/components/ui/`          | The controls every feature shares: the shadcn-svelte components as the CLI generated them, in lowercase folders, and the app's own, like `Field`, `ToggleGroup` and `Tile`, as PascalCase files. Restyle them with `class` props |
| `src/lib/components/ui/shadcn.ts` | `cn()`, which merges Tailwind classes, and the prop types the generated components use                                                                                                                                           |
| `src/lib/components/`             | The app's own components, a folder per feature, built from those                                                                                                                                                                 |
| `components.json`                 | The CLI's settings: the style, and where generated files go                                                                                                                                                                      |

To add a component, find it in the [shadcn-svelte docs](https://shadcn-svelte.com/docs/components) and run, for example:

```sh
pnpm --filter web ui:add dialog
```

It runs `shadcn-svelte add`, which downloads the component and adds its dependencies, then rewrites its `#lib/…` imports to name `.ts` files, as the rest of the app does, and formats it. Commit the new files under `ui/`. Import components from their folder's `index.ts`, like `import { Button } from "#lib/components/ui/button/index.ts"`.

## Workflow

1. Branch off `main`.
2. Before pushing, run what CI runs (the list is under **Commands** in [`AGENTS.md`](../AGENTS.md#commands)). A pre-commit hook lints and formats the files you stage.
3. Open a pull request, filling in the template (`.github/pull_request_template.md`). CI runs the same checks, and Vercel comments with a preview URL when the web app changed.
4. Merge. **`main` is production:** CI runs the checks again, then deploys the API, and Vercel deploys the web app.

## Configuration

| Variable                 | Used by             | Default                     | Values                                                                                                                                                                                                                                                                               |
| ------------------------ | ------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PUBLIC_API_URL`         | Web app             | Required                    | The API's base URL, like `http://localhost:8080`                                                                                                                                                                                                                                     |
| `NODE_ENV`               | API                 | `development`               | `development` (pretty logs), `production`, `test`                                                                                                                                                                                                                                    |
| `HOST`                   | API                 | `0.0.0.0`                   | Interface to listen on                                                                                                                                                                                                                                                               |
| `PORT`                   | API                 | `8080`                      | `0`–`65535` (`0` picks a free port)                                                                                                                                                                                                                                                  |
| `LOG_LEVEL`              | API                 | `info`                      | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`                                                                                                                                                                                                                         |
| `DATABASE_URL`           | API                 | Required                    | A `postgres://` URL. In production, a secret on Fly                                                                                                                                                                                                                                  |
| `GUEST_TOKEN_SECRET`     | API                 | Required                    | Signs guest tokens. At least 32 characters: `openssl rand -base64 32`. In production, a secret on Fly                                                                                                                                                                                |
| `ALLOWED_ORIGINS`        | API                 | None                        | Comma-separated web origins that may call the API, like `http://localhost:5173`                                                                                                                                                                                                      |
| `CATALOG_PATH`           | API                 | The package's `artists.yml` | Path to the catalog import, applied to the database when it changes. The server's bundle doesn't include it, so the Docker image copies the file and sets this                                                                                                                       |
| `BEHIND_FLY_PROXY`       | API                 | `false`                     | `true` behind Fly's proxy, which overwrites `Fly-Client-IP` and `X-Forwarded-For`, so the API trusts them for the client's IP (rate limits). Leave it off anywhere else, including a production-mode image run in CI or locally: a client could forge the headers. Set in `fly.toml` |
| `GUEST_RATE_LIMIT`       | API                 | `10`                        | New guest tokens one IP can get a minute. The end-to-end tests raise it                                                                                                                                                                                                              |
| `ALLOWED_ORIGIN_PATTERN` | API                 | None                        | A regex for more allowed origins (the web app's preview deployments). Must be anchored with `^` and `$`                                                                                                                                                                              |
| `RESUME_GRACE_MS`        | API                 | `5000`                      | After a restart, how long a countdown that ran out while the API was down gets. `0`–`60000`                                                                                                                                                                                          |
| `SLOW_DRAFT_STEP_MS`     | API                 | `250`                       | A draft step that takes this long, from queued to answered, is logged as `slow draft step`, with its timings. `0` logs every step                                                                                                                                                    |
| `LOT_BREAK_MS`           | API                 | `5000`                      | The break between lots, for drafts that start after it changes. `0`–`60000`. The end-to-end tests shorten it                                                                                                                                                                         |
| `LASTFM_API_KEY`         | API, catalog import | None                        | A Last.fm API key, for `import:lastfm`, and for the API to look up artists admins add, so their listeners set their tier. Without it, admins pick the tier. In production, a secret on Fly                                                                                           |
| `RESEND_API_KEY`         | API                 | None                        | Sends reset emails through Resend. Without it, none are sent: outside production they're logged instead. In production, a secret on Fly                                                                                                                                              |
| `MAIL_FROM`              | API                 | None                        | The From line of emails, like `Draft Party <noreply@example.com>`. Its domain must be verified in Resend. Required in production with `RESEND_API_KEY`. Set in `fly.toml`                                                                                                            |
| `WEB_URL`                | API                 | `http://localhost:5173`     | The web app's origin, which links in emails point to. Required in production with `RESEND_API_KEY`. Set in `fly.toml`                                                                                                                                                                |

Both apps refuse to start with an invalid value, naming the variable.

- **Locally:** settings go in `.env` at the repo root, which both apps read in development and Git ignores. Tests use the committed `.env.test`.
- **Web app in production:** `PUBLIC_API_URL` is set in the Vercel project's environment variables, for Production and Preview. Running deployments keep the values they started with, so redeploy after changing it.
- **API in production:** the CORS origins and `BEHIND_FLY_PROXY` are in `apps/server/fly.toml`. Secrets live in Fly, never in the repo. Staged secrets take effect on the next deploy.

  ```sh
  fly secrets list -a draft-party-api
  fly secrets set --stage -a draft-party-api NAME="$VALUE"
  ```

| Secret               | Value                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`       | Supabase's **session pooler** connection string (port 5432)                                                                    |
| `GUEST_TOKEN_SECRET` | A random string of at least 32 characters. Changing it signs every guest out: browsers get a new identity and lose their rooms |
