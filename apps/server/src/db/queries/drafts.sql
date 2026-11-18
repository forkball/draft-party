/*
  @name InsertRoomArtists
  @param artists -> ((room_id!, artist_id!, name!, popularity!, tier!)...)
*/
INSERT INTO room_artists (room_id, artist_id, name, popularity, tier)
VALUES :artists;

/* @name SetDraftPosition */
-- 1 is the first player in the draft order.
UPDATE room_players
SET draft_position = :draft_position!
WHERE room_id = :room_id! AND player_id = :player_id!;

/* @name MarkRoomDrafting */
UPDATE rooms
SET status = 'drafting', started_at = :started_at!
WHERE id = :id!;

/* @name InsertRoomState */
INSERT INTO room_state (room_id, version, state)
VALUES (:room_id!, :version!, :state!);

/* @name InsertRoomEvent */
INSERT INTO room_events (room_id, version, type, payload)
VALUES (:room_id!, :version!, :type!, :payload!);
