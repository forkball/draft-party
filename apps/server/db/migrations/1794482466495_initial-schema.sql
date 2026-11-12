-- Up Migration

-- One draft session. `code` is what players share: 6 characters from an
-- alphabet without look-alikes (no 0/O, 1/I/L).
create table rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[2-9A-HJKMNP-Z]{6}$'),
  owner_player_id uuid not null,
  status text not null default 'lobby' check (status in ('lobby', 'drafting', 'voting', 'closed')),
  settings jsonb not null default '{}',
  created_at timestamptz not null default now(),
  started_at timestamptz,
  draft_completed_at timestamptz
);

-- Loading active rooms on boot.
create index rooms_status_idx on rooms (status);

create table room_players (
  room_id uuid not null references rooms (id) on delete cascade,
  player_id uuid not null,
  display_name text not null,
  -- Set when the draft starts.
  draft_position int,
  joined_at timestamptz not null default now(),
  primary key (room_id, player_id)
);

-- Display names are unique within a room, ignoring case.
create unique index room_players_display_name_key on room_players (room_id, lower(display_name));

-- The room's artist pool, copied from the catalog when the draft starts.
create table room_artists (
  room_id uuid not null references rooms (id) on delete cascade,
  artist_id text not null,
  name text not null,
  popularity numeric not null,
  tier int not null check (tier between 1 and 5),
  primary key (room_id, artist_id)
);

-- The latest snapshot of a room's draft.
create table room_state (
  room_id uuid primary key references rooms (id) on delete cascade,
  version int not null,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

-- Append-only log of everything that happened in a room's draft.
create table room_events (
  id bigserial primary key,
  room_id uuid not null references rooms (id) on delete cascade,
  version int not null,
  type text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (room_id, version)
);

create table lineup_picks (
  room_id uuid not null references rooms (id) on delete cascade,
  player_id uuid not null,
  artist_id text not null,
  tier int not null check (tier between 1 and 5),
  price int not null check (price >= 0),
  lot_number int not null check (lot_number >= 1),
  primary key (room_id, player_id, artist_id),
  unique (room_id, artist_id),
  unique (room_id, lot_number),
  foreign key (room_id, player_id) references room_players (room_id, player_id) on delete cascade,
  foreign key (room_id, artist_id) references room_artists (room_id, artist_id) on delete cascade
);

-- Only the API may touch these tables. Supabase exposes the public schema over
-- its REST API to the `anon` and `authenticated` roles. The Data API is turned
-- off in the project settings; this is the backstop: RLS with no policies
-- denies every row, and the grants are revoked. Those roles only exist on
-- Supabase, so the revokes are skipped on plain Postgres.
alter table rooms enable row level security;
alter table room_players enable row level security;
alter table room_artists enable row level security;
alter table room_state enable row level security;
alter table room_events enable row level security;
alter table lineup_picks enable row level security;
alter table pgmigrations enable row level security;

do $$
declare
  role_name text;
begin
  foreach role_name in array array['anon', 'authenticated'] loop
    if exists (select from pg_roles where rolname = role_name) then
      execute format('revoke all on all tables in schema public from %I', role_name);
      execute format('revoke all on all sequences in schema public from %I', role_name);
      execute format('revoke all on all functions in schema public from %I', role_name);
      -- Tables that later migrations create.
      execute format('alter default privileges in schema public revoke all on tables from %I', role_name);
      execute format('alter default privileges in schema public revoke all on sequences from %I', role_name);
      execute format('alter default privileges in schema public revoke all on functions from %I', role_name);
    end if;
  end loop;
end
$$;

-- Down Migration

alter table pgmigrations disable row level security;

drop table lineup_picks;
drop table room_events;
drop table room_state;
drop table room_artists;
drop table room_players;
drop table rooms;
