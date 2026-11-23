# Draft Party

**Run live auction drafts with your friends, then let people vote on who drafted best.**

Every player starts with the same budget. Each round, the game puts a new artist up for auction, and everyone bids live until the clock runs out. When the draft ends, every player has built a music festival lineup. Then the lineups are shared and voted on.

> Music festivals are the only theme for now. The game is designed so other themes (sports teams, restaurant menus, etc.) can be added later.

---

## How it works

### 1. Create a room

One player creates a room and becomes the **room owner**. A player can't create a room while they're in another open one (in the lobby or drafting), whether they own it or joined it, so to create another they delete or leave that room, or wait for its draft to finish. They share a link or code, and friends join the lobby. A room holds **2–4 players**, and the room owner picks the limit. The lobby **locks when the draft starts**, so nobody can join partway through. Until the draft finishes, the room owner can **delete the room**: everyone is sent out and the code stops working. During the draft, this is **Cancel draft**: the draft stops for everyone, and the room goes with every lineup so far, so nothing is voted on.

The home page lists **your rooms** (ones you created or joined on this device, until their voting ends), **recent results** (see [Results](#results)) and **open lobbies** (public rooms still waiting for players).

Before the draft starts, the room owner configures:

- **Max players:** how many players can join, from **2 to 4** (default **4**). It can't go below how many have already joined.
- **Visibility:** **private** (default), reachable only by link or code, or **public**, listed on the home page as an open lobby until the draft starts
- **Budget:** how much each player can spend (default: **$30**)
- **Timers:** the opening time limit (default **15s**) and the bidding countdown (default **10s**)
- **Genres:** which genres the artists come from (default: **any genre**, the whole catalog). See [Room settings](#room-settings)
- **Voting audience:** whether voting is for players only, or also open to people outside the group (see [Voting](#voting)). The room owner can change this when the draft ends.
- **Voting window:** how long voting stays open (default **24 hours**). The room owner can change it when the draft ends too.

Players pick a name of up to **12 characters** (so it fits on a player card), unique in the room ignoring case.

The draft order is **randomized** when the draft starts. Nobody chooses it.

Every other player clicks **I'm ready** when they're happy with the settings, and can take it back with **Not ready**. The lobby shows who's ready, and the room owner can only **start the draft once everyone is ready**. Changing a setting clears everyone's ready, so they agree to the new settings. The room owner doesn't need to: starting the draft is how they say it.

### 2. Live auction

Every lineup has **5 artists**.

Each round:

1. The **system picks** the next artist from the pool and puts them up for auction (see [How artists are picked](#how-artists-are-picked)).
2. The next player in the draft order is the **auction opener**. They **make the opening offer**, which can be any amount from $0 up to their whole remaining budget.
3. **The auction opener can skip** instead, if they don't want the artist (see Skipping, below).
4. **The countdown doesn't start until the opening offer is made.** The auction opener has a time limit to open (default 15 seconds). If it runs out, **whatever amount is in their offer field is submitted as the opening offer**. If the field was never changed, that's $0.
5. Then bidding is **live and open**: any player can bid at any time, as long as their bid is higher than the current high bid.
6. Every new bid **resets the countdown** (default 10 seconds).
7. When the countdown reaches zero, the highest bidder wins the artist, and the price comes out of their budget. If nobody beats the opening offer, the auction opener wins the artist at that price. The lot can also end sooner, when everyone else passes or folds (see below).
8. After a **5-second break**, the next artist comes up.

Bidding rules:

- A bid must beat the current high bid by at least **$1**.
- **You can't bid against yourself.** While you hold the high bid, including the opening offer, you can't bid again until someone outbids you.
- **You can bid as much as you want**, up to all of your remaining budget. There's no money held back for empty lineup slots.
- Going all-in is a real gamble. With **$0 left**, the only way to win an artist is to open at $0 when you're the auction opener, and then **no one else can bid**.
- A player whose lineup is full stops bidding.

Passing and folding:

- **Pass** sits out the current high bid. You can't bid again until **someone else bids**: then you can bid or pass again.
- **Fold** sits out the rest of this artist, whatever anyone bids next. It's only offered when more than 2 players are still in the lot: with 2, a pass already ends it.
- The high bidder can't pass or fold, and neither can anyone during the opening offer.
- As soon as **nobody but the high bidder can still bid** (everyone else has passed, folded, can't afford more than the high bid, or has a full lineup), the high bidder wins at once, without waiting for the countdown. With 2 players, that means a pass ends the lot.

Skipping:

- The auction opener can **Skip** instead of opening. The next player in draft order (skipping full lineups) becomes the auction opener for the same artist, with a fresh opening time limit. They can open or skip too.
- If **everyone skips**, nobody wants the artist. They're dropped from the draft for good, and after the break a different artist comes up. The draft order moves on as usual: the player after the artist's first auction opener opens the next one.
- If nobody else could bid (everyone else has a full lineup or no money), the opener has no offer to make. They get **Claim for free**, which wins the artist at $0 at once, or **Skip**.
- The same goes for the last player who could open, once **everyone else has skipped** the artist: a skip would drop them, so nobody else wants them. They get **Claim for free**, or **Skip** to drop the artist.
- Skipping only gives up the opening. A player who skipped can still bid once someone opens, unless every other player skipped too.
- If the time limit runs out, the offer field is submitted as usual, so a player who's away still opens.
- The last player who could open can't skip if no other artist is left anywhere in the pool.
- **Each player has 5 skips for the whole draft.** Every skip uses one, including the last one that drops an artist. With none left, a player has to open when it's their turn. The Skip button shows how many they have left.

### Draft order

The draft order is **randomized** at the start of each game. It moves **one player down for each new artist** and wraps around at the end. Players whose lineups are already full are skipped.

The draft order matters for only two things:

- **Opening:** the auction opener makes the opening offer, and that offer starts the countdown.
- **Tie-breaking:** bids are processed in the order the server receives them, so the first bid at a given amount takes the lead, and an equal bid that arrives after it is rejected as too low. The draft order is only a fallback, for the rare case where two equal bids arrive at exactly the same time. Then the player closest to the auction opener in draft order wins.

### Disconnects

If a player disconnects, the draft **keeps going without pausing**:

- They don't place any bids while they're gone.
- When they're the auction opener, the opening time limit runs out and whatever is in their offer field is submitted. If they never changed it, that's $0.
- They can rejoin at any time and pick up where they left off, with the same budget and lineup.

### 3. Finish the draft

The draft **continues until every lineup has 5 artists**. Every artist that comes up goes to someone, unless every player skips it. Each player ends up with a festival lineup, and the price they paid for each artist is recorded.

Unused money only matters as a **tie-breaker** in voting (see [Results](#results)).

### Example

There are 3 players with $30 each. The draft order is **Ana → Ben → Cal**, so the auction opener rotates each item.

| #   | What happens                                                                                                                     | After the item                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | **Ana opens** at $5, which starts the countdown. Cal bids $10, then Ben bids $22. **Ben wins for $22.**                          | Ana $30 · 0<br>Ben $8 · 1<br>Cal $30 · 0 |
| 2   | **Ben opens** at $1. Cal outbids him and **wins for $15.**                                                                       | Ana $30 · 0<br>Ben $8 · 1<br>Cal $15 · 1 |
| 3   | **Cal opens** at $2. Ben goes all-in at $8 and nobody tops it. **Ben wins for $8.**                                              | Ana $30 · 0<br>Ben $0 · 2<br>Cal $15 · 1 |
| 4   | **Ana opens** at $1. Cal bids $10, then Ana bids $11. **Ana wins for $11.**                                                      | Ana $19 · 1<br>Ben $0 · 2<br>Cal $15 · 1 |
| 5   | **Ben opens** at $0 because he's broke. Nobody bids. **Ben wins for $0.**                                                        | Ana $19 · 1<br>Ben $0 · 3<br>Cal $15 · 1 |
| …   | Bidding continues until all three players have 5 artists. Ben can only add artists when he's the auction opener and nobody bids. |                                          |

"After the item" shows each player's money left · artists won.

### 4. Share and vote

Each lineup is turned into a shareable **festival poster** page. Artists are billed **by tier, then by price paid**. If a player won two headliners, both go at the top, and the one that cost more gets top billing.

Voting starts within the group of players. If the room owner chose to, it also opens to people outside the group.

---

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

1. The draft starts in **tier 1**. The system keeps putting up **headliners only** until **every player has at least 1 artist**.
2. Then it drops to **tier 2** and keeps going until every player has at least 2 artists.
3. It repeats this at each tier until every lineup has 5 artists.

Within a tier, the system picks at random from the artists that match the room's settings. If a tier runs out of artists, it moves on to the next tier down.

Every player with an open lineup slot can bid in every tier, even if they already have an artist from that tier. A player can win as many artists from the same tier as they can afford, such as two or three headliners. The tier still doesn't drop until everyone else has caught up.

### Pool depth

Each tier must hold enough artists to cover every player. In practice, a tier needs at least **2× the number of players**, so a 4-player room needs 8 or more artists in each tier. The catalog holds enough artists for a full room, and a test fails the build if an edit cuts it below that (5 tiers × 2 × 4 players = 40 artists).

### Room settings

**Genres** are the one pool parameter. The room owner picks any of the catalog's genres (see [The catalog](#the-catalog)), and the pool is every artist with at least one of them. With none picked, the default, the pool is the whole catalog. The settings only offer genres with enough artists on their own for a full room (`GET /api/genres`), so any choice of them can start whatever the player limit. A genre the room already has stays on offer until it's cleared, and with no genre to offer, the setting is hidden.

Tiers are assigned within the pool (see [Assigning tiers](#assigning-tiers)), so a jazz room gets the biggest jazz acts as its headliners, even though they'd rank below today's pop stars across the whole catalog. Artists keep their catalog tier everywhere else, such as the catalog page.

The API checks too: the genres must hold enough artists for the player limit (see [Pool depth](#pool-depth)), so a room can't be created with genres that don't, and the owner can't change the genres or the player limit to ones that don't (`too_few_artists`). The catalog can still shrink after that, so starting the draft checks again (`pool_too_small`).

---

## Artist data

Artists come from **our own catalog**, the `artists` table in the database. An import of what a group of players listen to on Last.fm fills it (see [Importing from Last.fm](#importing-from-lastfm)), and admins change it by accepting suggestions (see [Reviewing](#reviewing)). The game never calls an API in the middle of a draft, so rate limits, slow responses and bad data can't break a game, and a draft copies its pool when it starts, so nothing changes under it.

### The catalog

Each artist has a stable `id` (a lowercase slug), a `name`, a `popularity` and `genres`. The import writes them to `packages/catalog/artists.yml`:

```yaml
- id: radiohead
  name: Radiohead
  popularity: 8522662 # Last.fm listeners; bigger = more popular, only the order matters
  genres: [rock, indie] # most fitting first; optional
```

- **Popularity is a ranking, not a tier.** It's the artist's Last.fm listener count, and only the order matters.
- **Genres** come from a fixed list in `packages/catalog/src/genres.ts`: pop, rock, indie, hip-hop, rnb, electronic, folk and jazz, the eight the import's Last.fm users listen to most. Tags for other genres map to the nearest of them: metal and punk to rock, country to folk, and K-pop and Latin pop to pop. An artist can have up to three, or none. Rooms draft from the genres their owner picks (see [Room settings](#room-settings)). The list is also exported as `@draft/catalog/genres`, which `@draft/api` builds the room setting from, so `genres.ts` runs in the browser too and imports nothing.
- **Rules:** ids and names are unique (names ignoring case), popularity is greater than 0, and genres are from the list, without repeats. Loading fails if the file breaks one, with an error naming each bad entry.
- **Size:** at least 60 artists, from huge to niche, so consecutive games feel different. A 4-player room needs 40.
- **Editing:** never change an `id`: lineups and votes refer to it. Hand edits to the file are lost the next time the import runs, so change the catalog by accepting suggestions instead (see [Reviewing](#reviewing)). `pnpm --filter @draft/catalog test` checks the file.

Code reads the catalog through the `CatalogSource` interface in `@draft/catalog`. `YamlCatalogSource` reads the import file it's given, or the package's own `artists.yml` by default, validates it once and keeps it in memory. The server passes it `CATALOG_PATH` from its config; the package itself reads no environment variables. The API checks it on boot and refuses to start if it's invalid. Drafts and the catalog page read the database through the server's `Catalog` (`apps/server/src/artists/catalog.ts`), which is a `CatalogSource` too.

### Catalog edits

The catalog is the `artists` table. Each row has two kinds of columns:

- **What the import says:** `lastfm_name`, `listeners`, `lastfm_genres`, and `imported`, whether the latest import has the artist.
- **What admins decided:** `name` and `genres` when they differ from the import's, a pinned `tier`, `added` (in the catalog even when no import has them) and `removed` (out of it even when the import has them).

An artist is in the catalog when they're imported or added, and not removed. Their name and genres are the admins' if set, or else the import's. Tiers come from popularity (listeners), so an artist pinned to a tier gets the popularity of the artist in the middle of it, and keeps landing there as imports change the numbers. Game code still reads tiers from popularity alone. Rows are never deleted, because lineups and votes refer to artists by `id`.

**Applying the import.** The first time the server reads the catalog after starting, it applies `artists.yml` to the table if the file differs from the last one applied (`catalog_imports` keeps a hash of each). It writes only the import's columns, so it never undoes an admin's change, and an artist the file no longer has stays in the table with `imported` off. So a new import reaches production by merging it: the deploy restarts the server, which applies it. The first import also brought over the edits admins made while the catalog was only the file (the `catalog_edits` table).

**Edits.** Every change an admin makes is a row in `artist_edits`: the artist, the admin, the suggestion it accepted if any, and each field it changed, before and after. Admins make them on the artist's page (see [Editing artists](#editing-artists)), or by accepting a suggestion:

- **Tier:** pins the artist to that tier.
- **Add:** adds the artist, with an `id` made from their name the way the import makes one, in the tier the admin picks. An artist the table already has, because an import dropped them or an admin removed them, comes back with the import's data. Anyone else is new, with no genres.
- **Remove:** removes the artist.

Undoing an edit is another edit, which puts back what each field was before. It's refused while one of those fields has been changed again since, because that later change would be lost: undo the later one first. Imports don't count, since they don't write these fields.

`createCatalog` in `apps/server/src/artists/catalog.ts` reads the table on first use and keeps the catalog in memory until the next edit. Edits and imports take the same advisory lock, so they run one at a time.

### Importing from Last.fm

```sh
pnpm --filter @draft/catalog import:lastfm [count] [--chart]
```

This replaces `artists.yml` with the artists a group of players listen to: the Last.fm users in `USERS` at the top of `packages/catalog/scripts/import-lastfm.ts`. `popularity` is each artist's global listener count and `genres` come from their Last.fm tags. It needs a Last.fm API key (free, from last.fm/api/account/create) in `LASTFM_API_KEY`, set in `.env` or the environment. It runs by hand, not in CI: libraries keep growing, so review the diff before committing. The server applies the file to the database when it next starts, so merging it deploys it (see [Catalog edits](#catalog-edits)). The catalog currently holds 328 artists: the group's top 200, and 128 more that fill out the genres.

- **Who's in:** it fetches every artist each user has ever played, all time rather than recent listening, and ranks them by the share of each user's plays they got, added up. Each user counts equally, so one heavy listener can't outweigh the rest. It takes the top `count` (default 200, at least 60), then keeps going down the ranking for artists in any genre with fewer than 50, until every genre has 50 or it has looked up 1,500 artists. It prints how many artists each genre ended up with.
- **Tiers** still come from global listeners, so they say how big an artist is, not how much the group plays them.
- `--chart` builds the catalog from the top `count` of Last.fm's global top-artists chart instead, with popularity from the chart's listener counts.
- Names with the same slug are one artist under different spellings, like `JAY-Z` and `JAŸ-Z`: the one with the most listeners stays (listeners overlap, so they aren't added up). A short list in `lastfm.ts` corrects Last.fm spellings that would otherwise show, such as `JAŸ-Z`, and the listener count comes from the corrected name, because the chart only counts the misspelling's.
- An artist already in the catalog under a name with the same slug keeps its `id`. New artists get a slug of their name, numbered if it's already an existing artist's id.
- It skips entries without a listener count, and names with no Latin letters to make an id from, and prints what it skipped and which artists left the catalog.
- Removing an artist is safe: a room copies its pool when the draft starts, so finished lineups keep their names.
- **Requests:** each artist it looks up takes two, for listeners and for tags. They start 250 ms apart, to stay under Last.fm's limit of 5 a second, without waiting for the answer to the one before. A request gives up after 10 seconds, because Last.fm now and then never answers, and a failed one is retried four times, waiting longer each time. A full run takes about 7 minutes. On a laptop, keep it awake for that long (on a Mac, prefix the command with `caffeinate -i`): if it sleeps, every request in flight fails and the import stops without writing anything.
- **Genres:** tags map to genres through `TAG_GENRES` in `packages/catalog/src/lastfm.ts`, and tags that aren't genres, like "seen live" or "female vocalists", are ignored. Only tags used at least 20 on Last.fm's 0–100 scale count, and an artist keeps at most three genres, in tag order.
- It prints the artists that got no genres and the most common tags that didn't map to one, so you can add a mapping when a real genre is missing.

### Assigning tiers

When a draft starts:

1. Take the room's pool: the artists in its genres, or the whole catalog (see [Room settings](#room-settings)). Sort it by popularity, breaking ties by `id` so tier boundaries are always the same.
2. Split it by percentile into the 5 tiers. The top slice becomes headliners, the next slice sub-headliners, and so on. When the total doesn't divide by 5, the slices differ by at most one artist, and the top tiers get the extras.

### Suggestions

Players send suggestions from **Submissions** (`/submissions`), a theme-neutral page linked as **Feedback** from the site menu. It has a section per theme, and each theme adds its own. The festival section links to the catalog at `/festival/artists`, which lists every artist in the tier a draft would put them in, and to the form at `/festival/artists/suggest` (`/festival/artists/suggest/remove`, `/festival/artists/suggest/genres` and `/festival/artists/suggest/other` open it on "remove an artist", "change an artist's genres" and "something else"). There are five kinds:

- **Move an artist to another tier:** they think someone's bigger or smaller than they're listed.
- **Add an artist:** someone missing, optionally with the tier they'd fit in. Names already in the catalog (ignoring case) are turned away.
- **Remove an artist:** someone who shouldn't be in the catalog, with an optional note.
- **Change an artist's genres:** 1 to 3 genres from the list, most fitting first, so genre rooms get them right. The form starts from the artist's genres, and the same genres again, in any order, are turned away.
- **Something else:** a free-text note, optionally about one artist: a wrong name, a duplicate.

The site menu links only to Submissions, never to one theme's pages. During a draft, the lot card also has a **Wrong tier?** link that opens the form for that artist in a new tab, so the draft keeps running.

#### Reviewing

Suggestions don't change anything until an admin accepts them. Each is a row in `artist_suggestions`, with the artist's tier when it was made (the catalog moves on), and a `status` of `open`, `accepted` or `declined`.

Admins review them at `/admin/submissions`, reached from a **Review submissions** entry at the top of the Feedback page that only admins see, so the site menu is the same for everyone. It has a tab per status, newest first. Each submission says what it asks for, the note, and who sent it (a username, or "a guest"), with **Accept** and **Decline**, or **Reopen** once it's handled.

Accepting a tier change, an addition, a removal or a genre change changes the catalog at once (see [Catalog edits](#catalog-edits)). A genre change sets the artist's genres over the import's, or goes back to the import's when they're the same. Tier changes and additions have a tier picker, set to the suggested tier: the admin can pick another, and must pick one for an addition suggested without a tier. Reopening or declining an accepted suggestion undoes its change, unless the artist has been changed again since: undo the later change first. Accepting "something else" only marks it handled. Accepting is refused when:

- the artist isn't in the catalog anymore,
- an addition's artist already is (by `id`, so `Big  Thief` matches `Big Thief`), or
- a removal, or undoing an addition, would leave a tier with fewer artists than a full room needs (8). Add artists to that tier first.

Reviews run one at a time, so two removals can't both pass that check. Suggestions accepted before catalog edits existed have no edit, so reopening them changes nothing.

On the **Accepted** tab, each tier change, addition and removal says whether its change is still in effect, and where the artist is now: "In effect: Headliner now", or "No longer in effect: not in the catalog". A change stops being in effect when a later edit changes the same thing, or when an import drops the artist.

Admins are accounts with `is_admin` set. There's no UI to grant it, so it's set in the database, and every admin request checks it again, so unsetting it takes effect at once:

```sql
update accounts set is_admin = true where lower(username) = lower('…');
```

#### Editing artists

Admins can also change any artist directly at `/admin/artists`, linked as **Edit artists** under Review submissions on the Feedback page and from the review page. It lists every artist, in the catalog or out of it (behind a checkbox), with what admins have changed about each (pinned, renamed, own genres, added, removed), and has a form to add an artist in a tier, with the same rules as accepting a suggestion to add them.

Each artist's page (`/admin/artists/<id>`) shows what the import says about them, a form, and their history: every change, newest first, with who made it and whether it came from a suggestion. The form changes:

- **Name:** the admins' own, or empty for the import's. It can't be another catalog artist's name (ignoring case).
- **Genres:** the import's, or up to three picked from the list.
- **Tier:** a pinned one, or "Set by listeners".
- **In the catalog:** taking an artist out sets `removed`. Putting back one the latest import doesn't have also sets `added`.

Saving sends only the fields the form changed, as one edit (see [Catalog edits](#catalog-edits)). It's refused when it would leave a tier with fewer artists than a full room needs, and when it would leave an artist in the catalog with neither a listener count nor a tier, such as an added artist without a pinned tier.

### Planned

- **Bigger Last.fm import:** a scheduled job that builds a catalog of a few thousand artists with genre tags, and refreshes it weekly or monthly, instead of the hand-run import.

---

## Voting

Voting always opens to the **players in the group**. Opening it to **anyone else is optional**. The room owner picks the audience **before the draft** as a room setting, and can **change their mind when the draft ends**, once everyone has seen the lineups. If they don't change it, the setting they picked before the draft applies.

| Audience                   | Who votes                     | Setting   |
| -------------------------- | ----------------------------- | --------- |
| **Players only** (default) | Only the people who drafted   | Always on |
| **Friends (link)**         | Anyone with the share link    | Optional  |
| **Public**                 | Anyone browsing a public feed | Optional  |

Outside voters don't need to sign in. Each **device gets one ballot**, and rate limiting blocks bulk voting. It's not airtight, but it's good enough for voting among friends.

### Ballot format

The format depends on how many players are in the room:

| Players | Format           | How it works                                                                                                                                                             |
| ------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **2**   | **Head-to-head** | Pick the better of the two lineups. The lineup with more votes wins.                                                                                                     |
| **3–4** | **Ranked**       | Drag the lineups into order from best to worst. Points go by position: last place gets 1 point, the next one up gets 2, and so on. The lineup with the most points wins. |

On a ranked ballot, players rank **every lineup except their own**.

### When voting ends

Voting stays open for the **voting window** (default 24 hours), counted from the end of the draft. The room owner can also **close it early** at any time. The room owner sets the window before the draft and can change it while voting is open.

**Ballots are final**, and so is abstaining. Once you submit a ballot or abstain, you can't change or withdraw it.

### Results

When voting is open to people outside the group, there are **two separate results**:

- **Players' pick:** counts only the votes of the people who drafted.
- **Crowd pick:** counts only the votes of everyone else.

That way, a player who brings in lots of friends can't drown out the group. When only the players vote, there's just the players' pick.

**Live standings:** while voting is open, players who have voted or abstained can see the standings so far, in both picks, and so can a player whose head-to-head opponent conceded to them. Everyone else, including players who haven't voted yet, only sees how many ballots are in. Once voting closes, everyone sees the results.

**Where to find them:** results are on the room's voting page, `/vote/<code>`. Once a room's vote ends, it leaves **Your rooms** on the home page and shows under **Recent results** instead, with who won the players' pick, linked to its voting page. Recent results holds the last 5 rooms on this device whose vote ended in the past week, and only shows when there's at least one.

**Ties:** if two lineups finish with the same number of votes or points, the lineup that **spent less** in the draft wins. If they spent exactly the same, they share the win. For example, if a 2-player head-to-head ends 3 votes to 3, the lineup that spent less wins.

### Players voting

In every voting mode:

- **You can never vote for your own lineup.**
- **Voting is optional for players.** If you think an opponent's lineup is better than yours, you can give them your vote. Otherwise, you can **abstain**, or just not vote.
- **Head-to-head (2 players):** you can vote for your opponent, or abstain. Abstaining isn't conceding: your opponent can still vote.
- **Abstaining** shows you the live standings, like voting does, and it's final too: once you abstain, you can't vote in that room. Abstentions aren't ballots: they give no points and aren't counted. Only players abstain; the crowd just doesn't vote.

In a 2-player room, the only possible vote for a player is for their opponent. Voting for them means conceding that their lineup is better. Once one player concedes, the other has nothing left to vote on, so they don't vote. If neither player votes, it's a tie.

---

## Core concepts

| Term                           | Meaning                                                                                                               |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| **Room**                       | One draft session, including its settings, players and results                                                        |
| **Room owner**                 | The player who created the room and controls its settings                                                             |
| **Player**                     | A participant with a budget and a lineup                                                                              |
| **Draft order**                | The rotation that decides who is the auction opener for each artist                                                   |
| **Auction opener**             | The player who makes the opening offer (which starts the countdown) and has the tie-break edge for the current artist |
| **Pool**                       | The set of artists that can be auctioned in this room                                                                 |
| **Lot**                        | One artist up for auction in one round                                                                                |
| **Bid**                        | A player's offer on the current lot                                                                                   |
| **Lineup**                     | The 5 artists a player wins                                                                                           |
| **Ballot**                     | One voter's head-to-head picks or ranking                                                                             |
| **Players' pick / Crowd pick** | The separate results from players' votes and from outside votes                                                       |

---

## MVP scope

**In**

- Create and join rooms by link or code
- Home page listing your rooms, recent results and public open lobbies
- Room settings: visibility, genres, budget, timers, voting audience, voting window
- Live auction with countdown timers and real-time bid updates
- A random, rotating draft order that decides who makes the opening offer and who wins ties
- Budget enforcement, and continuing the draft until every lineup has 5 artists
- End-of-draft lineup results
- Shareable lineup page and voting
- Browsing the artist catalog, suggesting tier changes, new artists and removals, and applying accepted ones
- Opening voting beyond the group, if the room owner chooses (set before the draft, can change after)
- Playing as a guest, or creating an account (username, email and password) to be the same player on any device
- A draft history for accounts: every room drafted in, with lineups and wins

**Out (for now)**

- Themes other than music
- Player nomination of artists
- Resetting a forgotten password (it needs a way to send email), and signing in with Google or other providers
- Leagues and seasons, and public profiles
- A scheduled Last.fm import (see [Planned](#planned))
- Era or decade filters. Last.fm measures today's listening, so it can't rank how big an artist was in past decades.

---

## Development

### At a glance

| Part           | Code                    | Runs on                                                     |
| -------------- | ----------------------- | ----------------------------------------------------------- |
| API            | `apps/server` (Fastify) | Fly.io: one always-on machine in `iad`                      |
| Database       | `apps/server/db`        | Supabase: Postgres 17 in `us-east-1`, with the Data API off |
| Web app        | `apps/web` (SvelteKit)  | Vercel: functions in `iad1`, next to the API                |
| API contract   | `packages/api`          | Bundled into the apps                                       |
| Artist catalog | `packages/catalog`      | The API (server-only: it reads `artists.yml` from disk)     |
| Game rules     | `packages/game`         | Bundled into the apps                                       |

### Getting started

You need **Node 26** (pinned in `.nvmrc`; installs fail on other major versions), **pnpm** (pinned in `package.json`, provided by Corepack) and **Docker**, for the local database.

```sh
nvm install                # Node 26, from .nvmrc
npm install -g corepack    # Node 25 and later no longer bundle it
corepack enable            # `pnpm` now runs the pinned version
pnpm install
cp .env.example .env       # DATABASE_URL for the API, PUBLIC_API_URL for the web app
pnpm db:up                 # Postgres 17 in Docker, on port 55432
pnpm db:migrate            # create the tables
pnpm --filter server dev   # API at http://localhost:8080/health
pnpm --filter web dev      # web app at http://localhost:5173
```

### Project layout

| Folder      | What goes there                                                               |
| ----------- | ----------------------------------------------------------------------------- |
| `apps/`     | Things that run or get deployed: `server`, `web`                              |
| `packages/` | Libraries the apps import, named `@draft/<name>`: `api`, `catalog` and `game` |

Apps may import packages, and packages may import each other. Packages never import apps, and apps never import each other.

**Shared packages have no build step.** Their `exports` point at `src/index.ts`, and each app's tooling compiles them. A new package needs:

- a `package.json` named `@draft/<name>`, with `"exports": { ".": "./src/index.ts" }`. Dependencies that other packages also use (`typescript`, `vitest`, `zod`, `@types/node`) take their version from the workspace catalog: write `"catalog:"` instead of a version, and change the version once, in `pnpm-workspace.yaml`
- a `tsconfig.json` that extends `../../tsconfig.base.json`
- a `vitest.config.ts` using `defineProject`, if it has tests
- to be added to apps as a **dev dependency** (`"@draft/<name>": "workspace:*"`). The app's build bundles it, so it shouldn't be installed in the production image.

**`@draft/api` and `@draft/game` run in the browser and on the server**, so their source can't use Node or DOM APIs. Their `tsconfig.json` covers only `src`, without the tests, and has no Node types (`"types": []`) and no DOM lib, so `process`, `Buffer` or `document` fail the typecheck. ESLint blocks Node imports in their `src`. The tests and `vitest.config.ts` have their own `tsconfig.test.json`, because Vitest's types bring in Node's, and types are global to a TypeScript program. The `typecheck` script runs both. `@draft/catalog` is server-only and keeps Node types.

**Inside `apps/server/src`**, the API is split by whether code knows about HTTP:

| Path                                                                       | What it holds                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `services.ts`                                                              | `createServices(config)`: the pool, guest tokens, origin check, catalog, account, artist, room and voting services, room events, live rooms, the draft store and the clock and scheduler, created once                                                       |
| `auth/`, `accounts/`, `rooms/`, `voting/`, `artists/`, `db/`, `origins.ts` | The rules and the data, as plain functions. They never import Fastify, so the room server can use them too                                                                                                                                                   |
| `live/`                                                                    | Running drafts: `LiveRoom` (`room.ts`), the registry, the draft store (`store.ts`), and `toDraftView`, which decides what players see of a draft                                                                                                             |
| `socket/`                                                                  | The room server (Socket.IO): auth, `room:join`, `room:start`, the draft actions, lobby updates, presence and draft updates                                                                                                                                   |
| `http/`                                                                    | The Fastify app (`buildApp(services)`), auth preHandlers, rate limits, error replies and the routes (`http/routes/`)                                                                                                                                         |
| `index.ts`                                                                 | Creates the services, checks the catalog, builds the app, listens, and on shutdown closes the app before the services                                                                                                                                        |
| `test/`                                                                    | Test helpers: `database.ts` (a database per test file), `services.ts`, `http.ts` (`buildTestApp`), `socket.ts`, `catalog.ts`, `time.ts` (a fake clock and scheduler) and `voting.ts` (`finishDraft`, which moves a room to voting without playing the draft) |

ESLint is type-aware (typescript-eslint's `projectService`) for `no-floating-promises`, `no-misused-promises` and `await-thenable`, so a promise nobody awaits or handles fails the lint. That makes `pnpm lint` take about 25 seconds instead of 6.

A lint rule keeps `fastify` imports inside `http/` (and test helpers). Route plugins get the services and the HTTP pieces as their options (`RouteDeps`). `buildApp` also attaches the room server to Fastify's HTTP server, so both share one port.

### Commands

| Command          | What it does                                        |
| ---------------- | --------------------------------------------------- |
| `pnpm dev`       | Runs every app in watch mode                        |
| `pnpm test`      | Runs all tests (`pnpm test:watch` to rerun on save) |
| `pnpm lint`      | ESLint, plus a Prettier formatting check            |
| `pnpm format`    | Fixes formatting                                    |
| `pnpm typecheck` | Type-checks every app and package                   |
| `pnpm build`     | Builds every app                                    |

For one app or package, filter by name: `pnpm --filter server test`.

`pnpm --filter web test:e2e` runs the end-to-end tests (`apps/web/e2e/`) in Chromium with Playwright. It starts the API and the web app against the database in `DATABASE_URL` (or `.env`), or reuses ones already running. The API it starts differs from the usual in two ways. Every browser a test opens is a new guest, so it allows 100 new guests per IP per minute (`GUEST_RATE_LIMIT`) instead of 10. And the break between lots is half a second (`LOT_BREAK_MS`) instead of 5, so a whole draft takes seconds. Tests that need a finished draft play it over the room server with `playDraft` in `e2e/helpers.ts`, rather than clicking through every lot. An API that's already running keeps its own settings: running the tests several times in a row against `pnpm dev`'s API gets rate limited. Restarting the API resets the limits. To add a dependency: `pnpm --filter server add <pkg>` (with `-D` if it's only needed in development).

### Database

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

#### Supabase's Data API

Supabase serves the `public` schema over a REST API to the `anon` and `authenticated` roles. Only our API may touch the database, so the **Data API is turned off** in the Supabase project settings. As a backstop, migrations enable row-level security with no policies on every table, and revoke all privileges from those two roles when they exist (they don't on plain Postgres).

### Guest identity and accounts

Everyone starts as a guest. The first time a browser calls the API, it gets a **guest token** from `POST /api/guests`: a JWT signed with `GUEST_TOKEN_SECRET`, whose `sub` is a new **player ID**, valid for a year. The web app keeps it in `localStorage` (`apps/web/src/lib/guest.ts`) and sends it as `Authorization: Bearer <token>`. When the API rejects it with a 401, the web app gets a new one and retries once.

On the API, a route that needs a player adds `preHandler: auth` (see `apps/server/src/http/routes/accounts.ts`), and reads the player with `requirePlayer(request)`. `request.signedIn` says whether the token is an account's. Tokens aren't stored anywhere, and they're never logged.

**Accounts** let a player be the same player on any device. They sign up with a **username** (3–16 letters, numbers, `.`, `_` or `-`, unique ignoring case), an **email** and a **password** (at least 8 characters), and sign in with the username or the email. The email isn't verified: it's there so the account can be recovered once the app can send email.

- **Signing up** (`POST /api/auth/sign-up`, with the guest token) creates the account with the **guest's player ID**, so their rooms and lineups come with them, without moving any data. A player who's already signed in gets a new player ID instead.
- **Signing in** (`POST /api/auth/sign-in`) works without a token. With a guest token, whose player isn't an account, the guest's **finished rooms** (voting or closed) move to the account's player ID, in one transaction (`keepGuestRooms` in `apps/server/src/accounts/service.ts`). Each room moves whole: the seat and lineup (`lineup_picks` follows its seat with `on update cascade`), ownership, the guest's ballots and abstentions, the guest's player ID in everyone's rankings, and in the draft's `room_state` and `room_events`. The guest's artist suggestions stay with the guest. If the move fails, the sign-in still succeeds: the rooms stay with the guest, the failure is logged with both player IDs, and the response says `guestRoomsMoved: false`, so the sign-in page tells the player (retrying is #127). Some rooms stay with the guest:
  - Rooms in the lobby or drafting, because the room server holds those in memory by player ID.
  - Rooms the account is already in, as a player or as a voter: two seats or two ballots don't merge into one, and a player's ballot can't rank their own lineup. That includes the guest's crowd ballot in a room the account plays in.

  A bad token, or an account's, is ignored rather than refused, so the browser keeps its guest.

- **Saving a draft:** a guest who played in a room sees **Save this draft**, the footer of the vote page's card, once they've voted or abstained (or once there's nothing left to vote on: voting closed, or their head-to-head opponent conceded), linking to `/sign-up?room=<code>` and `/sign-in?room=<code>`, since both keep the draft. After either, the web app goes back to that room's vote page (`#lib/return-room.ts`), and the links between the two pages keep `?room=`. It takes only a room code, not a path, so the link can't send anyone off the site.
- Both answer with an **account token**: the same JWT, with `typ: "user"`, valid for 90 days, which replaces the guest token in `localStorage`. Tokens can't be revoked, which is why they don't last a year. Signing out forgets the token and gets a new guest.
- `GET /api/me` returns `{ playerId, account }`, where `account` (`{ username, email, displayName }`) is only looked up for an account token: guest tokens never touch the database. The display name pre-fills the room forms.

**Passwords** are hashed with scrypt (`apps/server/src/accounts/password.ts`), stored as `scrypt$N=…,r=…,p=…$<salt>$<key>`. The parameters travel with the hash, so the cost can be raised later: a sign-in rehashes a password made at a lower cost. Each hash takes 64 MiB, and they run one at a time, so a burst of sign-ins can't run the machine out of memory. Tests use a lower cost. A sign-in that names no account still checks a decoy hash, so it takes as long as a wrong password and doesn't reveal which usernames exist. A wrong password is a **400**, not a 401: the web app reads a 401 as its own token being rejected, and would swap the player's guest for a new one.

Every error response has the same shape: `{ "error": { "code": "unauthorized", "message": "…" } }`.

### HTTP API

Everything before the draft starts is plain HTTP, and so are the artist catalog and signing in. The request schemas, response types and error codes live in `packages/api` (`@draft/api`): the API validates requests with the schemas, and the web app imports the types.

| Endpoint                                  | Token    | What it does                                                                                                                                                            |
| ----------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/rooms`                         | Required | Creates a room (`{ displayName, settings? }`). The creator is owner and first player                                                                                    |
| `GET /api/rooms/:code`                    | Optional | The room. With a token, `you` says whether you've joined and whether you're the owner                                                                                   |
| `GET /api/me/rooms`                       | Required | The rooms you're in that aren't closed, most recent first, at most 20                                                                                                   |
| `GET /api/lobbies`                        | None     | Public rooms in the lobby with a free seat, newest first, at most 20                                                                                                    |
| `POST /api/rooms/:code/players`           | Required | Joins the lobby (`{ displayName }`). Joining a room you're already in changes nothing                                                                                   |
| `DELETE /api/rooms/:code/players/me`      | Required | Leaves the lobby. The owner can't leave                                                                                                                                 |
| `PATCH /api/rooms/:code/settings`         | Required | Changes some settings. Owner only, lobby only                                                                                                                           |
| `DELETE /api/rooms/:code`                 | Required | Deletes the room and its players, cancelling the draft if it has started. Owner only, until the draft finishes                                                          |
| `GET /api/artists`                        | None     | The catalog as `{ id, name, tier, genres }`, headliners first                                                                                                           |
| `GET /api/genres`                         | None     | `{ genres }`: the genres a room can pick, each with enough artists for a full room                                                                                      |
| `POST /api/artist-suggestions`            | Required | Saves a suggestion (see [Suggestions](#suggestions)). 10 per guest per hour                                                                                             |
| `GET /api/admin/artist-suggestions`       | Admin    | `?status=open` (the default), `accepted` or `declined`: that status's suggestions, newest first, at most 200. Accepted ones say whether their change is still in effect |
| `PATCH /api/admin/artist-suggestions/:id` | Admin    | Sets a suggestion's status (`{ status, tier? }`), applying or undoing its catalog edit (see [Reviewing](#reviewing))                                                    |
| `GET /api/admin/artists`                  | Admin    | Every artist, in the catalog or not, with the import's data and admins' decisions, and the genre list                                                                   |
| `GET /api/admin/artists/:id/edits`        | Admin    | An artist's edits, newest first (see [Editing artists](#editing-artists))                                                                                               |
| `PATCH /api/admin/artists/:id`            | Admin    | Edits an artist (`{ name?, genres?, tier?, listed? }`), returning them as they end up                                                                                   |
| `POST /api/admin/artists`                 | Admin    | Adds an artist (`{ name, tier }`), returning them                                                                                                                       |
| `GET /api/me`                             | Required | `{ playerId, account }`. `account` is null for a guest                                                                                                                  |
| `PATCH /api/me`                           | Account  | Sets the display name (`{ displayName }`, or `null` to clear it)                                                                                                        |
| `GET /api/me/history`                     | Account  | Every room you drafted in, newest first, with who played and the vote's winners. See [Draft history](#draft-history)                                                    |
| `POST /api/auth/sign-up`                  | Required | Turns the guest into an account (`{ username, email, password }`). 5 per guest per hour                                                                                 |
| `POST /api/auth/sign-in`                  | Optional | `{ login, password }`, where `login` is the username or email. Brings a guest token's finished rooms. 10 tries per account and 20 per IP per 15 minutes                 |

| Error                  | Status | When                                                                                                    |
| ---------------------- | ------ | ------------------------------------------------------------------------------------------------------- |
| `validation_failed`    | 400    | A bad request body. The message names each bad field                                                    |
| `invalid_credentials`  | 400    | A wrong username, email or password. The same for each, so it doesn't reveal which accounts exist       |
| `unauthorized`         | 401    | A missing or invalid guest token                                                                        |
| `not_owner`            | 403    | Someone other than the owner changed settings or deleted the room                                       |
| `not_signed_in`        | 403    | A guest tried to change an account, or to review submissions                                            |
| `not_admin`            | 403    | An account that isn't an admin tried to review submissions                                              |
| `room_not_found`       | 404    | No room has that code                                                                                   |
| `artist_not_found`     | 404    | A suggestion names an artist id that isn't in the catalog                                               |
| `suggestion_not_found` | 404    | An admin updated a suggestion that doesn't exist                                                        |
| `room_locked`          | 409    | The draft has started, so the lobby is closed                                                           |
| `room_full`            | 409    | The room already has as many players as its limit allows                                                |
| `already_own_room`     | 409    | Creating a room while you own one in the lobby or drafting                                              |
| `too_many_players`     | 409    | The owner set the player limit below how many have joined                                               |
| `too_few_artists`      | 409    | The room's genres have too few artists for its player limit                                             |
| `name_taken`           | 409    | Someone in the room has that name, ignoring case                                                        |
| `owner_cannot_leave`   | 409    | The owner tried to leave                                                                                |
| `draft_finished`       | 409    | The owner tried to delete a room whose draft has finished                                               |
| `artist_exists`        | 409    | Adding an artist who's already in the catalog, or renaming one to another catalog artist's name         |
| `artist_changed`       | 409    | An admin's undo would lose a later change to the same artist                                            |
| `already_in_tier`      | 409    | A suggestion to move an artist to the tier they're already in                                           |
| `same_genres`          | 409    | A suggestion to give an artist the genres they already have                                             |
| `catalog_too_small`    | 409    | An admin's review would leave a catalog tier with too few artists for a full room                       |
| `username_taken`       | 409    | Signing up with a username someone has, ignoring case                                                   |
| `email_taken`          | 409    | Signing up with an email that already has an account                                                    |
| `rate_limited`         | 429    | Too many requests: creating rooms, guest tokens, lobby lists, suggestions, sign-ups or sign-in attempts |

Codes are case-insensitive in URLs. Joins and leaves lock the room's row, so two people can't both take the last seat. In `apps/server`, routes (`src/http/routes/`) validate requests and call the room service (`src/rooms/service.ts`), which applies the lobby rules and runs the queries. Its errors and their messages are in `src/rooms/errors.ts`. After each join, leave or settings change, the service emits `roomChanged` on `services.roomEvents`, and the room server pushes the new room to its sockets.

### Results API

Once a draft finishes, `GET /api/rooms/:code/results` returns every lineup (a `ResultsResponse` from `@draft/api`, `src/results.ts`): each player's name, what they spent and have left, and their artists billed as on the poster, by tier and then by price paid, using `@draft/game`'s `compareBilling` (the same order as `lineupFor`). Players come in draft order. The token is optional: the lineups are visible to whoever can vote on them, so anyone in `link` and `public` rooms, and only the players in `players` rooms. The service is `apps/server/src/results/service.ts`.

| Error                | Status | When                                                       |
| -------------------- | ------ | ---------------------------------------------------------- |
| `not_a_player`       | 403    | Anyone but a player, in a room where only the players vote |
| `room_not_found`     | 404    | No room has that code                                      |
| `draft_not_finished` | 409    | The room is still in the lobby or drafting                 |

### Voting API

Once a draft finishes, the room moves to `voting`, and voting is plain HTTP too. The schemas and types are in `@draft/api` (`src/voting.ts`). The ballot checks and the tally are in `@draft/game` (see [Game rules](#game-rules)). The voting service (`apps/server/src/voting/service.ts`) decides who may vote and who sees what, and stores the ballots.

| Endpoint                             | Token    | What it does                                                                                                                                                                      |
| ------------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/rooms/:code/ballot`        | Optional | The format, the window, the lineups, and for you: how you'd vote (`player`, `crowd` or `null`), what you rank, your ballot, whether you abstained, whether your opponent conceded |
| `POST /api/rooms/:code/ballot`       | Required | Casts your ballot (`{ ranking }`: player IDs, best first; one for head-to-head). Final. Replaces your abstention                                                                  |
| `POST /api/rooms/:code/abstention`   | Required | Abstains: **204**. Final. Players only, before they've voted, while voting is open. Abstaining again changes nothing                                                              |
| `GET /api/rooms/:code/votes`         | Optional | The ballot counts, and the tallies for those who may see them, with `final`                                                                                                       |
| `PATCH /api/rooms/:code/voting`      | Required | Changes `{ audience?, windowHours? }`. Owner only, while voting is open                                                                                                           |
| `POST /api/rooms/:code/voting/close` | Required | Ends voting now. Owner only, while voting is open                                                                                                                                 |
| `GET /api/me/results`                | Required | Your rooms whose vote ended in the past week, most recently ended first, at most 5, each with the players' pick winners' names and whether you won                                |

`GET /votes` returns `tallies` (the players' pick, and the crowd pick unless only the players vote) to players who have voted or abstained, or whose head-to-head opponent conceded, while voting is open, and to everyone once it closes. Everyone else gets `tallies: null` and the counts. Each pick has the `standings` (score and spend per lineup, best first), the `winners` and the `tiebreak` (`none`, `spend` or `shared`).

**Closed** means the owner closed voting early, or the window ran out. The API works this out whenever it checks, so nothing runs when the window ends: a room whose window has run out reads as `closed` everywhere, even though its row still says `voting`. The window is stored as `rooms.voting_closes_at`, set when the draft completes and moved when the owner changes the window, which always counts from the end of the draft. A shorter window that has already run out ends voting at once.

Ballots are stored in `ballots`, whose primary key is `(room_id, voter_player_id)`, so each voter has one ballot even if two submissions race. Submitting also locks the room's row, so a ballot and the owner closing voting can't interleave. Ballot submissions are limited to 20 a minute per IP and 5 per guest. Abstentions are stored in `abstentions`, keyed by `(room_id, player_id)`. Both lock the room's row, so a ballot and an abstention from the same player can't both get in.

| Error                | Status | When                                                                     |
| -------------------- | ------ | ------------------------------------------------------------------------ |
| `own_lineup`         | 400    | A player's ballot includes their own lineup                              |
| `incomplete_ranking` | 400    | A ranking with lineups missing, repeated or not in the room              |
| `not_eligible`       | 403    | An outsider voting when only the players vote, or abstaining             |
| `not_owner`          | 403    | Someone other than the owner changed or closed voting                    |
| `voting_not_open`    | 409    | The room is still in the lobby or drafting                               |
| `already_voted`      | 409    | A second ballot from the same voter, or abstaining after voting          |
| `already_abstained`  | 409    | A ballot from a player who abstained                                     |
| `opponent_conceded`  | 409    | A head-to-head player voting or abstaining after their opponent conceded |
| `voting_closed`      | 409    | Voting, or changing it, after it closed                                  |

### Draft history

`GET /api/me/history` (a `HistoryResponse` from `@draft/api`, `src/history.ts`) is the signed-in player's record, shown under **Your drafts** on `/account`. A guest gets `not_signed_in`: their rooms only live on one device, where the home page already lists them. The service is `apps/server/src/history/service.ts`.

- **Rooms:** every room the player drafted in, newest draft first, with the date the draft finished, everyone's names in draft order, and the player's own name. A cancelled draft deletes its room, so it never shows. The page shows each room as one card linked to its voting page, which has the lineups.
- **Winners:** once a room's vote has ended (see [When voting ends](#when-voting-ends)), each room says who won the players' pick, and whether the player won or shared it. While voting is open, it's `null`, so a win can't be taken back. With no ballots, it goes to the cheapest lineup, the same as on the home page. The history leaves out the crowd pick.
- **Visibility:** whether the room was public or private, shown as an icon beside its code.
- **Totals:** finished drafts, and wins: rooms where the player won or shared the players' pick.
- **Cost:** three queries per request, one for each kind of row (rooms, lineups, the players' ballots), however many rooms the player has.

### Room server

Everything live goes over [Socket.IO](https://socket.io), on the API's own port: lobby updates, who's online, and the draft. The event maps, payload schemas and the draft view are in `@draft/api` (`src/socket.ts` and `src/draft.ts`), so the server and the web app share them. The server is `apps/server/src/socket/server.ts`.

**Connecting:** clients pass their guest token as `auth: { token }`. A missing or bad token fails with `connect_error` and the message `unauthorized`. The origin must pass the same check as CORS (`ALLOWED_ORIGINS` and `ALLOWED_ORIGIN_PATTERN`), on WebSockets too, so a request with no `Origin` header is rejected.

**Client → server:** every event takes a payload and an acknowledgement. The server validates the payload and always answers, with `{ ok: true, … }` or `{ ok: false, code }`.

| Event                             | Who        | Acknowledgement                                                                                 |
| --------------------------------- | ---------- | ----------------------------------------------------------------------------------------------- |
| `room:join { code }`              | Players    | `{ room, draft, connectedPlayerIds }`. `draft` is a `DraftSnapshot` while drafting, else `null` |
| `room:start { code }`             | Room owner | `{}`. Everyone in the room then gets `draft:started`                                            |
| `draft:setOffer { code, amount }` | The opener | `{}`. The offer field, sent as they type                                                        |
| `draft:open { code, amount }`     | The opener | `{}`. Opens the lot at `amount`                                                                 |
| `draft:bid { code, amount }`      | Players    | `{}`. A bid on the current lot                                                                  |
| `draft:pass { code }`             | Players    | `{}`. Sits out the current high bid until someone else bids                                     |
| `draft:fold { code }`             | Players    | `{}`. Sits out the rest of the current lot                                                      |
| `draft:skip { code }`             | Players    | `{}`. The opener passes on opening, so the next player opens instead                            |

`room:join` subscribes the socket to the room's events. Clients call it again after reconnecting.

**Server → client,** to every socket that joined the room:

| Event                                               | When                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------------------- |
| `room:updated { room }`                             | A join, leave or settings change (the service's `roomChanged`)               |
| `room:deleted { code }`                             | The owner deleted the room, or cancelled its draft. Nothing more comes       |
| `presence { code, connectedPlayerIds }`             | A player's first socket joins the room, or their last one disconnects        |
| `draft:started { room, draft }`                     | The draft started. `draft` is each player's own `DraftSnapshot`              |
| `draft:update { version, view, events, serverNow }` | After every saved change to the draft: an action, or a countdown running out |

A player who leaves the lobby gets the `room:updated` that shows them gone, then nothing more from that room. Presence counts sockets per player, so a second tab doesn't announce them again. A disconnect only changes presence: the draft carries on.

| Error                | When                                                          |
| -------------------- | ------------------------------------------------------------- |
| `validation_failed`  | The payload doesn't match its schema                          |
| `room_not_found`     | No room has that code                                         |
| `not_a_player`       | `room:join` from someone who hasn't joined the room over HTTP |
| `not_owner`          | `room:start` from anyone but the owner                        |
| `room_locked`        | `room:start` once the draft has started                       |
| `not_enough_players` | `room:start` with fewer than 2 players                        |
| `pool_too_small`     | A tier of the room's pool has too few artists for the players |
| `draft_not_running`  | A draft action for a room that's in the lobby, or voting      |
| `internal_error`     | Something unexpected failed, like the database                |

A draft action can also fail with any of the rules' reasons (`too_low`, `lot_closed`, … from `@draft/game`), or with `server_error` when saving it failed: nothing changed, and nobody was told it happened. The player is always the socket's guest: clients never send a player ID.

**Starting the draft** (`startDraft` in the room service) runs in one transaction, with the room's row locked, so two starts at once start it once: check the owner, the status and the player count, load the catalog, call `startDraft` from `@draft/game` with a random 32-bit seed, then save the pool with its tiers (`room_artists`), each player's `draft_position` (1 is first in the draft order), `status = drafting` and `started_at`, the state as `room_state` version 1, and a `draftStarted` event holding the seed and options, so the draft can be replayed. After the commit, the room server adds a `LiveRoom` to `services.liveRooms` and sends `draft:started`.

**What players see:** never the `DraftState` itself. `toDraftView(code, state, viewerId)` (`src/live/view.ts`) builds a `DraftView`: the same field names, minus `rngState` and `pool`, which would let a client work out which artists come next, and minus `artists`, which never changes during a draft and is most of its size. It adds `artistsLeftByTier`, the number of artists left in each tier. The opener's in-progress offer (`lot.offerField`) is only in the opener's own view. A `DraftSnapshot` wraps a view with the state's `version`, the server's clock (`serverNow`, to correct countdowns) and `artists`, every artist's name and tier, which is only sent on join and at the start.

**Running the draft** (`LiveRoom`, `src/live/room.ts`): each room takes players' actions and its own countdown ticks **one at a time**, through one promise chain, so the first bid at an amount is the one that counts and an equal bid after it is `too_low`. Each step:

1. reads the clock (`now`) and calls `apply(state, action, now)`. A rejection is acknowledged with its reason, and nothing is saved.
2. **saves** in one transaction (`src/live/store.ts`): `room_state` moves to the next version, but only from the version it was made from; a `room_events` row holds the action, `now` and the events, so the draft can be replayed from the log; a `lineup_picks` row for each lot won; and when the draft completes, `status = voting` and `draft_completed_at`.
3. swaps in the new state, sends `draft:update` to each socket in the room, re-arms the timer, and acknowledges.

If the save fails, the room keeps its old state, sends nothing, acknowledges `server_error` and logs the room code and version. A failed tick is retried a second later.

Each room has **one timer**, aimed at `nextDeadline(state)`: the end of the opening or bidding countdown, or of the break between lots. When it fires, it queues a `tick` behind any actions already queued. Every change re-arms it, so nobody has to act for the draft to move on: an opener who never acts opens at their offer field ($0 if they never touched it), and the high bidder wins when the bid countdown runs out. The clock and the scheduler are services, so tests run the countdowns on fake time (`src/test/time.ts`).

**Updates are per player:** every `draft:update` carries the whole view (with at most 4 players it's small, and clients can't drift), the events that drive feedback like "Outbid!", and `serverNow`. The opener's view and events include their offer field, and nobody else's do, so each socket gets its own.

**The end of the draft:** once the change that completes it is saved and sent, the room leaves `services.liveRooms` and the room server sends `room:updated` with `status: voting`. Later actions get `draft_not_running`.

**Cancelling the draft:** the owner deletes the room over HTTP. `deleteRoom` in `src/live/registry.ts` runs the delete through the live room's queue (`LiveRoom.endWith`), behind the actions already queued, so nothing is saved for a room that's gone. If the delete succeeds, the live room stops for good and leaves `services.liveRooms`, later actions get `draft_not_running`, and everyone gets `room:deleted`. If it fails, as it does for anyone but the owner, the draft carries on. A room whose draft couldn't be picked back up after a restart (see below) is deleted the same way.

**Shutdown:** on `SIGTERM`, the room server stops the live rooms taking new actions (they get `server_error`), waits up to 10 seconds for what they've queued to be saved and sent, then disconnects the sockets.

Live rooms are in memory, which is why the API runs on one machine.

**Restart recovery:** every change is saved before anyone hears about it, so a restart (a deploy or a crash) loses nothing. When the API starts, before it takes traffic (Fastify's `onReady`, which `listen` waits for), the room server loads every drafting room's `room_state` and creates a `LiveRoom` for it at its saved version. Each one saves a `resume` action first (`LiveRoom.resume`), which gives a countdown that ran out, or nearly, while the server was down `RESUME_GRACE_MS` (default 5 seconds) from now, so nothing is awarded before players have reconnected. Until that `resume` is saved, the room refuses players' actions with `server_error`, and a failed save is retried. Socket.IO clients reconnect by themselves and call `room:join` again, which returns the current snapshot.

A snapshot that can't be read (`src/live/snapshot.ts` dry-runs it) is logged with the room code and skipped: the other rooms still recover, and `room:join` returns `draft: null` for that room, so its owner can delete it. If the drafts can't be loaded at all, as when the database is down, the API starts anyway and retries every 2 seconds. Until recovery finishes, `/health` returns `503 { status: "recovering" }`, and `room:join` and draft actions fail with `internal_error` rather than say the draft isn't running.

### Game rules

Every game rule lives in `packages/game` (`@draft/game`), so the server and the browser agree on them exactly: the server enforces them, and the web app uses them to show which bids are valid. Apps don't hard-code rules.

The fixed numbers are in `src/rules.ts`: room size, the longest player name, lineup size, tier count, pool depth, the break between lots, and the limits and defaults for the budget and the two countdowns. `@draft/api` builds its room settings schema from them.

A draft starts with `startDraft({ players, pool, settings, seed, now, order? })`. It splits the pool into tiers, shuffles the draft order and puts the first lot up, and returns `{ ok: true, state, events }` or `{ ok: false, reason }`. It checks all of its input, even though `@draft/api` validates it too: 2–4 players with unique IDs, settings within their limits, a pool with unique IDs and enough artists in every tier. `pool` is `{ id, name, popularity }[]`, the same shape as the catalog's `Artist`, but `@draft/game` doesn't depend on `@draft/catalog`. `order` sets the draft order instead of shuffling it, for tests and replays only.

**Randomness is seeded.** The draft order and every artist pick come from a small seeded generator (`src/random.ts`) whose state is stored in the draft state, never from `Math.random`. The same seed and the same actions give the same draft, so a draft can be replayed from its event log.

After that, the draft goes through `apply(state, action, now)`, which returns `{ ok: true, state, events }` or `{ ok: false, reason }`. It's a plain function call: no I/O, and it never mutates `state`. It doesn't read the clock either, so the time comes in as `now` (epoch ms). Money is integer dollars.

| Action                          | What it does                                                           |
| ------------------------------- | ---------------------------------------------------------------------- |
| `setOffer { playerId, amount }` | The opener edits their offer field                                     |
| `open { playerId, amount }`     | The opener makes the opening offer, which starts the bid countdown     |
| `bid { playerId, amount }`      | A bid. It must beat the high bid by $1 and fit the bidder's budget     |
| `pass { playerId }`             | Sits out the high bid. The next bid clears it                          |
| `fold { playerId }`             | Sits out the rest of the lot                                           |
| `skip { playerId }`             | The opener passes on opening, so the next player opens instead         |
| `tick`                          | Tells the rules what time it is, so a countdown that ran out ends      |
| `resume { graceMs }`            | After a restart: the current deadline becomes at least `now + graceMs` |

Players send offers and bids. Only the server sends `tick`: it sets a timer for `nextDeadline(state)` and calls `apply` with a `tick` when it fires. When the open countdown runs out, the offer field is submitted. When the bid countdown runs out, the high bidder wins. The next lot starts after the break, `settings.lotBreakMs` (5 seconds unless the server's `LOT_BREAK_MS` says otherwise), so `nextDeadline` is the end of the break until then, and `undefined` once the draft is complete. Actions during the break are rejected with `lot_closed`.

Only the server sends `resume`, once, when it picks a draft back up after a restart. It moves the lot's deadline, or the end of the break, to at least `now + graceMs`, leaves a later one alone, and emits `resumed { deadline }`. Unlike every other action, it doesn't resolve what was due first, so it never awards a lot.

Every call checks the time first, so a bid after the deadline is rejected with `lot_closed` even if the timer hasn't fired yet. A rejection returns no state, so the lot is still awarded by the server's `tick`. A countdown ends at its deadline, not at `now`, and the break is counted from the moment the lot was won, so a late timer gives the same result.

A skip hands the opening to the next player in draft order who has room and hasn't skipped this lot, with a fresh open countdown (`skipped { playerId, openerId, deadline }`). The lot keeps who skipped (`skipped`). When nobody's left, the artist is dropped (`lotDiscarded`) and the break starts then. When everyone else with room has skipped, the last opener's opening (or their offer field at the deadline) wins the lot at once, as when nobody could outbid it. `state.openerIndex` stays on the lot's first opener, so the rotation doesn't change. A skip that would drop the last artist in the pool is rejected with `last_artist`. `openerAfterSkip(state)` says who'd open next, or `undefined` if a skip drops the artist.

An opening offer, bid, pass or fold that leaves nobody able to outbid the high bidder awards the lot at `now`, and the break starts then. The lot keeps who passed (`passed`, emptied by every bid) and who folded (`folded`).

The events (`lotStarted`, `offerChanged`, `opened`, `skipped`, `lotDiscarded`, `bidAccepted`, `passed`, `folded`, `lotWon`, `draftCompleted`, `resumed`) are what the server broadcasts. `canBid(state, playerId, amount, now)` returns `"ok"` or the reason `apply` would reject the bid, for the web app's bid button, `canPass(state, playerId, "pass" | "fold", now)` does the same for passing and folding, and `canSkip(state, playerId, now)` for skipping. `lineupFor(state, playerId)` returns a lineup as it's billed, by tier and then by price paid, and `isComplete(state)` says whether the draft is over. The reasons for both `apply` and `startDraft` are in `src/reasons.ts`.

**Voting** is in `src/voting.ts`. `ballotFormat(lineupCount)` is `head_to_head` for 2 lineups and `ranked` for more. `checkBallot(lineupIds, voterId, ranking)` returns `"ok"`, `own_lineup` or `incomplete_ranking`: players (`voterId`) rank everyone but themselves, and the crowd (`null`) ranks everyone; a head-to-head ballot has one entry. `tallyVotes(lineups, ballots)` counts the ballots into the players' pick and the crowd pick, from each lineup's spend and each ballot's `voterKind` and `ranking`.

The single-lot auction is in `src/auction.ts`, and `src/draft.ts` builds the draft on it: picking each lot's tier and artist, rotating the opener, the break between lots, and completion.

### Web app

`apps/web` is a SvelteKit app with Svelte 5 runes.

| Route               | Rendering                                      | What's there                                                                                                                                                                                                                             |
| ------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                 | Prerendered, served by the CDN                 | Create a room, join one by code, and the lists of your rooms, recent results and open lobbies                                                                                                                                            |
| `/r/[code]`         | In the browser only                            | The join form, the lobby (code and share link, players with the Ready or Start button under them, a rundown of how the draft works, settings), or the draft screen                                                                       |
| `/r/[code]/results` | On the server                                  | Every finished lineup, for sharing. In players-only rooms, a shell that loads the lineups in the browser                                                                                                                                 |
| `/vote/[code]`      | Lineups on the server, the vote in the browser | The ballot, then your vote and the standings you may see, then the results. The owner's voting controls                                                                                                                                  |
| `/account`          | In the browser only                            | A card with your username, your display name and a cog for settings, then **Your drafts**: totals, then a card per finished draft with who won and whether it was public, linked to its voting page. A guest gets links to sign up or in |
| `/account/settings` | In the browser only                            | Your display name, and signing out. A guest gets links to sign up or in                                                                                                                                                                  |
| `/dev/draft`        | In the browser only                            | The draft screen's fixtures. Only in development and Vercel preview builds: a 404 in production                                                                                                                                          |

- **Calling the API:** `#lib/api.ts` has a typed function for each endpoint, like `rooms().get(code)`, which returns a `RoomView`. It's built on `#lib/api-client.ts`, which sends requests, adds the guest token, and throws an `ApiError` whose `code` is an `ErrorCode` from `@draft/api`. Per-user data, such as your rooms, loads in the browser, because the server side has no guest token.
- **Error messages:** `#lib/errors.ts` turns any API error into a sentence for players. It maps every `ErrorCode`, so a new code fails the typecheck until it has a message. The room server's codes (`SocketErrorCode`, and `unauthorized` on connect) get theirs from `socketErrorMessage` in `#lib/draft/messages.ts`, and `errorMessage` uses it for a `RoomSocketError`. A test checks that every code of both kinds has its own sentence.
- **The display name** the player last used is remembered in `localStorage`.
- **Live connection:** a player's room page connects to the room server with Socket.IO (`#lib/draft/connect.ts`) and keeps the room, the draft, presence and the clock offset in a `LiveRoom` (`#lib/draft/live-room.svelte.ts`). It calls `room:join` on every connect, so a reconnect picks up the current snapshot, and it skips stale versions: a snapshot older than the draft it has, or an update that isn't newer, so a late message can't roll the draft back. `#lib/draft/live-draft-events.ts` sends the draft actions and waits up to 10 seconds for each acknowledgement. Until the connection is up, the page asks for the room over HTTP every 3 seconds while the tab is visible.
- **Results page:** `/r/[code]/results` is rendered on the server, so a shared link previews in chat apps: `og:title`, and an `og:description` built from each player's headliner (`#lib/results.ts`). The server has no guest token, so for a players-only room the API answers `not_a_player`, and the page renders a shell whose `ResultsView` loads the lineups in the browser with the player's token. Every room but a `public` one gets `noindex`.
- **Vote page:** `/vote/[code]` renders the lineups and meta tags on the server, the same way as the results page (both use `loadResults` in `#lib/load-results.ts`). `VoteView` (`#lib/components/voting/`) then loads the ballot, the votes and the room in the browser with the guest token. One card holds the whole vote and changes as it goes on: the ballot, then a line with your vote above the live standings, then the results, with the save-draft offer as its footer. While there's a ballot to fill in, the lineups come before the card; after, the card comes first. It shows the ballot with a "Votes are final" confirmation before submitting. After you vote, your ballot is read-only: players see the live standings, and everyone else sees the ballot count. A player can **Abstain** from under the ballot, with an "Abstaining is final" confirmation, and then sees the live standings. A head-to-head player whose opponent conceded gets no ballot, only the live standings. While voting is open, the page checks the ballot and the votes every 15 seconds, and when the tab comes back into view, so other people's ballots and the owner's changes show up without a reload. A ballot that turns out to be stale, like conceding after your opponent did, refreshes the page's view at once. Once voting closes, everyone sees the players' pick and the crowd pick, and how any tie was broken. The owner also gets `OwnerVotingPanel`: who can vote, the window, sharing, and closing voting early. A ranked ballot (`RankedBallot`) reorders by dragging a row's handle, using pointer events, so touch works, or with each row's up and down buttons, and announces each move to screen readers. Its API calls come in as a `VoteApi` (`#lib/voting.ts`), so tests pass fakes.
- **Site menu:** the header, and the home page's own header, have one menu button instead of links (`SiteMenu`, built on bits-ui's `DropdownMenu`). It holds Feedback, plus Account and Sign out for an account (Settings is linked from the account page), or Sign in and Create an account for a guest. The account items wait until it's known who the browser is, so "Sign in" never flashes for a signed-in player. A draft hides the menu.
- **Mobile first:** pages work from 320px wide, in light and dark mode (dark follows the system setting).

#### Draft screen

The draft screen (`src/lib/components/draft/`) shows a `DraftView` from the room server, and never offers a bid the server would reject: the bid controls ask `@draft/game`'s `canBid`, through `bidCheck` in `#lib/draft/view.ts`, which adapts the view. Actions wait for the server's acknowledgement, with no optimistic updates.

| Component     | What it shows                                                                                                                                                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LotCard`     | The artist, their tier, the opener, the high bid and who skipped                                                                                                                                                                                          |
| `Countdown`   | The time left until a server-time deadline, corrected by the clock offset. Urgent under 3s                                                                                                                                                                |
| `OpenPanel`   | The opener's offer field, sent as they type (debounced 300 ms), the Open button, and Skip by `canSkip`                                                                                                                                                    |
| `BidPanel`    | +$1 and +$5 over the high bid, each on or off by `canBid`, with the reason as its tooltip. Pass and Fold, by `canPass`                                                                                                                                    |
| `PlayerStrip` | Each player's budget (which pops when it changes) and lineup as dots, in draft order. The crown on the high bidder, the opener while the opening offer is due, who's out of the lot and why (passed, folded, skipped, can't afford, full), and who's away |
| `MyLineup`    | Your lineup, billed by tier, then price                                                                                                                                                                                                                   |
| `DraftScreen` | All of the above, plus how much you have left (on the countdown's row), "Outbid!", the `aria-live` announcements, and the break and the end                                                                                                               |

- **Clock:** deadlines are in server time. Every snapshot and update carries `serverNow`, and the offset from the device's clock (`#lib/draft/clock.ts`) corrects every countdown.
- **The end:** when the draft completes in front of a player, the screen shows "The draft is over" for 3 seconds, then the room page takes them to the voting page (`/vote/[code]`). The card keeps a **Go to voting** link. A player who opens the room after the draft finished gets the same link.
- **Cancelling:** below the draft screen, the owner gets **Cancel draft** (`DeleteRoomButton`, the same confirm-and-delete as the lobby's Delete room). Everyone else then sees that the owner cancelled the draft.
- **Feedback:** `describeUpdate` (`#lib/draft/feedback.ts`) turns an update's `GameEvent`s into sentences for the `aria-live` region, and says whether you were outbid.
- **Fixtures:** `#lib/draft/fixtures.ts` plays a 3-player draft with the real rules to each state the screen has to show. Component tests use them, and so does `/dev/draft`, which runs them in the browser against a pretend server with bots (`#lib/draft/sandbox.svelte.ts`). Vercel previews can't reach a live draft, so that's how to try the screen there. `vite.config.ts` builds it only when `VERCEL_ENV` is `preview`, and in development.

#### UI components

The UI is built with [shadcn-svelte](https://shadcn-svelte.com): [Tailwind CSS](https://tailwindcss.com) v4 (through its Vite plugin) and [Bits UI](https://bits-ui.com) components, copied into the repo rather than installed as a package.

| Path                     | What it holds                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `src/app.css`            | Tailwind and the theme: colors as CSS variables, for light and dark                      |
| `src/lib/components/ui/` | The shadcn-svelte components, as the CLI generated them. Restyle them with `class` props |
| `src/lib/components/`    | The app's own components, built from those                                               |
| `src/lib/utils.ts`       | `cn()`, which merges Tailwind classes, and the prop types the components use             |
| `components.json`        | The CLI's settings: the style, and where generated files go                              |

To add a component, find it in the [shadcn-svelte docs](https://shadcn-svelte.com/docs/components) and run, for example:

```sh
pnpm --filter web ui:add dialog
```

It runs `shadcn-svelte add`, which downloads the component and adds its dependencies, then rewrites its `#lib/…` imports to name `.ts` files, as the rest of the app does, and formats it. Commit the new files under `ui/`. Import components from their folder's `index.ts`, like `import { Button } from "#lib/components/ui/button/index.ts"`.

### Workflow

1. Branch off `main`.
2. Before pushing, run what CI runs: `pnpm lint && pnpm typecheck && pnpm test`.
3. Open a pull request, filling in the template (`.github/pull_request_template.md`). CI runs the same checks, and Vercel comments with a preview URL when the web app changed.
4. Merge. **`main` is production:** CI runs the checks again, then deploys the API, and Vercel deploys the web app.

### Configuration

| Variable                 | Used by        | Default                     | Values                                                                                                                                                         |
| ------------------------ | -------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_API_URL`         | Web app        | Required                    | The API's base URL, like `http://localhost:8080`                                                                                                               |
| `NODE_ENV`               | API            | `development`               | `development` (pretty logs), `production`, `test`                                                                                                              |
| `HOST`                   | API            | `0.0.0.0`                   | Interface to listen on                                                                                                                                         |
| `PORT`                   | API            | `8080`                      | `0`–`65535` (`0` picks a free port)                                                                                                                            |
| `LOG_LEVEL`              | API            | `info`                      | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`                                                                                                   |
| `DATABASE_URL`           | API            | Required                    | A `postgres://` URL. In production, a secret on Fly                                                                                                            |
| `GUEST_TOKEN_SECRET`     | API            | Required                    | Signs guest tokens. At least 32 characters: `openssl rand -base64 32`. In production, a secret on Fly                                                          |
| `ALLOWED_ORIGINS`        | API            | None                        | Comma-separated web origins that may call the API, like `http://localhost:5173`                                                                                |
| `CATALOG_PATH`           | API            | The package's `artists.yml` | Path to the catalog import, applied to the database when it changes. The server's bundle doesn't include it, so the Docker image copies the file and sets this |
| `GUEST_RATE_LIMIT`       | API            | `10`                        | New guest tokens one IP can get a minute. The end-to-end tests raise it                                                                                        |
| `ALLOWED_ORIGIN_PATTERN` | API            | None                        | A regex for more allowed origins (the web app's preview deployments). Must be anchored with `^` and `$`                                                        |
| `RESUME_GRACE_MS`        | API            | `5000`                      | After a restart, how long a countdown that ran out while the API was down gets. `0`–`60000`                                                                    |
| `LOT_BREAK_MS`           | API            | `5000`                      | The break between lots, for drafts that start after it changes. `0`–`60000`. The end-to-end tests shorten it                                                   |
| `LASTFM_API_KEY`         | Catalog import | None                        | A Last.fm API key, only for `import:lastfm`. Never needed by the apps                                                                                          |

Both apps refuse to start with an invalid value, naming the variable.

- **Locally:** settings go in `.env` at the repo root, which both apps read in development and Git ignores. Tests use the committed `.env.test`.
- **Web app in production:** `PUBLIC_API_URL` is set in the Vercel project's environment variables, for Production and Preview. Running deployments keep the values they started with, so redeploy after changing it.
- **API in production:** the CORS origins are in `apps/server/fly.toml`. Secrets live in Fly, never in the repo. Staged secrets take effect on the next deploy.

  ```sh
  fly secrets list -a draft-party-api
  fly secrets set --stage -a draft-party-api NAME="$VALUE"
  ```

| Secret               | Value                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`       | Supabase's **session pooler** connection string (port 5432)                                                                    |
| `GUEST_TOKEN_SECRET` | A random string of at least 32 characters. Changing it signs every guest out: browsers get a new identity and lose their rooms |

### Deployment

Both apps deploy from `main`. To undo a release, revert the pull request: the revert deploys like any other merge.

#### API (Fly.io)

Live at `https://draft-party-api.fly.dev`. Every merge to `main` deploys the API once the checks pass (the `deploy` job in `.github/workflows/ci.yml`). Fly builds `apps/server/Dockerfile` and replaces the single machine. There's exactly one machine because rooms and timers live in memory, so the API restarts for a few seconds on each deploy.

**Migrations run on deploy.** Before replacing the machine, Fly applies new migrations to the production database (the `release_command` in `apps/server/fly.toml`). If a migration fails, the deploy stops and the old version keeps running. The old version runs against the new schema until the machine is replaced, so a migration must not break the code already on `main`: add columns and tables in one release, and drop or rename them in a later one. Reverting a pull request doesn't undo its migrations: add a new migration that does.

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

#### Web app (Vercel)

Live at `https://draft-party-topaz.vercel.app`. Vercel builds `apps/web` on every push: `main` goes to production, and each pull request gets its own preview URL. Previews talk to the production API, and need a Vercel login to open (Vercel's default deployment protection), so they can't be shared with players.

- **Skipped builds:** a commit that only changes other workspace packages, like `apps/server`, doesn't build the web app (Vercel's **Skip deployment** setting, under Root Directory). Changes outside the workspace packages, like this README, still build it.
- **Rendering:** the home page is prerendered and served from Vercel's CDN. Other pages run as functions in `iad1`.
- **pnpm:** `apps/web/vercel.json` installs pnpm through Corepack, because Vercel would otherwise pick a pnpm version from the lockfile format.

| Task                           | How                                                 |
| ------------------------------ | --------------------------------------------------- |
| See logs                       | The Vercel project's **Logs** tab                   |
| Change an environment variable | **Settings → Environment Variables**, then redeploy |

#### Setting up from scratch

This is already done, and only needed to recreate the services.

1. Create the Fly app and give CI a deploy token:
   ```sh
   fly auth login
   fly apps create draft-party-api
   fly tokens create deploy -a draft-party-api | gh secret set FLY_API_TOKEN
   ```
2. Create a Supabase project on Postgres 17 in `us-east-1`, turn off the Data API, and set `DATABASE_URL` on Fly.
3. Import the GitHub repo into Vercel with **Root Directory** `apps/web`, leaving the build and install commands as they are. Set `PUBLIC_API_URL` to the API's URL for Production and Preview, with visibility **config**: Vercel doesn't allow `secret` for `PUBLIC_` variables. Check that **Skip deployment** is on, under Root Directory.

---

## Status

🚧 In development. A whole game works end to end: creating and joining rooms, the live auction draft, results and voting. The [open issues](https://github.com/forkball/draft-party/issues) track what's left.
