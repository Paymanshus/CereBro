import { defineConfig } from "vitest/config";
import { resolve } from "path";

// Live integration tests hit real Gemini + Tavily and consume quota, so they
// live outside the default `lib/**` include and run only via `npm run test:live`.
export default defineConfig({
  resolve: {
    alias: { "@": resolve(__dirname, ".") },
  },
  test: {
    environment: "node",
    include: ["tests/live/**/*.test.ts"],
    testTimeout: 200_000,
    hookTimeout: 200_000,
  },
});
