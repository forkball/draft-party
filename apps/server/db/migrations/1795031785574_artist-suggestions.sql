-- Up Migration

-- Players' suggestions for the artist catalog, for the maintainers to review.
-- The catalog is a file in the repo, so nothing here changes it: someone reads
-- the open suggestions, edits artists.yml, and marks them done.
create table artist_suggestions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null,
  kind text not null check (kind in ('tier', 'add', 'other')),
  -- The catalog artist it's about. Not a foreign key: the catalog isn't in the database.
  artist_id text,
  -- The catalog name at the time, or the name of the artist to add.
  artist_name text,
  -- The artist's tier when the suggestion was made, since the catalog moves on.
  current_tier int check (current_tier between 1 and 5),
  suggested_tier int check (suggested_tier between 1 and 5),
  note text,
  status text not null default 'open' check (status in ('open', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  check (
    (kind = 'tier' and artist_id is not null and suggested_tier is not null)
    or (kind = 'add' and artist_id is null and artist_name is not null)
    or (kind = 'other' and note is not null)
  )
);

-- Reviewing: the open suggestions, oldest first.
create index artist_suggestions_open_idx on artist_suggestions (created_at)
  where status = 'open';

alter table artist_suggestions enable row level security;

-- Down Migration

drop table artist_suggestions;
