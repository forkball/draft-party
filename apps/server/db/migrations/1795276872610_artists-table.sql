-- Up Migration

-- The artist catalog. Two kinds of columns: what the last import said (lastfm_*,
-- listeners, imported), and what admins decided (name, genres, tier, added,
-- removed). An import only writes the first kind, so it never undoes an admin's
-- change. Rows are never deleted: lineups and votes refer to artists by id.
create table artists (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  lastfm_name text,
  -- Last.fm listeners. Tiers come from them, unless an admin pinned one.
  listeners bigint check (listeners > 0),
  lastfm_genres text[] not null default '{}',
  -- Whether the latest import had them. One it doesn't is out of the catalog,
  -- unless an admin added them.
  imported boolean not null default false,
  -- Admins' versions, when they differ from the import's.
  name text,
  genres text[],
  -- The tier they're pinned to, whatever their listeners say.
  tier int check (tier between 1 and 5),
  -- In the catalog even when no import has them.
  added boolean not null default false,
  -- Out of the catalog even when the import has them.
  removed boolean not null default false,
  created_at timestamptz not null default now(),
  check (name is not null or lastfm_name is not null)
);

-- Every change an admin made to an artist, by accepting a suggestion or
-- directly. Undoing one is another edit, so the history only grows.
create table artist_edits (
  id bigint generated always as identity primary key,
  artist_id text not null references artists (id),
  -- The admin. Null for edits carried over from catalog_edits, which didn't
  -- record who.
  player_id uuid references accounts (player_id) on delete set null,
  -- The suggestion it accepted, or whose acceptance it undid.
  suggestion_id uuid references artist_suggestions (id) on delete set null,
  -- The edit this one undid.
  undoes bigint unique references artist_edits (id),
  -- Each field it changed, before and after: {"tier": [null, 2]}.
  changes jsonb not null check (jsonb_typeof(changes) = 'object'),
  created_at timestamptz not null default now()
);

create index artist_edits_artist_idx on artist_edits (artist_id, id);
create index artist_edits_suggestion_idx on artist_edits (suggestion_id, id)
  where suggestion_id is not null;

-- Each time the server applied an import to the catalog. `hash` identifies the
-- import's artists, so the same file isn't applied twice.
create table catalog_imports (
  id bigint generated always as identity primary key,
  hash text not null,
  artists int not null,
  created_at timestamptz not null default now()
);

alter table artists enable row level security;
alter table artist_edits enable row level security;
alter table catalog_imports enable row level security;

-- Down Migration

drop table catalog_imports;
drop table artist_edits;
drop table artists;
