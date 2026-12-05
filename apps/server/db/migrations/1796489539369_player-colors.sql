-- Up Migration

-- The color that stands for a player in a room, from PLAYER_COLORS in @draft/api. One per
-- player in a room, and there are as many colors as seats in a full room.
alter table room_players add column color text
  check (color in ('blue', 'orange', 'green', 'pink', 'purple', 'yellow', 'teal', 'red'));

-- Seats from before colors get them in join order, the order a new room hands them out.
update room_players p
set color = (array['blue', 'orange', 'green', 'pink', 'purple', 'yellow', 'teal', 'red'])[seat.n]
from (
  select room_id, player_id,
    row_number() over (partition by room_id order by joined_at, player_id) as n
  from room_players
) seat
where seat.room_id = p.room_id and seat.player_id = p.player_id;

alter table room_players alter column color set not null;

create unique index room_players_color_key on room_players (room_id, color);

-- The color an account asks for when it creates or joins a room, on any device.
alter table accounts add column color text
  check (color in ('blue', 'orange', 'green', 'pink', 'purple', 'yellow', 'teal', 'red'));

-- Down Migration

alter table accounts drop column color;
drop index room_players_color_key;
alter table room_players drop column color;
