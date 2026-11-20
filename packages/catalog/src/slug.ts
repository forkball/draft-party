/**
 * An artist's id from their name: `Fred again..` → `fred-again`, `Björk` → `bjork`. Names
 * with the same slug are one artist. Empty when nothing Latin is left.
 */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
