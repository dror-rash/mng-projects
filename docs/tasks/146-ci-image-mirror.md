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

## Parking lot
