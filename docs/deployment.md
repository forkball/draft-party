# Deployment

Both apps deploy from `main`. To undo a release, revert the pull request: the revert deploys like any other merge.

## API (Fly.io)

Live at `https://draft-party-api.fly.dev`. Every merge to `main` deploys the API once the checks pass (the `deploy` job in `.github/workflows/ci.yml`). Fly builds `apps/server/Dockerfile` and replaces the single machine. There's exactly one machine because rooms and timers live in memory, so the API restarts for a few seconds on each deploy.

**Migrations run on deploy.** Before replacing the machine, Fly applies new migrations to the production database (the `release_command` in `apps/server/fly.toml`). If a migration fails, the deploy stops and the old version keeps running. The old version runs against the new schema until the machine is replaced, so a migration must not break the code already on `main`: add columns and tables in one release, and drop or rename them in a later one. Reverting a pull request doesn't undo its migrations: add a new migration that does.

`BEHIND_FLY_PROXY=true` is set in `fly.toml`'s `[env]` (not a secret). It makes the API trust Fly's `Fly-Client-IP` header for rate limits, which is safe only because Fly's proxy overwrites it. Don't set it on the CI `image` job or a local `docker run`: the image runs in production mode there, but nothing in front of it sets the header.

| Task              | How                             |
| ----------------- | ------------------------------- |
| See logs          | `fly logs -a draft-party-api`   |
| Check the machine | `fly status -a draft-party-api` |

To deploy by hand, from the repo root. Keep `--ha=false`, or Fly creates a second machine:

```sh
fly deploy . --config apps/server/fly.toml --dockerfile apps/server/Dockerfile --ha=false
```

CI's `image` job builds this image on every pull request, runs the release command against a test database, starts the server and waits for `/health`, so a broken image fails the pull request rather than the deploy. To test the production image locally:

```sh
docker build -f apps/server/Dockerfile -t draft-party-api .
docker run --rm -p 8080:8080 draft-party-api
```

## Web app (Vercel)

Live at `https://draft-party.forkball.ca` (a custom domain in the Vercel project) and `https://draft-party-topaz.vercel.app`. Both are in `ALLOWED_ORIGINS` in `apps/server/fly.toml`, so a new domain goes there too. Vercel builds `apps/web` on every push: `main` goes to production, and each pull request gets its own preview URL. Previews talk to the production API, and need a Vercel login to open (Vercel's default deployment protection), so they can't be shared with players.

- **Skipped builds:** a commit that only changes other workspace packages, like `apps/server`, doesn't build the web app (Vercel's **Skip deployment** setting, under Root Directory). Changes outside the workspace packages, like the README and `docs/`, still build it.
- **Rendering:** the home page is prerendered and served from Vercel's CDN. Other pages run as functions in `iad1`.
- **pnpm:** `apps/web/vercel.json` installs pnpm through Corepack, because Vercel would otherwise pick a pnpm version from the lockfile format.

| Task                           | How                                                 |
| ------------------------------ | --------------------------------------------------- |
| See logs                       | The Vercel project's **Logs** tab                   |
| Change an environment variable | **Settings → Environment Variables**, then redeploy |

## Finding an error in the logs

Both apps log one JSON object per line, so a field can be searched for: `fly logs -a draft-party-api` for the API, and the Vercel project's **Logs** tab for the web app.

- **From an error page:** a player can copy the **For nerds** section and send it. Its `id` finds the web server's `page failed` or `unexpected error` line. For browser errors (`where: browser`), the same `id` is in the API's logs instead, in a `browser error reported` warning, with the error's message and stack. Errors outside a page load, like a button's handler failing, show no error page, and are found only there: search for `"kind":"uncaught"` or `"kind":"rejection"`.
- **From the web server to the API:** every API call the web server makes carries an `x-request-id` like `web-ab12cd34`, and the API logs the request under it as `requestId`, the same field the web server uses. A failed call is logged on Vercel as `API call failed` (a 5xx) or `API unreachable`. An error page shows the last call's id as `apiRequestId`, whatever went wrong with it, so searching Fly's logs for it finds the API's side, even for an unexpected 4xx.
- **On the API:** every response carries its `x-request-id`. Errors are logged at `error` level with the request's `requestId`, besides the room server's own: `socket event failed`, `draft save failed`, `draft step failed`, `draft broadcast failed` and `room update failed`, each with the room code. Deezer failures are warnings (`sample from Deezer failed`, or `sample from iTunes failed` with `SAMPLE_SOURCE=itunes`), since players just see no sample. So are failed lookups of artists admins add: `Last.fm lookup failed`, and `artist years lookup failed` for their years, which an info line (`artist years looked up`) reports when they work.

## Setting up from scratch

This is already done, and only needed to recreate the services.

1. Create the Fly app and give CI a deploy token:
   ```sh
   fly auth login
   fly apps create draft-party-api
   fly tokens create deploy -a draft-party-api | gh secret set FLY_API_TOKEN
   ```
2. Create a Supabase project on Postgres 17 in `us-east-1`, turn off the Data API, and set `DATABASE_URL` on Fly. Set `LASTFM_API_KEY` there too, so artists admins add are looked up: `fly secrets set -a draft-party-api LASTFM_API_KEY=…`. For reset emails, set `RESEND_API_KEY` the same way, a Resend key with sending access to `donotreply.forkball.ca`, the domain `MAIL_FROM` in `fly.toml` sends from.
3. Import the GitHub repo into Vercel with **Root Directory** `apps/web`, leaving the build and install commands as they are. Set `PUBLIC_API_URL` to the API's URL for Production and Preview, with visibility **config**: Vercel doesn't allow `secret` for `PUBLIC_` variables. Check that **Skip deployment** is on, under Root Directory.
