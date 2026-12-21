-- Up Migration

-- The rooms a player owns. An owner hosting from the shared display has no seat, so
-- GET /api/me/rooms and the one-open-room check find their rooms by owner too.
create index rooms_owner_player_id_idx on rooms (owner_player_id);

-- Down Migration

drop index rooms_owner_player_id_idx;
