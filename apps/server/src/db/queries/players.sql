/* @name ListPlayers */
SELECT player_id, display_name, color, joined_at, ready
FROM room_players
WHERE room_id = :room_id!
ORDER BY joined_at, player_id;

/* @name InsertPlayer */
INSERT INTO room_players (room_id, player_id, display_name, color)
VALUES (:room_id!, :player_id!, :display_name!, :color!);

/* @name DeletePlayer */
DELETE FROM room_players
WHERE room_id = :room_id! AND player_id = :player_id!
RETURNING player_id;

/* @name UpdateRoomPlayer */
-- Each of ready and color changes only when given. No row back means they're not in the room.
UPDATE room_players
SET ready = coalesce(:ready, ready), color = coalesce(:color, color)
WHERE room_id = :room_id! AND player_id = :player_id!
RETURNING player_id;

/* @name ClearReady */
-- After the owner changes a setting, so everyone agrees to the new ones.
UPDATE room_players
SET ready = false
WHERE room_id = :room_id!;

/* @name SetLineupName */
-- Null clears it. No row back means they're not in the room.
UPDATE room_players
SET lineup_name = :lineup_name
WHERE room_id = :room_id! AND player_id = :player_id!
RETURNING lineup_name;
