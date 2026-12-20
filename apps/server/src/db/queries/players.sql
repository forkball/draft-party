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
-- Null skips naming, or clears a name. Either way the player is done naming. No row back
-- means they're not in the room. `waiting` counts the players who haven't named theirs yet.
WITH named AS (
  UPDATE room_players
  SET lineup_name = :lineup_name, named_at = coalesce(named_at, :now!)
  WHERE room_id = :room_id! AND player_id = :player_id!
  RETURNING player_id, lineup_name
)
SELECT named.lineup_name,
  (SELECT count(*) FROM room_players rp
   WHERE rp.room_id = :room_id! AND rp.named_at IS NULL AND rp.player_id <> named.player_id)
    AS "waiting!"
FROM named;

/* @name OpenVoting */
-- Ends naming now: the window counts from here.
UPDATE rooms
SET voting_opens_at = :voting_opens_at!, voting_closes_at = :voting_closes_at!
WHERE id = :id!;
