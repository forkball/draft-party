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

/* @name UpdateRoomState */
-- Only matches while the saved version is the one the change was made from, so a
-- stale writer updates nothing instead of overwriting a newer state.
UPDATE room_state
SET version = :version!, state = :state!, updated_at = now()
WHERE room_id = :room_id! AND version = :expected_version!
RETURNING version;

/*
  @name InsertLineupPicks
  @param picks -> ((room_id!, player_id!, artist_id!, tier!, price!, lot_number!)...)
*/
INSERT INTO lineup_picks (room_id, player_id, artist_id, tier, price, lot_number)
VALUES :picks;

/* @name MarkRoomVoting */
-- Naming opens, then voting at voting_opens_at, for the window in the room's settings, in
-- the format it keeps to the end. Rooms saved before the window was a setting don't store
-- it, so they get the default.
UPDATE rooms
SET status = 'voting',
  ballot_format = :ballot_format!,
  draft_completed_at = :draft_completed_at!,
  voting_opens_at = :voting_opens_at!,
  voting_closes_at = CAST(:voting_opens_at! AS timestamptz)
    + make_interval(hours => coalesce((settings ->> 'votingWindowHours')::int, CAST(:default_window_hours! AS int)))
WHERE id = :id!;

/* @name SelectRunningDrafts */
-- Every draft in progress, to pick back up when the server starts.
SELECT rooms.id AS room_id, rooms.code, room_state.version, room_state.state
FROM rooms
JOIN room_state ON room_state.room_id = rooms.id
WHERE rooms.status = 'drafting'
ORDER BY rooms.started_at;
