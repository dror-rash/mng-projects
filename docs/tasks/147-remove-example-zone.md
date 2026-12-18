# Task 147: Remove the example zone, keep the recipe for adding a zone

- **Status:** todo
- **Type:** infra
- **Milestone:** none (cleanup)
- **Epic:** none
- **Security review:** yes (`infra/`, `.github/workflows/`, `Dockerfile`, auth scenarios move; tech-lead confirms)
- **Zone / package:** `apps/example-zone` (deleted), `apps/shell` (rewrites), `infra/` (Cloud Run services and runtime
  accounts), `.github/workflows/deploy.yml` and `preview-cleanup.yml`, `Dockerfile`, `turbo.json`, `.env.example`,
  `e2e/` (config, screenshots script, steps), `scripts/lane.sh`, `packages/config/eslint.mjs`,
  `infra/scripts/provision-db-logins.mjs`, `docs/ARCHITECTURE.md`, `infra/README.md`, `README.md`, `CLAUDE.md`/`AGENTS.md`
- **Feature file:** `docs/features/authentication.feature` (the two `/example/account` scenarios move to a dashboard page)
- **Depends on:** nothing. Coordinate with ADR-0015 step 1 (load balancer): if that lands first, its URL map has an
  `/example/*` route to remove too.

Live progress (lane, step, blockers) is on the board: `python3 scripts/task.py show 147`.

## Why
The owner (2026-12-18): `apps/example-zone` is the template zone, not part of the product. It costs two Cloud Run
services (main and preview), a runtime identity each, build and deploy time on every PR, and keeps being excluded
from rules (task 133's lint rule). Remove it, but keep a reliable, written way to add a new zone when one is needed.

## Scope
- **Move the cross-zone auth coverage first.** `authentication.feature`'s "Protected page sends visitors to log in"
  and "One login works across zones" open `/example/account`. Point them at a protected dashboard page instead, so
  the shell → dashboard session handoff stays covered. Behavior is unchanged; the feature-file edit is its own
  `docs(features):` commit with the reason.
- **Delete the app:** `apps/example-zone`, its workspace entry, lockfile entries, `turbo.json` and lint references.
- **Shell:** remove the `/example` rewrites and `EXAMPLE_ZONE_URL` (`next.config.ts`, `.env.example`, Playwright
  `webServer`, `scripts/lane.sh` ports, screenshots script).
- **Infra (Terraform):** remove `example-zone` from the zone list (`infra/variables.tf`) so the `example-zone` and
  `example-zone-preview` services and their runtime accounts are destroyed; `terraform plan` in the PR shows only those
  deletions. Remove the example zone from `deploy.yml` (build, deploy, URL resolution, shell build args),
  `preview-cleanup.yml`, the `Dockerfile` and `provision-db-logins.mjs`.
- **Keep the recipe for adding a zone:** rewrite ARCHITECTURE.md's "Adding a zone" so it no longer says "copy
  `apps/example-zone`". It lists every file a new zone touches (app skeleton with `basePath`, `middleware.ts` +
  `getSession()`, i18n layout and `meta` titles, lint config, shell rewrites or the load balancer route, env vars,
  Playwright `webServer`, lane ports, Terraform zone list, deploy and preview-cleanup workflows, Dockerfile,
  DB login provisioning). The tech-lead picks how to keep it honest: a checklist only, or a small scaffold script
  (`scripts/new-zone.sh`) with a test in CI that scaffolds a throwaway zone and builds it.
- **Docs:** zone map, deploy description, `infra/README.md`, `README.md`, CLAUDE.md/AGENTS.md commands (`pnpm dev`
  ports), ADR-0015 note, security register entries that name the example zone.

## Out of scope
- Any new zone.
- Other ADR-0015 steps (load balancer, preview policy).
- Older task files and past security reviews that mention the example zone (history stays as written).

## Acceptance criteria
- [ ] `apps/example-zone` is gone and nothing in the repo (outside history: old task files, past reviews, ADRs)
      refers to `example-zone`, `/example` or `EXAMPLE_ZONE_URL`.
- [ ] The two auth scenarios pass against a dashboard page; every other scenario passes unchanged.
- [ ] `terraform plan` (in the PR) deletes only the two example-zone services, their runtime accounts and their
      bindings; the main and preview deploys of shell and dashboard still pass.
- [ ] ARCHITECTURE.md's "Adding a zone" works without the example zone (if a scaffold script is chosen, CI proves it
      builds a new zone).
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `bash scripts/test-lane.sh` and
      `bash infra/scripts/test-workflows.sh` pass.

## Security notes
Deletes infrastructure: the plan must show deletions only, and the deploy order (shell built after the zones it
rewrites to) must still hold for dashboard. Removing a runtime service account also removes its Secret Manager and
Cloud SQL bindings; check nothing else uses them. The moved auth scenarios must still prove that a protected page in a
zone other than the shell checks the session server-side (`getSession()`), not only in middleware.

## Progress log
- 2026-12-18 – Drafted at the owner's request (during task 133's review): remove the example zone, keep a way to add
  zones.

## Parking lot
