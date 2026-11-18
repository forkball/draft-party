-- Up Migration

-- When voting ends: `voting_closes_at` is when the window runs out, set when the
-- draft completes and moved when the owner changes the window.
-- `voting_closed_at` is set when the owner closes voting early.
alter table rooms
  add column voting_closes_at timestamptz,
  add column voting_closed_at timestamptz;

-- Rooms that were already voting get the window from their settings.
update rooms
set voting_closes_at = draft_completed_at
  + make_interval(hours => coalesce((settings ->> 'votingWindowHours')::int, 24))
where draft_completed_at is not null;

-- One ballot per voter per room. A voter is a player ID: a room's player, or
-- a guest from outside the group (the crowd). Ballots are final, so rows are
-- never updated.
create table ballots (
  room_id uuid not null references rooms (id) on delete cascade,
  voter_player_id uuid not null,
  voter_kind text not null check (voter_kind in ('player', 'crowd')),
  -- Player IDs, best lineup first. One entry for head-to-head.
  ranking jsonb not null check (jsonb_typeof(ranking) = 'array'),
  created_at timestamptz not null default now(),
  primary key (room_id, voter_player_id)
);

-- See the initial migration: only the API may touch tables.
alter table ballots enable row level security;

-- Down Migration

drop table ballots;

alter table rooms
  drop column voting_closed_at,
  drop column voting_closes_at;
