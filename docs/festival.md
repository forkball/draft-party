# Music festival theme

Draft Party's first theme: players draft artists into a festival lineup. This page covers where the artists come from and how a room's pool is built.

## Artist pool

The system decides which artist comes up each round. Players never choose, so nobody knows exactly who's coming next. The system isn't purely random, though. It works down the popularity ladder so every lineup gets built from the top down.

Every artist plays **at their peak**, as if it were their prime. Artists who have died or split up are fair game.

### Popularity tiers

Every artist in the pool belongs to one of 5 tiers, one for each lineup slot:

| Tier             | Example                            |
| ---------------- | ---------------------------------- |
| 1. Headliner     | Closes the main stage              |
| 2. Sub-headliner | The set right before the headliner |
| 3. Mid-card      | A strong afternoon slot            |
| 4. Undercard     | An early-afternoon slot            |
| 5. Opener        | Opens the day                      |

### How artists are picked

The room's **running order** says which end of the bill the draft starts from: **openers first** (the default) or **headliners first**. With openers first:

1. The draft starts with a round of **tier 5**, the **openers**.
2. Then a round of **tier 4**, and so on up the bill, ending with a round of **headliners**.

Headliners first is the same the other way round: it starts with a round of tier 1 and moves down a tier at a time, ending with the openers.

Each tier gets **one round** (see [Rounds](game.md#rounds)). Within it, the system picks at random from the tier's artists that match the room's settings. If the tier runs out of artists, the round ends there.

Every player with an open lineup slot can bid in every round, even if they already have an artist from that tier. A player can win as many artists from the same tier as they can afford, such as two or three openers, but a lineup still only holds 5, so a player who fills up early sits out the rounds that are left.

The lobby's "How the draft works" card sums this up for players, in the room's running order.

### Pool depth

Each tier must hold enough artists to cover every player. In practice, a tier needs at least **2× the number of players**, so a 4-player room needs 8 or more artists in each tier, and a full room of 8 needs 16. The catalog holds enough artists for a full room, and a test fails the build if an edit cuts it below that (5 tiers × 2 × 8 players = 80 artists). Each decade from the 1960s to the 2020s holds enough for a 4-player room (40 artists with a top track from it, see [Years](#years)), and a test checks that too.

### Room settings

**Genres** and **decades** are the pool parameters. The room owner picks any of the catalog's genres (see [The catalog](#the-catalog)) and any decades from the 1960s to the 2020s, and the pool is every artist with at least one of the genres and a top track from at least one of the decades (see [Years](#years)), or that an admin put in one, so 1980s and rock is 80s rock. With none picked, the default, any genre or any decade will do, and with neither, the pool is the whole catalog.

The settings only offer what has enough artists for the room's player limit on its own, together with what's picked of the other: a genre with enough in the room's decades, and a decade with enough in the room's genres. Picking more of either only makes the pool bigger, so any choice of them can start. The rest are greyed out, with a line under them saying why, and lowering the limit, or changing the other's choice, makes room for them. A genre or a decade too small for even 2 players on its own isn't shown. One the room already has stays on offer until it's cleared, and with none to offer, the setting is hidden. To count, `GET /api/filters` lists every artist's genres and decades, without names: how many players a pool has enough for depends only on how many artists it has (`maxPlayersForPoolSize` in `@draft/game`), and the browser counts pools with the same `inPool` from `@draft/game` that the API builds them with. Without that list, as when the API doesn't answer, every genre is offered and no decade is.

A small "Draft settings" box shows the room's genres ("Any genre" for the whole catalog), its decades when it picked any, and the budget next to the ballot on the vote page and above the lineups on the results page. The draft screen has the same box at the top, without the budget, since the player cards show everyone's money.

On the vote and results pages, each artist's name links to a Spotify search for that name, in a new tab. The catalog has no Spotify IDs, so it can't link to the artist page itself.

Tiers are assigned within the pool (see [Assigning tiers](#assigning-tiers)), so a jazz room gets the biggest jazz acts as its headliners, even though they'd rank below today's pop stars across the whole catalog. Artists keep their catalog tier everywhere else, such as the catalog page.

The API checks too: the genres and decades must hold enough artists for the player limit (see [Pool depth](#pool-depth)), so a room can't be created with ones that don't, and the owner can't change the genres, the decades or the player limit to ones that don't (`too_few_artists`), as clearing a genre or a decade can. The catalog can still shrink after that, so starting the draft checks again (`pool_too_small`).

## Artist data

Artists come from **our own catalog**, the `artists` table in the database. An import of what a group of players listen to on Last.fm fills it (see [Importing from Last.fm](#importing-from-lastfm)), and admins change it by accepting suggestions (see [Reviewing](#reviewing)). The game never calls an API in the middle of a draft, so rate limits, slow responses and bad data can't break a game, and a draft copies its pool when it starts, so nothing changes under it.

### The catalog

Each artist has a stable `id` (a lowercase slug), a `name`, a `popularity`, `genres`, a `deezer` ID and `years`. The import writes them to `packages/catalog/artists.yml`:

```yaml
- id: radiohead
  name: Radiohead
  popularity: 70815420 # √(Last.fm listeners × scrobbles); only the order matters
  genres: [rock, indie] # most fitting first; optional
  deezer: 399 # their Deezer artist ID, for samples; optional
  deezer_check: shared-name # why the backfill wasn't sure of it; optional
  years: [1997, 1997, 2000, 1992, 2007] # when their top tracks first came out; optional
  musicbrainz: # who they are on MusicBrainz; optional
    ids: [a74b1b7f-71a5-4011-9441-d0b5e4122711]
    start: 1991
```

- **Popularity is a ranking, not a tier.** It's the square root of the artist's Last.fm listeners times their scrobbles (`popularityOf` in `packages/catalog/src/lastfm.ts`), so how many people know them and how much those people play them count equally, and only the order matters.
- **Genres** come from a fixed list in `packages/festival/src/genres.ts`: pop, rock, indie, hip-hop, rnb, electronic, folk and jazz, the eight the import's Last.fm users listen to most. Tags for other genres map to the nearest of them: metal and punk to rock, country to folk, and K-pop and Latin pop to pop. An artist can have up to three, or none. Rooms draft from the genres their owner picks (see [Room settings](#room-settings)). It's in `@draft/festival`, which `@draft/api` builds the room setting from, so it runs in the browser too.
- **Deezer** is where players hear a sample of each artist (see [Samples](#samples)): the ID of their page, as in `deezer.com/artist/399`. The backfill fills it in (see [Deezer IDs](#deezer-ids)). It's missing for an artist nothing matched. `deezer_check` says why the backfill wasn't sure of it, for an admin to check: `shared-name` or `no-sample`.
- **Years** say when each artist's best-known songs came out: the year each of their top 5 tracks on Deezer first came out, most played first. The years backfill fills them in (see [Years](#years)). They're missing until it has looked the artist up, and an artist without a Deezer ID has none. An artist is in each decade one of their years falls in, for rooms that draft from decades (see [Room settings](#room-settings)), unless an admin picked their decades (see [Editing artists](#editing-artists)): a compilation's date can put a 1950s artist in the 1990s. The decades are listed in `packages/festival/src/decades.ts`, which `@draft/api` builds the room setting from, like the genres. The server applies them to the `artists` table with the rest of the import (`import_years`).
- **MusicBrainz** says who the years backfill found the artist to be on MusicBrainz, so later runs needn't find them again: the IDs it searches releases by (theirs, any namesake's, and the bands they were members of) and `start`, the first year they could have released anything, when MusicBrainz says. A wrong match can be fixed by hand, and deleting it has the next run find them again. Only the backfill reads it; the server doesn't.
- **Rules:** ids and names are unique (names ignoring case), popularity is greater than 0, genres are from the list, without repeats, a Deezer ID is a positive whole number, years are up to 5 years from 1900 on, and `musicbrainz` has at least one MusicBrainz ID. Loading fails if the file breaks one, with an error naming each bad entry.
- **Size:** enough for a full room (see [Pool depth](#pool-depth)), from huge to niche, so consecutive games feel different.
- **Editing:** never change an `id`: lineups and votes refer to it. The import keeps everyone in the file but looks up their popularity and genres again, so hand edits to those are lost: change the catalog by accepting suggestions instead (see [Reviewing](#reviewing)). `pnpm --filter @draft/catalog test` checks the file.

Code reads the catalog through the `CatalogSource` interface in `@draft/catalog`. `YamlCatalogSource` reads the import file it's given, or the package's own `artists.yml` by default, validates it once and keeps it in memory. The server passes it `CATALOG_PATH` from its config; the package itself reads no environment variables. The API checks it on boot and refuses to start if it's invalid. Drafts and the catalog page read the database through the server's `Catalog` (`apps/server/src/artists/catalog.ts`), which is a `CatalogSource` too.

### Catalog edits

The catalog is the `artists` table. Each row has two kinds of columns:

- **What the import says:** `lastfm_name`, `listeners`, `lastfm_genres`, `import_deezer_id`, `import_deezer_check`, and `imported`, whether the latest import has the artist.
- **What admins decided:** `name`, `genres`, `decades` and `deezer_id` once an admin has set them, a pinned `tier`, `added` (in the catalog even when no import has them) and `removed` (out of it even when the import has them).

An artist is in the catalog when they're imported or added, and not removed. Their name, genres and Deezer ID are the admins' if set, or else the import's, and their decades are the admins' if set, or else those of their `import_years`. An admin's value is kept even when it's the same as the import's at the time, so an edit always sticks: later imports only change what no admin has set. Tiers come from popularity (the `listeners` column holds it), so an artist pinned to a tier gets the popularity of the artist in the middle of it, and keeps landing there as imports change the numbers. Game code still reads tiers from popularity alone. Rows are never deleted, because lineups and votes refer to artists by `id`.

**Applying the import.** The first time the server reads the catalog after starting, it applies `artists.yml` to the table if the file differs from the last one applied (`catalog_imports` keeps a hash of each). It writes only the import's columns, so it never undoes an admin's change, and an artist the file no longer has stays in the table with `imported` off. So a new import reaches production by merging it: the deploy restarts the server, which applies it.

**Edits.** Every change an admin makes is a row in `artist_edits`: the artist, the admin, the suggestion it accepted if any, and each field it changed, before and after. Admins make them on the artist's page (see [Editing artists](#editing-artists)), or by accepting a suggestion:

- **Tier:** pins the artist to that tier.
- **Add:** adds the artist, with an `id` made from their name the way the import makes one. An artist the table already has, because an import dropped them or an admin removed them, comes back with the import's data. Anyone else is new, and is looked up first, as the import would (see [Looking up an added artist](#looking-up-an-added-artist)): their popularity, genres and Deezer page. Their tier then comes from their popularity, unless the admin pins one, and must be picked when Last.fm doesn't know them (`tier_required`).
- **Remove:** removes the artist.

Undoing an edit is another edit, which puts back what each field was before. It's refused while one of those fields has been changed again since, because that later change would be lost: undo the later one first. Imports don't count, since they don't write these fields.

`createCatalog` in `apps/server/src/artists/catalog.ts` reads the table on first use and keeps the catalog in memory until the next edit. Edits and imports take the same advisory lock, so they run one at a time.

### Looking up an added artist

When an admin adds an artist who isn't in the table yet, on `/admin/artists` or by accepting a suggestion, the API looks them up first, outside the catalog's lock, the way the import and the Deezer backfill would: their popularity from their Last.fm listeners and scrobbles, their genres from their Last.fm tags, and their Deezer page, with a `deezer_check` when it isn't sure (see [Deezer IDs](#deezer-ids)). It writes them to the import's columns (`listeners`, `lastfm_genres`, `import_deezer_id`, `import_deezer_check`), so their tier comes from their popularity like everyone else's, admins can change anything on their page, and a later import that has them refreshes the same columns. Their years come next, in the background (see below).

It needs `LASTFM_API_KEY` on the API, a Fly secret in production. Without it, or when Last.fm doesn't know the artist, they're added only with a tier the admin picks. A Last.fm failure is logged as a warning (`Last.fm lookup failed`) and handled the same way, and a Deezer failure leaves them without a page for an admin to set. The lookup is in `apps/server/src/artists/lookup.ts`, using `@draft/catalog`'s Last.fm and Deezer code.

**Their years.** The years backfill only covers `artists.yml`, so the server looks up the years of artists the import doesn't have, the same way (see [Years](#years)), and writes them to `import_years`. It does so in the background, one artist at a time, since MusicBrainz allows one request a second and a lookup takes 10–30 seconds: their page shows "Not known yet" under Decades until it's done. It looks them up after an addition, on the admin page or by accepting a suggestion, and once after each restart, for added artists who still have none, so an addition a deploy cut short is finished. When an admin changes an artist's Deezer page, it looks up their years again from the new one; for an artist the import has, the next import that changes `artists.yml` puts back the file's years, from the file's page. A request MusicBrainz turns away is tried again after a pause, slowing the pace, as the backfill script does. A lookup that still fails is logged (`artist years lookup failed`) and leaves the years as they were. When it's worth trying again, because a service turned it away, timed out or dropped the connection, the artist is queued again after 5 seconds, 30 seconds, 2, 10 and 30 minutes, and then every hour until it works, with other artists looked up meanwhile. One a service answered no to, such as a 404, isn't. The queue is `apps/server/src/artists/years.ts`, and the lookups share one MusicBrainz pace with the admin page's, at most one request every 2 seconds, from the same helper as the backfills (`@draft/catalog/spaced`).

**Their popularity.** Artists the import doesn't have keep the popularity the lookup gave them, in `listeners`, until an import that has them or an admin's lookup writes it again.

### Importing from Last.fm

```sh
pnpm --filter @draft/catalog import:lastfm
```

This updates `artists.yml` with the artists a group of players listen to: the Last.fm users in `LASTFM_USERS`, comma-separated, set in `.env` or the environment. They're kept out of the repo, since they're people's accounts: the file says only how many there were. `popularity` comes from each artist's global listeners and scrobbles, and `genres` from their Last.fm tags. It also needs a Last.fm API key (free, from last.fm/api/account/create) in `LASTFM_API_KEY`. It runs by hand, not in CI: libraries keep growing, so review the diff before committing. The server applies the file to the database when it next starts, so merging it deploys it (see [Catalog edits](#catalog-edits)).

- **Who stays:** everyone already in the file. It looks up their popularity and genres again, so their tiers follow Last.fm's numbers. One Last.fm no longer knows by their name keeps the file's numbers, and it prints them to fix by hand.
- **Who's added:** it fetches every artist each user has ever played, all time rather than recent listening, and adds anyone one of them has played at least 50 times (`MIN_PLAYS`) who has at least 500,000 Last.fm listeners (`MIN_LISTENERS`). It's one person's plays that count, not the group's added up: four people each trying a song once isn't knowing them. The floor keeps the long tail of the libraries out, since a fifth of the catalog are always openers. It prints whom it added and how many artists each genre has, and warns about any genre with fewer than 60.
- **Decades:** then it makes sure every decade from the 1960s to the 2020s has enough artists for a 4-player room on its own (40), spread evenly across the genres that had artists then: no electronic before the 1970s, and no indie or hip-hop before the 1980s. Artists it keeps count in each decade their `years` put them in (see [Years](#years)). For a decade short of 48, it goes down Last.fm's top artists for the decade's tag ("60s", "70s" and so on), past anyone under the listener floor, and takes one only when one of their genres has fewer than its even share of the 48 in that decade. If a genre runs out of candidates, those passed over fill the decade, the least-represented genre first. It stops after looking up 500 for a decade, and prints whom it added for each. The new artists have no years yet: run the Deezer backfill and then the years backfill, and check the decades the years backfill prints, since Last.fm's tags and the years don't always agree. The decades are listed in `packages/festival/src/decades.ts`, and which genres each is balanced across in `packages/catalog/src/decade-fill.ts`.
- **Tiers** come from global popularity, so they say how big an artist is, not how much the group plays them.
- Names with the same slug are one artist under different spellings, like `JAY-Z` and `JAŸ-Z`: the most popular one stays (listeners overlap, so they aren't added up). A short list in `packages/catalog/src/names.ts` corrects Last.fm spellings that would otherwise show, such as `JAŸ-Z`, and popularity comes from the corrected name.
- An artist already in the catalog under a name with the same slug keeps its `id`. New artists get a slug of their name, numbered if it's already an existing artist's id.
- It skips names Last.fm doesn't know, names with no Latin letters to make an id from, and names in `EXCLUDED_NAMES` in `names.ts`: ones that aren't performers a lineup could book, such as a cartoon's soundtrack, and artists players can't hear, whose Deezer page has no tracks. It prints what it skipped. Removing an artist on `/admin/artists` (see [Editing artists](#editing-artists)) also keeps them out after an import; `EXCLUDED_NAMES` keeps them out of the file too, so they don't count toward a genre or a decade.
- Removing an artist is safe: a room copies its pool when the draft starts, so finished lineups keep their names.
- **Requests:** each artist it looks up takes two, for their stats and for tags, or only the first for a candidate under the listener floor. They start 250 ms apart, to stay under Last.fm's limit of 5 a second, without waiting for the answer to the one before. A request gives up after 10 seconds, because Last.fm now and then never answers, and a failed one is retried four times, waiting longer each time. A full run takes about 10 minutes. On a laptop, keep it awake for that long (on a Mac, prefix the command with `caffeinate -i`): if it sleeps, every request in flight fails and the import stops without writing anything.
- **Genres:** tags map to genres through `TAG_GENRES` in `packages/catalog/src/tag-genres.ts`, and tags that aren't genres, like "seen live" or "female vocalists", are ignored. Only tags used at least 20 on Last.fm's 0–100 scale count, and an artist keeps at most three genres, in tag order.
- It prints the artists that got no genres and the most common tags that didn't map to one, so you can add a mapping when a real genre is missing.
- Artists who stay in the catalog keep their Deezer ID and its `deezer_check`. It doesn't look up new artists' IDs: it says how many have none, and the backfill fills them in (see [Deezer IDs](#deezer-ids)).

### Deezer IDs

```sh
pnpm --filter @draft/catalog backfill:deezer [--all]
```

This fills in the `deezer` ID of each artist in `artists.yml` that has none, and its `deezer_check` when it isn't sure, and changes nothing else. It needs no key, and runs by hand like the import: review the diff before committing, and merging it deploys it (see [Catalog edits](#catalog-edits)). `--all` looks everyone up again, replacing the IDs the file has. It saves every 20 artists, so a run that stops can be started again and picks up where it left off. The matching is in `packages/catalog/src/deezer.ts`, and reading an ID from a link in `packages/festival/src/links.ts`, which the admin page shares through `@draft/api`:

1. **Deezer's search:** the artist with exactly the name (ignoring case, accents, punctuation, "&" and a leading "The") and the most fans. When that one has a sample and no other artist with the name has more than a tenth of their fans, that's them.
2. **MusicBrainz**, when the search is unsure: several artists share the name, or the pick has no sample. MusicBrainz links the artist to their Deezer page. Those links can point at a deleted or empty duplicate page, so only a page with a sample counts, and of several, the one with the most fans.
3. Otherwise the search's pick still stands, even without a sample, since it can get one later.

It marks the artists it isn't sure of with `deezer_check`: `shared-name` for a guess among artists who share a name, and `no-sample` for a page with nothing to play. Once deployed, admins check them, with those it found no page for, on `/admin/artists` (see [Checking Deezer pages](#checking-deezer-pages)). It also lists them at the end.

MusicBrainz allows one request a second for each IP address, so the script asks it only when the search is unsure, at most one request every 2 seconds, since other clients behind the same address count too, and slows down when it answers 503. The whole catalog takes about 10 minutes. Node's `fetch` doesn't use a proxy by default: behind one, as in a cloud session, run it with `NODE_USE_ENV_PROXY=1`.

### Years

```sh
pnpm --filter @draft/catalog backfill:years [--all | --artist <id>... | --before <year>]
```

This fills in the `years` of each artist in `artists.yml` with a Deezer ID and no years, and changes nothing else. Like the Deezer backfill, it needs no key and runs by hand, and `--all` looks everyone up again. `--artist <id>`, given once for each, looks up the artists named, and `--before <year>` those with any year before it, for after a change to the lookup. The two can be combined. It saves after each artist, so it's safe to stop: running the same command again picks up where it left off, from `packages/catalog/.backfill-years-progress`, and retries any artist whose lookup failed, as when MusicBrainz stops answering for minutes. Those keep their years until then. It prints each artist's tracks with their years, to check by eye, and then how many artists each decade has: those with any of their top tracks in it, and those with most of them in it. The lookup is in `packages/catalog/src/years.ts`:

1. **Their top tracks on Deezer:** the first 5 whose main artist is them, skipping Christmas songs, the same tracks a sample plays (see [Samples](#samples)).
2. **Each track's year: when the song first came out.** Deezer dates a track by the release it's on, which for older artists is usually a remaster or a compilation, so The Smiths' hits come back as 2008. And a top track can be a later version of the song, such as "Smalltown Boy (feat. Perfume Genius)" from 2024. So MusicBrainz is searched for the song itself, on the artist's own original releases, and the earliest of those counts, along with Deezer's date:
   - **The artist** is found on MusicBrainz by name first, and then searched for by their MusicBrainz ID, so spelling and namesakes don't matter. When several artists share the name, all of them are searched: their songs rarely share a name. So are the bands each person was a member of, from MusicBrainz's relations: Jimi Hendrix's hits are credited to the Jimi Hendrix Experience, and Paul McCartney's "Let 'Em In" to Wings. A group's aren't looked up, since a group isn't a member of one. What's found is saved as the artist's `musicbrainz` (see [The catalog](#the-catalog)), and later runs use it instead of finding them again, `--all` included.
   - **The song** is matched by its own name, without version notes in brackets or after " - " (brackets before the name are part of it, as in "(The Best Part Of) Breakin' Up"), and without featured artists, so "Instant Karma! (We All Shine On)" is the same song as "Instant Karma!".
   - **An original release** is an official album, single or EP credited to the artist or one of those bands. MusicBrainz marks compilations, live albums, remix albums and the like as such, and they never count, whatever their titles say. Neither do promos and bootlegs. A soundtrack counts when it's credited to the artist, as the Bee Gees' "Saturday Night Fever" singles are, but not when it's credited to various artists.
   - **The release's own date** counts, not the date MusicBrainz gives a recording's first release, which one misdated compilation can set: a compilation dated 1978 made "Billie Jean" come out before _Thriller_.
   - **One search asks for all 5 songs at once**, which finds every recording of them for most artists. A search returns at most 100 recordings, though, so when the songs have more between them, as the Beatles' do, each song is searched on its own. While a song has more than its search returned, it searches again for recordings out before the earliest year found so far (from the artist's start, see below), up to 4 more times.
   - When the search finds nothing, as for an artist MusicBrainz doesn't have, or a song first out on a various-artists soundtrack, the track's ISRC is looked up instead. A track with no date from either is left out.
3. **A reissue's date never counts:** a remaster, a live recording, a remix, a re-recording, or a deluxe, expanded or anniversary edition. When the title says it's one after the song's name, as in "Hey Jude (Remastered 2015)" or "Valerie (Live At BBC Radio 1 Live Lounge)", Deezer's date is skipped, and years from the reissue's on are dropped, so a reissue whose original isn't found gets no year rather than the reissue's. The words only count after the song's name, so "Live Forever" isn't a live recording.
4. **No year before the artist's career began.** MusicBrainz now and then has a release dated wrong, which would win as the earliest: Jamiroquai's "Canned Heat" once came back as 1984, before the band formed. So years before the artist's start are dropped: when MusicBrainz says a group formed, or 10 years after a person was born. When several artists share the name, the earliest start counts, so a namesake can't drop real years.

A reissue that doesn't say so in its title, and isn't on MusicBrainz under the song's name, can still get the reissue's year. And an original release dated wrong on MusicBrainz still wins: a Hong Kong EP dated 1964 makes "Paint It, Black", from 1966, a 1964 song. Guessing which early release is wrong dropped more real ones, such as the 1969 original of "Gimme Shelter" among the singles and EPs that came after it, and a wrong date seldom moves a song out of its decade, which is what rooms draft by. MusicBrainz requests go at most one every 2 seconds. Finding an artist takes one, and one more for each person among them, to look up their bands, and none once their `musicbrainz` is saved. Their songs then take one, or for an artist with many recordings, one more for each song and for each search for earlier ones, and a track the search doesn't find takes one for its ISRC. So a group already found takes one request, and one found by name takes 2 or 3. `MUSICBRAINZ_GAP_MS` sets another gap between requests, in milliseconds, at least 1000, for both backfills. A shorter gap isn't always faster: MusicBrainz refuses more requests near its limit, and each refusal makes the gap grow. At 1100 on a home connection, one run was slower than at 2000. The Deezer backfill clears an artist's years and `musicbrainz` when it changes their Deezer ID, since they'd be another page's.

### Assigning tiers

When a draft starts:

1. Take the room's pool: the artists in its genres, or the whole catalog (see [Room settings](#room-settings)). Sort it by popularity, breaking ties by `id` so tier boundaries are always the same.
2. Split it by percentile into the 5 tiers. The top slice becomes headliners, the next slice sub-headliners, and so on. When the total doesn't divide by 5, the slices differ by at most one artist, and the top tiers get the extras.

### Suggestions

Players send suggestions from **Submissions** (`/submissions`), a theme-neutral page linked as **Feedback** from the site menu. It has a section per theme, and each theme adds its own. The festival section links to the catalog at `/festival/artists`, which lists every artist in the tier a draft would put them in, and to the form at `/festival/artists/suggest` (`/festival/artists/suggest/remove`, `/festival/artists/suggest/genres` and `/festival/artists/suggest/other` open it on "remove an artist", "change an artist's genres" and "something else"). The form picks the artist from a search box that narrows the catalog as you type, ignoring case and accents, grouped by tier. There are five kinds:

- **Move an artist to another tier:** they think someone's bigger or smaller than they're listed.
- **Add an artist:** someone missing, optionally with the tier they'd fit in. Names already in the catalog (ignoring case) are turned away.
- **Remove an artist:** someone who shouldn't be in the catalog, with an optional note.
- **Change an artist's genres:** 1 to 3 genres from the list, most fitting first, so genre rooms get them right. The form starts from the artist's genres, and the same genres again, in any order, are turned away.
- **Something else:** a free-text note, optionally about one artist: a wrong name, a duplicate.

The site menu links only to Submissions, never to one theme's pages.

#### Reviewing

Suggestions don't change anything until an admin accepts them. Each is a row in `artist_suggestions`, with the artist's tier when it was made (the catalog moves on), and a `status` of `open`, `accepted` or `declined`.

Admins review them at `/admin/submissions`, reached from a **Review submissions** entry at the top of the Feedback page that only admins see, so the site menu is the same for everyone. It has a tab per status, newest first. Each submission says what it asks for, the note, and who sent it (a username, or "a guest"), with **Accept** and **Decline**, or **Reopen** once it's handled.

Accepting a tier change, an addition, a removal or a genre change changes the catalog at once (see [Catalog edits](#catalog-edits)). A genre change sets the artist's genres, and they stay, even when they're the import's. Tier changes and additions have a tier picker, set to the suggested tier: the admin can pick another. An addition's picker also offers **By popularity**, the default when none was suggested, which leaves the tier to their popularity. Reopening or declining an accepted suggestion undoes its change, unless the artist has been changed again since: undo the later change first. Accepting "something else" only marks it handled. Accepting is refused when:

- the artist isn't in the catalog anymore,
- an addition's artist already is (by `id`, so `Big  Thief` matches `Big Thief`), or
- a removal, or undoing an addition, would leave a tier with fewer artists than a full room needs (16). Add artists to that tier first.

Reviews run one at a time, so two removals can't both pass that check. Suggestions accepted before catalog edits existed have no edit, so reopening them changes nothing.

On the **Accepted** tab, each tier change, addition and removal says whether its change is still in effect, and where the artist is now: "In effect: Headliner now", or "No longer in effect: not in the catalog". A change stops being in effect when a later edit changes the same thing, or when an import drops the artist.

Admins are accounts with `is_admin` set. There's no UI to grant it, so it's set in the database, and every admin request checks it again, so unsetting it takes effect at once:

```sql
update accounts set is_admin = true where lower(username) = lower('…');
```

#### Editing artists

Admins can also change any artist directly at `/admin/artists`, linked as **Edit artists** under Review submissions on the Feedback page and from the review page. It lists every artist, in the catalog or out of it, with their tier. Filters narrow the list by name, tier (including out of the catalog, which is hidden until picked), genre and decade: any choice within a filter matches, every filter must match, and each choice shows how many artists picking it would leave. The Deezer pages to check are folded away above them. **Add an artist**, above the list, opens a dialog to add one, by popularity or in a tier, with the same rules as accepting a suggestion to add them. It takes their name or a link to their Last.fm page (`last.fm/music/<name>`), which holds their name exactly as Last.fm spells it, the spelling the lookup needs, accents and all: the form shows the name it read. It says which tier they landed in.

Each artist's page (`/admin/artists/<id>`) shows the artist as drafts use them now, a form, and their history: every change, newest first, with who made it and whether it came from a suggestion. It doesn't show what the import said: only what's in effect. Under their name and tier, it lists their genres, decades (see [Years](#years)), Deezer page, with a link to check it, popularity, and what admins have changed (pinned, renamed, own genres, own decades, own Deezer ID, Deezer checked, added, removed, or not in the import). The form starts from those values and changes:

- **Name:** it can't be empty, or another catalog artist's name (ignoring case).
- **Genres:** up to three, most fitting first: the first picked comes first.
- **Decades:** at first, the decades of their top tracks (see [Years](#years)). Picking others replaces them, for when a reissue or a compilation dated a track wrong, and **Follow their top tracks** goes back to them. An artist needs at least one.
- **Tier:** a pinned one, or "By popularity".
- **Deezer:** the link to the artist's page on Deezer, or its ID. A share link (`link.deezer.com`) won't do, since only Deezer can tell which artist it leads to: copy the link from the artist's page in a browser. An artist with a page can't be left without one.
- **In the catalog:** taking an artist out sets `removed`. Putting back one the latest import doesn't have also sets `added`.

Saving sends only the fields the form changed, as one edit (see [Catalog edits](#catalog-edits)), and what it sets stays: later imports don't change it. In the history, "automatic" is a value nobody had set, which followed the import. It's refused when it would leave a tier with fewer artists than a full room needs, and when it would leave an artist in the catalog with neither a popularity nor a tier, such as an added artist without a pinned tier.

#### Checking Deezer pages

At the top of `/admin/artists`, **Deezer pages to check** lists the catalog's artists whose Deezer page an admin hasn't decided on, and that need a look: the backfill's `deezer_check` (another artist has the name, or the page has no sample), or no page at all. Each links to their page on Deezer. **It's them** confirms it, by keeping the import's ID as the admin's. When it's the wrong artist, the admin opens the artist and pastes the right one. Either takes them off the list, and undoing that edit puts them back.

### Samples

Players hear samples of an artist, the 30-second previews of their top tracks on Deezer (their own, not those they're only featured on, and not Christmas songs, which top the charts every December), from the play button beside them: on the draft screen's auction card, and in the lineups on the vote and results pages. When one track's preview ends, the next one plays, up to their top five, so a long auction isn't silent. One artist plays at a time, credited with a link to the track playing on Deezer. On the draft screen, a sample stops when the artist's lot ends, and **Play a sample of each artist as they come up** starts each one on its own. It's off at first and remembered on each device, so phones in one room don't all play at once. In a room with a [shared display](game.md#shared-display), the display plays each artist instead, while its sound is on, with no play button beside them, and phones offer no samples. Browsers can refuse sound a page starts before the player has tapped it, as after a reload: the card then says to press play.

The page asks `GET /api/artists/:id/sample` for the previews when it's about to play, because Deezer's links expire within minutes. They come from Deezer unless the API's `SAMPLE_SOURCE` is `itunes` (see [From iTunes](#from-itunes)). The API asks Deezer for the top 25 tracks of the artist's Deezer ID (see [Deezer IDs](#deezer-ids)) and keeps the first five whose main artist is them, that have a preview and that aren't Christmas songs (by words such as "Christmas", "Xmas" or "mistletoe" in the title or the album's title), and keeps the answer until the links have just long enough left for all of them to play, so a room pressing play at once makes one request. An artist without a Deezer ID or a preview has no sample, and when Deezer doesn't answer, the button says so and can be pressed again.

#### From iTunes

Deezer is closing its public API, so samples can come from Apple's iTunes Search API instead, with `SAMPLE_SOURCE=itunes` on the API, which `apps/server/fly.toml` sets in production. iTunes needs no key, and the catalog needs nothing new: the API finds the artist by their name, taking the first artist iTunes finds with exactly the name (as `matchKey` compares them), and plays their top five songs with a preview in iTunes's order, with the same rules as Deezer's: their own, no Christmas songs, and each title once, since iTunes lists a song again for each album it's on. A test on a fifth of the catalog found every artist, the right one each time, with previews for their top songs. The track links go to Apple Music, and the player credits it. iTunes's links don't expire, and Apple allows about 20 requests a minute from each address, so each artist's answer is kept a day, and a first press costs two requests. The client is `packages/catalog/src/itunes.ts`.

### Planned

- **Bigger Last.fm import:** a scheduled job that builds a catalog of a few thousand artists with genre tags, and refreshes it weekly or monthly, instead of the hand-run import.
