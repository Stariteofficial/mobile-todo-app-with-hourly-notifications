/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json" with { type: "json" };

export default defineConfig({
  base: "./", // relative paths so the build loads inside the Android and desktop apps
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || pkg.version) },
  build: { chunkSizeWarningLimit: 1500 },
  // `npm test` runs the app's unit tests; `npm run test:rules` runs the Firestore rules tests
  // (they need the Firestore emulator, see tests/rules.test.ts).
  test: { include: process.env.RULES_TESTS ? ["tests/**/*.test.ts"] : ["src/**/*.test.ts"] },
});
