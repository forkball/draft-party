-- Up Migration

-- Signing in moves a guest's finished rooms to their account by changing the
-- seat's player ID, and a lineup must follow its seat.
alter table lineup_picks drop constraint lineup_picks_room_id_player_id_fkey;
alter table lineup_picks add constraint lineup_picks_room_id_player_id_fkey
  foreign key (room_id, player_id) references room_players (room_id, player_id)
  on delete cascade on update cascade;

-- Down Migration

alter table lineup_picks drop constraint lineup_picks_room_id_player_id_fkey;
alter table lineup_picks add constraint lineup_picks_room_id_player_id_fkey
  foreign key (room_id, player_id) references room_players (room_id, player_id)
  on delete cascade;
