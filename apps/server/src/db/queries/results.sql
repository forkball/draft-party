/* @name ListPicks */
-- Every artist won in a room's draft, with its name, for the lineups.
SELECT lp.player_id, lp.artist_id, ra.name, lp.tier, lp.price
FROM lineup_picks lp
JOIN room_artists ra ON ra.room_id = lp.room_id AND ra.artist_id = lp.artist_id
WHERE lp.room_id = :room_id!
ORDER BY lp.lot_number;
