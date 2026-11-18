/* @name ListLineups */
-- Each player's lineup cost, in draft order. Spending breaks ties in the vote.
SELECT rp.player_id, rp.display_name,
  coalesce(sum(lp.price), 0) AS "spent!"
FROM room_players rp
LEFT JOIN lineup_picks lp ON lp.room_id = rp.room_id AND lp.player_id = rp.player_id
WHERE rp.room_id = :room_id!
GROUP BY rp.player_id, rp.display_name, rp.draft_position, rp.joined_at
ORDER BY rp.draft_position NULLS LAST, rp.joined_at, rp.player_id;

/* @name FindBallot */
SELECT voter_kind, ranking, created_at
FROM ballots
WHERE room_id = :room_id! AND voter_player_id = :voter_player_id!;

/* @name InsertBallot */
-- Ballots are final: a second one from the same voter inserts nothing and returns no row.
INSERT INTO ballots (room_id, voter_player_id, voter_kind, ranking, created_at)
VALUES (:room_id!, :voter_player_id!, :voter_kind!, :ranking!, :created_at!)
ON CONFLICT (room_id, voter_player_id) DO NOTHING
RETURNING voter_kind, ranking, created_at;

/* @name ListBallots */
SELECT voter_kind, ranking
FROM ballots
WHERE room_id = :room_id!;

/* @name CountBallots */
SELECT
  count(*) FILTER (WHERE voter_kind = 'player') AS "players!",
  count(*) FILTER (WHERE voter_kind = 'crowd') AS "crowd!"
FROM ballots
WHERE room_id = :room_id!;

/* @name UpdateVoting */
UPDATE rooms
SET settings = :settings!, voting_closes_at = :voting_closes_at!
WHERE id = :id!;

/* @name CloseVoting */
UPDATE rooms
SET status = 'closed', voting_closed_at = :voting_closed_at!
WHERE id = :id!;
