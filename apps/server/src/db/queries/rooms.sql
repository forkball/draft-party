/* @name FindRoomByCode */
SELECT id, code, owner_player_id, status, settings, created_at, started_at, draft_completed_at,
  voting_opens_at, voting_closes_at, voting_closed_at, voting_ended_at(rooms) AS voting_ended_at,
  ballot_format
FROM rooms
WHERE code = :code!;

/* @name LockRoomByCode */
-- Locks the room's row until the transaction ends, so joins and leaves for the same room run one at a time.
SELECT id, code, owner_player_id, status, settings, created_at, draft_completed_at,
  voting_opens_at, voting_closes_at, voting_closed_at, voting_ended_at(rooms) AS voting_ended_at,
  ballot_format
FROM rooms
WHERE code = :code!
FOR UPDATE;

/* @name LockOwner */
-- Until the transaction ends, so one player's room creations run one at a time.
SELECT pg_advisory_xact_lock(hashtextextended('room-owner:' || :player_id!, 0));

/* @name FindOpenRoomOf */
-- A room the player is in, as owner or guest, that's still in the lobby or drafting. An owner
-- hosting from the shared display has no seat, so ownership counts too.
SELECT r.code
FROM rooms r
WHERE r.status IN ('lobby', 'drafting')
  AND r.id IN (
    SELECT room_id FROM room_players WHERE player_id = :player_id!
    UNION
    SELECT id FROM rooms WHERE owner_player_id = :player_id!
  )
LIMIT 1;

/* @name InsertRoom */
INSERT INTO rooms (code, owner_player_id, settings)
VALUES (:code!, :owner_player_id!, :settings!)
RETURNING id, code, owner_player_id, status, settings, created_at;

/* @name UpdateRoomSettings */
UPDATE rooms
SET settings = :settings!
WHERE id = :id!;

/* @name ListRoomsForPlayer */
-- The active rooms a player is in or hosts from the shared display, most recently
-- joined (or created) first. A room whose vote has ended (see voting_ended_at) is
-- left out, here rather than after the LIMIT so old rooms can't crowd out active ones.
SELECT r.code, r.status, r.owner_player_id, r.settings, me.player_id IS NOT NULL AS "seated!",
  (SELECT count(*) FROM room_players p WHERE p.room_id = r.id) AS "player_count!"
FROM rooms r
LEFT JOIN room_players me ON me.room_id = r.id AND me.player_id = :player_id!
WHERE r.id IN (
    SELECT room_id FROM room_players WHERE player_id = :player_id!
    UNION
    SELECT id FROM rooms WHERE owner_player_id = :player_id!
  )
  AND (voting_ended_at(r) IS NULL OR voting_ended_at(r) > :now!)
ORDER BY coalesce(me.joined_at, r.created_at) DESC, r.id
LIMIT :limit!;

/* @name ListOpenLobbies */
-- Public rooms in the lobby with a free seat, newest first. Rooms saved before
-- maxPlayers was a setting don't store it, so they get the default.
SELECT r.code, r.status, r.settings, counts.player_count AS "player_count!"
FROM rooms r
CROSS JOIN LATERAL (
  SELECT count(*) AS player_count FROM room_players p WHERE p.room_id = r.id
) counts
-- These two conditions match the rooms_open_lobbies_idx partial index.
WHERE r.status = 'lobby'
  AND r.settings ->> 'visibility' = 'public'
  AND counts.player_count < coalesce((r.settings ->> 'maxPlayers')::int, :default_max_players!)
ORDER BY r.created_at DESC, r.id
LIMIT :limit!;

/* @name DeleteRoom */
-- Its players, and everything else about the room, go with it (on delete cascade).
DELETE FROM rooms
WHERE id = :id!;
