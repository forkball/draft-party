# Draft Party

**Run live auction drafts with your friends, then let people vote on who drafted best.**

## What it is

Draft Party is a party game for a small group of friends. Everyone gets the same budget and bids live on items one at a time until each player has a full set. Then the sets are shared, and people vote on who drafted best.

What gets drafted depends on the **theme**. The first theme is **music festivals**: the items are artists, and each player builds a festival lineup. The game is built so other themes (sports teams, restaurant menus and so on) can be added later, keeping the same draft and vote.

## How it works

1. **Create a room.** One player creates a room, picks the settings (budget, timers, player limit, which artists are in play, who can vote, and whether a shared screen such as a TV shows the draft and plays the music) and shares a link or code. Friends join, and the draft starts once everyone is ready.
2. **Draft.** Each round the game puts up a new item. Players take turns making the opening offer, then anyone can bid. Every bid resets a short countdown, and the highest bid when it runs out wins. A player can skip an item they don't want, and pass on one that's getting too expensive.
3. **Finish.** The draft goes on until every player's set is full. By default lineups are built from the bottom of the bill up, openers first and headliners last, so save some money for the top. The room owner can flip it to start with the headliners.
4. **Vote.** Each lineup becomes a shareable festival poster. The players get a minute to name their festival, then they vote, and the room owner can also open voting to anyone with the link or to the public. Until voting ends, they see the lineups by festival name, not by who drafted them. Every vote counts the same, nobody's vote counts for their own lineup, and ties go to whoever spent less.

Guests can play without signing up. An account keeps the same player on every device, with a history of every draft.

## What it's built on

A TypeScript monorepo, managed with pnpm.

| Part           | Code                | Built with                           | Runs on                                                           |
| -------------- | ------------------- | ------------------------------------ | ----------------------------------------------------------------- |
| API            | `apps/server`       | Fastify, Socket.IO for live play     | Fly.io: one always-on machine, set up in `apps/server/fly.toml`   |
| Database       | `apps/server/db`    | Postgres, node-pg-migrate            | Supabase, with the Data API off                                   |
| Web app        | `apps/web`          | SvelteKit, Tailwind, shadcn-svelte   | Vercel: functions in the API's region (`apps/web/vite.config.ts`) |
| API contract   | `packages/api`      | Zod schemas shared by both apps      | Bundled into the apps                                             |
| Game rules     | `packages/game`     | Plain TypeScript, no I/O             | Bundled into the apps                                             |
| Festival terms | `packages/festival` | Plain TypeScript: genres, decades    | Bundled into the apps                                             |
| Artist catalog | `packages/catalog`  | `artists.yml`, imported from Last.fm | The database: the API applies the file on boot                    |

Rooms and draft timers live in memory on the API, which is why it runs on exactly one machine.

## Getting started

[Getting started](docs/development.md#getting-started) lists the tools to install and the commands to run. In short: Node from `.nvmrc`, pnpm through Corepack, Docker for the local database, and `.env.example` copied to `.env`. `pnpm install` also installs a pre-commit hook that lints and formats what you commit.

## Where things are documented

| To find                                                   | Read                                                   |
| --------------------------------------------------------- | ------------------------------------------------------ |
| The full rules, with every edge case and a worked example | [How a game works](docs/game.md)                       |
| The festival's artist catalog, tiers and suggestions      | [Music festival theme](docs/festival.md)               |
| Project layout, the database, the APIs and the web app    | [Development](docs/development.md)                     |
| How merges to `main` reach Fly and Vercel                 | [Deployment](docs/deployment.md)                       |
| How to change the repo: checks, conventions, writing docs | [`AGENTS.md`](AGENTS.md), for people and coding agents |
| Scripts                                                   | `package.json`                                         |
| Environment variables                                     | `.env.example`                                         |
| What CI checks                                            | `.github/workflows/ci.yml`                             |

## Status

🚧 In development. A whole game works end to end: creating and joining rooms, the live auction draft, results and voting. The [open issues](https://github.com/forkball/draft-party/issues) track what's left.
