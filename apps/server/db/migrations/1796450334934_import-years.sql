-- Up Migration

-- The years each artist's top tracks first came out, from the import (artists.yml), so a room
-- can draft from decades. Like the other import columns, only an import writes it.
alter table artists add column import_years int[] not null default '{}';

-- Down Migration

alter table artists drop column import_years;
