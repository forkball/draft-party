// The artists a draft can put up for auction. Server-only: the YAML source reads from disk.
export { slugify } from "./slug.ts";
export { ArtistSchema, CatalogError, parseCatalog, type Artist } from "./schema.ts";
export { DEFAULT_CATALOG_PATH, YamlCatalogSource, type CatalogSource } from "./yaml-source.ts";
