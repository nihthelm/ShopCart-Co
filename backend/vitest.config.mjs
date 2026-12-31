import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.mjs"],
    globalSetup: "./tests/helpers/globalSetup.mjs",
    setupFiles: ["./tests/helpers/env.mjs"],
    pool: "forks",
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
