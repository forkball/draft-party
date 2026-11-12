/* @name ListPlayers */
SELECT player_id, display_name, joined_at
FROM room_players
WHERE room_id = :room_id!
ORDER BY joined_at, player_id;

/* @name InsertPlayer */
INSERT INTO room_players (room_id, player_id, display_name)
VALUES (:room_id!, :player_id!, :display_name!);

/* @name DeletePlayer */
DELETE FROM room_players
WHERE room_id = :room_id! AND player_id = :player_id!
RETURNING player_id;
