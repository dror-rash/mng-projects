#!/usr/bin/env bash
# PreToolUse guard for the agent team (task 067, ADR-0010).
# Exit 2 refuses the tool call; stderr goes back to the agent as the reason.
# Env: GUARD_BASE_REF (default origin/main): what counts as "applied" for migrations.
#      GUARD_SKIP_CHECKS=1 skips lint/typecheck on commit (tests only).
# The lint/typecheck gate runs only for commits in this project (task 115): the main checkout, a lane worktree, or a
# repository with one of its remote URLs. Commits in other repositories get every other check.
set -uo pipefail

# Without jq the guard can't read the tool call. Fail closed: refuse everything, and say why (agent-team-setup 2.1).
if ! command -v jq >/dev/null 2>&1; then
  echo "Refused by .claude/hooks/guard.sh: jq isn't installed on this machine, so the guard can't check tool calls and refuses them all. This is a setup problem for the owner, not something to work around: install jq (macOS: brew install jq; Debian/Ubuntu: sudo apt-get install jq), then run bash scripts/doctor.sh to find anything else missing." >&2
  exit 2
fi

input="$(cat)"
tool="$(jq -r '.tool_name // ""' <<<"$input")"
cwd="$(jq -r '.cwd // empty' <<<"$input")"; cwd="${cwd:-$PWD}"

deny() { echo "Refused by .claude/hooks/guard.sh: $*" >&2; exit 2; }

# If the commit check failed because something isn't installed, name it. $1 = output, $2 = exit code.
missing_dependency() {
  local re
  re='([[:alnum:]_./+-]+): command not found';  [[ $1 =~ $re ]] && { echo "the command '${BASH_REMATCH[1]}'"; return; }
  re='sh: [0-9]+: ([^:]+): not found';           [[ $1 =~ $re ]] && { echo "the command '${BASH_REMATCH[1]}'"; return; }
  re="Cannot find module '([^']+)'";             [[ $1 =~ $re ]] && { echo "the Node module '${BASH_REMATCH[1]}'"; return; }
  re='ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL.*not found|Command "[^"]+" not found'; [[ $1 =~ $re ]] && { echo "a package script or binary (node_modules not installed?)"; return; }
  [ "$2" = 127 ] && echo "a command (exit 127: not found)"
}

base_ref() { # $1 = repo root
  local ref="${GUARD_BASE_REF:-origin/main}"
  git -C "$1" rev-parse -q --verify "$ref" >/dev/null 2>&1 && { echo "$ref"; return; }
  git -C "$1" rev-parse -q --verify main >/dev/null 2>&1 && echo main
}

is_applied_migration() { # $1 = repo root, $2 = path relative to root
  case "$2" in
    packages/db/migrations/meta/_journal.json) return 1 ;;
    packages/db/migrations/*) ;;
    *) return 1 ;;
  esac
  local ref; ref="$(base_ref "$1")"; [ -n "$ref" ] || return 1
  git -C "$1" cat-file -e "$ref:$2" 2>/dev/null
}

imports_drizzle() { grep -Eq "(from|require\(|import\()[[:space:]]*['\"]drizzle-orm" ; }

# ---------- file edits ----------
case "$tool" in
  Edit|Write|MultiEdit|NotebookEdit)
    path="$(jq -r '.tool_input.file_path // .tool_input.notebook_path // ""' <<<"$input")"
    name="$(basename "$path")"
    case "$name" in
      .env.example) ;;
      .env|.env.*) deny "$name holds local secrets and is never edited by agents (CLAUDE.md rule 7). Change .env.example instead and tell the owner." ;;
    esac
    case "$path" in
      *.tfvars|*/backend.hcl|*.tfstate|*.tfstate.*)
        deny "$name is Terraform config/state the owner keeps out of the repo (CLAUDE.md rule 10). Change variables.tf or the .example files." ;;
    esac
    case "$name" in
      *.pem|*.key|*.p12|*.pfx|id_rsa*|id_ed25519*) deny "$name looks like a private key. Agents never write keys (CLAUDE.md rule 7)." ;;
    esac
    dir="$(dirname "$path")"; while [ ! -d "$dir" ]; do dir="$(dirname "$dir")"; done
    path="$(cd "$dir" && pwd -P)${path#"$dir"}" # resolve symlinks, as git does for the root
    root="$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null || true)"
    if [ -n "$root" ] && is_applied_migration "$root" "${path#"$root"/}"; then
      deny "${path#"$root"/} is an applied migration (it is in $(base_ref "$root")). Never edit applied migrations (CLAUDE.md rule 12): change packages/db/src/schema.ts and run pnpm db:generate for a new one."
    fi
    case "$path" in
      */apps/*)
        if jq -r '[.tool_input.new_string, .tool_input.content, (.tool_input.edits // [] | .[].new_string)] | map(select(. != null)) | join("\n")' <<<"$input" | imports_drizzle; then
          deny "apps import query operators from @repo/db, not drizzle-orm (CLAUDE.md rule 12)."
        fi ;;
    esac
    exit 0 ;;
  Bash) ;;
  *) exit 0 ;;
esac

# ---------- shell commands ----------
cmd="$(jq -r '.tool_input.command // ""' <<<"$input")"
continuation=$'\\\n'; cmd="${cmd//"$continuation"/ }" # join backslash-newline continuations (bash 3.2-safe)

# Pattern pieces. A word in a command: quoted, a $(…), or up to a space or a shell separator.
WORD="(\"[^\"]*\"|'[^']*'|\\$\\([^)]*\\)|[^[:space:];&|]+)"
# git <global options> <sub>: -C <dir>, -c <k=v>, --git-dir/--work-tree <path>, and flags (--no-pager, --git-dir=x).
GITOPT="(-[Cc][[:space:]]+$WORD|--(git-dir|work-tree|namespace|exec-path|config-env)[[:space:]]+$WORD|-[^[:space:];&|]+)"
git_sub() { echo "(^|[^[:alnum:]_-])git([[:space:]]+$GITOPT)*[[:space:]]+$1"; }
# The arguments of every `git … <sub>` in the command (or in $2), one line each.
git_args() { grep -Eo "$(git_sub "$1")([[:space:]][^;&|]*)?" <<<"${2-$cmd}" | sed -E "s#^$(git_sub "$1")##"; }
# gcloud [alpha|beta] [global flags, with or without a value] <group>; FL: flags between a group and its verb
GCLOUD="(^|[^[:alnum:]_-])gcloud([[:space:]]+(alpha|beta|-[^[:space:];&|]+([[:space:]]+[^-[:space:];&|][^[:space:];&|]*)?))*[[:space:]]+"
FL="([[:space:]]+-[^[:space:];&|]+([[:space:]]+[^-[:space:];&|][^[:space:];&|]*)?)*"

# The rules on what a command runs, checked on the command as written and again on its de-quoted words (below).
cloud_rules() { # text
  grep -Eq '(^|[^[:alnum:]_-])terraform[[:space:]]+(.*[[:space:]])?(apply|destroy)([[:space:]]|$)' <<<"$1" \
    && deny "terraform apply/destroy runs only in CI or by the owner (CLAUDE.md rule 10). Run terraform plan and put its output in the PR."
  grep -Eq "${GCLOUD}run$FL[[:space:]]+(deploy|services$FL[[:space:]]+(replace|update|update-traffic|delete))([[:space:]]|$)" <<<"$1" \
    && deny "Cloud Run changes go through .github/workflows/deploy.yml and infra/ Terraform, never by hand, on any release track (CLAUDE.md rule 10)."
  grep -Eq "${GCLOUD}secrets$FL[[:space:]]+versions$FL[[:space:]]+access([[:space:]]|$)" <<<"$1" \
    && deny "Secret Manager values are never read by agents (CLAUDE.md rule 7). Ask the owner, or use the local .env."
  # Git takes unambiguous prefixes of long options, so --for… (--force, --force-with-lease, --force-if-includes),
  # --mi… (--mirror), --d… (--delete), --pru… (--prune) and --no-ve… (--no-verify) count as the full option.
  # Force: -f alone or in combined short flags (-uf), --for…[=…], a +refspec.
  grep -Eq "(^|[[:space:]])(-[[:alnum:]]*f[[:alnum:]]*|--for[-a-z]*(=[^[:space:]]*)?|[\"']?\\+[^[:space:]]+)([[:space:]]|$)" <<<"$(git_args push "$1")" \
    && deny "No force pushes (--force, -f, --force-with-lease, --force-if-includes or a +refspec). Add a commit instead, or ask the owner."
  return 0
}
cloud_rules "$cmd"
push_args="$(git_args push)"
MAIN="[\"']?(refs/heads/)?(main|master)[\"']?"
if grep -Eq '(^|[[:space:]])(--mi[a-z]*|--pru[a-z]*)([[:space:]]|$)' <<<"$push_args" \
  || grep -Eq "(^|[[:space:]])[\"']?:(refs/heads/)?(main|master)[\"']?([[:space:]]|$)" <<<"$push_args" \
  || { grep -Eq '(^|[[:space:]])(--d[a-z]*|-[[:alnum:]]*d[[:alnum:]]*)([[:space:]]|$)' <<<"$push_args" \
       && grep -Eq "(^|[[:space:]])$MAIN([[:space:]]|$)" <<<"$push_args"; } \
  || grep -Eo "$(git_sub push)" <<<"$cmd" | grep -Eq "remote\.[^=[:space:]]+\.(push=[\"']?\+|mirror=)" \
  || { grep -Eq "$(git_sub push)([[:space:]]|$)" <<<"$cmd" \
       && grep -Eq '(^|[^[:alnum:]_])GIT_CONFIG_(COUNT|PARAMETERS|KEY_[0-9]+|VALUE_[0-9]+)=|--config-env' <<<"$cmd"; }; then
  deny "No destructive pushes (--mirror, --prune, deleting main, push config from git -c, --config-env or GIT_CONFIG_*). Ask the owner."
fi
grep -Eq "remote\.[^[:space:]]+\.(push|mirror)" <<<"$(git_args config)" \
  && deny "No git config remote.*.push / remote.*.mirror: it turns a later git push into a forced or mirror push. Ask the owner."
grep -Eq '(^|[[:space:]])(-[[:alnum:]]*f[[:alnum:]]*|--force)([[:space:]]|$)' <<<"$(git_args add)" \
  && deny "No git add -f/--force: ignored files (.env, *.tfvars, keys) stay out of the repo (CLAUDE.md rule 7). Ask the owner if a file really belongs in git."

# Pushes to main (agent-team-setup 2.0): main/master as a refspec, or a bare push (or HEAD) while on main.
# A bare push behind cd, -C or lane.sh exec pushes another checkout's branch, so it isn't judged by this cwd.
# A commit message (-m "…", or a heredoc body) that mentions a push doesn't count (security review of task 128, SUP-5).
push_scan="$(sed -E '/<</q' <<<"$cmd" | sed -E "s/(-m|--message)[[:space:]=]*(\"[^\"]*\"|'[^']*')//g")"
if grep -Eq "$(git_sub push)([[:space:]]|$)" <<<"$push_scan"; then
  while IFS= read -r pa; do
    grep -Eq '(^|[[:space:]])--(all|branches)([[:space:]]|$)' <<<"$pa" \
      && deny "No git push --all/--branches: it pushes main too. Push the task branch by name."
    refs="$(tr -d "\"'" <<<"$pa" | tr ' \t' '\n\n' | grep -Ev '^(-|$)' | tail -n +2)"
    grep -Eq '^(\+?[^:]*:)?(refs/heads/)?(main|master)$|\*' <<<"$refs" \
      && deny "Never push to main (or a wildcard refspec that includes it). Push the task branch and open a PR (CI verify on the PR is the gate)."
    if { [ -z "$refs" ] || grep -Eqx 'HEAD|@' <<<"$refs"; } \
      && ! grep -Eq '(^|[^[:alnum:]_-])(cd|pushd)[[:space:]]|lane\.sh|git[[:space:]]+(.*[[:space:]])?-C[[:space:]]' <<<"$cmd" \
      && [ "$(git -C "$cwd" branch --show-current 2>/dev/null)" = main ]; then
      deny "You're on main: never push it. Work in the task's lane branch and open a PR."
    fi
  done <<<"$(git_args push "$push_scan")"
fi

# .env files by name in a shell command: reading, copying, sourcing, staging (agent-team-setup 2.0). Words in a
# -m message and heredoc bodies don't count. scripts/lane.sh loads a lane's .env for you.
env_scan="$(sed -E '/<</q' <<<"$cmd" | sed -E "s/(-m|--message)[[:space:]=]*(\"[^\"]*\"|'[^']*')//g")"
while IFS= read -r tok; do
  case "${tok##*/}" in
    .env.example|.env.sample|.env.template|.env.dist) ;;
    .env|.env.*) deny "${tok##*/} holds local secrets: agents don't read, copy, source or stage it (CLAUDE.md rule 7). Use scripts/lane.sh exec, which loads it for you, or change .env.example and tell the owner." ;;
  esac
done < <(tr -s "[:space:]'\"=<>;|&()\`,:" '\n' <<<"$env_scan" | grep -E '(^|/)\.env')

# The rest looks at what the shell runs: only for a commit, or a command that mentions setup, gcloud, terraform or
# push with its quotes and backslashes removed (a cheap first check; the words can't hide behind quotes from it).
dq="$(tr -d "\"'\\\\" <<<"$cmd")"
scan=0; case "$dq" in *setup*|*gcloud*|*terraform*|*push*) scan=1 ;; esac

# A git alias set on the command line (-c alias.*, --config-env=alias.*, GIT_CONFIG_*) runs any command, unchecked.
if grep -Eq -- '(^|[[:space:]])(-c[[:space:]]*|--config-env[=[:space:]]+)alias\.|GIT_CONFIG_KEY_[0-9]+=alias\.|GIT_CONFIG_PARAMETERS=.*alias\.' <<<"$dq" &&
  grep -Eq 'commit|push|setup\.sh' <<<"$dq"; then
  deny "No git alias set on the command line (-c alias.*, --config-env, GIT_CONFIG_*) with a commit, push or setup.sh: it runs unchecked. Run the real command."
fi

[ "$scan" = 1 ] || grep -Eq "$(git_sub commit)([[:space:]]|$)" <<<"$cmd" || exit 0

# What the shell runs: the command without heredoc bodies (h; the bodies in body), and h with the insides of quotes
# blanked (m, the same length), so a message or a quoted argument can't pass for a command.
# A heredoc starts at a << in code: not in quotes, a comment, $((…)) or ${…}, and not a here-string (<<<). Its
# delimiter is the next word with its quotes and backslashes removed; several on a line end in order. The context
# (quotes, $(…), $((…)), ${…}) carries over lines; a heredoc body starts on the next line, even inside $(…).
strip_heredocs() { # sets h and body
  local line delims="" d tabs t tab=$'\t' nl=$'\n' st="" top i j n c c2 part out="" sq="'" dqc='"'
  local sep='[[:space:];&|()]'
  body=""
  while IFS= read -r line || [ -n "$line" ]; do
    if [ -n "$delims" ]; then
      d="${delims%%"$nl"*}"; tabs="${d%%:*}"; d="${d#*:}"
      t="$line"; [ "$tabs" = 1 ] && t="${t#"${t%%[!$tab]*}"}"
      if [ "$t" = "$d" ]; then delims="${delims#*"$nl"}"; else body="$body$line$nl"; fi
      continue
    fi
    out="$out$line$nl"
    i=0; n=${#line}
    while [ "$i" -lt "$n" ]; do
      c="${line:i:1}"; top="${st:${#st}-1:1}"
      case "$top" in
        S) [ "$c" = "'" ] && st="${st%?}" ;;
        D)
          if [ "$c" = '"' ]; then st="${st%?}"
          elif [ "$c" = '\' ]; then i=$((i + 1))
          elif [ "${line:i:3}" = '$((' ]; then st="${st}A"; i=$((i + 2))
          elif [ "${line:i:2}" = '$(' ]; then st="${st}P"; i=$((i + 1))
          elif [ "${line:i:2}" = '${' ]; then st="${st}B"; i=$((i + 1))
          fi ;;
        A|a)
          if [ "$c" = '(' ]; then st="${st}a"
          elif [ "$c" = ')' ]; then
            st="${st%?}"; [ "$top" = A ] && [ "${line:i+1:1}" = ')' ] && i=$((i + 1))
          fi ;;
        B)
          if [ "$c" = '}' ]; then st="${st%?}"
          elif [ "$c" = "'" ]; then st="${st}S"
          elif [ "$c" = '"' ]; then st="${st}D"
          elif [ "$c" = '\' ]; then i=$((i + 1))
          elif [ "${line:i:2}" = '${' ]; then st="${st}B"; i=$((i + 1))
          fi ;;
        *) # code: the top level, $(…) or (…)
          if [ "$c" = '#' ] && { [ "$i" = 0 ] || [[ "${line:i-1:1}" =~ $sep ]]; }; then break
          elif [ "$c" = "'" ]; then st="${st}S"
          elif [ "$c" = '"' ]; then st="${st}D"
          elif [ "$c" = '\' ]; then i=$((i + 1))
          elif [ "${line:i:3}" = '$((' ]; then st="${st}A"; i=$((i + 2))
          elif [ "${line:i:2}" = '$(' ]; then st="${st}P"; i=$((i + 1))
          elif [ "${line:i:2}" = '${' ]; then st="${st}B"; i=$((i + 1))
          elif [ "${line:i:2}" = '((' ]; then st="${st}A"; i=$((i + 1))
          elif [ "$c" = '(' ]; then st="${st}Q"
          elif [ "$c" = ')' ]; then case "$top" in P|Q) st="${st%?}" ;; esac
          elif [ "${line:i:3}" = '<<<' ]; then i=$((i + 2))
          elif [ "${line:i:2}" = '<<' ]; then
            j=$((i + 2)); tabs=0
            [ "${line:j:1}" = - ] && { tabs=1; j=$((j + 1)); }
            while [ "${line:j:1}" = ' ' ] || [ "${line:j:1}" = "$tab" ]; do j=$((j + 1)); done
            d=""
            while [ "$j" -lt "$n" ]; do
              c2="${line:j:1}"
              case "$c2" in
                ' '|"$tab"|';'|'&'|'|'|'<'|'>'|'('|')') break ;;
                "'") part="${line:j+1}"; part="${part%%"$sq"*}"; d="$d$part"; j=$((j + ${#part} + 2)); continue ;;
                '"') part="${line:j+1}"; part="${part%%"$dqc"*}"; d="$d$part"; j=$((j + ${#part} + 2)); continue ;;
                '\') d="$d${line:j+1:1}"; j=$((j + 2)); continue ;;
                *) d="$d$c2" ;;
              esac
              j=$((j + 1))
            done
            [ -n "$d" ] && delims="$delims$tabs:$d$nl"
            i=$((j - 1))
          fi ;;
      esac
      i=$((i + 1))
    done
  done <<<"$1"
  while [ "${out%"$nl"}" != "$out" ]; do out="${out%"$nl"}"; done
  h="$out"
}
strip_heredocs "$cmd"
m="$(perl -0777 -pe 's/"[^"]*"|\x27[^\x27]*\x27/my $q = $&; substr($q, 1, -1) =~ s|.|_|gs; $q/ge' <<<"$h")"

B='(^|[[:space:];&|(/])' SH='(bash|sh|zsh|dash|ksh)([[:space:]]+-[[:alnum:]]+)*'

# A command that runs another through a shell (bash/sh -c, a heredoc or pipe into a shell), eval or env -C.
RUNS_SHELL="$B$SH[[:space:]]+-[[:alnum:]]*c[[:alnum:]]*([[:space:]]|$)|$B$SH[[:space:]]*(<|$|[;&|)])|${B}eval([[:space:]]|$)|${B}env([[:space:]]+(-[^[:space:]]*|[A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*))*[[:space:]]+(-C|--chdir)"

INFRA_REFUSED="setup.sh infra and infra-push fetch the owner's config and workstation secrets: a person runs them in their own terminal, never an agent (ADR-0013, CLAUDE.md rule 7). Ask the owner."
# A heredoc body line that would be refused as a command on its own is refused (fail closed: the scanner may
# misjudge where a body ends). A message line that only mentions them passes.
if [ -n "$body" ]; then
  grep -Eq "^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*git([[:space:]]+$GITOPT)*[[:space:]]+commit([[:space:]].*)?[[:space:]](--no-ve[a-z]*|-[aqsvuen]*n[aqsvuen]*[mFC]?)([[:space:]=\"']|$)" <<<"$body" \
    && deny "a heredoc line is a git commit that skips checks (--no-verify, -n). Run the commit as its own command."
  tr -d "\"'\\\\" <<<"$body" | grep -Eq '^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*((sudo|env|exec|command|time|nohup|nice|xargs|source|\.|timeout([[:space:]]+[0-9][^[:space:]]*)?)([[:space:]]+-[^[:space:]]+)*[[:space:]]+)*(([^[:space:]]*/)?(bash|sh|zsh|dash|ksh)([[:space:]]+-[^[:space:]]*)*[[:space:]]+)?([^[:space:]]*/)?setup\.sh[[:space:]]+(infra|infra-push|[^[:space:]]*\$)' \
    && deny "a heredoc line runs setup.sh infra or infra-push. $INFRA_REFUSED"
fi

if [ "$scan" = 1 ]; then
  # h as the shell splits it: one simple command per line, each word with its quotes and backslashes removed and
  # its inner spaces as _ (so a quoted message stays one word), redirections and their targets dropped.
  words="$(perl -e '
    my $s = do { local $/; <STDIN> }; my (@seg, @out);
    sub flush { push @out, join(" ", @seg); @seg = (); }
    sub word { my $w = "";
      while (length $s && $s !~ /^[\s;&|()`<>]/) {
        if ($s =~ s/^\x27([^\x27]*)\x27?//) { $w .= $1 }
        elsif ($s =~ s/^"((?:[^"\\]|\\.)*)"?//s) { my $x = $1; $x =~ s/\\(.)/$1/gs; $w .= $x }
        elsif ($s =~ s/^\\(.)//s) { $w .= $1 }
        elsif ($s =~ s/^([^\s;&|()`<>\x27"\\]+)//) { $w .= $1 }
        else { last } }
      $w =~ s/\s/_/g; return $w; }
    while (length $s) {
      next if $s =~ s/^[ \t]+// || $s =~ s/^\\\n//;
      if ($s =~ s/^(?:&>>?|\d*(?:<<<|<<-?|<>|>>|>\||>&|<&|<|>))//) { $s =~ s/^[ \t]*//; word(); next }
      if ($s =~ s/^[\n;&|()`]//) { flush(); next }
      my $len = length $s; my $w = word();
      if (length $s == $len) { substr($s, 0, 1) = ""; next }
      push @seg, $w; }
    flush(); print "$_\n" for grep { length } @out;' <<<"$h")"

  cloud_rules "$words"

  # setup.sh infra / infra-push fetch the owner config and workstation secrets: a person runs them, never an agent
  # (task 112, ADR-0013; setup.sh also refuses CLAUDECODE=1, which a command can unset). Refused: setup.sh followed
  # by infra, infra-push or a word with a variable in any simple command (whatever runs it: a shell by any path,
  # env, sudo, timeout, source, xargs, { ! ` then do else), and setup.sh with an infra or infra-push word anywhere
  # in it (git grep -O<cmd> runs a pager), except one that only reads files (grep, cat, ls, …; never git or less:
  # aliases, pagers and LESSOPEN run commands); a setting whose value runs it (PAGER=…, core.pager=…); and the words
  # anywhere behind a shell wrapper or a command substitution (outside heredoc bodies). A quoted message is one
  # word, so a commit, echo or grep mentioning them passes.
  if { { grep -Eq "$RUNS_SHELL" <<<"$m" || grep -Eq "$RUNS_SHELL" <<<"$h"; } &&
       grep -Eq 'setup\.sh[[:space:]]+(infra(-push)?([^[:alnum:]_-]|$)|\$)' <<<"$dq"; } ||
     { grep -Eq '`|\$\(' <<<"$h" &&
       tr -d "\"'\\\\" <<<"$h" | grep -Eq 'setup\.sh[[:space:]]+(infra(-push)?([^[:alnum:]_-]|$)|\$)'; }; then
    deny "$INFRA_REFUSED"
  fi
  grep -Eq '(^| )[^ ]*=[^ ]*setup\.sh_+(infra|infra-push)(_|$| )' <<<"$words" && deny "$INFRA_REFUSED"
  while IFS= read -r seg; do
    case " $seg " in *" setup.sh "*|*"/setup.sh "*) ;; *) continue ;; esac
    first="$(sed -E 's/^([A-Za-z_][A-Za-z0-9_]*=[^ ]* +)*//' <<<"$seg")"
    case "${first%% *}" in
      grep|egrep|fgrep|rg|cat|head|tail|wc|ls|diff|stat|file|shellcheck) continue ;;
    esac
    if grep -Eq '(^| )([^ ]*/)?setup\.sh +[^ ]*[$`]' <<<"$seg" || grep -Eq '(^| )(infra|infra-push)( |$)' <<<"$seg" ||
      grep -Eq '(^| )xargs( |$)' <<<"$seg"; then
      deny "$INFRA_REFUSED"
    fi
  done <<<"$words"
fi

grep -Eq "$(git_sub commit)([[:space:]]|$)" <<<"$cmd" || exit 0

if grep -Eq "$RUNS_SHELL" <<<"$m"; then
  deny "a git commit in a command that also runs a shell (bash/sh -c, a heredoc or pipe into a shell), eval or env -C can't be checked. Run the commit as its own command."
fi
commits="$(grep -Eo "$(git_sub commit)([[:space:]]|$)" <<<"$m" | wc -l | tr -d ' ')"
[ "$commits" = 0 ] && exit 0 # git commit only inside quotes or a heredoc, and nothing runs it
[ "$commits" = 1 ] || deny "one git commit per command, so the guard can tell which repository each is in."

commit_args="$(git_args commit "$m")"
# --no-ve… or -n on its own or in a short-option cluster (-nm, -anm); message text is blanked in m.
grep -Eq "(^|[[:space:]])(--no-ve[a-z]*|-[aqsvuen]*n[aqsvuen]*[mFC]?)([[:space:]=\"']|$)" <<<"$commit_args" \
  && deny "Commits never skip checks (--no-verify, -n)."

# Which repository the commit is made in: the session cwd, then a leading `cd <dir> &&` (or `;`),
# then `scripts/lane.sh exec <n> --` (the lane's worktree, as lane.sh computes it), then `git -C <dir>`.
# Fails closed: a directory it can't resolve to a literal path, or a cd/pushd/GIT_DIR/--git-dir/--work-tree
# it didn't consume, refuses the commit.
unresolved() {
  deny "can't tell which repository this commit is in ($1). Use a literal path (cd /abs/path && git commit, or git -C /abs/path commit) or scripts/lane.sh exec <n> -- git commit."
}
lane_dir() { # dir in the repo whose lane.sh runs, lane number (the same default as scripts/lane.sh)
  local common main
  common="$(git -C "$1" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || return 1
  main="$(dirname "$common")"
  echo "${LANES_DIR:-$(dirname "$main")/$(basename "$main")-lanes}/lane-$2"
}
resolve_dir() { # base, dir as written (quoted, ~, relative, or "$(scripts/lane.sh path <n>)")
  local d="$2" lane_re="^\"?\\$\\(((bash|sh)[[:space:]]+)?([^[:space:])]*/)?scripts/lane\\.sh[[:space:]]+path[[:space:]]+([1-9])[[:space:]]*\\)\"?$"
  if [[ "$d" =~ $lane_re ]]; then
    local n="${BASH_REMATCH[4]}" sd
    sd="$(resolve_dir "$1" "${BASH_REMATCH[3]:-.}")" && sd="$(lane_dir "$sd" "$n")" && is_worktree_root "$sd" &&
      resolve_dir / "$sd"
    return
  fi
  case "$d" in \"*\") d="${d:1:${#d}-2}" ;; \'*\') d="${d:1:${#d}-2}" ;; esac
  case "$d" in *'$'* | *'`'* | *'\'* | - | "") return 1 ;; esac
  case "$d" in "~") d="$HOME" ;; "~/"*) d="$HOME/${d#"~/"}" ;; "~"*) return 1 ;; esac
  case "$d" in /*) ;; *) d="$1/$d" ;; esac
  (cd "$d" 2>/dev/null && pwd -P)
}
# Before the commit (after the leading cd and lane.sh exec) a command may only run `git add` / `git -C <dir> add`,
# joined with && or ;, and the commit itself may only start with env and literal VAR=value words (security review
# SUP-1): an export, source, ln, mv, rm, assignment, $(…), redirection or subshell there could point the commit at
# another repository than the one the guard resolves. Checked on m (quotes blanked) and on h for $, ` and \.
only_adds_before() { # text before the commit in m, the same in h, 1 after lane.sh exec (no git add then)
  local a='[^[:space:];&|<>(){}`$\\]+' nl=$'\n' adds re
  adds="([[:space:]]*git([[:space:]]+-C[[:space:]]+$a)?[[:space:]]+add([[:space:]]+$a)*[[:space:]]*(&&|;|$nl))*"
  local lead="[[:space:]]*"
  [ "$3" = 1 ] && { adds=""; lead="[[:blank:]]*"; } # after lane.sh exec --, the commit is the exec's own command
  # The commit's own words are joined by blanks only: a newline there ends a command, so env or VAR=x on the line
  # before would be a command of its own (and after lane.sh exec, the commit would run in the cwd).
  re="^$adds$lead(env[[:blank:]]+)?([A-Za-z_][A-Za-z0-9_]*=($a)?[[:blank:]]+)*\$"
  if ! [[ "$1" =~ $re ]] || grep -q '[$`\\]' <<<"$2" ||
    tr -d "\"'\\\\" <<<"$2" | grep -Eq '(^|[^[:alnum:]_])GIT_(DIR|WORK_TREE|COMMON_DIR)='; then
    deny "only a leading literal cd and git add may run before a git commit in the same command (no export, source, ln, mv, rm, assignments, \$(…), redirections or subshells). Run the commit on its own: cd /abs/path && git add … && git commit …"
  fi
}
# The commit's own words (security re-review SUP-3): nothing piped to or run alongside it (| or a single & next to
# it; && ; || after it are fine), no $(…), backticks, <(…) or >(…) except the -m "$(cat <<'EOF' … EOF )" message and
# -C "$(scripts/lane.sh path <n>)", and a heredoc only with a quoted delimiter (its body is then never expanded).
COMMIT_WORDS_REFUSED="a git commit runs nothing in or next to it: no \$(…), backticks, <(…) or >(…) in its words except a -m \"\$(cat <<'EOF' … EOF)\" message, a heredoc only with a quoted delimiter (<<'EOF'), and no | or & next to it. Run the commit on its own."
commit_words() { # m and h from the commit on (same length)
  local mt="$1" nl=$'\n' len next
  mt="${mt//">&"/">_"}"; mt="${mt//"<&"/"<_"}"; mt="${mt//"&>"/"_>"}" # redirections, not separators
  local re="^[^;&|$nl]*"
  [[ "$mt" =~ $re ]]; len=${#BASH_REMATCH[0]}
  next="${mt:len:2}"
  case "$next" in "||"*|"&&"*) ;; "|"*|"&"*) deny "$COMMIT_WORDS_REFUSED" ;; esac
  # in m quoted text is blanked, so only a real heredoc's delimiter is seen; here-strings (<<<) are fine
  local hd="${mt:0:len}"; hd="${hd//"<<<"/___}"
  grep -Eq "<<-?[[:blank:]]*([^'\"[:blank:]]|\$)" <<<"$hd" && deny "$COMMIT_WORDS_REFUSED"
  perl -0777 -ne '
    s/"\$\(cat[ \t]+<<-?[ \t]*([\x27"])[A-Za-z_][A-Za-z0-9_]*\1[ \t]*\n[ \t]*\)"//g;
    s/(^|[ \t])-C[ \t]+"?\$\(((bash|sh)[ \t]+)?([^\s)]*\/)?scripts\/lane\.sh[ \t]+path[ \t]+[1-9][ \t]*\)"?/$1/g;
    my $o = "";
    while (length) {
      if (s/^\x27[^\x27]*\x27?//) { $o .= " " }
      elsif (s/^("(?:[^"\\]|\\.)*"?)//s) { $o .= $1 }
      elsif (s/^\\.//s) { $o .= " " }
      else { s/^(.)//s; $o .= $1 }
    }
    exit($o =~ /\$\(|`|[<>]\(/ ? 0 : 1);' <<<"${2:0:len}" && deny "$COMMIT_WORDS_REFUSED"
  return 0
}
is_worktree_root() { # dir: the top of a git worktree
  local t; t="$(git -C "$1" rev-parse --show-toplevel 2>/dev/null)" && [ -n "$t" ] && [ "$t" = "$(cd "$1" 2>/dev/null && pwd -P)" ]
}
commit_repo() { # sets root, or refuses
  # rest walks h; mrest walks m in step (same length), and finds the real commit and what precedes it.
  local dir="$cwd" rest="$h" mrest="$m" seg mseg prefix k lane=0
  local cd_re="^[[:space:]]*cd[[:space:]]+$WORD[[:space:]]*(&&|;)"
  while [[ "$rest" =~ $cd_re ]]; do
    dir="$(resolve_dir "$dir" "${BASH_REMATCH[1]}")" || unresolved "cd ${BASH_REMATCH[1]}"
    k=${#BASH_REMATCH[0]}; rest="${rest:k}"; mrest="${mrest:k}"
  done
  local lane_re="^[[:space:]]*((bash|sh)[[:space:]]+)?([^[:space:]]*/)?scripts/lane\.sh[[:blank:]]+exec[[:blank:]]+([1-9])[[:blank:]]+--[[:blank:]]"
  if [[ "$rest" =~ $lane_re ]]; then
    local n="${BASH_REMATCH[4]}"
    k=${#BASH_REMATCH[0]}
    { dir="$(resolve_dir "$dir" "${BASH_REMATCH[3]:-.}")" && dir="$(lane_dir "$dir" "$n")" && is_worktree_root "$dir"; } \
      || unresolved "lane $n has no worktree"
    rest="${rest:k}"; mrest="${mrest:k}"; lane=1
  fi
  mseg="$(grep -Eo "$(git_sub commit)" <<<"$mrest" | head -1)"
  prefix="${mrest%%"$mseg"*}"
  seg="${rest:${#prefix}:${#mseg}}"
  if grep -Eq '(^|[[:space:];&|(`{])(cd|pushd|popd)([[:space:];&|)]|$)|(^|[^[:alnum:]_])GIT_(DIR|WORK_TREE|COMMON_DIR)=|lane\.sh[[:space:]]+exec' <<<"$prefix"; then
    unresolved "a cd, pushd, GIT_DIR, GIT_WORK_TREE, GIT_COMMON_DIR or lane.sh exec that isn't at the start of the command"
  fi
  only_adds_before "$prefix${mseg%%git*}" "${rest:0:${#prefix}}${mseg%%git*}" "$lane"
  commit_words "${mrest:${#prefix}}" "${rest:${#prefix}}"
  grep -Eq -- '--(git-dir|work-tree)' <<<"$seg" && unresolved "--git-dir/--work-tree"
  local c_re="(^|[[:space:]])-C[[:space:]]+$WORD(.*)$"
  while [[ "$seg" =~ $c_re ]]; do
    dir="$(resolve_dir "$dir" "${BASH_REMATCH[2]}")" || unresolved "git -C ${BASH_REMATCH[2]}"
    seg="${BASH_REMATCH[3]}"
  done
  root="$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null)"
}

root=""; commit_repo
[ -n "$root" ] || exit 0 # not a repository: git commit fails on its own
type="$(grep -Eo '(feat|fix|refactor|test|docs|chore|perf|build|ci|style)(\([^)]*\))?!?:' <<<"$cmd" | head -1 | sed -E 's/[(!:].*//')"

# What the commit will contain: the index, plus the working tree when the same command stages (git add / commit -a).
changes="$(git -C "$root" diff --cached --name-status)"
staging=0
if grep -Eq "$(git_sub add)([[:space:]]|$)" <<<"$cmd" || grep -Eq '(^|[[:space:]])(-[[:alnum:]]*a[[:alnum:]]*|--all)([[:space:]]|$)' <<<"$commit_args"; then
  staging=1
  changes="$changes"$'\n'"$(git -C "$root" diff --name-status)"
fi

if [ -z "$type" ] && grep -Eq $'\tdocs/features/[^\t]*\.feature$' <<<"$changes"; then
  msg_file="$(grep -Eo '(^|[[:space:]])(-F|--file)[[:space:]=]+[^[:space:];&|]+' <<<"$cmd" | head -1 | sed -E 's/^[[:space:]]*(-F|--file)[[:space:]=]+//; s/^["'\'']//; s/["'\'']$//')"
  case "$msg_file" in ""|-) ;; /*) ;; *) msg_file="$root/$msg_file" ;; esac
  [ -n "$msg_file" ] && [ "$msg_file" != - ] && [ -f "$msg_file" ] \
    && type="$(head -1 "$msg_file" | grep -Eo '^(feat|fix|refactor|test|docs|chore|perf|build|ci|style)(\([^)]*\))?!?:' | sed -E 's/[(!:].*//')"
  [ -n "$type" ] || deny "this commit changes docs/features/*.feature and its Conventional Commit type can't be read. Use git commit -m \"test: …\" (removing @wip) or \"docs(features): …\" with the reason (CLAUDE.md rule 2)."
fi
if [[ "$type" =~ ^(feat|fix|refactor)$ ]] && grep -Eq $'\tdocs/features/[^\t]*\.feature$' <<<"$changes"; then
  deny "a $type: commit must not change docs/features/*.feature (CLAUDE.md rule 2). Commit feature changes on their own as docs(features): with the reason, or remove @wip in the task's test: commit."
fi

while IFS=$'\t' read -r status file rest; do
  [ -n "${file:-}" ] || continue
  case "$status" in M*|D*|R*) ;; *) continue ;; esac
  is_applied_migration "$root" "$file" && deny "$file is an applied migration and must not change (CLAUDE.md rule 12). Unstage it and generate a new migration."
done <<<"$changes"

if { git -C "$root" diff --cached -U0 -- apps; if [ "$staging" = 1 ]; then git -C "$root" diff -U0 -- apps; fi; } | grep '^+' | imports_drizzle; then
  deny "the commit adds a drizzle-orm import under apps/. Import query operators from @repo/db (CLAUDE.md rule 12)."
fi

# Is the commit's repository this project? Decided by git's own resolution, never by a name or path from the command:
# the same git common dir as the repository holding this script (main checkout, lane worktrees, a .git file or link
# into it), or any remote URL in common with it. Fails closed: when either common dir is unknown, it is this project.
common_of() { # dir: its git common dir, canonical
  local c; c="$(git -C "$1" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" && [ -n "$c" ] &&
    (cd "$c" 2>/dev/null && pwd -P)
}
normalize_url() { # lowercase; no scheme, user@ or :port (scheme form), a host's trailing dot or www., ssh.github.com as
  # github.com, no repeated or trailing / or .git;
  # the scp form user@host:path as host/path
  tr '[:upper:]' '[:lower:]' | sed -E '
    /^[a-z0-9+.-]+:\/\//{ s#^[a-z0-9+.-]+://([^@/]*@)?([^/:]*)(:[0-9]*)?#\2#; b rest
    }
    s#^[^@/]*@##; s#^([^/:]+):#\1/#
    :rest
    s#/+#/#g; s#^([^/]*)\.(/|$)#\1\2#; s#^www\.##; s#^ssh\.github\.com(/|$)#github.com\1#
    s#/$##; s#\.git$##; s#/$##'
}
remote_urls() { # dir: every fetch and push URL of every remote, normalized, one per line
  local r
  git -C "$1" remote 2>/dev/null | while IFS= read -r r; do
    git -C "$1" remote get-url --all "$r" 2>/dev/null; git -C "$1" remote get-url --push --all "$r" 2>/dev/null
  done | normalize_url | grep -v '^$' | sort -u
}
is_this_project() { # root of the commit's repository
  local here mine theirs ours
  here="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd -P)" || return 0
  mine="$(common_of "$here")" || return 0
  theirs="$(common_of "$1")" || return 0
  [ "$mine" = "$theirs" ] && return 0
  ours="$(remote_urls "$here")"; [ -n "$ours" ] || return 1
  grep -Fqx -- "$ours" <<<"$(remote_urls "$1")" # a variable, not a pipe: grep -q exiting early + pipefail
}

if [ "${GUARD_SKIP_CHECKS:-}" != 1 ] && is_this_project "$root"; then
  out="$(cd "$root" && pnpm -s lint 2>&1 && pnpm -s typecheck 2>&1)"; code=$?
  if [ "$code" != 0 ]; then
    what="$(missing_dependency "$out" "$code")"
    [ -n "$what" ] && deny "the commit check couldn't run: $what isn't available on this machine.
This is a setup problem, not a failing check, so don't change code or tests to get past it:
- run pnpm install (in a lane: scripts/lane.sh exec <n> -- pnpm install), and check node matches .nvmrc;
- if it's one of this repo's own packages (@repo/…), the import is wrong: fix the import;
- bash scripts/doctor.sh lists everything missing on this machine and how to install it.
Last lines:
$(tail -n 15 <<<"$out")"
    deny "pnpm lint && pnpm typecheck must pass before any commit. Last lines:
$(tail -n 30 <<<"$out")"
  fi
fi
exit 0
