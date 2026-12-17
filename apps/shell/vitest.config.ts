import { defineConfig } from "vitest/config";

// The shell's unit tests: its catalogue's parity (task 094), the one-address middleware (task 132), and the auth
// errors and fields (task 097). Components render to HTML in Node, with React's automatic JSX runtime.
export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: { include: ["features/**/*.test.{ts,tsx}", "i18n/**/*.test.ts", "middleware.test.ts"] },
});
