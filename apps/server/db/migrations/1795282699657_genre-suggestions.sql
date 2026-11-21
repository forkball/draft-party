-- Up Migration

-- Players can suggest an artist's genres. The artist's genres when they suggested it, since
-- the catalog moves on, and the ones they suggested.
alter table artist_suggestions add column current_genres text[];
alter table artist_suggestions add column suggested_genres text[];

alter table artist_suggestions drop constraint artist_suggestions_kind_check;
alter table artist_suggestions add constraint artist_suggestions_kind_check
  check (kind in ('tier', 'add', 'remove', 'genres', 'other'));
alter table artist_suggestions drop constraint artist_suggestions_check;
alter table artist_suggestions add constraint artist_suggestions_check check (
  (kind = 'tier' and artist_id is not null and suggested_tier is not null)
  or (kind = 'add' and artist_id is null and artist_name is not null)
  or (kind = 'remove' and artist_id is not null)
  or (kind = 'genres' and artist_id is not null and suggested_genres is not null)
  or (kind = 'other' and note is not null)
);

-- Down Migration

delete from artist_suggestions where kind = 'genres';
alter table artist_suggestions drop constraint artist_suggestions_check;
alter table artist_suggestions add constraint artist_suggestions_check check (
  (kind = 'tier' and artist_id is not null and suggested_tier is not null)
  or (kind = 'add' and artist_id is null and artist_name is not null)
  or (kind = 'remove' and artist_id is not null)
  or (kind = 'other' and note is not null)
);
alter table artist_suggestions drop constraint artist_suggestions_kind_check;
alter table artist_suggestions add constraint artist_suggestions_kind_check
  check (kind in ('tier', 'add', 'remove', 'other'));
alter table artist_suggestions drop column suggested_genres;
alter table artist_suggestions drop column current_genres;
