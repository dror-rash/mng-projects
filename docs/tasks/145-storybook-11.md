# Task 145: Upgrade Storybook to 11 with its add-ons

- **Status:** in-progress
- **Type:** chore
- **Milestone:** none (dependency upkeep)
- **Epic:** none
- **Security review:** yes (dependencies)
- **Zone / package:** `packages/ui` (`package.json`, `.storybook/`), `apps/dashboard` (`package.json`; its stories are built by `packages/ui`'s Storybook), `pnpm-lock.yaml`, `docs/security/register.md` (SEC-60's Storybook note). Commit type `chore:`.
- **Feature file:** none (no behavior change; the existing suites and stories are the acceptance test)
- **Depends on:** task 144 (merged in PR #188; both change `package.json` and `pnpm-lock.yaml`). Replaces Dependabot PR #163 (`storybook` 10.6.8 → 11.0.5 alone), whose CI `verify` fails (checked 2026-12-18; `security` and `e2e` pass). Owner 2026-12-18: round of tasks 142–146.

## Why
Dependabot #163 bumps only `storybook` core to 11 and leaves `@storybook/react-vite`, `@storybook/addon-a11y` and `@storybook/addon-docs` on 10, which don't run on core 11. Moving the set together keeps the UI workbench current and clears the PR (as task 126 did for 9 → 10). Storybook 10 also still pulls `@vitest/*` 3.2.4 into the lockfile (SEC-60's note); 11 is expected to drop them.

## Approach
1. Move every Storybook package to the same 11.0.x together:
   - `packages/ui`: `storybook`, `@storybook/react-vite`, `@storybook/addon-docs`, `@storybook/addon-a11y`;
   - `apps/dashboard`: `storybook`, `@storybook/react-vite` (types its `*.stories.tsx`).
   There is no `eslint-plugin-storybook` in the repo (checked 2026-12-18); adding one is out of scope. The 11.0.5 peers fit the repo: `@storybook/react-vite` asks for vite ^6.3/^7/^8 (lockfile: 7.3.8) and typescript ^5.9/^6/^7 (repo: ^6), the addons for `storybook ^11.0.5`.
2. **SEC-54 version choice:** use the newest 11.0.x whose packages (all four, and any new transitive dependency they bring) were published at least 3 days before the install. At 2026-12-18 05:30 UTC that is 11.0.5 (2026-12-11); 11.0.6 (2026-12-15 ~10:21 UTC) becomes eligible after 2026-12-18 10:21 UTC; 11.0.7 (2026-12-16) after 2026-12-19. Check with `npm view <pkg> time` at install time and record the dates. With no `minimumReleaseAge`, a caret range would pick the newest at install, so pin the lockfile to the chosen version (exact version in `package.json`, or a caret range with the lockfile resolving the chosen one; say which).
3. Regenerate the lockfile so the `libc:` fields stay (task 144's method: `npm_config_manage_package_manager_versions=false npx -y pnpm@10.34.9 install`); `pnpm install --frozen-lockfile` with pnpm 10.18 must pass.
4. Follow the Storybook 10 → 11 migration notes (the official MIGRATION.md / upgrade guide) as they apply here: `packages/ui/.storybook/main.ts` (addons, framework, `viteFinal`), `preview.ts` (parameters such as `a11y: { test: "error" }`, globals, decorators in `direction.tsx`), renamed or removed packages/addons/options, the Node and Vite versions it needs against `.nvmrc` (22) and the repo's vite, and type changes in stories (`Meta`, `StoryObj`, `play`). `npx storybook@<version> upgrade` / automigrations may be used; their changes are reviewed, not taken blindly. List the notes that applied in the progress log.
5. Keep every existing story rendering: `pnpm build-storybook` green with the ui primitives and the dashboard stories from `apps/dashboard/features/**`; stories with `play` functions (10 files today, importing `storybook/test`, which 11 still exports) still type-check and run; the a11y addon (`a11y.test: "error"`) shows no new violations. Check this by running Storybook's own story checks if available locally (e.g. the Storybook 11 test/a11y panel or `storybook build` + a short smoke of a few stories, incl. one RTL Hebrew story); CI runs `pnpm build-storybook` in `verify`, and no Storybook test runner runs in CI today.
6. SEC-60: update the Storybook-pulled `@vitest/*` 3.2.4 note (cleared, or what remains). Add a register change-log line if any row changes.
7. After merge: close Dependabot PR #163 with a comment pointing at this task's PR.

## Out of scope
- New stories, new addons, or adding a Storybook test runner / a11y checks to CI.
- Any other dependency bump.

## Acceptance criteria
- [ ] Every Storybook package in `packages/ui` and `apps/dashboard` asks for the same 11.0.x version, and the lockfile resolves one version of each; no `@storybook/*` 10.x remains.
- [ ] Every newly resolved package version was published at least 3 days before the install (SEC-54); the dates and the pinning choice (exact version or caret range plus lockfile) are in the progress log.
- [ ] `pnpm build-storybook` passes and every existing story (ui primitives and dashboard features) is in the build (story count before and after).
- [ ] A spot check of the built or running Storybook renders a few stories (incl. one RTL Hebrew story and one with a `play` function) with the a11y and docs panels working and no new a11y violations; what was checked is in the progress log.
- [ ] `pnpm install --frozen-lockfile` (pnpm 10.18) passes; the lockfile keeps its `libc:` fields.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass; `pnpm audit --prod --audit-level=high` exits 0.
- [ ] The migration notes that applied are listed in the progress log.
- [ ] SEC-60's Storybook `@vitest/*` 3.2.4 note in `docs/security/register.md` says whether it cleared or what remains, with a change-log line if a row changes.
- [ ] CI `verify`, `e2e` and `security` pass.
- [ ] Dependabot PR #163 is closed with a comment pointing at this task's PR (orchestrator, after merge).

## Security notes
Dependency change only: the security-reviewer checks versions, publish dates (SEC-54), integrity and install scripts of new packages.

## Test plan
No feature file. Storybook build and story count, lint, typecheck, unit tests, build, audit locally; CI's full e2e.

## Progress log
- 2026-12-18 – Planner: READY after text corrections (applied). Started in lane 1.

## Parking lot
