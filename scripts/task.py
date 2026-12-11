#!/usr/bin/env python3
"""Live task state for the agent team (docs/AGENT-TEAM.md).

Task files in docs/tasks/ say WHAT a task is. This script records WHERE each task is, right now,
as an append-only event log that lives outside every branch, so all lanes (worktrees) and,
optionally, several repos see the same board.

Where the log lives (first match wins):
  1. $AGENT_TEAM_STATE_DIR
  2. "state_dir" in .agent-team/config.json (use a shared folder such as ~/.agent-team/<workspace>
     to put two repos on one board)
  3. <git common dir>/agent-team/   (shared by every worktree of this repo, never committed)

Usage:
  task.py new <id> --title "..." [--type feature] [--epic E01] [--issue 123]
  task.py next-id                         reserve the next free task number (safe across lanes)
  task.py set <id> <state> [--lane N] [--note "..."] [--agent NAME]
  task.py note <id> "text" [--agent NAME]
  task.py status [--all] [--repo KEY] [--json]
  task.py show <id>                       full history of one task
  task.py resume <id>                     current state and the run-task step to continue from
  task.py report [<id>]                   time per state, review rounds, wall time
  task.py epic new "<title>"              -> E01
  task.py epic show <E01>                 the epic's tasks across repos
  task.py epic list

<id> is a task number (012) in this repo, or <repo>#<number> (web#007) for another repo on the board.
"""
import argparse, fcntl, json, os, re, shutil, subprocess, sys, time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

STATES = ["draft", "ready", "red", "green", "review", "fix", "qa", "pr", "done", "blocked", "cancelled"]
OPEN = [s for s in STATES if s not in ("done", "cancelled")]
TYPES = ["feature", "bug", "refactor", "spike", "infra", "chore"]
# Where run-task picks up again for each state (see .claude/skills/run-task/SKILL.md).
RESUME = {
    "draft": "start: the planner must make it READY; answer its open questions first",
    "ready": "ready: the lane is open; run tech-lead if the task has no Type or Approach, then the pipeline for its type",
    "red": "green: the spec-writer's red commit is in; run the implementer",
    "green": "review: run the reviewer, access-auditor and security-reviewer in parallel, as the task needs",
    "review": "review: reviews were running; run them again on the current branch",
    "fix": "fix loop: send the open findings to the implementer",
    "qa": "qa: run qa on the lane",
    "pr": "merge: check the PR's checks and the merge policy, then lane-merge",
    "blocked": "read the last note: it names what the owner must decide or fix",
    "done": "nothing: the task is done",
    "cancelled": "nothing: the task was cancelled",
}


def git(*args, cwd=None):
    try:
        return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, check=True).stdout.strip()
    except Exception:
        return ""


def main_root():
    common = git("rev-parse", "--path-format=absolute", "--git-common-dir")
    if not common:
        sys.exit("task: not inside a git repository")
    return Path(common).parent


def load_config(root):
    p = root / ".agent-team" / "config.json"
    try:
        return json.loads(p.read_text()) if p.exists() else {}
    except json.JSONDecodeError as e:
        sys.exit(f"task: {p} is not valid JSON: {e}")


def state_dir(root, cfg):
    d = os.environ.get("AGENT_TEAM_STATE_DIR") or cfg.get("state_dir")
    if d:
        return Path(os.path.expanduser(d))
    return Path(git("rev-parse", "--path-format=absolute", "--git-common-dir")) / "agent-team"


class Store:
    def __init__(self):
        self.root = main_root()
        self.cfg = load_config(self.root)
        self.repo = self.cfg.get("repo_key") or self.root.name
        self.dir = state_dir(self.root, self.cfg)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.log = self.dir / "events.jsonl"

    @contextmanager
    def lock(self):
        with open(self.dir / ".lock", "w") as f:
            fcntl.flock(f, fcntl.LOCK_EX)
            try:
                yield
            finally:
                fcntl.flock(f, fcntl.LOCK_UN)

    def events(self):
        if not self.log.exists():
            return []
        out = []
        for line in self.log.read_text().splitlines():
            line = line.strip()
            if line:
                try:
                    out.append(json.loads(line))
                except json.JSONDecodeError:
                    pass
        return out

    def append(self, ev):
        ev = {"ts": datetime.now(timezone.utc).isoformat(timespec="seconds"), **ev}
        with self.lock(), open(self.log, "a") as f:
            f.write(json.dumps(ev, ensure_ascii=False) + "\n")
        return ev

    def key(self, ident):
        if "#" in ident:
            repo, num = ident.split("#", 1)
        else:
            repo, num = self.repo, ident
        if ident.upper().startswith("E") and ident[1:].isdigit():
            return None, ident.upper()
        if not num.isdigit():
            sys.exit(f"task: '{ident}' is not a task number")
        return repo, num.zfill(3)

    def tasks(self):
        """Fold the log into one record per task."""
        t = {}
        for ev in self.events():
            if "task" not in ev:
                continue
            k = (ev["repo"], ev["task"])
            r = t.setdefault(k, {"repo": ev["repo"], "task": ev["task"], "state": "draft", "since": ev["ts"],
                                 "created": ev["ts"], "lane": None, "title": None, "type": None, "epic": None,
                                 "issue": None, "note": None, "history": []})
            r["history"].append(ev)
            for f in ("title", "type", "epic", "issue"):
                if ev.get(f):
                    r[f] = ev[f]
            if ev.get("lane") is not None:
                r["lane"] = ev["lane"]
            if ev["event"] == "state":
                r["note"] = ev.get("note")  # a new state clears the old note (e.g. a blocked reason)
            elif ev.get("note"):
                r["note"] = ev["note"]
            if ev["event"] in ("new", "state") and ev.get("state") and ev["state"] != r["state"] or ev["event"] == "new":
                r["state"], r["since"] = ev.get("state", r["state"]), ev["ts"]
        for r in t.values():
            if not r["title"] and r["repo"] == self.repo:
                r["title"] = self.title_from_file(r["task"])
        return t

    def title_from_file(self, num):
        for f in sorted((self.root / "docs" / "tasks").glob(f"{num}-*.md")):
            m = re.match(r"#\s*Task\s+\d+:\s*(.+)", f.read_text(errors="ignore").splitlines()[0] if f.stat().st_size else "")
            return m.group(1).strip() if m else f.stem[len(num) + 1:].replace("-", " ")
        return None

    def sync_github(self, rec, state):
        if not self.cfg.get("github_labels") or not rec.get("issue") or not shutil.which("gh"):
            return
        labels = ",".join(f"state:{s}" for s in STATES if s != state)
        r = subprocess.run(["gh", "issue", "edit", str(rec["issue"]), "--add-label", f"state:{state}",
                            "--remove-label", labels], cwd=self.root, capture_output=True, text=True)
        if r.returncode:
            print(f"task: warning: GitHub label sync failed: {r.stderr.strip()[:200]}", file=sys.stderr)


def age(ts):
    s = int(time.time() - datetime.fromisoformat(ts).timestamp())
    for unit, n in (("d", 86400), ("h", 3600), ("m", 60)):
        if s >= n:
            return f"{s // n}{unit}"
    return f"{s}s"


def fmt_dur(s):
    h, rem = divmod(int(s), 3600)
    return f"{h}h{rem // 60:02d}m" if h else f"{rem // 60}m"


def cmd_new(st, a):
    repo, num = st.key(a.id)
    if a.type and a.type not in TYPES:
        sys.exit(f"task: type must be one of {', '.join(TYPES)}")
    if (repo, num) in st.tasks():
        sys.exit(f"task: {repo}#{num} already exists")
    st.append({"event": "new", "repo": repo, "task": num, "state": "draft", "title": a.title,
               "type": a.type or "feature", "epic": a.epic, "issue": a.issue})
    print(f"{repo}#{num} registered (draft)")


def cmd_next_id(st, a):
    with st.lock():
        counters_f = st.dir / "counters.json"
        counters = json.loads(counters_f.read_text()) if counters_f.exists() else {}
        on_disk = [int(m.group(1)) for f in (st.root / "docs" / "tasks").glob("*.md")
                   if (m := re.match(r"(\d{3})-", f.name))]
        in_log = [int(e["task"]) for e in st.events() if e.get("repo") == st.repo and e.get("task", "").isdigit()]
        n = max([counters.get(st.repo, 0), *on_disk, *in_log, 0]) + 1
        counters[st.repo] = n
        counters_f.write_text(json.dumps(counters, indent=2))
    print(f"{n:03d}")


def cmd_set(st, a):
    repo, num = st.key(a.id)
    if a.state not in STATES:
        sys.exit(f"task: state must be one of {', '.join(STATES)}")
    tasks = st.tasks()
    if (repo, num) not in tasks:
        st.append({"event": "new", "repo": repo, "task": num, "state": "draft", "type": "feature"})
        tasks = st.tasks()
    if a.state == "blocked" and not a.note:
        sys.exit("task: blocked needs --note saying what is blocking it and who can unblock it")
    st.append({"event": "state", "repo": repo, "task": num, "state": a.state, "lane": a.lane,
               "note": a.note, "agent": a.agent})
    st.sync_github(tasks[(repo, num)], a.state)
    print(f"{repo}#{num}: {tasks[(repo, num)]['state']} -> {a.state}")


def cmd_note(st, a):
    repo, num = st.key(a.id)
    st.append({"event": "note", "repo": repo, "task": num, "note": a.text, "agent": a.agent})


def cmd_status(st, a):
    rows = sorted(st.tasks().values(), key=lambda r: (r["repo"], r["task"]))
    if a.repo:
        rows = [r for r in rows if r["repo"] == a.repo]
    if not a.all:
        rows = [r for r in rows if r["state"] in OPEN or age(r["since"]).endswith(("s", "m", "h"))]
    if a.json:
        print(json.dumps([{k: v for k, v in r.items() if k != "history"} for r in rows], indent=2))
        return
    if not rows:
        print("No open tasks. (task.py status --all shows finished ones.)")
        return
    print(f"{'TASK':<12} {'STATE':<9} {'FOR':>5}  {'LANE':<4} {'TYPE':<8} {'EPIC':<4} TITLE / LAST NOTE")
    for r in rows:
        title = r["title"] or ""
        note = f"  — {r['note']}" if r["note"] and r["state"] in OPEN else ""
        print(f"{r['repo'] + '#' + r['task']:<12} {r['state']:<9} {age(r['since']):>5}  {str(r['lane'] or '-'):<4} "
              f"{(r['type'] or '-'):<8} {(r['epic'] or '-'):<4} {title}{note}"[:220])
    counts = {}
    for r in rows:
        counts[r["state"]] = counts.get(r["state"], 0) + 1
    print("\n" + "  ".join(f"{s}: {counts[s]}" for s in STATES if s in counts))


def cmd_show(st, a):
    repo, num = st.key(a.id)
    r = st.tasks().get((repo, num)) or sys.exit(f"task: no record of {repo}#{num}")
    print(f"{repo}#{num}  {r['title'] or ''}\nstate {r['state']} for {age(r['since'])}, type {r['type']}, "
          f"lane {r['lane'] or '-'}, epic {r['epic'] or '-'}, issue {r['issue'] or '-'}\n")
    for e in r["history"]:
        what = e.get("state", "") if e["event"] != "note" else "note"
        who = f"[{e['agent']}] " if e.get("agent") else ""
        print(f"{e['ts']}  {what:<9} {who}{e.get('note') or e.get('title') or ''}")


def cmd_resume(st, a):
    repo, num = st.key(a.id)
    r = st.tasks().get((repo, num))
    if not r:
        print(f"{repo}#{num} has no record: start at step 1 (start)")
        return
    print(f"{repo}#{num} is '{r['state']}' (for {age(r['since'])}, lane {r['lane'] or '-'})")
    if r["note"]:
        print(f"last note: {r['note']}")
    print(f"resume at: {RESUME[r['state']]}")


def durations(r):
    out, hist = {}, [e for e in r["history"] if e["event"] in ("new", "state")]
    for cur, nxt in zip(hist, hist[1:] + [None]):
        end = datetime.fromisoformat(nxt["ts"]).timestamp() if nxt else time.time()
        s = cur.get("state", "draft")
        out[s] = out.get(s, 0) + end - datetime.fromisoformat(cur["ts"]).timestamp()
    rounds = sum(1 for e in hist if e.get("state") == "fix")
    return out, rounds


def cmd_report(st, a):
    tasks = st.tasks()
    if a.id:
        repo, num = st.key(a.id)
        tasks = {k: v for k, v in tasks.items() if k == (repo, num)}
    for r in sorted(tasks.values(), key=lambda r: (r["repo"], r["task"])):
        d, rounds = durations(r)
        active = sum(v for k, v in d.items() if k not in ("draft", "done", "cancelled"))
        parts = "  ".join(f"{s} {fmt_dur(d[s])}" for s in STATES if s in d and s not in ("done", "cancelled"))
        print(f"{r['repo']}#{r['task']:<4} {r['state']:<9} active {fmt_dur(active):>6}  fix rounds {rounds}   {parts}")


def cmd_epic(st, a):
    epics = {}
    for e in st.events():
        if e["event"] == "epic":
            epics[e["epic"]] = e
    if a.action == "new":
        if not a.arg:
            sys.exit('task: epic new "<title>"')
        with st.lock():
            n = max([int(k[1:]) for k in epics] + [0]) + 1
        eid = f"E{n:02d}"
        st.append({"event": "epic", "epic": eid, "title": a.arg})
        print(eid)
    elif a.action == "list":
        tasks = st.tasks().values()
        for eid, e in sorted(epics.items()):
            mine = [t for t in tasks if t["epic"] == eid]
            done = sum(t["state"] == "done" for t in mine)
            print(f"{eid}  {done}/{len(mine)} done  {e['title']}")
    elif a.action == "show":
        eid = (a.arg or "").upper()
        if eid not in epics:
            sys.exit(f"task: no epic {eid}")
        print(f"{eid}  {epics[eid]['title']}")
        for t in sorted(st.tasks().values(), key=lambda r: (r["repo"], r["task"])):
            if t["epic"] == eid:
                print(f"  {t['repo'] + '#' + t['task']:<12} {t['state']:<9} {t['title'] or ''}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("new"); p.add_argument("id"); p.add_argument("--title", required=True)
    p.add_argument("--type", default="feature"); p.add_argument("--epic"); p.add_argument("--issue", type=int)
    sub.add_parser("next-id")
    p = sub.add_parser("set"); p.add_argument("id"); p.add_argument("state")
    p.add_argument("--lane", type=int); p.add_argument("--note"); p.add_argument("--agent")
    p = sub.add_parser("note"); p.add_argument("id"); p.add_argument("text"); p.add_argument("--agent")
    p = sub.add_parser("status"); p.add_argument("--all", action="store_true"); p.add_argument("--repo")
    p.add_argument("--json", action="store_true")
    p = sub.add_parser("show"); p.add_argument("id")
    p = sub.add_parser("resume"); p.add_argument("id")
    p = sub.add_parser("report"); p.add_argument("id", nargs="?")
    p = sub.add_parser("epic"); p.add_argument("action", choices=["new", "list", "show"]); p.add_argument("arg", nargs="?")
    a = ap.parse_args()
    st = Store()
    {"new": cmd_new, "next-id": cmd_next_id, "set": cmd_set, "note": cmd_note, "status": cmd_status,
     "show": cmd_show, "resume": cmd_resume, "report": cmd_report, "epic": cmd_epic}[a.cmd](st, a)


if __name__ == "__main__":
    main()
