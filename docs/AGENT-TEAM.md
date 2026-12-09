# The agent team

How tasks get done here since task 067 (ADR-0010). The main Claude Code session is the **orchestrator**: it dispatches agents, checks their claims, and talks to the owner. It doesn't write task code.

## Who does what

| Agent | Job | Edits | Must not |
|---|---|---|---|
| `tech-lead` | The approach and Type for each task, epics, ADRs, `ARCHITECTURE.md`; turns repeated `LESSONS.md` findings into rules | `docs/` | write production code, tests or infra |
| `planner` | Task files, `@wip` feature files, `PLAN.md`, parking lots; READY / NOT READY checks | `docs/` | write code; invent scope (open questions go to the owner) |
| `spec-writer` | Removes `@wip`, writes step definitions, shows the red run failing for the right reason | `e2e/`, `docs/features` (`@wip` tags only) | write production code; reword scenarios |
| `implementer` | TDD to green inside the task's lane, plus migrations, stories and docs | `apps/`, `packages/`, `docs/` | edit feature files or applied migrations; expand scope |
| `access-auditor` | Read-only hunt for access leaks: roles, `withAccess`, RLS, access functions, client payloads | none | fix code (it reports, with CONFIRMED / PLAUSIBLE) |
| `security-reviewer` | Read-only review of auth, web surface, files, infra and workflows, dependencies, secrets and agent tooling (`docs/SECURITY.md`); also an area reviewer in the full review | none | fix code (it reports severity with CONFIRMED / PLAUSIBLE) |
| `reviewer` | Read-only review against `CLAUDE.md`, the task's scope and the TDD order | none | fix code (it reports blocker / should-fix / nit) |
| `infra` | `infra/` Terraform, workflows, deploy checks; `terraform plan` output in the PR | `infra/`, `.github/`, `Dockerfile` | apply, deploy by hand, read secrets, touch app code |
| `qa` | Full suites, build, Storybook, screenshots, DoD; triages failures | none | call a failure a pass; retry until green |

The definitions live in `.claude/agents/`.

## The pipeline for one task
```
planner (READY?) → task-start (lane) → tech-lead (type, approach) → spec-writer (red) → implementer (green)
   → access-auditor ∥ security-reviewer ∥ reviewer → implementer (fixes) → qa → dod → PR → merge → lane-merge
```

That is the `feature` pipeline; bugs, refactors, infra, spikes and chores have their own ("Task types" in [`WORKFLOW.md`](WORKFLOW.md)). Run it with the `run-task <id>` skill, which also resumes an interrupted task from the board. The skills are in `.claude/skills/`:
- `task-start`: readiness check, lane, status;
- `status`: the board, open lanes and PRs, and what's blocked;
- `dod`: the Definition of Done with evidence;
- `lane-merge`: merge and clean up;
- `security-review`: the full security review (monthly, per milestone, before go-live), which updates the [gap register](security/register.md). The process is in [`SECURITY.md`](SECURITY.md).

## The board
`scripts/task.py` records where every task is, right now: `draft → ready → red → green → review → fix → qa → pr → done` (or `blocked` with a note, or `cancelled`), with who moved it, when, and fix rounds. Task files say *what* a task is; the board says *where* it is. It's an append-only log in the repo's git dir (`.git/agent-team/`), shared by every lane and never committed.

```bash
python3 scripts/task.py status            # open tasks; --all for finished ones
python3 scripts/task.py show 095          # one task's history
python3 scripts/task.py resume 095        # where run-task picks up again
python3 scripts/task.py next-id           # reserve the next task number (safe across lanes)
python3 scripts/task.py report            # time per state and review rounds
```

`.agent-team/config.json` holds the owner gates: `approve_criteria` is `false` (the planner's READY check and the feature file review are the gate) and `merge` is `auto-on-green` (merge once `verify` and `e2e` pass). `max_parallel_acceptance` is 3.

The orchestrator adds a row to [`LESSONS.md`](LESSONS.md) for each review, QA or security finding that is a kind of mistake that could recur; on the second one, the `tech-lead` proposes a rule.

## Lanes
Each task runs in its own worktree next to the repo (`../mng-projects-lanes/lane-<n>`), with its own database and ports:

| Lane | Shell | Example zone | Dashboard | Database |
|---|---|---|---|---|
| none (main checkout) | 3000 | 3001 | 3002 | from `.env` |
| n (1–9) | 3000+10n | 3001+10n | 3002+10n | `app_lane<n>` |

```bash
pnpm db:up
scripts/lane.sh up 1 feat/workers            # worktree, .env, database, migrate, install
scripts/lane.sh exec 1 -- pnpm test:e2e      # any command, in the lane with its env
scripts/lane.sh list
scripts/lane.sh down 1                       # removes worktree + database, keeps the branch
scripts/lane.sh fingerprint 1                # HEAD + worktree hash: before and after a read-only agent
```

The reviewers, auditors and `qa` are read-only. `run-task` takes a fingerprint before and after them to detect writes to tracked files and new untracked files in the lane. It doesn't see changes inside ignored or already-untracked files, `.git` (hooks, config, refs) or anything outside the lane (SEC-58).

The zones' `dev`/`start` scripts and the Playwright config read `SHELL_PORT`, `EXAMPLE_PORT` and `DASHBOARD_PORT`, which default to the usual ports. Run at most three e2e suites at once on this machine, counting other sessions: dev servers are memory-heavy, and two full suites in parallel already cause random timeouts (task 066). **Never work in the main checkout** while another session may use it: every task, the orchestrator's own included, goes in a lane.

## Guard rails (hooks)
`.claude/hooks/guard.sh` runs before every edit and shell command (`.claude/settings.json`). Without `jq` it refuses everything and says why. It refuses:
- writing private keys (`*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`, `id_ed25519*`);
- `.env` files by name in a shell command (reading, copying, sourcing, staging; `.env.example` is fine): `scripts/lane.sh exec` loads a lane's `.env`. Words in a `-m` message or a heredoc body don't count;
- a push to `main` or `master` (as a refspec, or a bare push or `HEAD` while on `main`);
- edits to applied migrations (any file in `packages/db/migrations/` already in `origin/main`, except `meta/_journal.json`);
- edits to `.env*` (except `.env.example`), `*.tfvars`, `backend.hcl` and Terraform state;
- a `drizzle-orm` import under `apps/`;
- `terraform apply/destroy`;
- Cloud Run changes by hand on any release track (`gcloud [alpha|beta] run deploy`, `run services replace|update|update-traffic|delete`), and reading a Secret Manager value (`gcloud secrets versions access`);
- running `scripts/setup.sh infra` or `infra-push` (they fetch the owner's config and workstation secrets; task 112) in any simple command, whatever runs it, or behind a shell; the words in a quoted message or argument, or a heredoc commit message that only mentions them, don't count;
- a git alias set on the command line (`-c alias.*`, `--config-env`, `GIT_CONFIG_*`) in a command with a commit, push or `setup.sh`;
- a heredoc body line that would be refused on its own (a `--no-verify` commit, a `setup.sh infra` run). The terraform, Cloud Run, Secret Manager and force-push rules also apply to the words with their quotes removed;
- force pushes in every spelling (`-f` alone or combined like `-uf`, `--force`, `--force-with-lease`, `--force-if-includes`, a `+refspec`) and destructive pushes (`--mirror`, deleting `main`/`master` with `:main` or `--delete`/`-d`, a `remote.*.push=+…` or `remote.*.mirror` from `git -c`); deleting a feature branch is fine;
- `git add -f` / `--force` (ignored files stay out; ask the owner);
- `git commit --no-verify` / `-n`, also inside a short-option cluster (`-nm`, `-anm`); text in a quoted message doesn't count;
- `git config remote.<x>.push` / `remote.<x>.mirror`, and a push with `--prune`, `GIT_CONFIG_*` or `--config-env`;
- a command with more than one `git commit`, or a commit in a command that also runs `bash`/`sh -c`, a heredoc or pipe into a shell, `eval` or `env -C`.

Git accepts unambiguous prefixes of long options, so `--for…`, `--mi…`, `--d…`, `--pru…` and `--no-ve…` count as `--force…`, `--mirror`, `--delete`, `--prune` and `--no-verify`. The commit checks read the command without heredoc bodies and with quoted text blanked (needs `perl`), so a message can mention `git commit`, `cd` or `bash -c`.
- a `feat:` / `fix:` / `refactor:` commit that changes a `.feature` file, or one whose type can't be read (the type comes from `-m`, a heredoc, or the first line of an `-F` file);
- a commit that changes an applied migration;
- any commit in this project when `pnpm lint` or `pnpm typecheck` fails. "This project" is what git resolves for the commit's directory, never a name or path in the command: the same git common dir as the repository holding `guard.sh` (the main checkout, a lane worktree, a `.git` file or link into it), or a repository with one of its remote URLs (any remote, fetch or push, compared without scheme, `user@`, `.git` or case). Commits in other repositories (a notes clone in the scratchpad) skip only this step and get every other check; when the guard can't tell its own repository or the commit's, the step runs (task 115). Before a commit, the same command may only run a leading literal `cd` and `git add` / `git -C <dir> add` (no `export`, `source`, `ln`, `mv`, `rm`, assignments, `$(…)`, redirections or subshells), so earlier words can't point the commit somewhere else; `env VAR=value git commit` is fine. After `scripts/lane.sh exec <n> --` the commit must be the exec's own command (`scripts/lane.sh exec <n> -- git commit …`); one chained after it (`&&`, `;`, a newline) would run in the cwd. This also refuses harmless chains such as `pnpm lint && git commit`: run other commands separately before committing. The commit itself runs nothing: no `|` or single `&` next to it (`&&`, `;`, `||` after it are fine), no `$(…)`, backticks, `<(…)` or `>(…)` in its words except a `-m "$(cat <<'EOF' … EOF)"` message (also with `-q` or several `-m`) and `-C "$(scripts/lane.sh path <n>)"`, and a heredoc only with a quoted delimiter (`-F - <<'EOF'`). A lane from `lane.sh exec` / `lane.sh path` must be a git worktree. A determined agent can still redirect a commit with code it runs earlier (a script, a shadow repository, a local-path clone); CI `verify` on PRs to `main` is the real gate (SEC-02).

Commits behind git global options (`git -c k=v commit`, `git --no-pager commit`, `git -C <dir> commit`) get the same checks. They run in the repository the commit is made in, resolved from the command in this order: the session cwd, a leading `cd <dir> &&` (or `;`), `scripts/lane.sh exec <n> --` (the lane's worktree), then `git -C <dir>`. `-C "$(scripts/lane.sh path <n>)"` resolves to the lane too. So a commit in a lane worktree is checked there, not in the main checkout (task 084). The commit is **refused when the directory can't be resolved**: a `cd`/`-C` target that is dynamic (`$…`, backticks, `\`, `~user`), `-`, or doesn't exist; a lane without a worktree; or a `cd`, `pushd`, `GIT_DIR=`, `GIT_WORK_TREE=`, `GIT_COMMON_DIR=`, `--git-dir`, `--work-tree` or `lane.sh exec` the resolver didn't consume (a subshell `(cd x && git commit)`, a `cd` that isn't leading, `cd x || exit; git commit`). Use a literal path or `scripts/lane.sh exec <n> -- git commit`. Backslash-newline continuations are joined before matching.

The guard is a seatbelt, not a boundary: it pattern-matches the command, so it catches honest mistakes and obvious shortcuts, not a determined bypass (`bash -c`, `eval`, variables, a script file). The real limits are the owner's credentials and settings (SEC-13) and branch protection (SEC-02).

When the lint/typecheck step fails because a command or Node module is missing, the guard says it's a setup problem (run `pnpm install`, or `bash scripts/doctor.sh`), not a failing check.

Tests: `bash scripts/test-hooks.sh` (also in CI's `verify` job) and `bash scripts/test-lane.sh` (the second needs the local Postgres).

## Working with the owner
On a new computer, or when a hook or check fails with "command not found" or "Cannot find module", run `bash scripts/doctor.sh`: it checks git, jq, python3, the claude CLI, pnpm and `node_modules`, the git identity, the base branch, the guard hook, script permissions and the board, and says how to fix each problem.

Only the owner answers product questions. Agents put them in the task's "Open questions", and the orchestrator asks the owner. The owner also does the one-time GCP steps (`infra/README.md`) and anything the guard refuses.
