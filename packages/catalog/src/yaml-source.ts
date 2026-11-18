import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { CatalogError, parseCatalog, type Artist } from "./schema.ts";

/** Where the game gets its artists. A Last.fm or database source can replace the YAML one. */
export interface CatalogSource {
  getArtists(): Promise<Artist[]>;
}

/**
 * The committed catalog, found from this source file. That works in development and tests,
 * but not from the server's bundle, which doesn't include data files: there, the server
 * passes the path from its `CATALOG_PATH` setting.
 */
export const DEFAULT_CATALOG_PATH = fileURLToPath(new URL("../artists.yml", import.meta.url));

/** Reads and validates a YAML catalog on first use, then serves it from memory. */
export class YamlCatalogSource implements CatalogSource {
  readonly path: string;
  #artists: Promise<Artist[]> | undefined;

  /** `path` defaults to the committed catalog. The package reads no environment variables. */
  constructor(path: string = DEFAULT_CATALOG_PATH) {
    this.path = path;
  }

  getArtists(): Promise<Artist[]> {
    // Concurrent first calls share one read. A failure isn't cached, so a fixed file can be
    // picked up by calling again.
    this.#artists ??= this.#load().catch((error: unknown) => {
      this.#artists = undefined;
      throw error;
    });
    return this.#artists;
  }

  async #load(): Promise<Artist[]> {
    let data: unknown;
    try {
      data = parse(await readFile(this.path, "utf8"));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new CatalogError(this.path, [reason], { cause: error });
    }
    return parseCatalog(data, this.path);
  }
}
