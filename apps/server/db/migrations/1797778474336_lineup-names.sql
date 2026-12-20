-- Up Migration

-- The name a player gives their lineup (their festival) once the draft ends. Optional, so
-- null until they name it. LineupNameSchema in @draft/api holds the rules; the check only
-- keeps an empty name out, which reads as no name.
alter table room_players add column lineup_name text
  check (char_length(lineup_name) > 0);

-- Down Migration

alter table room_players drop column lineup_name;
