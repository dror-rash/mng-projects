---
name: status
description: Show where every task stands right now - the live board from scripts/task.py (state, how long, lane, epic, blocking notes), plus open lanes and PRs. Use when the user asks "status", "where are we", "what's blocked", "what is the team doing", or about one task's progress.
---

# Team status

1. Run `python3 scripts/task.py status` (add `--all` for finished tasks, or `show <id>` / `resume <id>` when the user asks about one task).
2. Run `scripts/lane.sh list` and, if `gh` is available, `gh pr list --state open --json number,title,headRefName,statusCheckRollup`.
3. Cross-check: a lane with no open task, or a task in `red`…`qa` with no lane, is a stale record. Report it; don't silently fix it.
4. Answer with:
   - **Blocked** first, each with its note (what the owner must decide);
   - **In flight**: task, state, how long, lane;
   - **Waiting on the owner**: tasks in `pr` and tasks with open questions;
   - anything stale from step 3.

Keep it short. Use `python3 scripts/task.py report` only when the user asks how long things take or where time goes.
