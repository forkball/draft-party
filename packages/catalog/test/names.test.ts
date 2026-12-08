import { describe, expect, it } from "vitest";
import { buildCatalog } from "../src/catalog-build.ts";
import { isExcluded } from "../src/names.ts";

describe("isExcluded", () => {
  it("leaves out excluded names however they're spelled", () => {
    expect(isExcluded("Over The Garden Wall")).toBe(true);
    expect(isExcluded("over the garden wall")).toBe(true);
    expect(isExcluded("The Garden")).toBe(false);
  });

  it("is applied when building the catalog", () => {
    const { artists, skipped } = buildCatalog([
      { name: "Over the Garden Wall", popularity: 300 },
      { name: "Radiohead", popularity: 100 },
    ]);
    expect(artists.map((a) => a.name)).toEqual(["Radiohead"]);
    expect(skipped).toEqual(["Over the Garden Wall: excluded"]);
  });
});
