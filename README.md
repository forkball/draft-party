# Draft Party

**Run live auction drafts with your friends, then let people vote on who drafted best.**

## What it is

Draft Party is a party game for 2–8 friends. Everyone gets the same budget and bids live on items one at a time until each player has a full set. Then the sets are shared, and people vote on who drafted best.

What gets drafted depends on the **theme**. The first theme is **music festivals**: the items are artists, and each player builds a 5-artist festival lineup. The game is built so other themes (sports teams, restaurant menus and so on) can be added later, keeping the same draft and vote.

## How it works

1. **Create a room.** One player creates a room, picks the settings (budget, timers, player limit, which artists are in play, who can vote) and shares a link or code. Friends join, and the draft starts once everyone is ready.
2. **Draft.** Each round the game puts up a new item. Players take turns making the opening offer, then anyone can bid. Every bid resets a short countdown, and the highest bid when it runs out wins. A player can skip an item they don't want, and pass on one that's getting too expensive.
3. **Finish.** The draft goes on until every player has 5 items. Festival lineups start with the headliners and work down, so every lineup is built from the top.
4. **Vote.** Each lineup becomes a shareable festival poster. The players vote, and the room owner can also open voting to anyone with the link or to the public, who see the lineups without names until voting ends. Every vote counts the same, nobody can vote for their own lineup, and ties go to whoever spent less.

Guests can play without signing up. An account keeps the same player on every device, with a history of every draft.

The full rules, with every edge case and a worked example, are in [How a game works](docs/game.md). The festival's artist catalog, tiers and suggestions are in [Music festival theme](docs/festival.md).

## What it's built on

A TypeScript monorepo, managed with pnpm.

| Part           | Code                | Built with                           | Runs on                                        |
| -------------- | ------------------- | ------------------------------------ | ---------------------------------------------- |
| API            | `apps/server`       | Fastify, Socket.IO for live play     | Fly.io: one always-on machine in `iad`         |
| Database       | `apps/server/db`    | Postgres 17, node-pg-migrate         | Supabase in `us-east-1`, with the Data API off |
| Web app        | `apps/web`          | SvelteKit, Tailwind, shadcn-svelte   | Vercel: functions in `iad1`, next to the API   |
| API contract   | `packages/api`      | Zod schemas shared by both apps      | Bundled into the apps                          |
| Game rules     | `packages/game`     | Plain TypeScript, no I/O             | Bundled into the apps                          |
| Festival terms | `packages/festival` | Plain TypeScript: genres, decades    | Bundled into the apps                          |
| Artist catalog | `packages/catalog`  | `artists.yml`, imported from Last.fm | The database: the API applies the file on boot |

Rooms and draft timers live in memory on the API, which is why it runs on exactly one machine.

- [Development](docs/development.md): getting started, project layout, commands, the database, the HTTP and live APIs, the web app and configuration.
- [Deployment](docs/deployment.md): how merges to `main` reach Fly and Vercel, and how to set the services up from scratch.

## Status

🚧 In development. A whole game works end to end: creating and joining rooms, the live auction draft, results and voting. The [open issues](https://github.com/forkball/draft-party/issues) track what's left.
