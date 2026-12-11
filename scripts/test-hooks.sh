#!/usr/bin/env bash
# Tests for .claude/hooks/guard.sh (tasks 067, 084, 115). Run: bash scripts/test-hooks.sh (CI runs it in verify).
# Each case feeds a PreToolUse JSON payload to the guard and checks: 0 = allowed, 2 = refused.
# Cases on this repo count HEAD as "applied" (CI's checkout has no origin/main); set GUARD_BASE_REF to override.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
GUARD="$ROOT/.claude/hooks/guard.sh"
pass=0; fail=0

payload() { # tool, json-input
  jq -nc --arg tool "$1" --argjson input "$2" --arg cwd "$ROOT" \
    '{hook_event_name:"PreToolUse", tool_name:$tool, tool_input:$input, cwd:$cwd}'
}

expect() { # want-exit, name, tool, json-input
  local want="$1" name="$2" out code
  out="$(payload "$3" "$4" | GUARD_SKIP_CHECKS=1 GUARD_BASE_REF="${GUARD_BASE_REF:-HEAD}" bash "$GUARD" 2>&1)"; code=$?
  if [ "$code" = "$want" ]; then pass=$((pass+1)); echo "ok   - $name"
  else fail=$((fail+1)); echo "FAIL - $name (exit $code, want $want) $out"; fi
}

edit()  { jq -nc --arg p "$1" --arg s "${2:-x}" '{file_path:$p, old_string:"a", new_string:$s}'; }
write() { jq -nc --arg p "$1" --arg s "${2:-x}" '{file_path:$p, content:$s}'; }
bash_() { jq -nc --arg c "$1" '{command:$c}'; }

# Files
expect 2 "refuses editing an applied migration"        Edit  "$(edit "$ROOT/packages/db/migrations/0001_modern_blindfold.sql")"
expect 2 "refuses editing an applied migration snapshot" Write "$(write "$ROOT/packages/db/migrations/meta/0001_snapshot.json")"
LINK_DIR="$(mktemp -d)"; trap 'rm -rf "$LINK_DIR" "${BASE:-}"' EXIT; ln -s "$ROOT" "$LINK_DIR/repo"
expect 2 "refuses editing an applied migration through a symlinked path" Edit "$(edit "$LINK_DIR/repo/packages/db/migrations/0001_modern_blindfold.sql")"
expect 0 "allows writing a new migration"               Write "$(write "$ROOT/packages/db/migrations/9999_new.sql")"
expect 0 "allows editing the migration journal"         Edit  "$(edit "$ROOT/packages/db/migrations/meta/_journal.json")"
expect 2 "refuses editing .env"                         Edit  "$(edit "$ROOT/.env")"
expect 0 "allows editing .env.example"                  Edit  "$(edit "$ROOT/.env.example")"
expect 2 "refuses editing terraform.tfvars"             Write "$(write "$ROOT/infra/terraform.tfvars")"
expect 2 "refuses editing backend.hcl"                  Write "$(write "$ROOT/infra/backend.hcl")"
expect 2 "refuses editing Terraform state"              Write "$(write "$ROOT/infra/terraform.tfstate")"
expect 2 "refuses a drizzle-orm import in an app"       Write "$(write "$ROOT/apps/dashboard/features/x.ts" 'import { eq } from "drizzle-orm";')"
expect 0 "allows a drizzle-orm import in packages/db"   Write "$(write "$ROOT/packages/db/src/x.ts" 'import { eq } from "drizzle-orm";')"
expect 0 "allows an @repo/db import in an app"          Edit  "$(edit "$ROOT/apps/dashboard/features/x.ts" 'import { eq } from "@repo/db";')"

# Commands
expect 2 "refuses terraform apply"                      Bash "$(bash_ "cd infra && terraform apply -auto-approve")"
expect 2 "refuses terraform destroy"                    Bash "$(bash_ "terraform destroy")"
expect 0 "allows terraform plan"                        Bash "$(bash_ "cd infra && terraform plan -no-color")"
expect 2 "refuses gcloud run deploy"                    Bash "$(bash_ "gcloud run deploy shell --image x")"
expect 2 "refuses a force push"                         Bash "$(bash_ "git push --force origin main")"
expect 2 "refuses a short force push"                   Bash "$(bash_ "git push -f")"
expect 0 "allows a normal push"                         Bash "$(bash_ "git push -u origin feat/x")"
expect 0 "allows ordinary commands"                     Bash "$(bash_ "pnpm test")"
expect 0 "allows -n elsewhere in a commit command"     Bash "$(bash_ "git commit -m 'docs: x' && git log -n 1")"
expect 2 "refuses --no-verify on commit"                Bash "$(bash_ "git commit --no-verify -m 'feat: x'")"

# agent-team-setup 2.x: private keys, pushes to main, .env in commands
expect 2 "refuses writing a private key"                Write "$(write "$ROOT/infra/deploy.pem")"
expect 2 "refuses writing an ssh key"                   Write "$(write "$HOME/.ssh/id_ed25519")"
expect 2 "refuses pushing to main"                      Bash "$(bash_ "git push origin main")"
expect 2 "refuses pushing HEAD to main"                 Bash "$(bash_ "git push origin HEAD:main")"
expect 2 "refuses pushing to refs/heads/master"         Bash "$(bash_ "git push -u origin feat/x:refs/heads/master")"
expect 0 "allows pushing a branch named like main"      Bash "$(bash_ "git push origin feat/main")"
expect 0 "allows a commit message about pushing to main"  Bash "$(bash_ "git commit -m 'docs: never git push origin main'")"
expect 2 "refuses git push --all"                       Bash "$(bash_ "git push --all origin")"
expect 2 "refuses a wildcard refspec push"              Bash "$(bash_ "git push origin 'refs/heads/*:refs/heads/*'")"
expect 2 "refuses cat .env"                             Bash "$(bash_ "cat .env")"
expect 2 "refuses sourcing a lane's .env"               Bash "$(bash_ "source ../mng-projects-lanes/lane-1/.env && pnpm dev")"
expect 2 "refuses copying .env.local"                   Bash "$(bash_ "cp .env.local /tmp/x")"
expect 2 "refuses grep in .env"                         Bash "$(bash_ "grep DATABASE_URL .env")"
expect 0 "allows reading .env.example"                  Bash "$(bash_ "cat .env.example")"
expect 0 "allows a commit message about .env"           Bash "$(bash_ "git commit -m 'docs: copy .env.example to .env'")"
expect 0 "allows a heredoc message about .env"          Bash "$(bash_ "git commit -F - <<'EOF'
docs: the lane .env
EOF")"

# Secret Manager values and Cloud Run changes by hand, on any release track (task 084)
expect 2 "refuses reading a secret value"               Bash "$(bash_ "gcloud secrets versions access latest --secret=x")"
expect 2 "refuses reading a secret value on beta"       Bash "$(bash_ "gcloud beta secrets versions access 1 --secret x")"
expect 2 "refuses reading a secret value after a global flag" Bash "$(bash_ "gcloud --project p secrets versions access latest --secret=x")"
expect 0 "allows listing secret versions"               Bash "$(bash_ "gcloud secrets versions list x")"
expect 0 "allows listing secrets"                       Bash "$(bash_ "gcloud secrets list --project p")"
expect 2 "refuses gcloud beta run deploy"               Bash "$(bash_ "gcloud beta run deploy shell --image x")"
expect 2 "refuses gcloud alpha run services update"     Bash "$(bash_ "gcloud alpha run services update shell --memory 1Gi")"
expect 2 "refuses gcloud run services replace"          Bash "$(bash_ "gcloud run services replace service.yaml")"
expect 2 "refuses gcloud run services update-traffic"   Bash "$(bash_ "gcloud run services update-traffic shell --to-latest")"
expect 2 "refuses gcloud run services delete after a global flag" Bash "$(bash_ "gcloud --quiet run services delete shell")"
expect 0 "allows gcloud run services describe"          Bash "$(bash_ "gcloud run services describe shell --region europe-west1")"
expect 0 "allows gcloud beta run services list"         Bash "$(bash_ "gcloud beta run services list")"
expect 0 "allows gcloud run revisions list"             Bash "$(bash_ "gcloud run revisions list --service shell")"

# setup.sh infra / infra-push fetch the owner config and workstation secrets: a person runs them (task 112)
expect 2 "refuses bash scripts/setup.sh infra"          Bash "$(bash_ "bash scripts/setup.sh infra")"
expect 2 "refuses setup.sh infra with flags"            Bash "$(bash_ "bash scripts/setup.sh infra --project p-1 --force --yes")"
expect 2 "refuses ./scripts/setup.sh infra-push"        Bash "$(bash_ "./scripts/setup.sh infra-push")"
expect 2 "refuses sh setup.sh infra in scripts/"        Bash "$(bash_ "cd scripts && sh setup.sh infra")"
expect 2 "refuses setup.sh infra after another command" Bash "$(bash_ "pnpm lint; bash scripts/setup.sh infra-push")"
expect 2 "refuses setup.sh infra with CLAUDECODE unset" Bash "$(bash_ "CLAUDECODE= env -u CLAUDECODE bash scripts/setup.sh infra")"
expect 2 "refuses setup.sh infra under sudo"            Bash "$(bash_ "sudo bash scripts/setup.sh infra")"
expect 2 "refuses setup.sh infra through lane.sh exec"  Bash "$(bash_ "scripts/lane.sh exec 1 -- bash scripts/setup.sh infra")"
expect 2 "refuses setup.sh infra behind bash -c"        Bash "$(bash_ "bash -c 'bash scripts/setup.sh infra'")"
expect 2 "refuses setup.sh infra in a heredoc fed to bash" Bash "$(bash_ "bash <<'EOF'
bash scripts/setup.sh infra-push
EOF")"
expect 2 "refuses setup.sh infra split over lines"      Bash "$(bash_ $'bash scripts/setup.sh \\\n  infra')"
expect 0 "allows the developer setup"                   Bash "$(bash_ "bash scripts/setup.sh --yes")"
expect 0 "allows setup.sh services"                     Bash "$(bash_ "bash scripts/setup.sh services")"
expect 0 "allows setup.sh infra's tests"                Bash "$(bash_ "bash scripts/test-setup.sh")"
expect 0 "allows grep for setup.sh infra, quoted"       Bash "$(bash_ "grep -n 'setup.sh infra' scripts/setup.sh README.md")"
expect 0 "allows grep for setup.sh infra, unquoted"     Bash "$(bash_ "grep -rn setup.sh infra")"
expect 0 "allows a commit message about setup.sh infra" Bash "$(bash_ "git commit -m 'docs: setup.sh infra and setup.sh infra-push'")"
expect 0 "allows echo of setup.sh infra"                Bash "$(bash_ "echo \"run bash scripts/setup.sh infra\"")"
# ... in every common spelling (security review SUP-1)
for c in "/bin/bash scripts/setup.sh infra" "/usr/bin/env bash scripts/setup.sh infra" "bash -- scripts/setup.sh infra" \
  "bash scripts/setup.sh>/dev/null infra" "bash scripts/setup.sh 2>&1 infra-push" "bash scripts/setup.sh </dev/null infra" \
  "bash scripts/setup.sh 'infra'" "bash scripts/setup.sh \"infra-push\"" "bash scripts/setup.sh \\infra" \
  "bash scripts/setup.sh in''fra" "bash \"scripts/setup.sh\" infra" "bash scripts/set'up'.sh infra" \
  "{ bash scripts/setup.sh infra; }" "! bash scripts/setup.sh infra" "echo \`bash scripts/setup.sh infra\`" \
  "x=\$(bash scripts/setup.sh infra)" "if true; then bash scripts/setup.sh infra; fi" \
  "for i in 1; do bash scripts/setup.sh infra; done" "if false; then :; else bash scripts/setup.sh infra; fi" \
  "timeout 600 bash scripts/setup.sh infra" "xargs bash scripts/setup.sh infra </dev/null" \
  "echo infra | xargs bash scripts/setup.sh" "source scripts/setup.sh infra" ". scripts/setup.sh infra" \
  "bash scripts/setup.sh \"\$SUB\"" "S=infra; bash scripts/setup.sh \$S" "bash scripts/setup.sh \${S}"; do
  expect 2 "refuses: $c"                                Bash "$(bash_ "$c")"
done
expect 2 "refuses git add of setup.sh and infra/ together (stage them separately)" Bash "$(bash_ "git add scripts/setup.sh infra")"
expect 2 "refuses git grep -O with a pager command"     Bash "$(bash_ "git grep -Obash infra scripts/setup.sh")"
expect 2 "refuses PAGER running setup.sh infra"         Bash "$(bash_ "PAGER='bash scripts/setup.sh infra' git log")"
expect 2 "refuses GIT_PAGER running setup.sh infra-push" Bash "$(bash_ "GIT_PAGER=\"bash scripts/setup.sh infra-push\" git log")"
expect 2 "refuses core.pager running setup.sh infra"    Bash "$(bash_ "git -c core.pager='bash scripts/setup.sh infra' log")"
expect 0 "allows git add of setup.sh alone"             Bash "$(bash_ "git add scripts/setup.sh")"
expect 0 "allows ls of setup.sh and infra/"             Bash "$(bash_ "ls -l scripts/setup.sh infra")"
expect 0 "allows grep for infra in setup.sh"            Bash "$(bash_ "grep -n infra scripts/setup.sh")"
expect 0 "allows setup.sh services --yes"               Bash "$(bash_ "bash scripts/setup.sh services --yes")"
expect 0 "allows sed on setup.sh and infra/README.md"   Bash "$(bash_ "sed -n 1,5p scripts/setup.sh infra/README.md")"
# Reading a Secret Manager value with the words quoted or escaped
for c in "gcloud secrets versions \"access\" latest --secret=x" "gcloud 'secrets' versions access latest --secret=x" \
  "gcloud secrets versions acc\\ess latest --secret=x" "g''cloud secrets versions access latest --secret=x" \
  "gcloud secrets --project=p versions access latest --secret=x" "gcloud secrets --project p versions access latest" \
  "gcloud run --region r deploy shell --image x" "gcloud run services --region=r update shell" \
  "gcloud run \"deploy\" shell --image x" "gcloud run services 'update' shell" "terraform \"apply\"" \
  "terraform 'destroy' -auto-approve" "t''erraform apply" "git push \"--force\" origin feat/x" "git push -\"f\" origin feat/x" \
  "git push origin --for\\ce"; do
  expect 2 "refuses: $c"                                Bash "$(bash_ "$c")"
done
expect 0 "allows gcloud secrets versions list after a flag" Bash "$(bash_ "gcloud secrets --project=p versions list x")"
expect 0 "allows gcloud run services describe after a flag" Bash "$(bash_ "gcloud run services --region=r describe shell")"
# Read-only exemptions: never less (LESSOPEN), git only as a builtin without -c (aliases run commands)
expect 2 "refuses less on setup.sh with infra"          Bash "$(bash_ "less scripts/setup.sh infra")"
expect 2 "refuses git -c with setup.sh infra"           Bash "$(bash_ "git -c x=y add scripts/setup.sh infra")"
expect 2 "refuses an alias from git -c running setup.sh" Bash "$(bash_ "git -c alias.x='!bash scripts/setup.sh infra' x")"
expect 2 "refuses an alias from git -c with a commit"   Bash "$(bash_ "git -c alias.ci='!git commit --no-verify' ci -m x")"
expect 2 "refuses an alias from git -c with a push"     Bash "$(bash_ "git -c 'alias.p=push --force' p")"
expect 2 "refuses an alias from --config-env with a commit" Bash "$(bash_ "A='!git commit -n' git --config-env=alias.ci=A ci")"
expect 2 "refuses an alias from GIT_CONFIG_* with a commit" Bash "$(bash_ "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=alias.ci GIT_CONFIG_VALUE_0='!git commit -n' git ci")"
expect 0 "allows git -c alias without a commit or push" Bash "$(bash_ "git -c alias.st=status st")"

# Force pushes in every spelling
expect 2 "refuses a +refspec push"                      Bash "$(bash_ "git push origin +main")"
expect 2 "refuses a quoted +refspec push"               Bash "$(bash_ "git push origin '+HEAD:main'")"
expect 2 "refuses combined short flags -uf"             Bash "$(bash_ "git push -uf origin feat/x")"
expect 2 "refuses combined short flags -fu"             Bash "$(bash_ "git push -fu origin feat/x")"
expect 2 "refuses --force-with-lease"                   Bash "$(bash_ "git push --force-with-lease origin feat/x")"
expect 2 "refuses --force-with-lease=<ref>"             Bash "$(bash_ "git push --force-with-lease=main:abc origin main")"
expect 2 "refuses --force-if-includes"                  Bash "$(bash_ "git push --force-if-includes origin feat/x")"
expect 2 "refuses a force push behind global options"   Bash "$(bash_ "git -C /tmp/x -c a=b push --force")"
expect 0 "allows a push of a branch named like a flag"  Bash "$(bash_ "git push -u origin feat/fix-force")"
expect 0 "allows --follow-tags"                         Bash "$(bash_ "git push --follow-tags origin feat/x")"
expect 0 "allows git log --format=%f"                   Bash "$(bash_ "git log --format=%f -n 3")"
expect 0 "allows -f in a later command than the push"   Bash "$(bash_ "git push origin feat/x && git log -f x")"
expect 0 "allows gh pr merge --merge"                   Bash "$(bash_ "gh pr merge 59 --merge --delete-branch")"

# Destructive pushes (review of task 084)
expect 2 "refuses git push --mirror"                    Bash "$(bash_ "git push --mirror origin")"
expect 2 "refuses deleting main with :main"             Bash "$(bash_ "git push origin :main")"
expect 2 "refuses deleting main with :refs/heads/main"  Bash "$(bash_ "git push origin :refs/heads/main")"
expect 2 "refuses deleting main with --delete"          Bash "$(bash_ "git push origin --delete main")"
expect 2 "refuses deleting main with -d"                Bash "$(bash_ "git push -d origin main")"
expect 2 "refuses a forced push refspec from git -c"    Bash "$(bash_ "git -c 'remote.origin.push=+refs/heads/*:refs/heads/*' push")"
expect 0 "allows deleting a feature branch"             Bash "$(bash_ "git push origin --delete feat/x")"
expect 0 "allows deleting a feature branch with :"      Bash "$(bash_ "git push origin :feat/x")"
expect 0 "allows deleting a branch named like main"     Bash "$(bash_ "git push origin --delete feat/main")"

# Unambiguous long-option prefixes, --prune, and push config from the environment or git config (re-review)
expect 2 "refuses a --mirror prefix --mirr"             Bash "$(bash_ "git push --mirr origin")"
expect 2 "refuses a --mirror prefix --mi"               Bash "$(bash_ "git push --mi origin")"
expect 2 "refuses deleting main with --del"             Bash "$(bash_ "git push origin --del main")"
expect 2 "refuses deleting main with --d"               Bash "$(bash_ "git push origin --d main")"
expect 2 "refuses a --force-with-lease prefix"          Bash "$(bash_ "git push --force-w origin feat/x")"
expect 2 "refuses a --force-if-includes prefix"         Bash "$(bash_ "git push --force-i origin feat/x")"
expect 2 "refuses a --force prefix"                     Bash "$(bash_ "git push --forc origin feat/x")"
expect 2 "refuses git push --prune"                     Bash "$(bash_ "git push --prune origin")"
expect 2 "refuses a --prune prefix"                     Bash "$(bash_ "git push --pru origin")"
expect 2 "refuses a push with GIT_CONFIG_COUNT"         Bash "$(bash_ "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=remote.origin.push GIT_CONFIG_VALUE_0=+x git push")"
expect 2 "refuses a push with GIT_CONFIG_PARAMETERS"    Bash "$(bash_ "GIT_CONFIG_PARAMETERS=\"'remote.origin.push'='+x'\" git push")"
expect 2 "refuses a push with --config-env"             Bash "$(bash_ "git --config-env=remote.origin.push=V push")"
expect 2 "refuses git config remote.*.push"             Bash "$(bash_ "git config remote.origin.push '+refs/heads/*:refs/heads/*'")"
expect 2 "refuses git config remote.*.mirror"           Bash "$(bash_ "git config --add remote.origin.mirror true")"
expect 0 "allows deleting a feature branch with --del"  Bash "$(bash_ "git push origin --del feat/x")"
expect 0 "allows git push --dry-run"                    Bash "$(bash_ "git push --dry-run origin feat/x")"
expect 0 "allows git config user.name"                  Bash "$(bash_ "git config user.name x")"
expect 0 "allows reading remote.origin.url"             Bash "$(bash_ "git config --get remote.origin.url")"

# Backslash-newline continuations
expect 2 "refuses a force push split over lines"        Bash "$(bash_ $'git push origin \\\n  --force')"
expect 2 "refuses gcloud run services update split over lines" Bash "$(bash_ $'gcloud run services \\\n  update shell')"

# git add -f
expect 2 "refuses git add -f"                           Bash "$(bash_ "git add -f .env")"
expect 2 "refuses git add --force"                      Bash "$(bash_ "git add --force infra/terraform.tfvars")"
expect 2 "refuses git add -fA"                          Bash "$(bash_ "git add -fA")"
expect 0 "allows git add .env.example"                  Bash "$(bash_ "git add .env.example")"
expect 0 "allows git add -A with a path containing f"   Bash "$(bash_ "git add -A docs/features/fix.feature")"

# Commits behind git global options
expect 2 "refuses --no-verify after git -c"             Bash "$(bash_ "git -c x=y commit --no-verify -m 'feat: x'")"
expect 2 "refuses -n after git --no-pager"              Bash "$(bash_ "git --no-pager commit -n -m 'docs: x'")"
expect 0 "allows git -c with another command"           Bash "$(bash_ "git -c color.ui=never log -n 1")"
expect 2 "refuses -n in combined short flags"           Bash "$(bash_ "git commit -nm 'docs: x'")"
expect 2 "refuses -n in combined short flags -anm"      Bash "$(bash_ "git commit -anm 'docs: x'")"
expect 0 "allows -n after a ; inside a message"         Bash "$(bash_ "git commit -m 'docs: a; b -n c'")"
expect 2 "refuses a --no-verify prefix"                 Bash "$(bash_ "git commit --no-ve -m 'docs: x'")"
# A here-string or a quoted "<<EOF" isn't a heredoc: the lines after it still count (security review SUP-2)
expect 2 "refuses --no-verify after a here-string <<<EOF" Bash "$(bash_ "cat <<<EOF
git commit --no-verify -m 'docs: x'")"
expect 2 "refuses --no-verify after a quoted \"<<EOF\""  Bash "$(bash_ "echo \"<<EOF\"
git commit --no-verify -m 'docs: x'")"
expect 2 "refuses --no-verify after a quoted '<<EOF'"    Bash "$(bash_ "echo '<<EOF'
git commit --no-verify -m 'docs: x'")"
# Not heredocs either: a << in a comment, in $((…)) or ${…}; and a delimiter with quotes, a backslash or a dash
# (re-review); a heredoc body line that would be refused on its own is refused (fail closed)
NV="git commit --no-verify -m 'docs: x'"
for c in "cat <<A # <<B
A
$NV
B" "cat <<A; echo \$((1<<B))
A
$NV
B" "true # <<X
$NV" "echo \$((1<<X))
$NV" "x=\${y/<<Z/}
$NV" "cat <<E\\OF
$NV" "cat <<E\\OF
E
$NV
EOF" "cat <<'E'OF
E
$NV
EOF" "cat <<\"E\"OF
E
$NV
EOF" "cat <<E-F
E
$NV
E-F" "cat <<EOF
$NV
EOF" "cat <<EOF
bash scripts/setup.sh infra
EOF"; do
  expect 2 "refuses: $(printf '%s' "$c" | tr '\n' '/')"  Bash "$(bash_ "$c")"
done
expect 0 "allows -main in a message"                    Bash "$(bash_ "git commit -m \"docs: the -main flag\"")"
expect 0 "allows -only and -config in a message"        Bash "$(bash_ "git commit -m 'docs: -only and -config'")"

# Commits, in a throwaway repo where "main" plays origin/main
# Laid out like a real checkout: lanes in <repo>-lanes/lane-<n>, where lane.sh puts them without LANES_DIR.
BASE="$(mktemp -d)"; REPO="$BASE/proj"; LANES="$BASE/proj-lanes"; mkdir -p "$REPO"
git -C "$REPO" init -q -b main && git -C "$REPO" config user.email t@example.com && git -C "$REPO" config user.name t
mkdir -p "$REPO/packages/db/migrations" "$REPO/docs/features" "$REPO/apps/dashboard"
echo "select 1;" > "$REPO/packages/db/migrations/0001_init.sql"; echo "Feature: x" > "$REPO/docs/features/x.feature"; touch "$REPO/apps/dashboard/.gitkeep"
git -C "$REPO" add -A && git -C "$REPO" commit -qm init
# A second worktree where scripts/lane.sh puts lane 7.
WT="$LANES/lane-7"; git -C "$REPO" worktree add -q -b lane-test "$WT" main
stage() { # dir, setup: clean both checkouts, then change and stage in dir
  local d; for d in "$REPO" "$WT"; do git -C "$d" reset -q --hard; git -C "$d" clean -qfd; done
  (cd "$1" && eval "$2" && git add -A)
}
guard_cmd() { # want-exit, name, command, cwd
  local want="$1" name="$2" out code
  out="$(jq -nc --arg c "$3" --arg cwd "$4" '{tool_name:"Bash", tool_input:{command:$c}, cwd:$cwd}' \
    | GUARD_SKIP_CHECKS=1 GUARD_BASE_REF=main bash "$GUARD" 2>&1)"; code=$?
  if [ "$code" = "$want" ]; then pass=$((pass+1)); echo "ok   - $name"
  else fail=$((fail+1)); echo "FAIL - $name (exit $code, want $want) $out"; fi
}
commit() { # want-exit, name, message, setup
  stage "$REPO" "$4"; guard_cmd "$1" "$2" "git commit -m \"$3\"" "$REPO"
}
commit 2 "refuses a feat: commit that changes a feature file" "feat(dashboard): x"     'echo more >> docs/features/x.feature'
commit 2 "refuses a fix: commit that changes a feature file"  "fix: x"                 'echo more >> docs/features/x.feature'
commit 0 "allows a docs: commit that changes a feature file"  "docs(features): x"      'echo more >> docs/features/x.feature'
commit 0 "allows a test: commit that removes @wip"            "test: x, red"           'echo more >> docs/features/x.feature'
guard_cmd_staged() { stage "$REPO" "$1"; guard_cmd "$2" "$3" "$4" "$REPO"; }
guard_cmd_staged 'echo more >> docs/features/x.feature' 2 "refuses an untyped commit that changes a feature file" "git commit -m 'x'"
guard_cmd_staged 'echo more >> docs/features/x.feature; echo "feat: x" > "$BASE/msg"' 2 "refuses a feat: -F file commit that changes a feature file" "git commit -F '$BASE/msg'"
guard_cmd_staged 'echo more >> docs/features/x.feature; echo "test: x" > "$BASE/msg"' 0 "allows a test: -F file commit that changes a feature file" "git commit -F '$BASE/msg'"
commit 2 "refuses a commit that changes an applied migration" "fix(db): x"             'echo more >> packages/db/migrations/0001_init.sql'
commit 0 "allows a commit that adds a migration"              "feat(db): x"            'echo "select 2;" > packages/db/migrations/0002_x.sql'
commit 2 "refuses a commit that adds a drizzle-orm import to an app" "feat: x"         "echo 'import { eq } from \"drizzle-orm\";' > apps/dashboard/x.ts"

# Commits behind git global options get the full checks
FEATURE='echo more >> docs/features/x.feature'
MIGRATION='echo more >> packages/db/migrations/0001_init.sql'
stage "$REPO" "$FEATURE"; guard_cmd 2 "refuses a feat: commit after git -c"        'git -c user.name=x commit -m "feat: x"' "$REPO"
stage "$REPO" "$FEATURE"; guard_cmd 2 "refuses a feat: commit after git --no-pager" 'git --no-pager commit -m "feat: x"' "$REPO"
stage "$REPO" "$FEATURE"; guard_cmd 2 "refuses a feat: commit after git -c and -C"  "git -c a=b -C '$REPO' commit -m 'feat: x'" "$LANES"

# Commits in another worktree are checked there, not in the session's cwd
stage "$WT" "$FEATURE";   guard_cmd 2 "refuses a feat: commit changing a feature file via cd <wt> &&" "cd '$WT' && git commit -m 'feat: x'" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 2 "refuses a feat: commit changing a feature file via cd <wt>;"   "cd $WT; git add -A; git commit -m 'feat: x'" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 2 "refuses a feat: commit changing a feature file via git -C <wt>" "git -C \"$WT\" commit -m 'feat: x'" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 2 "refuses a feat: commit changing a feature file via a relative cd" "cd ../../$(basename "$LANES")/lane-7 && git commit -m 'feat: x'" "$REPO/docs"
stage "$WT" "$FEATURE";   guard_cmd 2 "refuses a feat: commit changing a feature file via lane.sh exec" "scripts/lane.sh exec 7 -- git commit -m 'feat: x'" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 2 "refuses a feat: commit via bash lane.sh exec after cd" "cd '$REPO' && bash scripts/lane.sh exec 7 -- git commit -m 'feat: x'" "$LANES"
stage "$WT" "$MIGRATION"; guard_cmd 2 "refuses a commit changing an applied migration via cd <wt> &&" "cd '$WT' && git commit -m 'fix(db): x'" "$REPO"
stage "$WT" "$MIGRATION"; guard_cmd 2 "refuses a commit changing an applied migration via git -C <wt>" "git -C '$WT' commit -m 'fix(db): x'" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 0 "allows a docs: commit changing a feature file in a worktree" "cd '$WT' && git commit -m 'docs(features): x'" "$REPO"
stage "$REPO" "$FEATURE"; guard_cmd 0 "checks the worktree, not the session's checkout" "git -C '$WT' commit -m 'feat: x'" "$REPO"
stage "$REPO" "$FEATURE"; guard_cmd 0 "checks the lane, not the session's checkout" "scripts/lane.sh exec 7 -- git commit -m 'feat: x'" "$REPO"

# The resolver fails closed: a directory it can't resolve to a literal path is refused, not skipped
DOCS='git commit -m "docs: x"'
stage "$REPO" true; guard_cmd 2 "refuses a cd to a directory that doesn't exist"   "cd /nonexistent-084; $DOCS" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses cd -"                                     "cd - && $DOCS" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a cd to a variable"                       "cd \$PWD && $DOCS" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses git -C with a command substitution"       "git -C \"\$(pwd)\" commit -m 'docs: x'" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses git -C with backticks"                    "git -C \`pwd\` commit -m 'docs: x'" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a cd to an escaped-space path"            "cd /tmp/a\\ b && $DOCS" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a cd to ~user"                            "cd ~someone && $DOCS" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a git -C that doesn't exist"              "git -C /nonexistent-084 commit -m 'docs: x'" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a cd in a subshell"                       "(cd '$WT' && $DOCS)" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a cd that isn't leading"                  "pnpm lint && cd '$WT' && $DOCS" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses cd <dir> || exit; git commit"             "cd '$WT' || exit; $DOCS" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses pushd"                                    "pushd '$WT' && $DOCS" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses GIT_DIR="                                 "GIT_DIR='$WT/.git' $DOCS" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses git --git-dir"                            "git --git-dir='$REPO/.git' commit -m 'docs: x'" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses git --work-tree"                          "git --work-tree '$WT' commit -m 'docs: x'" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a lane.sh exec that isn't leading"        "pnpm lint && scripts/lane.sh exec 7 -- $DOCS" "$REPO"

# One commit per command, never behind a shell, eval or env -C (re-review)
stage "$REPO" true; guard_cmd 2 "refuses a cd after a quoted git commit"           "echo \"git commit\" && cd '$WT' && $DOCS" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses two commits in one command"               "git commit -m 'docs: a' && git commit -m 'docs: b'" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a commit behind bash -c"                  "bash -c \"git commit -m 'docs: x'\"" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a commit behind sh -c"                    "sh -c 'cd $WT && git commit -m docs:x'" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a commit behind eval"                     "eval \"git commit -m 'docs: x'\"" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a commit behind env -C"                   "env -C '$WT' $DOCS" "$REPO"
stage "$REPO" true; guard_cmd 2 "refuses a commit in a heredoc fed to bash"        "bash <<'EOF'
$DOCS
EOF" "$REPO"
stage "$REPO" true; guard_cmd 0 "allows git commit and cd quoted in another command" "gh pr create --title x --body \"cd x and git commit\"" "$REPO"
stage "$REPO" true; guard_cmd 0 "allows git commit and cd quoted in the message"   "git commit -m 'docs: git commit after cd x'" "$REPO"
stage "$REPO" true; guard_cmd 0 "allows env with variables before git commit"      "env FOO=1 $DOCS" "$REPO"
stage "$WT" "$FEATURE"; guard_cmd 0 "allows a heredoc message mentioning git commit, bash -c and eval" "git -C '$WT' commit -q -F - <<'EOF'
docs: x

git commit; bash -c y; eval z; cd w
EOF" "$REPO"

# ... and the normal flows still pass, including the agents' "$(scripts/lane.sh path <n>)"
stage "$WT" "$FEATURE";   guard_cmd 2 "resolves git -C \"\$(scripts/lane.sh path n)\" to the lane" "git -C \"\$(scripts/lane.sh path 7)\" commit -m 'feat: x'" "$REPO"
stage "$REPO" "$FEATURE"; guard_cmd 0 "checks \$(scripts/lane.sh path n), not the session's checkout" "git -C \"\$(scripts/lane.sh path 7)\" commit -m 'feat: x'" "$REPO"
stage "$REPO" "$FEATURE"; guard_cmd 0 "resolves cd \$(./scripts/lane.sh path n)" "cd \$(./scripts/lane.sh path 7) && git commit -m 'feat: x'" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 0 "allows a docs: commit via lane.sh exec" "scripts/lane.sh exec 7 -- $DOCS" "$REPO"
stage "$REPO" "$FEATURE"; guard_cmd 0 "allows a docs: commit in the cwd" "$DOCS" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 0 "allows git add and commit after cd <wt>" "cd '$WT' && git add -A && $DOCS" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 0 "allows a heredoc message that mentions cd and --git-dir" "git -C '$WT' commit -q -F - <<'EOF'
docs: x

cd somewhere; pushd there; GIT_DIR=x --git-dir y
EOF" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 0 "allows cd and pushd in the message"  "git -C '$WT' commit -m 'docs: cd and pushd, GIT_DIR=x'" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 0 "allows a commit whose message mentions setup.sh infra" "cd '$WT' && git commit -m 'docs: bash scripts/setup.sh infra, then setup.sh infra-push'" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 0 "allows a heredoc message that mentions setup.sh infra" "git -C '$WT' commit -q -F - <<'EOF'
docs: x

Run bash scripts/setup.sh infra; then ./scripts/setup.sh infra-push.
EOF" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 2 "refuses setup.sh infra after a commit"  "cd '$WT' && git commit -m 'docs: x' && bash scripts/setup.sh infra" "$REPO"
# A heredoc as the commit message (-m "$(cat <<'EOF' … EOF)") is a message, not a run (QA); a line in it that is
# a refused command on its own still counts
MSG="docs: setup.sh infra and infra-push (task 112)

Fill the setup.sh infra and infra-push arms; bash -c and eval aren't used.
- \`bash scripts/setup.sh infra\` pulls the config; \`setup.sh infra-push\` stores it.
Run bash scripts/setup.sh infra on a second machine, then git commit as usual.

Co-Authored-By: x <x@example.com>"
stage "$WT" "$FEATURE";   guard_cmd 0 "allows a \$(cat <<'EOF') commit message that mentions setup.sh infra" "cd '$WT' && git commit -m \"\$(cat <<'EOF'
$MSG
EOF
)\"" "$REPO"
stage "$WT" "$FEATURE";   guard_cmd 2 "refuses a \$(cat <<'EOF') commit message with a --no-verify commit line" "cd '$WT' && git commit -m \"\$(cat <<'EOF'
$MSG
git commit --no-verify -m 'docs: y'
EOF
)\"" "$REPO"

# The lint/typecheck gate runs only for commits in the guard's own project (task 115): its main checkout, a lane
# worktree, a repository sharing its git dir, or one with any of its remote URLs. A fake pnpm first on PATH records
# whether it ran. The guard's repository is a fixture holding a committed copy of guard.sh, so these cases don't
# depend on the checkout running them.
GB="$(mktemp -d)" || exit 1; GB="$(cd "$GB" && pwd -P)" || exit 1
{ [ -d "$GB" ] && [ "$GB" != "$PWD" ]; } || { echo "bad temp dir: $GB" >&2; exit 1; }
trap 'rm -rf "$LINK_DIR" "${BASE:-}" "$GB"' EXIT
FAKEBIN="$GB/bin"; PNPM_LOG="$GB/pnpm.log"; mkdir -p "$FAKEBIN"
cat > "$FAKEBIN/pnpm" <<'EOF'
#!/bin/sh
echo "$*" >> "$PNPM_LOG"
[ -n "${FAKE_PNPM_OUT:-}" ] && echo "$FAKE_PNPM_OUT" >&2
exit "${FAKE_PNPM_EXIT:-0}"
EOF
chmod +x "$FAKEBIN/pnpm"
newrepo() { # dir: a repository with one commit
  mkdir -p "$1" && git -C "$1" init -q -b main && git -C "$1" config user.email t@example.com &&
    git -C "$1" config user.name t && echo "# x" > "$1/README.md" && git -C "$1" add -A && git -C "$1" commit -qm init
}
GP="$GB/proj"; newrepo "$GP"
mkdir -p "$GP/.claude/hooks" && cp "$GUARD" "$GP/.claude/hooks/guard.sh" && git -C "$GP" add -A && git -C "$GP" commit -qm guard
git -C "$GP" remote add origin "git@github.com:Example/Proj.git"
PGUARD="$GP/.claude/hooks/guard.sh"
GLANE="$GB/proj-lanes/lane-3"; git -C "$GP" worktree add -q -b lane-3 "$GLANE" main
ln -s "$GP" "$GB/projlink"
OTHER="$GB/notes"; newrepo "$OTHER"                                                  # another repository, no remote
NAMED="$GB/x/mng-projects"; newrepo "$NAMED"; git -C "$NAMED" remote add origin "https://github.com/someone/mng-projects.git"
NAMED2="$GB/y/proj"; newrepo "$NAMED2"                                               # named like the guard's repo
CL_HTTPS="$GB/clone-https"; newrepo "$CL_HTTPS"; git -C "$CL_HTTPS" remote add origin "https://github.com/example/proj"
CL_UP="$GB/clone-upstream"; newrepo "$CL_UP"; git -C "$CL_UP" remote add origin "https://github.com/someone/else.git"
git -C "$CL_UP" remote add upstream "ssh://git@GitHub.com/example/proj.git/"
CL_PUSH="$GB/clone-push"; newrepo "$CL_PUSH"; git -C "$CL_PUSH" remote add origin "https://github.com/someone/else.git"
git -C "$CL_PUSH" remote set-url --add --push origin "https://github.com/example/proj.git"
GITFILE="$GB/gitfile"; mkdir -p "$GITFILE"; echo "gitdir: $GP/.git" > "$GITFILE/.git"   # shares the guard repo's git dir
GITLINK="$GB/gitlink"; mkdir -p "$GITLINK"; ln -s "$GP/.git" "$GITLINK/.git"
NOREPO="$GB/norepo"; mkdir -p "$NOREPO"; cp "$GUARD" "$NOREPO/guard.sh"            # a guard copy outside any repository
gate() { # want-exit, want-lint (0|1), name, command, cwd, [pnpm exit], [guard]
  local want="$1" lint="$2" name="$3" out code ran=0
  rm -f "$PNPM_LOG"
  out="$(jq -nc --arg c "$4" --arg cwd "$5" '{tool_name:"Bash", tool_input:{command:$c}, cwd:$cwd}' \
    | (unset GUARD_SKIP_CHECKS; PATH="$FAKEBIN:$PATH" PNPM_LOG="$PNPM_LOG" FAKE_PNPM_EXIT="${6:-0}" \
        GUARD_BASE_REF=main bash "${7:-$PGUARD}") 2>&1)"; code=$?
  [ -s "$PNPM_LOG" ] && ran=1
  if [ "$code" = "$want" ] && [ "$ran" = "$lint" ]; then pass=$((pass+1)); echo "ok   - $name"
  else fail=$((fail+1)); echo "FAIL - $name (exit $code, want $want; lint ran $ran, want $lint) $out"; fi
}
D="git commit -m 'docs: x'"
# Another repository: no gate, from its own cwd or from the project's
gate 0 0 "skips lint in another repository without package.json"      "$D" "$OTHER"
gate 0 0 "skips lint via cd <other> && from the project's cwd"         "cd '$OTHER' && $D" "$GP"
gate 0 0 "skips lint via git -C <other> from the project's cwd"        "git -C '$OTHER' commit -m 'docs: x'" "$GP"
gate 0 0 "skips lint in a repository named mng-projects with another remote" "$D" "$NAMED"
gate 0 0 "skips lint in a repository named like the guard's own"      "$D" "$NAMED2"
# The guard's own repository and its lanes: the gate runs
gate 0 1 "runs lint in the guard's repository"                         "$D" "$GP"
gate 2 1 "refuses a commit in the guard's repository when lint fails"  "$D" "$GP" 1
gate 2 1 "runs lint in a subdirectory of the guard's repository"       "$D" "$GP/.claude" 1
gate 2 1 "runs lint via a symlinked path to the guard's repository"    "cd '$GB/projlink' && $D" "$OTHER" 1
gate 2 1 "runs lint in a lane via cd <lane> &&"                        "cd '$GLANE' && $D" "$OTHER" 1
gate 2 1 "runs lint in a lane via lane.sh exec"                        "scripts/lane.sh exec 3 -- $D" "$GP" 1
gate 2 1 "runs lint in a lane via git -C \$(scripts/lane.sh path n)"   "git -C \"\$(scripts/lane.sh path 3)\" commit -m 'docs: x'" "$GP" 1
gate 2 1 "runs lint in a lane as the session's cwd"                    "$D" "$GLANE" 1
gate 2 1 "runs lint from a lane's copy of the guard"                   "$D" "$GP" 1 "$GLANE/.claude/hooks/guard.sh"
# Repositories that pretend to be this project get the gate
gate 2 1 "runs lint in a clone whose origin is the project's (https, no .git)" "$D" "$CL_HTTPS" 1
gate 0 1 "allows that clone's commit when lint passes"                 "$D" "$CL_HTTPS"
gate 2 1 "runs lint with the project's URL on upstream (ssh://, .git/)" "$D" "$CL_UP" 1
gate 2 1 "runs lint with the project's URL as a push URL"              "$D" "$CL_PUSH" 1
# ... in every spelling of the URL: a port, a / after the scp colon, doubled slashes, www. (security review SUP-2)
i=0
for u in "https://github.com:443/example/proj.git" "ssh://git@github.com:22/example/proj" "git@github.com:/example/proj.git" \
  "https://www.github.com/example/proj" "https://github.com//example//proj/" "git@www.github.com:example/proj" \
  "ssh://git@ssh.github.com:443/example/proj.git" "git@github.com.:example/proj"; do
  i=$((i+1)); r="$GB/url-$i"; newrepo "$r"; git -C "$r" remote add origin "$u"
  gate 2 1 "runs lint in a clone whose origin is $u"                   "$D" "$r" 1
done
gate 2 1 "runs lint where .git is a file pointing at the project's git dir" "$D" "$GITFILE" 1
gate 2 1 "runs lint where .git links to the project's git dir"         "$D" "$GITLINK" 1
gate 2 1 "runs lint via git -C <gitfile dir> from another repository"  "git -C '$GITFILE' commit -m 'docs: x'" "$OTHER" 1
# Every other commit check still applies in another repository
gate 2 0 "refuses --no-verify in another repository"                   "git commit --no-verify -m 'docs: x'" "$OTHER"
gate 2 0 "refuses -nm in another repository"                           "git commit -nm 'docs: x'" "$OTHER"
gate 2 0 "refuses two commits in another repository"                   "$D && git commit -m 'docs: y'" "$OTHER"
gate 2 0 "refuses a commit behind bash -c in another repository"       "bash -c \"$D\"" "$OTHER"
gate 2 0 "refuses an unresolvable cd to another repository"            "cd \"\$X\" && $D" "$GP"
gate 2 0 "refuses GIT_COMMON_DIR= pointing at the project from another repository" "cd '$OTHER' && GIT_COMMON_DIR='$GP/.git' $D" "$GP"
gate 2 0 "refuses export GIT_COMMON_DIR= before a commit"              "export GIT_COMMON_DIR='$GP/.git'; $D" "$OTHER"
# Before a commit only a leading literal cd and git add may run (security review SUP-1): anything else could point
# the commit at this project behind the guard's back
ln -s "$OTHER" "$GB/olink"
for c in "export \"GIT_DIR=$GP/.git\" && $D" "export GIT_D''IR='$GP/.git'; $D" "export GIT_\\DIR=$GP/.git; $D" \
  "V=GIT_DIR; export \$V=$GP/.git; $D" ". '$GB/env.sh' && $D" "source '$GB/env.sh'; $D" \
  "declare -x \"GIT_COMMON_DIR=$GP/.git\"; $D" "typeset -x GIT_DIR=$GP/.git; $D" "FOO=1; $D" \
  "ln -sfn '$GP' '$GB/olink' && git -C '$GB/olink' commit -m 'docs: x'" "rm -rf .git && ln -s '$GP/.git' .git && $D" \
  "mv .git .old && $D" "(export GIT_DIR=$GP/.git); $D" "git add -A && export GIT_DIR=$GP/.git && $D" \
  "env \"GIT_DIR=$GP/.git\" $D" "env GIT_D''IR=$GP/.git $D" "git add \$(ln -s a b) && $D" "git add \"\$(id)\" && $D" \
  "git add x > .git/HEAD && $D" "git add x | true; $D" "true && $D" "/usr/bin/env GIT_DIR=$GP/.git $D"; do
  gate 2 0 "refuses before a commit: $c"                               "$c" "$OTHER"
done
gate 2 0 "refuses git add through lane.sh exec before a commit"        "scripts/lane.sh exec 3 -- git add -A && $D" "$GP"
# After lane.sh exec the commit must be the exec's own command: one chained after it runs in the cwd, not the lane
for c in "scripts/lane.sh exec 3 -- 
$D" "scripts/lane.sh exec 3 -- true && $D" "scripts/lane.sh exec 3 -- true; $D" "scripts/lane.sh exec 3 -- pnpm lint && $D" \
  "scripts/lane.sh exec 3 --
$D" "scripts/lane.sh exec 3 -- FOO=1
$D" "scripts/lane.sh exec 3 -- env
$D" "FOO=1
$D" "pnpm lint && $D"; do
  gate 2 0 "refuses a commit chained after: $(printf '%s' "$c" | tr '\n' '/')" "$c" "$GP"
done
gate 2 1 "runs lint for lane.sh exec -- env FOO=1 git commit"          "scripts/lane.sh exec 3 -- env FOO=1 $D" "$GP" 1
gate 2 1 "runs lint for lane.sh exec -- a heredoc message"             "scripts/lane.sh exec 3 -- git commit -m \"\$(cat <<'EOF'
docs: x
EOF
)\"" "$GP" 1
# ... and the usual flows still pass
MSGH="git commit -m \"\$(cat <<'EOF'
docs: x

Body; export GIT_DIR=y, ln -s, source z.

Co-Authored-By: x <x@example.com>
EOF
)\""
gate 0 0 "allows cd <other> && git add && git commit"                  "cd '$OTHER' && git add README.md && $D" "$GP"
gate 0 0 "allows cd <other> && git add && a heredoc message"           "cd '$OTHER' && git add -A && $MSGH" "$GP"
gate 0 0 "allows cd <other> && a heredoc message"                      "cd '$OTHER' && $MSGH" "$GP"
gate 0 0 "allows git -C <other> add && git -C <other> commit"          "git -C '$OTHER' add -A && git -C '$OTHER' commit -m 'docs: x'" "$GP"
gate 0 0 "allows git add a b;git commit"                               "git add a b;$D" "$OTHER"
gate 0 0 "allows env with a variable before git commit"                "env FOO=1 $D" "$OTHER"
gate 0 1 "runs lint for cd <project> && git add && a heredoc message"  "cd '$GP' && git add -A && $MSGH" "$OTHER"

# Inside or alongside the commit (security re-review SUP-3): no | or single & next to it, no $(…), backticks, <(…)
# or >(…) in its words except the -m "$(cat <<'EOF' … EOF )" message form, no heredoc with an unquoted delimiter
Q="'"
HM="\"\$(cat <<'EOF'
docs: x

Body with \$(not run) and \`not run\`.
EOF
)\""
for c in "git commit -m \"\$(rm -rf .git; ln -s $GP/.git .git; echo x)\"" \
  "git commit -m $HM --author=\"\$(id -un) <a@example.com>\"" \
  "git commit -F - <<EOF
docs: \$(id)
EOF" "git commit -F - <<-EOF
docs: x
EOF" "git commit -m \"\$(cat <<EOF
docs: x
EOF
)\"" "git commit -m \"\$(cat <<'EOF'
docs: x
EOF
); rm x\"" "git commit -m x | { cat; }" "git commit -m x |& cat" "git commit -m x & rm -rf y; wait" \
  "git commit -F <(echo docs: x)" "git commit -m x -F >(cat)" "git commit -m \`id\`" "git commit -m \"docs: \$(id)\"" \
  "git commit -m docs:x \$(id)"; do
  gate 2 0 "refuses in or next to a commit: $(printf '%s' "$c" | tr '\n' '/')" "$c" "$OTHER"
done
gate 0 0 "allows -q and a \$(cat <<'EOF') message"                     "git commit -q -m $HM" "$OTHER"
gate 0 0 "allows two \$(cat <<'EOF') messages"                         "git commit -m $HM -q -m $HM" "$OTHER"
gate 0 0 "allows a \$(cat <<\"EOF\") message"                          "git commit -m \"\$(cat <<\"EOF\"
docs: x
EOF
)\"" "$OTHER"
gate 0 0 "allows -F - <<'EOF' with \$(…) in the body"                  "git commit -F - <<'EOF'
docs: \$(id) and \`id\`
EOF" "$OTHER"
gate 0 0 "allows \$(…), backticks and << in a single-quoted message"   "git commit -m 'docs: \$(a), \`b\` and a << b'" "$OTHER"
gate 0 0 "allows a variable in the message"                            "git commit -m \"docs: \$USER\"" "$OTHER"
gate 0 0 "allows && | after the commit"                                "$D && git log -1 | cat" "$OTHER"
gate 0 0 "allows || after the commit"                                  "$D || true" "$OTHER"
# A lane directory that isn't a git worktree is refused, not skipped
mkdir -p "$GB/proj-lanes/lane-4"
gate 2 0 "refuses lane.sh exec into a lane that isn't a worktree"      "scripts/lane.sh exec 4 -- $D" "$GP"
gate 2 0 "refuses git -C \$(lane.sh path n) that isn't a worktree"     "git -C \"\$(scripts/lane.sh path 4)\" commit -m 'docs: x'" "$GP"
# A commit check that fails because something isn't installed is named as a setup problem (agent-team-setup 2.1)
setup_msg() { # want-text, name, fake pnpm output
  local out
  out="$(jq -nc --arg c "$D" --arg cwd "$GP" '{tool_name:"Bash", tool_input:{command:$c}, cwd:$cwd}' \
    | (unset GUARD_SKIP_CHECKS; PATH="$FAKEBIN:$PATH" PNPM_LOG="$PNPM_LOG" FAKE_PNPM_EXIT=1 FAKE_PNPM_OUT="$3" \
        GUARD_BASE_REF=main bash "$PGUARD") 2>&1)"
  if grep -qF -- "$1" <<<"$out"; then pass=$((pass+1)); echo "ok   - $2"
  else fail=$((fail+1)); echo "FAIL - $2: no '$1' in: $out"; fi
}
setup_msg "the command 'eslint' isn't available"              "names a missing command as a setup problem"      "sh: eslint: command not found"
setup_msg "the Node module 'typescript' isn't available"      "names a missing Node module as a setup problem"  "Error: Cannot find module 'typescript'"
setup_msg "must pass before any commit"                       "reports an ordinary lint failure as a failure"   "src/x.ts: 3 problems"
# Without jq the guard refuses everything, and says why
NOJQ="$GB/no-jq"; mkdir -p "$NOJQ"
out="$(echo '{"tool_name":"Edit"}' | PATH="$NOJQ" "$BASH" "$GUARD" 2>&1)"; code=$?
if [ "$code" = 2 ] && grep -q "jq isn't installed" <<<"$out"; then pass=$((pass+1)); echo "ok   - refuses everything when jq is missing"
else fail=$((fail+1)); echo "FAIL - refuses everything when jq is missing (exit $code) $out"; fi
# Fail closed: a guard that can't tell its own repository runs the gate
gate 2 1 "runs lint when the guard isn't in a repository"              "$D" "$OTHER" 1 "$NOREPO/guard.sh"
gate 0 1 "allows that commit when lint passes"                         "$D" "$OTHER" 0 "$NOREPO/guard.sh"

echo; echo "$pass passed, $fail failed"
[ "$fail" = 0 ]
