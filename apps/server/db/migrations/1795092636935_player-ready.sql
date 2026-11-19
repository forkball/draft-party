-- Up Migration

-- Whether a player has said they're ready in the lobby. The owner can only start
-- the draft once everyone else is. Changing a setting clears it.
alter table room_players add column ready boolean not null default false;

-- Down Migration

alter table room_players drop column ready;
