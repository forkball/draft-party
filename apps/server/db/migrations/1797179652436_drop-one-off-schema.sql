-- Up Migration

-- Both only served jobs that ran once: the first import carried `catalog_edits` over into
-- `artist_edits`, and the boot-time rescore cleared every `listeners_stale` mark.
drop table catalog_edits;
alter table artists drop column listeners_stale;

-- Down Migration

-- The shapes come back empty: the rows were carried over, and the marks were cleared.
alter table artists add column listeners_stale boolean not null default false;

create table catalog_edits (
  id bigint generated always as identity primary key,
  suggestion_id uuid not null unique references artist_suggestions (id) on delete cascade,
  kind text not null check (kind in ('tier', 'add', 'remove')),
  artist_id text not null,
  name text,
  tier int check (tier between 1 and 5),
  created_at timestamptz not null default now(),
  check (
    (kind = 'tier' and name is null and tier is not null)
    or (kind = 'add' and name is not null and tier is not null)
    or (kind = 'remove' and name is null and tier is null)
  )
);

alter table catalog_edits enable row level security;
