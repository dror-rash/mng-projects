# Task 145: Upgrade Storybook to 11 with its add-ons

- **Status:** done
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
- [x] Every Storybook package in `packages/ui` and `apps/dashboard` asks for the same 11.0.x version, and the lockfile resolves one version of each; no `@storybook/*` 10.x remains.
- [x] Every newly resolved package version was published at least 3 days before the install (SEC-54); the dates and the pinning choice (exact version or caret range plus lockfile) are in the progress log.
- [x] `pnpm build-storybook` passes and every existing story (ui primitives and dashboard features) is in the build (story count before and after).
- [x] A spot check of the built or running Storybook renders a few stories (incl. one RTL Hebrew story and one with a `play` function) with the a11y and docs panels working and no new a11y violations; what was checked is in the progress log.
- [x] `pnpm install --frozen-lockfile` (pnpm 10.18) passes; the lockfile keeps its `libc:` fields.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass; `pnpm audit --prod --audit-level=high` exits 0.
- [x] The migration notes that applied are listed in the progress log.
- [x] SEC-60's Storybook `@vitest/*` 3.2.4 note in `docs/security/register.md` says whether it cleared or what remains, with a change-log line if a row changes.
- [x] CI `verify`, `e2e` and `security` pass.
- [x] Dependabot PR #163 is closed with a comment pointing at this task's PR (orchestrator, after merge).

## Security notes
Dependency change only: the security-reviewer checks versions, publish dates (SEC-54), integrity and install scripts of new packages.

## Test plan
No feature file. Storybook build and story count, lint, typecheck, unit tests, build, audit locally; CI's full e2e.

## Progress log
- 2026-12-18 – Planner: READY after text corrections (applied). Started in lane 1.
- 2026-12-18 – Versions (SEC-54, checked 05:40 UTC with `npm view <pkg> time`): 11.0.5 is the newest 11.0.x outside the 3-day wait: `storybook` 2026-12-11 10:44, `@storybook/react-vite` 10:55, `@storybook/addon-docs` 11:11, `@storybook/addon-a11y` 14:55, and their exact deps `@storybook/react` 10:39 and `@storybook/builder-vite` 10:58 (all 2026-12-11 UTC). 11.0.6 (2026-12-15 10:21) and 11.0.7 (2026-12-16) are inside the wait. Pinning: **exact `11.0.5`** in both `package.json` files (no caret), so a fresh resolve cannot move to 11.0.6+; react-vite pins `@storybook/react` and `@storybook/builder-vite` to 11.0.5 itself. The only other new versions in the lockfile: `oxc-parser`, its `@oxc-parser/binding-*` and `@oxc-project/types` 0.155.0 (2026-10-19; `^0.155.0` is 0.155.x only). No new package has an install script. Removed: `@storybook/react-dom-shim` (no 11.x release), Storybook's `@vitest/expect`/`spy`/`utils`/`pretty-format` 3.2.4, `chai`, `@testing-library/jest-dom` 6.9.1, `recast`, `open` 10 and their deps (47 packages out, 9 in).
- 2026-12-18 – Lockfile regenerated with `npx pnpm@10.34.9 install` (`npm_config_manage_package_manager_versions=false`): `libc:` lines 72 before and after; `pnpm install --frozen-lockfile` with pnpm 10.18.0 passes. No `@storybook/*` 10.x or `storybook@10` left. The `@testing-library/jest-dom` 8 peer warning (`vitest >=5`) was already there.
- 2026-12-18 – Migration notes (MIGRATION.md, 10.x → 11.0.0 and 11.0.3 → 11.0.4) that applied, none needing a change here: Node 22.12+ (CI's `.nvmrc` `22` installs the newest 22.x; root `engines` still says `>=22`, see Parking lot); TypeScript 5.9+ is now a required peer (repo: 6.0.3); Vite 6.3+ (7.3.8); React 18+ (19) and `react-dom-shim` removed (only transitive here); `storybook/test` bundles its testing libraries and is on `@vitest/expect` 5 (our `play` files import only `expect`/`fn`/`userEvent`/`within`/`screen` from it; nothing imports `@testing-library/dom`, `@vitest/*` or `chai` directly; no `fn()` used with `new`); toolbar `globalTypes` lose the index signature and `defaultValue` (`direction.tsx` uses only `description`/`toolbar` plus `initialGlobals`); `docgenServer` on by default and builder docgen deprecated (no `typescript.reactDocgen` set; nothing to change); Docs Code panel on by default; `storySort` moved to main (not used); `storybook dev` no longer opens a browser and `--no-open` is removed (our script is `storybook dev -p 6006`); Vite `publicDir` (none in `packages/ui`); browser floors raised (Chrome 147+; Playwright's Chromium is 160). `storybook automigrate --dry-run` offered `eslintPlugin` (new package, out of scope) and `wrap-getAbsolutePath` (pnpm resolves the addons by name; build passes), both skipped as in task 126; `storybook doctor`: healthy. No config or story changed.
- 2026-12-18 – Checks: `pnpm build-storybook` builds v11.0.5 and indexes 212 stories in 45 files, the same story ids as the 10.6.8 build from this branch's base (same warning count). Lint and typecheck pass (ui and dashboard not from cache), `pnpm test` 1269 unit tests pass (ui 139, dashboard 783, run with the zstd shim for Node 23.6), `pnpm build` passes, `pnpm audit --prod --audit-level=high` exits 0 (2 moderates, as in SEC-60).
- 2026-12-18 – Spot check: headless Playwright (Chromium 160) loaded every story's iframe in both static builds (10.6.8 and 11.0.5) and recorded Storybook's `storyFinished` status and a11y report. Results identical story for story: 212 render (none empty), 39 run a `play` function, 201 pass, and the same 11 fail on both: a11y `label-content-name-mismatch` in the Sidebar and SidebarMenu stories (all variants), plus `dashboard-taskboard--right-to-left`'s `play` failing (cannot find button "Drag Write homepage copy"). Both are already on main (see Parking lot), none new. In the manager (11.0.5): `Components/Meter › Right To Left` (Hebrew, `rtl`/`he` on the preview's `<html>`) shows Interactions PASS (3 steps), Accessibility 0 violations / 15 passes, and the new Code panel with the story's snippet; `Components/Sidebar › Light` shows the known violation in the Accessibility panel. The Sidebar story's Code panel shows `{}` (11.0's server-side snippets, a known 11.0 limitation per MIGRATION.md; the panel was off on 10).
- 2026-12-18 – Reviews: reviewer approve (nits: tick the met criteria, done; lockfile's vite peer `^7.3.8` comes from the root `vite@7` override); security PASS, 2 Info: SUP-1 (dev-only `glob`/`minimatch` moderates under Storybook's docgen plugin, already on `main`) added to SEC-60's note, SUP-2 (vite peer, no action). In review.
- 2026-12-18 – Done: PR #196 merged (CI verify, e2e, security, db green; one deploy run hit a Cloud Run revision conflict on the shared example-zone preview, another a preview sign-up failure in the POC smoke, both unrelated to a dev-only change; the run in between was green). Dependabot had already closed #163 as superseded by #195; commented on #163 and closed #194/#195 (partial 11.0.5 bumps) pointing at #196.

## Parking lot
- Already on main (same on Storybook 10.6.8): the Sidebar and SidebarMenu stories fail a11y `label-content-name-mismatch` (serious; 11 stories), and `dashboard-taskboard--right-to-left`'s `play` fails (no button "Drag Write homepage copy" in the headless 1280×720 frame). Neither shows in CI, which runs no Storybook tests. A small fix task each.
- Root `engines.node` says `>=22`; Storybook 11 needs 22.12+. CI and `.nvmrc` already get the newest 22.x; tightening to `>=22.12` is a one-line follow-up.
