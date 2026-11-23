-- Up Migration

-- Players who said they won't vote. Only a room's players abstain, not the
-- crowd. Like a ballot, an abstention is final.
create table abstentions (
  room_id uuid not null references rooms (id) on delete cascade,
  player_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (room_id, player_id)
);

-- See the initial migration: only the API may touch tables.
alter table abstentions enable row level security;

-- Down Migration

drop table abstentions;
