/* @name ListDraftedRoomsForPlayer */
-- Every room the player drafted in, newest draft first. A cancelled draft
-- deletes its room, so every room past 'drafting' has finished lineups.
SELECT r.id, r.code, r.status, r.settings,
  r.draft_completed_at AS "draft_completed_at!", r.voting_closes_at, r.voting_closed_at
FROM room_players me
JOIN rooms r ON r.id = me.room_id
WHERE me.player_id = :player_id! AND r.status IN ('voting', 'closed')
ORDER BY r.draft_completed_at DESC, r.id;

/* @name ListLineupsInRoomsOfPlayer */
-- Every lineup in the rooms ListDraftedRoomsForPlayer lists, with what it cost,
-- in each room's draft order, the same order as ListLineups.
SELECT rp.room_id, rp.player_id, rp.display_name,
  coalesce(sum(lp.price), 0) AS "spent!"
FROM room_players me
JOIN rooms r ON r.id = me.room_id
JOIN room_players rp ON rp.room_id = me.room_id
LEFT JOIN lineup_picks lp ON lp.room_id = rp.room_id AND lp.player_id = rp.player_id
WHERE me.player_id = :player_id! AND r.status IN ('voting', 'closed')
GROUP BY rp.room_id, rp.player_id, rp.display_name, rp.draft_position, rp.joined_at
ORDER BY rp.room_id, rp.draft_position NULLS LAST, rp.joined_at, rp.player_id;

/* @name ListBallotsInRoomsOfPlayer */
-- The players' ballots in those rooms, for the players' pick. The history
-- doesn't show the crowd pick.
SELECT b.room_id, b.voter_kind, b.ranking
FROM room_players me
JOIN rooms r ON r.id = me.room_id
JOIN ballots b ON b.room_id = me.room_id AND b.voter_kind = 'player'
WHERE me.player_id = :player_id! AND r.status IN ('voting', 'closed');
