-- Up Migration

-- GET /api/lobbies: public rooms still in the lobby, newest first.
create index rooms_open_lobbies_idx on rooms (created_at desc)
  where status = 'lobby' and settings ->> 'visibility' = 'public';

-- GET /api/me/rooms: the rooms a guest is in.
create index room_players_guest_id_idx on room_players (guest_id);

-- Down Migration

drop index room_players_guest_id_idx;
drop index rooms_open_lobbies_idx;
