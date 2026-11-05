# Draft

**Run live auction drafts with your friends, then let people vote on who drafted best.**

Every player starts with the same budget. Each round, the game puts a new artist up for auction, and everyone bids live until the clock runs out. When the draft ends, every player has built a music festival lineup. Then the lineups are shared and voted on.

> Music festivals are the only theme for now. The game is designed so other themes (sports teams, restaurant menus, etc.) can be added later.

---

## How it works

### 1. Create a room
One player creates a room and becomes the **room owner**. They share a link or code, and friends join the lobby.

Before the draft starts, the room owner configures:
- **Budget:** how much each player can spend (default: **$30**)
- **Lineup size:** how many artists each player drafts
- **Pool parameters:** what kinds of artists can come up for auction (see [Artist pool](#artist-pool))
- **Voting mode:** how the winner is decided (see [Voting](#voting))

### 2. Live auction
Each round:
1. The **system picks** the next artist from the pool and puts them up for auction.
2. Bidding is **live and open**: any player can bid at any time, as long as their bid is higher than the current high bid.
3. Every new bid **resets a short countdown**.
4. When the countdown reaches zero, the highest bidder wins the artist, and the price comes out of their budget.

Bidding rules:
- A bid must beat the current high bid by the minimum increment.
- **You can bid as much as you want**, up to all of your remaining budget. There's no money held back for empty lineup slots.
- Going all-in is a real gamble. A player with **$0 left** can still place a $0 bid, but it only wins if **no one else bids** on that artist.
- If nobody bids at all, the artist goes unsold.
- A player whose lineup is full stops bidding.

### 3. Finish the draft
The draft ends when every lineup is full or the pool runs out. Each player ends up with a festival lineup, and the price they paid for each artist is recorded.

### 4. Share and vote
Each lineup is turned into a shareable **festival poster** page. People then vote on the best lineup, using the voting mode the room owner chose.

---

## Artist pool

The system decides which artist comes up each round. The room owner shapes the pool with parameters like:

| Parameter | Examples |
| --- | --- |
| Genres | Hip-hop, indie, electronic, pop, rock, … |
| Era | Active now, 2000s, 90s, all-time |
| Popularity tier | Headliners only, mixed, deep cuts |
| Round structure | e.g. headliners first, then mid-tier, then openers |
| Pool size | How many artists can come up in total |

The room owner sets the parameters. Players don't choose the artists, so nobody knows exactly who's coming next.

---

## Voting

Voting is a **game setting** chosen by the room owner. Planned modes:

| Mode | Who votes |
| --- | --- |
| **Players only** | Only the people who drafted. You can't vote for yourself. |
| **Friends (link)** | Anyone with the share link can vote, once each. |
| **Public** | Lineups appear in a public feed for anyone to vote on. |

Votes can be cast **head-to-head** (pick the better of two lineups) or as a **single pick** (the one best lineup), depending on how many players there were.

---

## Core concepts

| Term | Meaning |
| --- | --- |
| **Room** | One draft session, including its settings, players and results |
| **Room owner** | The player who created the room and controls its settings |
| **Player** | A participant with a budget and a lineup |
| **Pool** | The set of artists that can be auctioned in this room |
| **Lot** | One artist up for auction in one round |
| **Bid** | A player's offer on the current lot |
| **Lineup** | The artists a player has won |
| **Ballot** | A vote cast on finished lineups |

---

## MVP scope

**In**
- Create and join rooms by link or code
- Room settings: budget, lineup size, pool parameters, voting mode
- Live auction with countdown timers and real-time bid updates
- Budget and max-bid enforcement
- End-of-draft lineup results
- Shareable lineup page and voting

**Out (for now)**
- Themes other than music
- Player nomination of artists
- Accounts beyond simple guest names
- Leagues, seasons and stats over time

---

## Open questions

- **Artist data source:** a curated list or an external music API? Where do popularity tiers come from?
- **Timer length:** what countdown length keeps the auction tense without rushing players? Should it be configurable?
- **Disconnects:** what happens if a player drops out in the middle of the draft?
- **$0 ties:** if several broke players place $0 bids on the same artist, who wins? First bid, random, or nobody?
- **Unfilled lineups:** if a player runs out of money and never wins a $0 artist, can they finish with an incomplete lineup?
- **Vote integrity:** how do we stop duplicate votes in the link and public modes?

---

## Status

🚧 Early planning. This README describes the product. The tech stack and setup instructions will be added once those decisions are made.
