/* @name ListLineups */
-- Each player's lineup: its name and cost, in draft order. Spending breaks ties in the vote.
SELECT rp.player_id, rp.display_name, rp.color, rp.lineup_name,
  coalesce(sum(lp.price), 0) AS "spent!"
FROM room_players rp
LEFT JOIN lineup_picks lp ON lp.room_id = rp.room_id AND lp.player_id = rp.player_id
WHERE rp.room_id = :room_id!
GROUP BY rp.player_id, rp.display_name, rp.color, rp.lineup_name, rp.draft_position, rp.joined_at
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

/* @name FindAbstention */
SELECT created_at
FROM abstentions
WHERE room_id = :room_id! AND player_id = :player_id!;

/* @name InsertAbstention */
-- Abstaining again keeps the first one.
INSERT INTO abstentions (room_id, player_id, created_at)
VALUES (:room_id!, :player_id!, :created_at!)
ON CONFLICT (room_id, player_id) DO NOTHING;

/* @name ListBallots */
SELECT voter_player_id, voter_kind, ranking
FROM ballots
WHERE room_id = :room_id!;

/* @name CountBallots */
SELECT
  count(*) FILTER (WHERE voter_kind = 'player') AS "players!",
  count(*) FILTER (WHERE voter_kind = 'crowd') AS "crowd!"
FROM ballots
WHERE room_id = :room_id!;

/* @name CountPlayersDone */
SELECT
  (SELECT count(*) FROM ballots WHERE room_id = :room_id! AND voter_kind = 'player') AS "ballots!",
  (SELECT count(*) FROM abstentions WHERE room_id = :room_id!) AS "abstentions!";

/* @name UpdateVoting */
UPDATE rooms
SET settings = :settings!, voting_closes_at = :voting_closes_at!
WHERE id = :id!
RETURNING voting_ended_at(rooms) AS voting_ended_at;

/* @name CloseVoting */
UPDATE rooms
SET status = 'closed', voting_closed_at = :voting_closed_at!
WHERE id = :id!
RETURNING voting_ended_at(rooms) AS voting_ended_at;

/* @name ListFinishedRoomsForPlayer */
-- The rooms a player is in whose vote ended after :since, most recently ended
-- first: the rooms ListRoomsForPlayer leaves out (see voting_ended_at).
SELECT r.id, r.code, r.ballot_format AS "ballot_format!", ended.at AS "ended_at!",
  (SELECT count(*) FROM room_players p WHERE p.room_id = r.id) AS "player_count!"
FROM room_players me
JOIN rooms r ON r.id = me.room_id
CROSS JOIN LATERAL (SELECT voting_ended_at(r) AS at) ended
WHERE me.player_id = :player_id!
  AND r.status IN ('voting', 'closed')
  AND ended.at <= :now!
  AND ended.at > :since!
ORDER BY ended.at DESC, r.id
LIMIT :limit!;
