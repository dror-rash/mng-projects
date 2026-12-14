# Decisions: where this repository differs from the logging and staging brief

Each entry says what the brief asked, what this repository does instead, and why. Facts are in `DISCOVERY.md`.

## Logging (task 137)

### D1. The logger is a workspace package, `packages/log` (`@repo/log`), not `src/lib/log/`
The repository is a monorepo of three Next.js zones that may not import from each other (CLAUDE.md rule 4). Shared
code lives in `packages/*`. Every zone uses the same logger through `@repo/log`.

### D2. Import specifiers have no `.js` extension
Every one of the repository's ~620 relative imports is extensionless (TypeScript `moduleResolution: Bundler`; Next
and Vitest resolve them). The four files and the test are otherwise exactly as given.

### D3. `noUncheckedIndexedAccess` is off for `packages/log` only
The repository's base `tsconfig` turns it on. The given `context.ts` (`Number.parseInt(m[3], 16)`) and the test
(`lines[0].severity`) index arrays without checks, which fails `pnpm typecheck`. Turning the flag off in
`packages/log/tsconfig.json` keeps the files as given. The rest of the repository keeps the stricter setting.

### D4. The test runs under Vitest, with `node:assert`
The test imports `test` from `vitest` instead of `node:test` and keeps `node:assert/strict`. No assertion changed. It
runs with `pnpm test` like every other package.

### D5. The lockfile change is the new package only
`pnpm install` on macOS also dropped the `libc: [glibc|musl]` markers from native packages. Those markers choose the
right binaries in the Alpine (musl) Docker build, so only the `packages/log` importer entry was kept.
