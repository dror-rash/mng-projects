# Task 146: CI database images from a mirror

- **Status:** in-progress
- **Type:** infra
- **Milestone:** none (tooling upkeep)
- **Epic:** none
- **Security review:** yes (`.github/`, `Dockerfile`, supply chain: image provenance)
- **Zone / package:** `.github/workflows/ci.yml`, `.github/workflows/deploy.yml` (build setup only), `Dockerfile` (FROM lines only), `docker-compose.yml` (image lines only), `infra/scripts/test-workflows.sh`, `infra/README.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`. Commit type `ci:`.
- **Feature file:** none (no product behavior change; the existing suites are the acceptance test)
- **Depends on:** nothing. From task 138's Parking lot. Owner 2026-12-18: run it (lane 2). Overlap: task 141 (in progress, branch `chore/ops-prod-log-env`) edits `deploy.yml`'s env lines; this task touches only the `docker/setup-buildx-action` step (and only if step 4 finds a mirror). Different hunks; whichever merges second rebases and re-runs `test-workflows.sh`.

Live progress (lane, step, blockers) is on the board: `python3 scripts/task.py show 146`.

## Why
CI pulls its images from Docker Hub anonymously: `postgres:16.15` as a service container in every Playwright shard and the `db` job (5 pulls a run), `fsouza/fake-gcs-server:1.52.2` by `docker run` in the same jobs. Docker Hub's anonymous rate limit (`429`) and its 2026-12-16 outage (`authentication required`) failed whole runs (PR #176 attempts 1–2, the Dependabot PRs). `deploy.yml`'s image builds pull `node:22-alpine` (Dockerfile) and buildx's BuildKit image from Docker Hub too. A Docker Hub incident must not block CI or a deploy.

## Approach
1. **Postgres:** pull `public.ecr.aws/docker/library/postgres:16.15` (AWS ECR Public's mirror of the Docker official images) in every job of `ci.yml` that uses it. Same tag (`infra/scripts/rls-pins.mjs` pins deparsed definitions to 16.15). The repo doesn't pin this image by digest today; keep it that way unless the infra engineer finds the digest is identical on both registries and pinning is cheap (then pin in both CI and compose and document the refresh).
2. **Node (Dockerfile):** `FROM public.ecr.aws/docker/library/node:22-alpine@sha256:<the same digest>` on both FROM lines, after checking the index digest on ECR Public equals the pinned one (it's a mirror of the same manifests). The digest pin means the bytes are the ones we already trust, whichever registry serves them. Update the refresh command in the Dockerfile comment and in `infra/README.md` (`docker buildx imagetools inspect public.ecr.aws/docker/library/node:22-alpine`). The existing probe `FROM docker.io/library/node:22-alpine is caught` in `test-workflows.sh` rewrites `^FROM node:22-alpine@sha256:…`; adapt it to the new FROM line, or it changes nothing and the probe harness fails it.
3. **fake-gcs-server:** check whether its publisher (fsouza) publishes `fake-gcs-server` to `ghcr.io` or ECR Public at `1.52.2`. Use it only if the publisher pushes it there itself (the project's own release workflow, not a third-party copy). Otherwise keep Docker Hub and record the exception (step 6).
4. **BuildKit (deploy.yml):** `docker/setup-buildx-action`'s docker-container driver pulls `moby/buildkit` from Docker Hub. Point it at a publisher-owned mirror if one exists (via `driver-opts: image=…`, pinned to a version), or keep Docker Hub and record the exception. No other change to `deploy.yml` (task 141 changes its env lines on another branch).
5. **Local setup:** `docker-compose.yml` uses the same image references as CI, so local and CI run the same images (existing volumes keep working: same Postgres version). Don't break `pnpm db:up`.
6. **Guard:** `infra/scripts/test-workflows.sh` gains a check, with probes, that no image reference (`image:` keys, `docker run` / `docker pull` arguments, `driver-opts: image=`, `FROM` and `--from=`) in `.github/workflows/*.yml`, `docker-compose.yml` or the `Dockerfile` resolves to Docker Hub (a bare `name:tag`, `docker.io/…`, `index.docker.io/…`, `library/…`), except a short documented exception list in the script, each with its reason; and that `ci.yml`'s and `docker-compose.yml`'s Postgres and fake-gcs-server references are identical.
7. **Docs:** `infra/README.md` (the build hygiene paragraph, which today names the `node:22-alpine` digest refresh), and `docs/ARCHITECTURE.md` / `docs/SECURITY.md` only where they describe images or the supply chain (today neither names CI's images): which registry each image comes from, why, the exceptions, and how to refresh.

## Security notes
Supply chain only: no secret, identity or permission changes, no app code. `.github/` and `Dockerfile` are security-sensitive paths, so the `security-reviewer` runs. What it checks: the Node image keeps the same digest; every non-digest-pinned image (Postgres, fake-gcs-server, BuildKit) comes from the Docker official images' mirror or the publisher's own registry, never a third-party copy; exceptions are listed with their reason.

## Out of scope
- Mirroring images into our own Artifact Registry (a remote repository costs money and needs credentials in CI).
- Docker Hub login in CI (needs a secret; the mirror removes the need).
- GitHub Actions themselves (already pinned by SHA).

## Acceptance criteria
- [ ] No job in `ci.yml` pulls Postgres from Docker Hub; every Postgres image is `public.ecr.aws/docker/library/postgres:16.15` (test-workflows.sh).
- [ ] Both Dockerfile FROM lines use the ECR Public mirror with the same `node:22-alpine` digest as before (test-workflows.sh; the existing digest check still passes).
- [ ] fake-gcs-server and BuildKit come from a publisher-owned registry other than Docker Hub, or are listed as documented exceptions with their reason (script and `infra/README.md`).
- [ ] `test-workflows.sh` fails, by probe, when a workflow, `docker-compose.yml` or the Dockerfile gains a Docker Hub image not on the exception list, and when CI's and compose's references differ.
- [ ] `pnpm db:up` still starts the local database and storage with the new references.
- [ ] `bash infra/scripts/test-workflows.sh` and `bash scripts/test-hooks.sh` pass; CI's `verify`, `e2e` (all shards and `db`) pass on the PR, and the `deploy` preview build pulls its base image from the mirror (check the build log).

## Progress log
- 2026-12-18 – Planner: READY after five text corrections (applied). Started in lane 2.
- 2026-12-18 – Infra (bd4ea7f): Postgres moved to `public.ecr.aws/docker/library/postgres:16.15`, pinned by its index digest (identical on Docker Hub and ECR Public) in both `ci.yml` jobs and `docker-compose.yml`; both Dockerfile FROM lines on ECR Public with the unchanged `node:22-alpine` digest. fake-gcs-server and BuildKit kept on Docker Hub as documented exceptions (evidence: fsouza's `docker-push.yml` logs in to Docker Hub only, nothing at `ghcr.io/fsouza` or `public.ecr.aws/fsouza`; moby's `buildkit.yml` pushes to `docker.io` only, no public `ghcr.io/moby/buildkit` or ECR Public copy). `deploy.yml` unchanged at that point. `test-workflows.sh` gained the Docker Hub, Postgres-mirror and CI/compose-equality checks with 11 probes. Criterion 5: compose was checked under a separate project name and ports with the new references; `pnpm db:up` itself wasn't run in the main checkout, because other lanes use its containers.
- 2026-12-18 – Reviews: reviewer no blockers, 3 should-fix (Node not held to the mirror by its own check; the job-level `container:` shorthand and `uses: docker://` weren't parsed; this Progress log was missing its lines), plus nits (flow-style `image:`, `image: >-`, a comment on unknown `docker run` flags). Security: no Critical/High; INF-1 Medium (BuildKit unpinned), SUP-1..3 Low (Node registry not checked by its own check, parser gaps, fake-gcs-server unpinned), INF-2 Info (no Dependabot docker ecosystem).
- 2026-12-18 – Infra fix round 1: BuildKit pinned in `deploy.yml`'s setup-buildx step only (`driver-opts: image=moby/buildkit:v0.35.2@sha256:806a47f6…`, the current release, same digest as `buildx-stable-1`); fake-gcs-server pinned to `1.52.2@sha256:d47b4cf8…` in both `ci.yml` jobs and compose; new checks: Docker Hub exceptions must carry a digest, every external FROM is the ECR Public node image on one digest (`node_from_the_mirror`), the buildx step pins BuildKit by version and digest; the parser reads `container: <image>`, `uses: docker://`, flow-style and block-scalar `image:`, docker's global options, `:port` Docker Hub hosts and `# syntax=`; probes for each. README refresh steps, SECURITY.md wording, register SEC-65 (INF-2) and SEC-66 (Docker Hub residual risk). Criterion 5 re-checked with the pinned fake-gcs-server: a copy of `docker-compose.yml` (project `task146-fix1`, ports 15433/14443, no named volumes) came up healthy (Postgres 16.15, storage `GET /storage/v1/b` 200) and was taken down; `pnpm db:up` still not run in the main checkout (other lanes use its containers).

## Parking lot
