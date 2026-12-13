import { describe, expect, test } from "vitest";
import { findViolations, importsOf } from "./boundaries.ts";

const check = (path: string, source: string) => findViolations([{ path, source }]);

describe("importsOf", () => {
  test("finds imports, re-exports, side-effect and dynamic imports", () => {
    const source = [
      'import { a } from "./a.ts";',
      'import type {\n  B,\n} from "@draft/b";',
      'export * from "./c.ts";',
      'import "./d.css";',
      'const e = await import("./e.ts");',
    ].join("\n");
    expect(importsOf(source)).toEqual(["./a.ts", "@draft/b", "./c.ts", "./d.css", "./e.ts"]);
  });
});

describe("findViolations", () => {
  test("browser packages import only the workspace packages they're allowed", () => {
    expect(check("packages/api/src/a.ts", 'import { x } from "@draft/game";')).toEqual([]);
    expect(
      check("packages/api/src/a.ts", 'import { x } from "@draft/catalog/deezer";'),
    ).toHaveLength(1);
    expect(check("packages/game/src/a.ts", 'import { x } from "@draft/festival";')).toHaveLength(1);
    expect(check("packages/game/src/a.ts", 'import { x } from "../../api/src/b.ts";')).toHaveLength(
      1,
    );
  });

  test("the web app imports neither the catalog nor the server", () => {
    expect(check("apps/web/src/lib/a.ts", 'import { x } from "@draft/catalog";')).toHaveLength(1);
    expect(
      check(
        "apps/web/src/lib/a.svelte",
        'import { x } from "../../../server/src/rooms/service.ts";',
      ),
    ).toHaveLength(1);
    expect(check("apps/web/src/lib/a.ts", 'import { x } from "@draft/api";')).toEqual([]);
  });

  test("a server domain imports only itself, shared/ and db/", () => {
    const from = "apps/server/src/voting/service.ts";
    expect(check(from, 'import { x } from "./errors.ts";')).toEqual([]);
    expect(check(from, 'import { x } from "../db/rooms.ts";')).toEqual([]);
    expect(check(from, 'import { x } from "../shared/result.ts";')).toEqual([]);
    expect(check(from, 'import { x } from "../rooms/service.ts";')).toEqual([
      `${from}: "../rooms/service.ts": the voting domain imports rooms/: move what both need into shared/ or db/`,
    ]);
  });

  test("tests may build other domains' services, and the listed exceptions stand", () => {
    const service = 'import { x } from "../rooms/service.ts";';
    expect(check("apps/server/src/voting/service.test.ts", service)).toEqual([]);
    expect(check("apps/server/src/live/registry.ts", service)).toEqual([]);
    expect(check("apps/server/src/live/store.ts", service)).toHaveLength(1);
  });

  test("the layers over the domains, like http/, may import them", () => {
    expect(
      check("apps/server/src/http/routes/rooms.ts", 'import "../../rooms/service.ts";'),
    ).toEqual([]);
  });
});
