-- Up Migration

-- Players can ask for an artist to be removed.
alter table artist_suggestions drop constraint artist_suggestions_kind_check;
alter table artist_suggestions add constraint artist_suggestions_kind_check
  check (kind in ('tier', 'add', 'remove', 'other'));
alter table artist_suggestions drop constraint artist_suggestions_check;
alter table artist_suggestions add constraint artist_suggestions_check check (
  (kind = 'tier' and artist_id is not null and suggested_tier is not null)
  or (kind = 'add' and artist_id is null and artist_name is not null)
  or (kind = 'remove' and artist_id is not null)
  or (kind = 'other' and note is not null)
);

-- Changes admins made to the catalog by accepting a suggestion. The catalog is
-- artists.yml with these applied in order, so a Last.fm import doesn't undo
-- them, and reopening the suggestion deletes its row, which undoes it.
create table catalog_edits (
  id bigint generated always as identity primary key,
  suggestion_id uuid not null unique references artist_suggestions (id) on delete cascade,
  kind text not null check (kind in ('tier', 'add', 'remove')),
  -- Not a foreign key: most artists only exist in artists.yml.
  artist_id text not null,
  -- The name of an added artist.
  name text,
  -- The tier the artist is placed in, whatever their popularity says.
  tier int check (tier between 1 and 5),
  created_at timestamptz not null default now(),
  check (
    (kind = 'tier' and name is null and tier is not null)
    or (kind = 'add' and name is not null and tier is not null)
    or (kind = 'remove' and name is null and tier is null)
  )
);

alter table catalog_edits enable row level security;

-- Down Migration

drop table catalog_edits;
delete from artist_suggestions where kind = 'remove';
alter table artist_suggestions drop constraint artist_suggestions_check;
alter table artist_suggestions add constraint artist_suggestions_check check (
  (kind = 'tier' and artist_id is not null and suggested_tier is not null)
  or (kind = 'add' and artist_id is null and artist_name is not null)
  or (kind = 'other' and note is not null)
);
alter table artist_suggestions drop constraint artist_suggestions_kind_check;
alter table artist_suggestions add constraint artist_suggestions_kind_check
  check (kind in ('tier', 'add', 'other'));
