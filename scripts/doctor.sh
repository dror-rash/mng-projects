#!/usr/bin/env bash
# Checks that this machine has everything the agent team needs, and says how to fix what's missing.
# Run it on a new computer, after cloning, or when a hook or check fails with "command not found",
# "No module named …" or "Cannot find module …". It lists every problem at once, not just the first.
#
#   bash scripts/doctor.sh           every check
#   bash scripts/doctor.sh --quiet   only problems and warnings (the installer uses this)
#
# Exit 0: ready (warnings allowed). Exit 1: something is missing.
# Claude Code's hooks and agents see the PATH and virtualenv of the shell `claude` was started from,
# so run this from that same shell.
set -o pipefail

# ---------- project config (written by agent-team-setup; keep in step with CLAUDE.md) ----------
INSTALL_CMD='pnpm install'
UNIT_TEST_CMD='pnpm test'
ACCEPTANCE_CMD='pnpm test:e2e'
CHECK_CMD='pnpm lint && pnpm typecheck'
BUILD_CMD='pnpm build'
SECURITY_CMD='pnpm audit --prod --audit-level=high'
BASE_BRANCH=main
# ------------------------------------------------------------------------------------------------

QUIET=0; [ "${1:-}" = --quiet ] && QUIET=1
cd "$(dirname "$0")/.." || exit 1
ROOT="$PWD"
OS="$(uname -s)"
problems=0; warnings=0; seen="|"

section() { [ "$QUIET" = 1 ] || printf '\n%s\n' "$1"; }
ok()      { [ "$QUIET" = 1 ] || printf '  ok       %s\n' "$1"; }
problem() { problems=$((problems + 1)); printf '  MISSING  %s\n' "$1"; [ -z "${2:-}" ] || printf '           fix: %s\n' "$2"; }
warn()    { warnings=$((warnings + 1)); printf '  WARN     %s\n' "$1"; [ -z "${2:-}" ] || printf '           fix: %s\n' "$2"; }
once()    { case "$seen" in *"|$1|"*) return 1 ;; esac; seen="$seen$1|"; } # true the first time a key is seen

has_install() { [ -n "$INSTALL_CMD" ]; }

pkg_install() { # $1 = Homebrew name, $2 = apt/dnf name
  case "$OS" in
    Darwin)
      if command -v brew >/dev/null 2>&1; then echo "brew install $1"
      else echo "install Homebrew (https://brew.sh), then: brew install $1"; fi ;;
    Linux)
      if command -v apt-get >/dev/null 2>&1; then echo "sudo apt-get install -y $2"
      elif command -v dnf >/dev/null 2>&1; then echo "sudo dnf install -y $2"
      else echo "install $2 with your package manager"; fi ;;
    *) echo "install $1 and make sure it's on PATH" ;;
  esac
}

tool_fix() { # $1 = program name
  case "$1" in
    jq) pkg_install jq jq ;;
    git) pkg_install git git ;;
    python|python3|python3.*) pkg_install python python3 ;;
    node|npm|npx) echo "$(pkg_install node nodejs) (or a version manager such as nvm or fnm)" ;;
    pnpm|yarn) echo "corepack enable (ships with Node.js), or npm install -g $1" ;;
    uv) echo "$(pkg_install uv pipx) (then: pipx install uv, on Linux)" ;;
    pip|pip3) echo "use python3 -m pip inside a virtualenv (python3 -m venv .venv && . .venv/bin/activate); Homebrew and Debian Python have no global pip" ;;
    poetry) echo "pipx install poetry" ;;
    docker) echo "install Docker Desktop, OrbStack or Colima, and start it" ;;
    *) if has_install; then echo "install $1, or check that the install command covers it: $INSTALL_CMD"
       else echo "install $1 and make sure it's on PATH"; fi ;;
  esac
}

pymod_fix() { # $1 = python program, $2 = module
  local pkg="${2%%.*}"; pkg="${pkg//_/-}"
  local venv
  for venv in .venv venv; do
    if [ -x "$venv/bin/python" ] && "$venv/bin/python" -c "import $2" >/dev/null 2>&1; then
      echo "$venv/ has it but isn't active here. Run: . $venv/bin/activate (and start claude from that shell)"
      return
    fi
  done
  if has_install; then echo "run the install command: $INSTALL_CMD"
  else echo "python3 -m venv .venv && .venv/bin/pip install $pkg && . .venv/bin/activate (Homebrew and Debian Python refuse a global pip install)"; fi
}

node_fix() { # $1 = package or tool name
  if has_install; then echo "run the install command: $INSTALL_CMD"
  else echo "npm install (if it's in package.json), or add it: npm install -D $1"; fi
}

check_pymod() { # $1 = label, $2 = python program, $3 = module
  once "py:$2:$3" || return 0
  if "$2" -c "import importlib.util as u, sys; sys.exit(0 if u.find_spec('$3') else 1)" >/dev/null 2>&1; then
    ok "$1: Python module $3 ($(command -v "$2"))"
  else
    problem "$1: Python module '$3' isn't installed for $2 ($(command -v "$2"))" "$(pymod_fix "$2" "$3")"
  fi
}

check_node_modules() { # $1 = label
  [ -f package.json ] || return 0
  once "node_modules" || return 0
  if [ -d node_modules ]; then ok "$1: node_modules present"
  else problem "$1: node_modules is missing (dependencies not installed)" "$(node_fix "")"; fi
}

check_npx_tool() { # $1 = label, $2 = tool (as typed after npx)
  local tool="${2%@*}"; [ -n "$tool" ] || tool="$2"
  once "npx:$tool" || return 0
  if [ -x "node_modules/.bin/$tool" ] || command -v "$tool" >/dev/null 2>&1; then ok "$1: $tool"
  else problem "$1: '$tool' isn't in node_modules/.bin, so npx would download it (slow) or fail offline" "$(node_fix "$tool")"; fi
}

check_command() { # $1 = label, $2 = command line. Checks every program the line runs.
  local label="$1" line="$2" seg i prog next j t
  [ -n "$line" ] || return 0
  while IFS= read -r seg; do
    set -f; read -r -a w <<<"$seg"; set +f
    i=0
    while [ "$i" -lt "${#w[@]}" ]; do # skip VAR=x, env, exec, control words
      case "${w[$i]}" in *=*|env|exec|time|command|nice|if|then|else|elif|while|until|do|'!'|'{'|'(') i=$((i + 1)) ;; *) break ;; esac
    done
    prog="${w[$i]#(}"
    [ -n "$prog" ] || continue
    case "$prog" in cd|true|false|test|'['|'[['|echo|printf|export|set|source|.|exit|:|fi|done|'}'|')'|bash|sh) continue ;; esac
    if ! command -v "$prog" >/dev/null 2>&1; then
      once "cmd:$prog" && problem "$label: '$prog' isn't installed (from: $line)" "$(tool_fix "$prog")"
      continue
    fi
    once "cmd:$prog" && ok "$label: $prog ($(command -v "$prog"))"
    next="${w[$((i + 1))]}"
    case "$prog" in
      python|python3|python3.*|*/python|*/python3*)
        [ "$next" = -m ] && [ -n "${w[$((i + 2))]}" ] && check_pymod "$label" "$prog" "${w[$((i + 2))]}" ;;
      npx|bunx|pnpx)
        for ((j = i + 1; j < ${#w[@]}; j++)); do
          t="${w[$j]}"
          case "$t" in -p|--package) j=$((j + 1)) ;; -*) ;; *) check_npx_tool "$label" "$t"; break ;; esac
        done ;;
      npm|pnpm|yarn|bun)
        case "$next" in install|i|ci|add) ;; *) check_node_modules "$label" ;; esac ;;
    esac
  done < <(awk '{ gsub(/&&|\|\||;|\|/, "\n"); print }' <<<"$line")
}

[ "$QUIET" = 1 ] || echo "Agent team doctor: $ROOT ($OS)"

section "Tools the team needs"
for t in git jq python3; do
  if command -v "$t" >/dev/null 2>&1; then ok "$t ($(command -v "$t"))"
  else
    case "$t" in
      jq) problem "jq isn't installed. Without it the guard hook refuses every edit and command" "$(tool_fix jq)" ;;
      python3) problem "python3 isn't installed. The task board (scripts/task.py) needs it" "$(tool_fix python3)" ;;
      *) problem "$t isn't installed" "$(tool_fix "$t")" ;;
    esac
  fi
done
if command -v claude >/dev/null 2>&1; then ok "claude ($(command -v claude))"
else warn "the claude CLI isn't on PATH (fine if you use the desktop app or an IDE extension)" "see https://docs.claude.com/en/docs/claude-code/setup"; fi

section "Project commands (from CLAUDE.md)"
check_command "Install" "$INSTALL_CMD"
check_command "Checks" "$CHECK_CMD"
check_command "Unit tests" "$UNIT_TEST_CMD"
check_command "Acceptance tests" "$ACCEPTANCE_CMD"
check_command "Build" "$BUILD_CMD"
check_command "Security scans" "$SECURITY_CMD"

section "Repo and setup"
if command -v git >/dev/null 2>&1 && git rev-parse --git-dir >/dev/null 2>&1; then
  ok "git repository"
  git config user.name >/dev/null && git config user.email >/dev/null && ok "git identity: $(git config user.name) <$(git config user.email)>" \
    || warn "git user.name or user.email isn't set, so commits will fail" 'git config --global user.name "Your Name" && git config --global user.email you@example.com'
  if git rev-parse -q --verify "origin/$BASE_BRANCH" >/dev/null || git rev-parse -q --verify "$BASE_BRANCH" >/dev/null; then ok "base branch $BASE_BRANCH"
  else warn "base branch '$BASE_BRANCH' not found locally; lanes branch from it" "git fetch origin"; fi
else
  problem "$ROOT isn't a git repository (or git is missing)" "clone the repo with git instead of downloading a zip"
fi
if [ -f .claude/hooks/guard.sh ] && grep -q 'guard.sh' .claude/settings.json 2>/dev/null; then ok "guard hook registered in .claude/settings.json"
else problem "the guard hook isn't registered: .claude/hooks/guard.sh or its entry in .claude/settings.json is missing" "re-run the agent-team installer, or restore both files from git"; fi
for s in scripts/lane.sh scripts/task.py scripts/test-guard.sh; do
  [ -f "$s" ] || continue
  if [ -x "$s" ]; then once exec && ok "scripts are executable"
  else problem "$s isn't executable (common after a zip download)" "chmod +x scripts/*.sh scripts/*.py"; break; fi
done
if command -v python3 >/dev/null 2>&1 && [ -f scripts/task.py ]; then
  if err="$(python3 scripts/task.py status 2>&1 >/dev/null)"; then ok "task board readable"
  else problem "the task board doesn't work: $(tail -n 1 <<<"$err")" "check state_dir in .agent-team/config.json exists and is writable on this machine"; fi
fi

echo
if [ "$problems" -gt 0 ]; then
  echo "$problems missing, $warnings warning(s). Fix the MISSING lines, then run: bash scripts/doctor.sh"
  echo "If a tool is installed but reported missing, it isn't on the PATH of this shell; Claude Code sees the same PATH."
  exit 1
fi
[ "$QUIET" = 1 ] && [ "$warnings" = 0 ] && exit 0
echo "Ready ($warnings warning(s))."
