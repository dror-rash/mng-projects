# ADR-0015: Hosting – stay on GCP Cloud Run; simplify the deployment and close the security gaps

- **Status:** proposed
- **Date:** 2026-12-11

## Context
The owner asked whether to move the deployment from GCP to Vercel. The goals are **simpler maintenance** and a
**top security posture**.

Today (ADR-0002, task 068 onwards): three Next.js zones (shell, dashboard, example-zone) run as Cloud Run services
in `me-west1` (Tel Aviv), with separate `<zone>-preview` services for PRs. The shell rewrites `/dashboard/*` and
`/example/*` to the other zones' public `run.app` URLs, which are fixed at build time. Postgres is Cloud SQL
(`db-f1-micro`), reached through the built-in connector's unix socket (`/cloudsql/...`, no authorized networks), with
row-level security applied by the `-c role=app_user` startup option and separate owner, runtime and preview logins
(ADR-0006). Files live in Cloud Storage, and the runtime identity signs URLs without a key. Secrets live in Secret
Manager (ADR-0013). GitHub Actions deploys through Workload Identity Federation (WIF), scoped per workflow and target
(SEC-15). Terraform manages alerts and a USD 25 monthly budget (task 092).

Where the maintenance actually goes: about 4,900 lines of our own infrastructure code (`infra/*.tf`,
`infra/scripts/`, the workflows). The biggest parts are database logins (`provision-db-logins.mjs`,
`check-runtime-role.mjs` and their tests), previews (the `app_preview` database and its logins, the preview deployer,
`preview-cleanup.yml`, `test-preview-migrate.sh`), monitoring, and the build-and-deploy order the shell's rewrites
need. Most of this comes from how we use Postgres and previews, not from Cloud Run.

Where the security risk actually is (`docs/security/register.md`): mostly in the app (SEC-09, SEC-19, SEC-28,
SEC-29), plus a set of small infrastructure gaps (SEC-20, SEC-25, SEC-26, SEC-27, SEC-30, SEC-32, SEC-44).

## Decision
**Stay on GCP Cloud Run.** Don't move to Vercel. Instead, reduce what we maintain and close the open gaps in this
order:

1. **Load balancer in front, no shell rewrites.** Add a global HTTPS load balancer with Cloud Armor and Cloud CDN on
   a custom domain. Its URL map sends `/dashboard/*` and `/example/*` straight to each zone through serverless NEGs.
   Every zone accepts traffic only through the load balancer (`ingress = internal-and-cloud-load-balancing`). The
   shell's `rewrites()`, the build-time zone URLs, the fixed deploy order and the "Resolve URL" and "Check zone URLs"
   steps go away. Closes SEC-20 and most of SEC-27, and adds a firewall, rate limiting, DDoS protection and a CDN
   for static files. *(Owner decision: cost, see Consequences.)*
2. **Previews: per PR or on demand.** E2E tests already run in CI against Docker Postgres. Either keep a GCP preview
   for every PR, gated behind a GitHub `preview` environment, or deploy one only when a PR has a `preview` label. The
   on-demand choice removes most preview upkeep: the second deployer and its WIF mapping, cleanup, and part of the
   preview login provisioning. *(Owner decision.)*
3. **Tighten the database, fewer passwords.**
   - Require SSL and connector-only connections, turn on Cloud SQL deletion protection and connection logging, and
     remove the built-in `postgres` user (SEC-25).
   - Move the runtime login to IAM database authentication through `@google-cloud/cloud-sql-connector`. That removes
     the runtime password secrets and part of `provision-db-logins.mjs`. `role=app_user` still applies.
   - Turn on versioning for the files bucket, and stop the runtime from deleting or overwriting objects outright
     (SEC-26).
4. **Gate deploys (SEC-44, SEC-30).** The `main` deploy runs only after CI passes, under a GitHub `production`
   environment. WIF requires `assertion.environment == 'production'` for `main`. Playwright traces are no longer
   uploaded where the public can see them.
5. **Platform security features that need no upkeep (SEC-32).** Security Command Center (Standard tier), container
   scanning in Artifact Registry, Data Access audit logs for Secret Manager and STS, a second Owner account kept for
   emergencies, 2-step verification on every Owner account, and Dependabot merging patch updates automatically once
   CI passes.
6. **App-level gaps, the largest real risk.** SEC-09 (email verification and password reset), SEC-19 (security
   headers: CSP, `frame-ancestors`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, no `x-powered-by`), SEC-28
   (change password, list sessions, sign out everywhere, shorter sessions), SEC-29 (single-use invites tied to an
   email address).

Steps 1, 2 and 4 remove the most maintenance. Steps 1, 3 and 6 add the most security.

## Alternatives considered
- **Move to Vercel.** What we'd gain: previews for every zone and PR built in, a CDN for static files and images,
  one-click rollback, less deploy YAML. Why not:
  - *Database.* Vercel can't use the `/cloudsql` socket. We'd need one of: the Node connector with Vercel OIDC
    federated to GCP WIF; Cloud SQL's public IP opened to Vercel's static egress IPs (a paid add-on); or moving
    Postgres to Neon or Supabase, where the poolers may not accept the `options` startup parameter that row-level
    security relies on.
  - *Latency.* Vercel has no region in Israel. From Frankfurt to the `me-west1` database each query takes about
    50–60 ms, and row-level security runs an access function per row, so pages slow down. Moving the database to
    Europe is a bigger migration and may raise data-residency questions.
  - *Weaker security for a while.* Signing storage URLs and reading secrets would need service-account keys, which
    our own alerts flag, or new federation. WIF scoping, the alerts for changes outside CI and for IAM, and the log
    exclusion for invite tokens would all be rebuilt, and Vercel's logs would record invite URLs.
  - *The pipeline stays.* Migrations, login provisioning and `seed:demo --deploy` still need a runner. We'd have two
    clouds, two bills and a Pro seat cost.
  - *It doesn't fix SEC-09, SEC-19, SEC-28 or SEC-29.*
- **Stay on GCP and change nothing.** Keeps the current maintenance load and leaves the open register items open.
- **Keep the shell rewrites, but make the zones internal (Direct VPC egress from the shell).** Closes SEC-20 without
  a load balancer, but adds a VPC and keeps the build-time URLs and the deploy order. Simpler to maintain only if the
  load balancer's cost is ruled out.

## Consequences
- **Good:** fewer moving parts (no build-time zone URLs, possibly no previews for every PR, fewer database
  passwords). Firewall, DDoS protection and a CDN at the edge. Eleven open register items closed (SEC-09, -19, -20,
  -25, -26, -27, -28, -29, -30, -32, -44). No migration and no new vendor.
- **Bad / trade-offs:**
  - The load balancer costs about USD 18 a month, plus Cloud Armor (about USD 5 a policy and USD 1 a rule) and the
    domain. That is about as much again as the current spend, so `monthly_budget` must go up.
  - IAM database authentication replaces the socket path in `pool-config.ts` with the connector library, so
    `check-runtime-role.mjs` and the preview login checks have to be redone.
  - On-demand previews mean a PR has no deployed URL unless someone adds the label.
  - ADR-0002 must be updated or superseded.
- **Follow-ups:**
  - Owner decides: (a) the load balancer and its budget, or the VPC-egress alternative; (b) previews for every PR or
    on demand.
  - Once accepted, split this into tasks in `docs/tasks/` (one per step), update `ARCHITECTURE.md` (the zone map's
    "Deploys to" column, routing), `infra/README.md`, and the register's "Status" column as items close.
