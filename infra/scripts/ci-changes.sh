#!/usr/bin/env bash
# What a CI run must cover (task 138). Prints, and appends to $GITHUB_OUTPUT when set:
#   docs_only=true  a pull request whose every changed file is under docs/ but not docs/features/ (feature files are
#                   e2e inputs): the heavy jobs skip. No test reads docs/ outside docs/features/.
#   scripts=true    the change touches an input of verify's script tests (SCRIPT_INPUTS below): they run.
# Pushes (main) always run everything. So does anything unexpected (not the PR's merge commit, an empty diff, a git
# error): a wrong guess only runs more.
# Usage: infra/scripts/ci-changes.sh <event_name>, in a checkout of the PR's merge commit with its first parent
# (the base) in the clone (actions/checkout with fetch-depth: 2).
set -uo pipefail

# Paths (prefixes ending in /, or exact files) that verify's script tests read.
SCRIPT_INPUTS=(scripts/ infra/ .github/ .claude/ packages/storage/ docker-compose.yml package.json Dockerfile .dockerignore
  .nvmrc .env.example .gitignore e2e/playwright.config.ts)

docs_only=false
scripts=true
if [ "${1:-}" = pull_request ] && [ "$(git rev-list --parents -n 1 HEAD 2>/dev/null | wc -w)" -eq 3 ]; then
  # The merge commit's first parent is the base it was merged into; -z keeps unusual names unquoted.
  if files="$(git -c core.quotePath=false diff --name-only --no-renames -z HEAD^1 HEAD | tr '\0' '\n')" &&
    [ -n "$files" ]; then
    docs_only=true
    scripts=false
    while IFS= read -r f; do
      case "$f" in docs/features/*) docs_only=false ;; docs/*) ;; *) docs_only=false ;; esac
      for p in "${SCRIPT_INPUTS[@]}"; do
        case "$p" in
          */) case "$f" in "$p"*) scripts=true ;; esac ;;
          *) [ "$f" = "$p" ] && scripts=true ;;
        esac
      done
    done <<<"$files"
  fi
fi

echo "docs_only=$docs_only"
echo "scripts=$scripts"
if [ -n "${GITHUB_OUTPUT:-}" ]; then
  { echo "docs_only=$docs_only"; echo "scripts=$scripts"; } >>"$GITHUB_OUTPUT"
fi
