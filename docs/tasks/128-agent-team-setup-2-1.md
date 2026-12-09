# Task 128: Agent team: task board, tech-lead, doctor and guard rules from agent-team-setup 2.1

- **Status:** in-review
- **Type:** chore
- **Milestone:** none (developer tooling, alongside M15)
- **Epic:** none
- **Security review:** yes (the guard changes)
- **Zone / package:** `.claude/` (guard, skills, tech-lead agent), `scripts/` (`task.py`, `doctor.sh`, `lane.sh`, `test-hooks.sh`), `.agent-team/config.json`, `docs/AGENT-TEAM.md`, `docs/WORKFLOW.md`, `docs/LESSONS.md`, `CLAUDE.md`
- **Feature file:** none (developer tooling, no user-visible behavior). Tested by the guard tests and the doctor.
- **Depends on:** 067 (the team). Owner 2026-12-09: take the parts of agent-team-setup 2.1.0 (`~/Projects/agent-team-setup`) that fit, keep this repo's own agents, guard rules and pipeline. Task 127 (the skills-repo 2.3 line, PR #138) is a separate, later decision.

## Why
The skill this team came from now has a live task board, a tech-lead, task types and a setup doctor, and its guard fails closed without `jq` (this repo's guard let everything through). A selective merge brings those in without losing anything this repo's guard and pipeline already do.

## Scope
- Guard: refuse everything without `jq`; name a missing command or Node module when lint/typecheck can't run; refuse writing private keys, `.env` by name in shell commands, pushes to `main`, and commits changing a `.feature` file whose type can't be read (`-F` files read). A test for each.
- `scripts/task.py` (the board, in `.git/agent-team/`), `/status`, `.agent-team/config.json` (no criteria gate, merge on green, 3 parallel e2e suites), open tasks registered.
- `tech-lead` agent, adapted to this repo's reviewers and files; `docs/LESSONS.md`.
- `run-task` records each step on the board, resumes from it, picks steps by task type, checks read-only agents with `scripts/lane.sh fingerprint`, stops after three fix rounds; `task-start` and `lane-merge` update the board; the task template gets Type, Epic and Security review.
- `scripts/doctor.sh` with this repo's commands.

## Out of scope
- The skill's own `spec-writer`/`implementer`/`reviewer`/`qa` and `security-auditor` agents: this repo's versions stay.
- The skill's AWS, CDK, SAM and kubectl guard rules (this repo is on GCP), and its `test:`-only rule for acceptance tests (here `docs(features):` commits may change scenarios).
- Task 127.

## Acceptance criteria
- [x] `bash scripts/test-hooks.sh` passes, and no existing case was removed (two cases that pushed to `main` while testing other flags now push to `feat/x`).
- [x] `bash scripts/doctor.sh` reports Ready.
- [x] `python3 scripts/task.py status` lists the open tasks.
- [x] `scripts/lane.sh fingerprint <n>` prints HEAD and a worktree hash.

## Progress log
- 2026-12-09 – Done in one session on `chore/agent-team-2.1`. Security review: SUP-1 (Medium) fixed, SUP-5 and SUP-6 fixed, SEC-57–59 registered.

## Parking lot
- `AGENTS.md` no longer matches `CLAUDE.md` (it drifted before this task); decide whether to make it a symlink.
