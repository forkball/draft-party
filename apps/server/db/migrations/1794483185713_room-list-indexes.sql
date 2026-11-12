-- Up Migration

-- GET /api/lobbies: public rooms still in the lobby, newest first.
create index rooms_open_lobbies_idx on rooms (created_at desc)
  where status = 'lobby' and settings ->> 'visibility' = 'public';

-- GET /api/me/rooms: the rooms a player is in.
create index room_players_player_id_idx on room_players (player_id);

-- Down Migration

drop index room_players_player_id_idx;
drop index rooms_open_lobbies_idx;
