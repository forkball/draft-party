/* @name ListPlayers */
SELECT guest_id, display_name, joined_at
FROM room_players
WHERE room_id = :room_id!
ORDER BY joined_at, guest_id;

/* @name InsertPlayer */
INSERT INTO room_players (room_id, guest_id, display_name)
VALUES (:room_id!, :guest_id!, :display_name!);

/* @name DeletePlayer */
DELETE FROM room_players
WHERE room_id = :room_id! AND guest_id = :guest_id!
RETURNING guest_id;
