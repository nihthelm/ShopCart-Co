import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: "./tests/helpers/globalSetup.ts",
    setupFiles: ["./tests/helpers/env.ts"],
    pool: "forks",
    restoreMocks: true,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
