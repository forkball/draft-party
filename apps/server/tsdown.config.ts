import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  platform: "node",
  target: "node26", // match .nvmrc
  sourcemap: true,
  dts: false, // an app, not a library
  deps: {
    // Workspace packages are TypeScript source, so they must be bundled in.
    // npm dependencies stay external and are installed in the image.
    alwaysBundle: [/^@draft\//],
  },
});
