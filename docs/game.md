# How a game works

The rules below use the music festival theme, the first one: the items are artists and each player builds a festival lineup. Another theme would swap the items and the pool, and keep the rules.

## 1. Create a room

One player creates a room and becomes the **room owner**. A room can also be created on its shared screen, which then owns it without playing (see [Hosting from the shared screen](#hosting-from-the-shared-screen)). A player can't create a room while they're in another open one (in the lobby or drafting), whether they own it or joined it, so to create another they delete or leave that room, or wait for its draft to finish. They share a link or code, and friends join the lobby. A room holds **2–8 players**, and the room owner picks the limit. The lobby **locks when the draft starts**, so nobody can join partway through. Until the draft finishes, the room owner can **delete the room**: everyone is sent out and the code stops working. During the draft, this is **Cancel draft**: the draft stops for everyone, and the room goes with every lineup so far, so nothing is voted on.

The home page lists **your rooms** (ones you created or joined on this device, until their voting ends), **recent results** (see [Results](#results)) and **open lobbies** (public rooms still waiting for players).

Before the draft starts, the room owner configures:

- **Max players:** how many players can join, from **2 to 8** (default **4**). It can't go below how many have already joined. A full room makes a long draft: 8 players draft 40 artists, twice as many as 4.
- **Visibility:** **private** (default), reachable only by link or code, or **public**, listed on the home page as an open lobby until the draft starts
- **Budget:** how much each player can spend (default: **$30**)
- **Timers:** the opening time limit (default **15s**) and the bidding countdown (default **10s**)
- **Skips per player:** how many times each player can skip opening over the whole draft, from **0 to 10** (default **3**). See Skipping, below
- **Running order:** which end of the bill the draft starts from, **openers first** (default) or **headliners first**. See [How artists are picked](festival.md#how-artists-are-picked)
- **Genres:** which genres the artists come from (default: **any genre**, the whole catalog). See [Room settings](festival.md#room-settings)
- **Decades:** which decades the artists' best-known songs come from, such as the 1980s (default: **any decade**). Together with genres, 1980s and rock is 80s rock. See [Room settings](festival.md#room-settings)
- **Voting audience:** whether voting is for players only, or also open to people outside the group (see [Voting](#voting)). The room owner can change this when the draft ends.
- **Voting window:** how long voting stays open (default **24 hours**). The room owner can change it when the draft ends too.
- **Shared display:** whether the room uses a shared screen, such as a TV, for a group drafting in one place (default **off**). See [Shared display](#shared-display)

Players pick a name of up to **12 characters** (so it fits on a player card), unique in the room ignoring case. Names are normalized (NFC) and trimmed, and can't contain control characters or invisible ones such as zero-width spaces and right-to-left overrides. The only exceptions are the joiner inside an emoji (👨‍👩‍👧), the flag of England, Scotland and Wales, and the non-joiner inside Persian words.

Each player also has a **color** that stands for them, shown by their name in the lobby, the draft, the lineups and the ballot. There are 8, one for each seat in a full room, and no two players in a room share one. A player gets the color they last picked, on this device or on their account, when it's free, or else the first free one. They can change it in the lobby, picking from the colors nobody else has, and changing it doesn't clear anyone's ready. Colors are fixed once the draft starts.

The draft order is **randomized** when the draft starts. Nobody chooses it.

Every other player clicks **I'm ready** when they're happy with the settings, and can take it back with **Not ready**. The lobby shows who's ready, and the room owner can only **start the draft once everyone is ready**. Changing a setting clears everyone's ready, so they agree to the new settings. The room owner doesn't need to: starting the draft is how they say it.

### Shared display

With **Shared display** on, a TV or laptop opens the room's display page, `/r/<code>/display`, linked from the lobby. It isn't a player: it takes no seat and can't bid, and anyone with the code can open it, including after the draft has started.

- **At the top,** in the lobby and the draft, it shows the room's genres and decades.
- **In the lobby,** it shows the room code, where to join, and who has joined and is ready.
- **During the draft,** it shows the artist up for auction, the high bid and every bid on them so far with who made it, the countdown, the round with its lots so far, and every player's budget and lineup.
- **It's the only device that plays samples.** Each artist plays as they come up. Its sound starts on, so a host who started the draft from it hears them straight away; browsers refuse sound until someone presses something on the page, so on a display nobody has touched the button turns to **Turn on the sound** for someone to press. That button, in its top corner, is its only sound control: the artist has no play button of their own, only **Try again** when their sample didn't load. The players' phones offer no samples.
- **After the draft,** while the players name their festivals, it shows when voting opens. Then it says to vote on your phones, with the link, the time left and how many votes are in, and never a ballot. Once voting closes, it shows the results.

A room drafting without a shared display doesn't show its draft on one: a display page opened for it says so.

#### Hosting from the shared screen

Creating a room asks **Where does everyone watch?**: **Phones** (no shared display), **Another screen** (the creator plays, and the room's shared display is on), or **Here**, which creates the room on the TV or laptop everyone watches. That device then **owns the room without playing**: it asks for no name, takes no seat or color, and goes straight to the display page. Everyone joins on their phones, so a full room is still 8 players. The room's shared display is on, and stays on.

On its display page, the host gets the owner's controls: **Start the draft** once at least 2 players have joined and every one of them is ready, the room's **Settings** (genres and decades first), and **Delete room**, then **Cancel draft** while drafting and, once voting opens, the voting owner's controls (who can vote, the window, ending it early). It can't vote unless the vote is open to people outside the group. The host can't create another room while this one is open, the same as an owner who plays.

## 2. Live auction

Every lineup has room for **5 artists**, one from each tier if you win them.

The draft goes in **rounds**, one per tier (see [Rounds](#rounds)). Each lot:

1. The **system picks** the next artist from the pool and puts them up for auction (see [How artists are picked](festival.md#how-artists-are-picked)).
2. The next player in the draft order is the **auction opener**. They **make the opening offer**, which can be any amount from **$1** up to their whole remaining budget. An opener with $0 left opens at $0.
3. **The auction opener can skip** instead, if they don't want the artist (see Skipping, below).
4. **The countdown doesn't start until the opening offer is made.** The auction opener has a time limit to open (default 13 seconds). If it runs out, **whatever amount is in their offer field is submitted as the opening offer**. If the field was never changed, that's the $1 minimum.
5. Then bidding is **live and open**: any player can bid at any time, as long as their bid is higher than the current high bid.
6. Every new bid **resets the countdown** (default 10 seconds).
7. When the countdown reaches zero, the highest bidder wins the artist, and the price comes out of their budget. If nobody beats the opening offer, the auction opener wins the artist at that price. The lot can also end sooner, when everyone else passes (see below).
8. After a **3-second break**, the next artist comes up.

Bidding rules:

- A bid must beat the current high bid by at least **$1**.
- **You can't bid against yourself.** While you hold the high bid, including the opening offer, you can't bid again until someone outbids you.
- **You can bid as much as you want**, up to all of your remaining budget. There's no money held back for empty lineup slots.
- Going all-in is a real gamble. With **$0 left**, the only way to win an artist is to open at $0 when you're the auction opener, and then have **no one else bid**.
- A player whose lineup is full stops bidding.

Passing:

- **Pass** takes you out of this artist for good, whatever anyone bids next.
- The high bidder can't pass, and neither can anyone during the opening offer.
- As soon as **nobody but the high bidder can still bid** (everyone else has passed, skipped, can't afford more than the high bid, or has a full lineup), the high bidder wins at once, without waiting for the countdown. With 2 players, that means a pass ends the lot.

Skipping:

- The auction opener can **Skip** instead of opening. The next player in draft order (skipping full lineups) becomes the auction opener for the same artist, with a fresh opening time limit. They can open or skip too.
- If **everyone skips**, nobody wants the artist. They're dropped from the draft for good, and after the break a different artist comes up. The draft order moves on as usual: the player after the artist's first auction opener opens the next one.
- If nobody else could bid (everyone else has a full lineup or no money), the opener has no offer to make. They get **Claim for free**, which wins the artist at $0 at once, or **Skip**. This is the one time an opener with money can open below $1.
- The same goes for the last player who could open, once **everyone else has skipped** the artist: a skip would drop them, so nobody else wants them. They get **Claim for free**, or **Skip** to drop the artist.
- **Skipping takes you out of the artist**, like a pass: once someone opens, you can't bid on them. So when everyone who could bid against the opener has skipped, the opener wins at their opening offer at once.
- If the time limit runs out, the offer field is submitted as usual, so a player who's away still opens, at $1 if they never changed it.
- The last player who could open can't skip if no other artist is left anywhere in the pool.
- **Each player has a set number of skips for the whole draft**, the room's skips per player (3 unless the owner changes it). Every skip uses one, including the last one that drops an artist. With none left, a player has to open when it's their turn. The Skip button shows how many they have left.

## Rounds

Each round puts up artists from **one tier**, in the room's running order (see [How artists are picked](festival.md#how-artists-are-picked)). A round has **at most 3 more lots than there are players**: 6 with 3 players, 11 with 8.

- **Everyone can bid in every round**, as long as their lineup has room, even if they already have an artist from that tier.
- A round **ends early** once every player with room in their lineup has an artist from its tier, or as many artists as there have been rounds so far, or when the tier runs out of artists. An extra artist from an earlier round stands in for this one: if Ana won two openers and Ben an opener, then once Ben wins an undercard they both have 2, and the draft moves on to the mid-card without Ana winning an undercard.
- Once **one player alone** is still short (no artist from the round's tier, and fewer artists than there have been rounds), they're the auction opener for **every lot left in the round**.
- If you don't win an artist in a round, **that slot stays empty**. The draft moves on to the next tier either way.

On the draft screen, the round's tiers sit above the player cards: done, this one with how many of its lots have come up, and those still to come. Tapping this one shows its lots so far, who won each and for how much, and tapping a lot shows the artist.

## Draft order

The draft order is **randomized** at the start of each game. It moves **one player down for each new artist** and wraps around at the end. Players whose lineups are already full are skipped. Each player card shows their place in it.

When a round is waiting on one player alone, they open instead (see [Rounds](#rounds)), and the rotation carries on after them once the round ends.

The draft order only decides who opens: the auction opener makes the opening offer, and that offer starts the countdown. It doesn't break ties between bids: bids are processed in the order the server receives them, so the first bid at a given amount takes the lead, and an equal bid that arrives after it is rejected as too low.

## Disconnects

If a player disconnects, the draft **keeps going without pausing**:

- They don't place any bids while they're gone.
- When they're the auction opener, the opening time limit runs out and whatever is in their offer field is submitted. If they never changed it, that's the $1 minimum ($0 if they have no money left).
- They can rejoin at any time and pick up where they left off, with the same budget and lineup.

## 3. Finish the draft

The draft **ends after the last round**, or sooner if every lineup has 5 artists. Every artist that comes up goes to someone, unless every player skips it. Each player ends up with a festival lineup, with an empty slot for each round they didn't win an artist in, and the price they paid for each artist is recorded.

Unused money only matters as a **tie-breaker** in voting (see [Results](#results)).

## Example

There are 3 players with $30 each, so each round has up to 6 lots. The draft order is **Ana → Ben → Cal**, so the auction opener rotates each item, until a round is waiting on one player alone.

| #   | What happens                                                                                                                         | After the item                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| 1   | **Ana opens** at $5, which starts the countdown. Cal bids $10, then Ben bids $22. **Ben wins for $22.**                              | Ana $30 · 0<br>Ben $8 · 1<br>Cal $30 · 0 |
| 2   | **Ben opens** at $1. Cal outbids him and **wins for $15.**                                                                           | Ana $30 · 0<br>Ben $8 · 1<br>Cal $15 · 1 |
| 3   | Ana is the only one without an opener, so **Ana opens** again, at $2. Ben goes all-in at $8 and nobody tops it. **Ben wins for $8.** | Ana $30 · 0<br>Ben $0 · 2<br>Cal $15 · 1 |
| 4   | **Ana opens** again, at $1. Cal bids $10, then Ana bids $11. **Ana wins for $11.** Everyone has an opener, so the round ends.        | Ana $19 · 1<br>Ben $0 · 2<br>Cal $15 · 1 |
| 5   | The tier 4 round starts. **Ben opens** at $0 because he's broke. Nobody bids. **Ben wins for $0.**                                   | Ana $19 · 1<br>Ben $0 · 3<br>Cal $15 · 1 |
| …   | The rounds go on up to the headliners. Ben can only add artists when he's the auction opener and nobody bids.                        |                                          |

"After the item" shows each player's money left · artists won.

## 4. Share and vote

Each lineup is turned into a shareable **festival poster** page. Artists are billed **by tier, then by price paid**. If a player won two headliners, both go at the top, and the one that cost more gets top billing.

### Naming your festival

When the draft ends, the players have **one minute to name their festival** before voting opens, up to 40 characters, with the same rules as player names. It's optional: a player can **Skip**, and an unnamed lineup goes by its player's name. Each player sees their own lineup while they name it. **Voting opens** as soon as every player has saved a name or skipped, or when the minute is up. Until then nobody can vote, and anyone else on the vote page sees that the players are naming their festivals.

A player can change their name, or clear it, until voting opens. Then **names are fixed**, so every ballot judges the same festivals.

The players see it over its player's name on the ballot, the lineups and the standings. Outside voters see **only the festival's name** while voting is open (see [Hidden names](#hidden-names)), so a good name can win votes, and a name like "Ana's Fest" gives the player away.

Voting starts within the group of players. If the room owner chose to, it also opens to people outside the group.

## Voting

Voting always opens to the **players in the group**. Opening it to **anyone else is optional**. The room owner picks the audience **before the draft** as a room setting, and can **change their mind while voting is open**, once everyone has seen the lineups: the **Share** button on the voting page shows the link with the choice of who can vote next to it, and a change applies at once. If they don't change it, the setting they picked before the draft applies.

Once voting is open to anyone with the link or the public, **anyone on the voting page can share the link**, players included. In a players-only vote, only the room owner has a share button.

| Audience                   | Who votes                                                          | Setting   |
| -------------------------- | ------------------------------------------------------------------ | --------- |
| **Players only** (default) | Only the people who drafted                                        | Always on |
| **Anyone with the link**   | Anyone with the share link                                         | Optional  |
| **Public**                 | Anyone with the link, and search engines may list the results page | Optional  |

Outside voters don't need to sign in. Each **device gets one ballot**, and rate limiting blocks bulk voting. A player who signs out can't then vote with the crowd in their own rooms from the same browser. It's not airtight, but it's good enough for voting among friends.

### Hidden names

While voting is open, **outside voters don't see who drafted which lineup**, so they judge the festivals rather than vote for their friend. Each lineup goes by its festival's name (see [Naming your festival](#naming-your-festival)), or, if its player skipped, by a label like **Lineup A**, and without its player's color. The order and the labels are shuffled once per room, so they don't follow the draft order, and stay the same for the whole vote. Players always see the names. Once voting closes, everyone does.

A player can still tell a friend which lineup is theirs. Like the one-ballot-per-device rule, it's good enough for voting among friends.

### Ballot format

The format depends on how many players are in the room:

| Players | Format           | How it works                                                                                                                                                                         |
| ------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **2**   | **Head-to-head** | Pick the better of the two lineups. The lineup with more votes wins.                                                                                                                 |
| **3–4** | **Ranked**       | Drag the lineups into order from best to worst. Points go by position: 1st gets as many points as there are lineups, 2nd one fewer, and so on. The lineup with the most points wins. |
| **5–8** | **Top 3**        | Tap your three favourite lineups in order. 1st gets 3 points, 2nd 2 and 3rd 1; the rest get nothing. The lineup with the most points wins.                                           |

Ranking every lineup in a big room is a chore, so from 5 players a ballot names only the top 3. A room's format is fixed when its draft ends.

On a ranked ballot, players rank **every lineup, their own included**, and their own lineup's place **scores nothing**. Each place is worth the same on every ballot, so with 4 lineups a player who ranks themselves 2nd gives their 1st choice 4 points, their 3rd 2 and their 4th 1: the 3 points for 2nd go to nobody. Ranking yourself low gives the others more.

### When voting ends

Voting stays open for the **voting window** (default 24 hours), counted from when voting opens, after the players name their festivals. In a **players-only** vote, once every player has voted or abstained (or has nothing left to vote on), the time left drops to **10 seconds**: nobody else can vote, so there's nothing to wait for. The room owner can also **close it early** at any time. The room owner sets the window before the draft and can change it while voting is open, in the same **Share** dialog as who can vote.

**Ballots are final**, and so is abstaining. Once you submit a ballot or abstain, you can't change or withdraw it.

### Results

There's **one result**: every ballot counts the same, the players' and outside voters' alike.

**Live standings:** while voting is open, anyone who has voted can see the standings so far, outside voters included. So can players who abstained, and a player whose head-to-head opponent conceded to them. Everyone else, including anyone who hasn't voted yet, only sees how many ballots are in. Live standings show the order so far without crowning anyone: the winner, and any tie broken on spend, only show once voting closes. Once voting closes, everyone sees the results as one table, with your own ballot highlighted. On a ranked or top-3 vote, it has each lineup's points, and how many ballots put it 1st, 2nd and so on. On a head-to-head vote, it has each lineup's votes.

**Where to find them:** results are on the room's voting page, `/vote/<code>`. Once a room's vote ends, it leaves **Your rooms** on the home page and shows under **Recent results** instead, with who won, linked to its voting page. Recent results holds the last 5 rooms on this device whose vote ended in the past week, and only shows when there's at least one.

**Ties:** if two lineups finish with the same number of votes or points, the lineup that **spent less** in the draft wins. If they spent exactly the same, they share the win. For example, if a 2-player head-to-head ends 3 votes to 3, the lineup that spent less wins.

### Players voting

In every voting mode:

- **Your vote never counts for your own lineup.** On a ranked ballot you place it among the others, and its place scores nothing. Head-to-head and in a top 3, you pick only from the others.
- **Voting is optional for players.** If you think an opponent's lineup is better than yours, you can give them your vote. Otherwise, you can **abstain**, or just not vote.
- **Head-to-head (2 players):** you can vote for your opponent, or abstain. Abstaining isn't conceding: your opponent can still vote.
- **Abstaining** shows you the live standings, like voting does, and it's final too: once you abstain, you can't vote in that room. Abstentions aren't ballots: they give no points and aren't counted. Only players abstain; the crowd just doesn't vote.

In a 2-player room, the only possible vote for a player is for their opponent. Voting for them means conceding that their lineup is better. Once one player concedes, the other has nothing left to vote on, so they don't vote. If neither player votes, it's a tie.

## Core concepts

| Term               | Meaning                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------ |
| **Room**           | One draft session, including its settings, players and results                             |
| **Room owner**     | Whoever created the room and controls its settings: a player, or the shared screen         |
| **Player**         | A participant with a budget and a lineup                                                   |
| **Draft order**    | The rotation that decides who is the auction opener for each artist                        |
| **Auction opener** | The player who makes the opening offer (which starts the countdown) for the current artist |
| **Pool**           | The set of artists that can be auctioned in this room                                      |
| **Round**          | The lots from one tier, at most 3 more than there are players                              |
| **Lot**            | One artist up for auction in a round                                                       |
| **Bid**            | A player's offer on the current lot                                                        |
| **Lineup**         | The 5 artists a player wins                                                                |
| **Ballot**         | One voter's head-to-head pick, ranking or top 3                                            |

## Scope

**In**

- Create and join rooms by link or code
- Home page listing your rooms, recent results and public open lobbies
- Room settings: visibility, shared display, genres, decades, budget, timers, skips per player, voting audience, voting window
- A shared display for a group in one place: the lobby, the draft and the vote on one screen, which plays the samples
- Live auction with countdown timers and real-time bid updates
- A random, rotating draft order that decides who makes the opening offer and who wins ties
- Budget enforcement, and a round per tier with a set number of lots
- End-of-draft lineup results
- Shareable lineup page and voting
- Browsing the artist catalog, suggesting tier changes, new artists, removals and genre changes, and applying accepted ones
- Opening voting beyond the group, if the room owner chooses (set before the draft, can change after)
- Playing as a guest, or creating an account (username, email and password) to be the same player on any device, and resetting a forgotten password by email
- A draft history for accounts: every room drafted in, with lineups and wins

**Out (for now)**

- Themes other than music
- Player nomination of artists
- Signing in with Google or other providers
- Leagues and seasons, and public profiles
- A scheduled Last.fm import (see [Planned](festival.md#planned))
