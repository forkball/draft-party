import { svelteTesting } from "@testing-library/svelte/vite";
import { defineProject, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.ts";

export default mergeConfig(
  viteConfig,
  defineProject({
    plugins: [svelteTesting()],
    test: {
      name: "web",
      environment: "jsdom",
      include: ["src/**/*.test.ts"],
    },
  }),
);
