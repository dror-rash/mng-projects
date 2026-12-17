#!/usr/bin/env bash
# The verdict of CI's `e2e` gate job (task 138): the check the merge rule reads. It passes only when the change
# detection succeeded and every needed job succeeded; a skipped job is fine only on a docs-only pull request (the
# detection says so, and it never does for a push). A failed, cancelled or skipped job otherwise fails the gate.
# Usage: infra/scripts/ci-e2e-gate.sh <changes job result> <docs_only> <job>=<result>...
set -u
changes="${1:-}"; docs_only="${2:-}"; shift 2 || true
ok=1
if [ "$changes" != success ]; then
  echo "::error title=e2e::the change detection job ended with '${changes:-nothing}'"; ok=0
fi
[ "$#" -gt 0 ] || { echo "::error title=e2e::no jobs to check"; ok=0; }
for pair in "$@"; do
  job="${pair%%=*}"; result="${pair#*=}"
  case "$result" in
    success) echo "$job: success" ;;
    skipped)
      if [ "$changes" = success ] && [ "$docs_only" = true ]; then echo "$job: skipped (docs-only change)"
      else echo "::error title=e2e::$job was skipped, and this isn't a docs-only pull request"; ok=0; fi ;;
    *) echo "::error title=e2e::$job ended with '${result:-nothing}'"; ok=0 ;;
  esac
done
[ "$ok" -eq 1 ]
