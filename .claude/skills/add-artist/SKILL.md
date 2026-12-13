---
name: add-artist
description: Add an artist to the festival catalog (packages/catalog/artists.yml), which the server applies to the artists table on deploy. Use when asked to add an artist to the catalog or the database.
---

# Add an artist to the catalog

The catalog lives in `packages/catalog/artists.yml`. When the change is merged, the deploy restarts the server and it copies the file into the `artists` table. You never write to the database yourself. The full reference is `docs/festival.md` ("Artist data").

**Before you start, tell the user:** an admin can add them on `/admin/artists` in production instead, with no code change: leaving the tier on "By popularity" looks them up on Last.fm, so their tier, genres and Deezer page fill themselves in. An artist added to the file stays through later Last.fm imports (`import:lastfm`), which look up their popularity and genres again.

## Steps

1. **Check they're not already in.** Make the id: the name lowercased, accents stripped, `&` → `and`, everything else that isn't a letter or digit → `-` (`slugify` in `packages/catalog/src/slug.ts`; `Björk` → `bjork`). Search the file for the id and the name, ignoring case. If either exists, stop and tell the user.

2. **Get their popularity:** the square root of their Last.fm listeners times their scrobbles (both on `last.fm/music/<name>`), rounded, as `popularityOf` in `packages/catalog/src/lastfm.ts` works it out. If you can't fetch them, ask the user for them. Only the order matters, since it sets the tier.

3. **Pick 1–3 genres**, most fitting first, only from `packages/festival/src/genres.ts`: pop, rock, indie, hip-hop, rnb, electronic, folk, jazz. Metal and punk count as rock, country as folk.

4. **Add the entry**, keeping the file sorted by `popularity`, biggest first. Leave out `deezer` and `years`: the next steps fill them in.

   ```yaml
   - id: big-thief
     name: Big Thief
     popularity: 512345
     genres: [indie, folk]
   ```

5. **Fill in Deezer and years.** Both only touch artists that are missing them:

   ```sh
   NODE_USE_ENV_PROXY=1 pnpm --filter @draft/catalog backfill:deezer
   NODE_USE_ENV_PROXY=1 pnpm --filter @draft/catalog backfill:years
   ```

   If the new entry got a `deezer_check` or no `deezer`, tell the user: an admin should confirm their Deezer page after the deploy.

6. **Check the diff** (`git diff packages/catalog/artists.yml`): only the new entry should have changed. Look at its `years`: do they match when the artist was active?

7. **Run the checks:** `pnpm --filter @draft/catalog test`, then what **Commands** in `AGENTS.md` lists for the `lint` and `test` jobs.

8. **Commit and push** on your branch. If the user asked for a pull request, say in it who was added, in which tier you expect them, and anything the backfills weren't sure of. Merging it deploys the artist.

## Don't

- Change or reuse an existing `id`: lineups and votes refer to it.
- Edit the database or write a migration to add an artist.
- Remove artists here: that's done on `/admin/artists`, which checks every tier keeps enough artists.
