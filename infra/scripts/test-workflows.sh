#!/usr/bin/env bash
# Invariants of the workflows and the image build that a review could miss.
# 1) deploy.yml's "Seed demo data" step (task 076): main pushes only, never blocks the deploy, after the shell is
#    deployed, the secret tested in the shell, the email and password masked before use, DATABASE_URL only in the
#    seed's environment, one connection.
# 2) Build hygiene (task 078): the image build gets tracked files only and no intermediate layers are cached;
#    every action is pinned to a commit SHA, the Node image to a digest, turbo to the lockfile, and the
#    cloud-sql-proxy download is checked against its sha256 (also run against a file with the wrong hash).
# 3) CI security checks (task 082): every workflow has a top-level permissions: (ci.yml: contents: read), the
#    security job runs the dependency audit and the gitleaks scan of the PR's commits (base..head) or the pushed
#    commits on main, gitleaks is pinned by version and sha256, and deploy.yml skips Dependabot pull requests
#    (no secrets or OIDC token there) but never a push to main, and so does preview-cleanup.yml; ci.yml cancels
#    only PR runs and drops checkout credentials; every Dependabot ecosystem has a cooldown.
# 4) Workload Identity (task 083): the provider's deploy_target mapping gives deployer-main only to deploy.yml on a
#    push to main and deployer-preview only to deploy.yml or preview-cleanup.yml on a pull_request (evaluated by
#    wif-deploy-target.mjs for sample token claims).
# 5) Storage CORS (task 085): every header a signed upload sends (createUploadUrl in packages/storage) is allowed
#    by the buckets' CORS (infra/storage.tf) and by fake-gcs-server in docker-compose.yml and ci.yml; otherwise
#    the browser's preflight is refused and uploads break.
# 6) The e2e gate (task 138): ci.yml's `e2e` job runs whatever happened to the shards and the db job, and passes
#    only if each succeeded (skipped only on a docs-only PR; infra/scripts/ci-e2e-gate.sh).
# 7) Image sources (task 146): no image comes from Docker Hub but a short exception list, Postgres comes from ECR
#    Public's mirror by digest, and ci.yml and docker-compose.yml run the same Postgres and fake-gcs-server images.
# Text checks on the repository files (no YAML parser needed). Probes at the end run the checks on a copy with
# one change each and expect the matching check to fail. Run: bash infra/scripts/test-workflows.sh
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WF="$ROOT/.github/workflows/deploy.yml"

# The step's lines: from its "- name:" to the next step at the same indent.
STEP="$(awk '
  /^      - / { inside = ($0 ~ /^      - name: Seed demo data$/) }
  /^[^ ]/     { inside = 0 }
  inside
' "$WF")"

pass=0; fail=0
check() { # name, command...
  local name="$1"; shift
  if "$@" >/dev/null 2>&1; then pass=$((pass+1)); echo "ok   - $name"; else fail=$((fail+1)); echo "FAIL - $name"; fi
}
has() { grep -qE -- "$1" <<<"$STEP"; }
hasnt() { ! grep -qE -- "$1" <<<"$STEP"; }
line_of() { grep -nE -- "$1" <<<"$STEP" | head -1 | cut -d: -f1; }
before() { local a b; a="$(line_of "$1")"; b="$(line_of "$2")"; [ -n "$a" ] && [ -n "$b" ] && [ "$a" -lt "$b" ]; }
# Step order in the whole file.
step_line() { grep -nE -- "^      - name: $1\$" "$WF" | head -1 | cut -d: -f1; }
after_step() { local a b; a="$(step_line "$1")"; b="$(step_line "$2")"; [ -n "$a" ] && [ -n "$b" ] && [ "$a" -gt "$b" ]; }

check "the step exists" test -n "$STEP"
check "runs only on a push to main" has "^        if: github.event_name == 'push' && github.ref == 'refs/heads/main'\$"
check "never blocks the deploy (continue-on-error)" has '^        continue-on-error: true$'
check "has a timeout" has '^        timeout-minutes: 10$'
check "runs after the shell is deployed and checked" after_step "Seed demo data" "Check shell URL"
check "reads DEMO_EMAIL from secrets, not vars" has '^          DEMO_EMAIL: \$\{\{ secrets\.DEMO_EMAIL \}\}$'
check "never names the secret in if: (it can't read secrets)" hasnt '^        if:.*secrets\.'
check "tests DEMO_EMAIL in the shell and skips with a notice" has 'if \[ -z "\$DEMO_EMAIL" \]'
check "masks the email before reading the password" before '::add-mask::\$DEMO_EMAIL' 'gcloud secrets'
check "masks the password right after reading it" before '::add-mask::\$PASSWORD' 'pnpm install'
check "connects as the environment's owner login (no new identity)" has 'DB_MIGRATE_PASSWORD_SECRET'
check "seeds with one connection" has 'DB_POOL_MAX=1 '
check "runs the seed in --deploy mode, silently (no command line with the email)" \
  has 'pnpm --silent --filter @repo/dashboard seed:demo --deploy --email "\$email"'
# Task 131: the smoke check's test account is seeded too, its email masked before anything else prints.
check "reads SMOKE_EMAIL from secrets, not vars" has '^          SMOKE_EMAIL: \$\{\{ secrets\.SMOKE_EMAIL \}\}$'
check "seeds the demo and the smoke accounts" has '^ +seed demo "\$DEMO_EMAIL"$'
check "... and the smoke account" has '^ +seed smoke "\$SMOKE_EMAIL"$'
check "masks the smoke email before reading the password" before '::add-mask::\$SMOKE_EMAIL' 'gcloud secrets'
check "installs the dashboard itself" has 'pnpm install --frozen-lockfile --filter @repo/dashboard\.\.\.'
check "DATABASE_URL only in the seed command's environment (never exported or echoed)" \
  hasnt '(export +DATABASE_URL|echo .*DATABASE_URL|^ +DATABASE_URL=[^ ]*$)'
check "no shell tracing" hasnt 'set -[a-z]*x'
check "fails with the proxy's log when the proxy doesn't start" \
  has 'fail "The Cloud SQL proxy didn.t start: \$\(tail -c 300 proxy-seed\.log \| oneline\)"'
check "defines oneline before the proxy check uses it" before '^ +oneline\(\) ' 'proxy didn.t start'
check "a skip is a notice" has '::notice title=Demo data::'
check "a refusal or failure is a warning" has '::warning title=Demo data::'

# --- Production smoke check (task 131) ---
# Its own job: test code never runs beside deployer-main's credentials, and the `production` environment (main only)
# keeps SMOKE_PASSWORD out of same-repo PR runs (SEC-61).
SMOKE_JOB="$(awk '/^  smoke:$/ { inside = 1; print; next } /^  [a-z_-]+:$/ { inside = 0 } inside' "$WF")"
in_smoke() { grep -qE -- "$1" <<<"$SMOKE_JOB"; }
not_in_smoke() { ! grep -qE -- "$1" <<<"$SMOKE_JOB"; }
check "smoke: the job exists" test -n "$SMOKE_JOB"
check "smoke: runs after deploy" in_smoke '^    needs: deploy$'
check "smoke: only on a push to main" in_smoke "^    if: github.event_name == 'push' && github.ref == 'refs/heads/main'\$"
check "smoke: in the production environment" in_smoke '^    environment: production$'
check "smoke: reads the repository only" in_smoke '^      contents: read$'
check "smoke: no id-token" not_in_smoke 'id-token'
check "smoke: no GCP auth" not_in_smoke 'google-github-actions'
check "smoke: no traces" in_smoke 'playwright test --workers=1 --trace=off'
check "smoke: only @prod-smoke" in_smoke '^          E2E_TAGS: "@prod-smoke"$'
check "smoke: no uploaded report" not_in_smoke 'upload-artifact'
check "@prod-smoke is left out of every other run" grep -q 'not @prod-smoke' "$ROOT/e2e/playwright.config.ts"

# --- Build hygiene (task 078) ---
WORKFLOWS=("$ROOT"/.github/workflows/*.yml)
DOCKERFILE="$ROOT/Dockerfile"
none_in() { ! grep -qE -- "$1" "${@:2}"; }   # pattern, files...
ignores() { grep -qxF -- "$2" "$ROOT/$1"; }   # file, exact line
for pattern in 'gha-creds-*.json' 'cloud-sql-proxy' '*.log'; do
  check ".dockerignore ignores $pattern" ignores .dockerignore "$pattern"
  check ".gitignore ignores $pattern" ignores .gitignore "$pattern"
done

# Build context: every docker/build-push-action step names exactly `context: ${{ env.BUILD_CONTEXT }}`, and
# BUILD_CONTEXT is the Git URL of the commit the job checked out, defined once and never reassigned.
# (No context at all would be the action's default, which fetches a PR's merge ref by name while it builds.)
BUILD_CONTEXT_LINE='BUILD_CONTEXT: ${{ github.server_url }}/${{ github.repository }}.git#${{ github.sha }}'
build_steps_use_commit_context() {
  local f n=0 out
  for f in "${WORKFLOWS[@]}"; do
    out="$(awk '
      function flush() { if (bp) { steps++; if (nctx != 1 || ctx != "${{ env.BUILD_CONTEXT }}") bad++ } bp = 0; nctx = 0; ctx = "" }
      /^[[:space:]]*- / { flush() }
      /uses:[[:space:]]*["'\'']?docker\/build-push-action@/ { bp = 1 }
      /^[[:space:]]*context:/ { nctx++; ctx = $0; sub(/^[[:space:]]*context:[[:space:]]*/, "", ctx) }
      END { flush(); print steps + 0, bad + 0 }
    ' "$f")"
    [ "${out#* }" -eq 0 ] || return 1
    n=$((n + ${out% *}))
  done
  [ "$n" -gt 0 ]
}
build_context_defined_once() {
  local f defs users=0
  for f in "${WORKFLOWS[@]}"; do
    grep -q 'BUILD_CONTEXT' "$f" || continue
    users=$((users + 1))
    defs="$(grep -E 'BUILD_CONTEXT[[:space:]]*[:=]' "$f")"
    [ "$(grep -c . <<<"$defs")" -eq 1 ] || return 1
    [ "$(sed -E 's/^[[:space:]]+//' <<<"$defs")" = "$BUILD_CONTEXT_LINE" ] || return 1
  done
  [ "$users" -gt 0 ]
}
check "every docker/build-push-action step sets context: \${{ env.BUILD_CONTEXT }}" build_steps_use_commit_context
check "BUILD_CONTEXT is the Git URL of github.sha, defined once and never reassigned" build_context_defined_once
check "no other image build in the workflows (docker build, buildx build/bake, bake-action, gcloud builds)" \
  none_in 'docker[[:space:]]+(image[[:space:]]+)?build([[:space:]]|$)|buildx[[:space:]]+(build|bake)|docker/bake-action|buildctl|gcloud[[:space:]]+builds' \
  "${WORKFLOWS[@]}"

# Every `uses:` (other than a local ./action) names a full commit SHA, with its version in a comment.
all_uses_pinned() {
  ! grep -hE '^[[:space:]]*(- )?uses:' "${WORKFLOWS[@]}" | grep -vE 'uses:[[:space:]]*\./' |
    grep -vqE 'uses: [^@[:space:]]+@[0-9a-f]{40}[[:space:]]+# v[0-9]'
}
check "every uses: is pinned to a 40-hex commit SHA with a # v<version> comment" all_uses_pinned
check "no ad hoc package runs (pnpm dlx, npx, yarn dlx, bunx, pnpm <tool>@<version>) in the Dockerfile or the workflows" \
  none_in '(^|[^[:alnum:]_-])(pnpm[[:space:]]+dlx|npx|yarn[[:space:]]+dlx|bunx)[[:space:]]|pnpm[[:space:]]+(exec[[:space:]]+)?[[:alnum:]._/-]*[[:alnum:]]@[0-9^~v]' \
  "$DOCKERFILE" "${WORKFLOWS[@]}"
check "no build cache exports intermediate layers (mode=max)" none_in 'mode=max' "${WORKFLOWS[@]}"
cache_to_min() { ! grep -hE '^[[:space:]]+cache-to:' "${WORKFLOWS[@]}" | grep -vq 'mode=min'; }
check "every cache-to uses mode=min" cache_to_min
# Every image the Dockerfile pulls (FROM, COPY/RUN --from=) is an earlier stage or pinned by digest.
external_images_by_digest() {
  awk '
    function pinned(img) { return (tolower(img) in stages) || img == "scratch" || img ~ /^[0-9]+$/ || img ~ /@sha256:[0-9a-f]{64}$/ }
    toupper($1) == "FROM" {
      i = 2; while ($i ~ /^--/) i++
      froms++; if (!pinned($i)) bad++
      for (j = i + 1; j < NF; j++) if (toupper($j) == "AS") stages[tolower($(j + 1))] = 1
      next
    }
    { for (j = 1; j <= NF; j++) if ($j ~ /(^|,)--?from=/ || $j ~ /^--mount=.*from=/) {
        img = $j; sub(/.*from=/, "", img); sub(/,.*/, "", img); if (!pinned(img)) bad++ } }
    END { exit (froms == 0 || bad > 0) }
  ' "$DOCKERFILE"
}
check "every external image in the Dockerfile (FROM, --from=) is pinned by digest" external_images_by_digest

# Each download of a pinned tool (curl or wget, any host) is followed by a sha256 check, with no `||` on that line,
# before the file is used (tar, chmod +x). Lines continued with a backslash are joined first.
logical() { perl -0pe 's/\\\n[ \t]*/ /g' "$1"; }
downloads_verified() { # file, tool
  logical "$1" | awk -v tool="$2" '
    /(curl|wget)[[:space:]]/ && index($0, tool) { d[++nd] = NR }
    /sha256sum[[:space:]].*(-c|--check)/ && !/\|\|/ { s[++ns] = NR }
    /chmod[[:space:]].*\+x|(^|[^[:alnum:]_-])tar[[:space:]]/ { c[++nc] = NR }
    END {
      if (nd == 0) exit 1
      for (i = 1; i <= nd; i++) {
        sum = 0; for (j = 1; j <= ns; j++) if (s[j] > d[i]) { sum = s[j]; break }
        if (!sum) exit 1
        for (j = 1; j <= nc; j++) if (c[j] > d[i] && c[j] < sum) exit 1
      }
    }'
}
for tool in cloud-sql-proxy gitleaks; do
  downloads=0
  for f in "${WORKFLOWS[@]}" "$ROOT"/infra/scripts/*.sh "$DOCKERFILE"; do
    case "$(basename "$f")" in test-*.sh) continue ;; esac
    logical "$f" | grep -E '(curl|wget)[[:space:]]' | grep -qF "$tool" || continue
    downloads=$((downloads+1))
    check "${f#"$ROOT"/} checks the $tool sha256 (no ||) after each download, before chmod +x or tar" \
      downloads_verified "$f" "$tool"
  done
  check "the $tool download is found (somewhere to check)" test "$downloads" -gt 0
done
check "the expected cloud-sql-proxy sha256 is a full 64-hex value" \
  grep -rqE '^CLOUD_SQL_PROXY_SHA256="[0-9a-f]{64}"' "$ROOT/infra/scripts"
check "the expected gitleaks sha256 is a full 64-hex value" \
  grep -rqE '^GITLEAKS_SHA256="[0-9a-f]{64}"' "$ROOT/infra/scripts"
check "the workflows never override the proxy's download URL" none_in 'CLOUD_SQL_PROXY_(URL|SHA256)' "${WORKFLOWS[@]}"
check "the workflows never override gitleaks' download URL or hash" none_in 'GITLEAKS_(URL|SHA256)' "${WORKFLOWS[@]}"

# Behaviour, not text: the helper refuses a file that doesn't match the hash, and leaves nothing behind.
helper_rejects_wrong_hash() {
  local tmp out code
  tmp="$(mktemp -d)"; printf 'not the proxy\n' > "$tmp/fake"
  out="$(cd "$tmp" && CLOUD_SQL_PROXY_URL="file://$tmp/fake" bash "$ROOT/infra/scripts/get-cloud-sql-proxy.sh" 2>&1)"; code=$?
  [ ! -e "$tmp/cloud-sql-proxy" ] || code=0
  rm -rf "$tmp"
  [ "$code" -ne 0 ] && grep -q "match its published sha256" <<<"$out"
}
gitleaks_helper_rejects_wrong_hash() {
  local tmp out code
  tmp="$(mktemp -d)"; printf 'not gitleaks\n' > "$tmp/fake"
  out="$(GITLEAKS_URL="file://$tmp/fake" bash "$ROOT/infra/scripts/get-gitleaks.sh" "$tmp" 2>&1)"; code=$?
  [ ! -e "$tmp/gitleaks" ] && [ ! -e "$tmp/gitleaks.tar.gz" ] || code=0
  rm -rf "$tmp"
  [ "$code" -ne 0 ] && grep -q "match its published sha256" <<<"$out"
}
if [ -z "${TEST_WORKFLOWS_PROBE:-}" ]; then
  check "get-cloud-sql-proxy.sh refuses a download with the wrong sha256 (and removes it)" helper_rejects_wrong_hash
  check "get-gitleaks.sh refuses a download with the wrong sha256 (and removes it)" gitleaks_helper_rejects_wrong_hash
fi

# --- CI security checks (task 082) ---
CI="$ROOT/.github/workflows/ci.yml"
for f in "${WORKFLOWS[@]}"; do
  check "${f#"$ROOT"/} has a top-level permissions:" grep -qE '^permissions:' "$f"
done
# The block under a top-level key, without comments and blank lines.
top_block() { awk -v key="$1:" '$0 == key { inside = 1; next } /^[^ #]/ { inside = 0 } inside && !/^[[:space:]]*(#|$)/' "$2"; }
ci_permissions_read_only() { [ "$(top_block permissions "$CI")" = "  contents: read" ]; }
check "ci.yml's top-level permissions are contents: read, nothing else" ci_permissions_read_only
# The security job: from "  security:" to the next job.
JOB="$(awk '/^  [[:alnum:]_-]+:/ { inside = ($0 == "  security:") } /^[^ ]/ { inside = 0 } inside' "$CI")"
job_has() { grep -qE -- "$1" <<<"$JOB"; }
check "ci.yml has a security job" test -n "$JOB"
check "the security job runs the audit of runtime dependencies at high" job_has '^      - run: pnpm audit --prod --audit-level=high$'
check "ci.yml never lets a step fail quietly (no continue-on-error)" none_in 'continue-on-error' "$CI"
check "the security job checks out the whole history (fetch-depth: 0)" job_has '^          fetch-depth: 0$'
check "the security job gets the pinned gitleaks" job_has '^      - run: bash infra/scripts/get-gitleaks.sh "\$RUNNER_TEMP"$'
check "the security job tests the secret scan against a planted fake secret" \
  job_has '^      - run: GITLEAKS="\$RUNNER_TEMP/gitleaks" bash infra/scripts/test-secret-scan.sh$'
check "the scan's base is the PR's base, or the commit before a push" \
  job_has "^          SCAN_BASE: \\$\\{\\{ github.event_name == 'pull_request' && github.event.pull_request.base.sha \\|\\| github.event.before \\}\\}\$"
check "the scan's head is the PR's head, or the pushed commit" \
  job_has "^          SCAN_HEAD: \\$\\{\\{ github.event_name == 'pull_request' && github.event.pull_request.head.sha \\|\\| github.sha \\}\\}\$"
check "the security job scans base..head with the pinned gitleaks" \
  job_has '^        run: GITLEAKS="\$RUNNER_TEMP/gitleaks" bash infra/scripts/scan-secrets.sh "\$SCAN_BASE" "\$SCAN_HEAD"$'
# deploy.yml: fork and Dependabot pull requests get no OIDC token or secrets, so the job skips them; every push to
# main still deploys (the condition's first branch).
DEPLOY_IF="    if: github.event_name != 'pull_request' || (github.event.pull_request.head.repo.full_name == github.repository && github.actor != 'dependabot[bot]')"
check "deploy.yml runs on every push to main and skips fork and Dependabot pull requests" grep -qxF -- "$DEPLOY_IF" "$WF"
# preview-cleanup.yml: Dependabot's runs get no OIDC token either (it only runs on closed same-repo PRs).
CLEANUP="$ROOT/.github/workflows/preview-cleanup.yml"
CLEANUP_IF="    if: github.event.pull_request.head.repo.full_name == github.repository && github.actor != 'dependabot[bot]'"
check "preview-cleanup.yml skips fork PRs and Dependabot runs" grep -qxF -- "$CLEANUP_IF" "$CLEANUP"
# A newer PR push cancels the older run; pushes to main are never cancelled (each push's commits get scanned).
ci_cancels_prs_only() { top_block concurrency "$CI" | grep -qxF '  cancel-in-progress: ${{ github.event_name == '"'"'pull_request'"'"' }}'; }
check "ci.yml cancels in-progress runs on pull requests only" ci_cancels_prs_only
# GitHub also cancels a *pending* run when a newer one joins its group, whatever cancel-in-progress says; so each push
# to main gets its own group (its sha), and a PR's runs share one (its ref).
ci_group_per_main_push() { top_block concurrency "$CI" | grep -qxF '  group: ci-${{ github.event_name == '"'"'pull_request'"'"' && github.ref || github.sha }}'; }
check "ci.yml gives each push to main its own concurrency group" ci_group_per_main_push
# No job in ci.yml needs git credentials after checkout.
ci_checkouts_drop_credentials() {
  awk '
    function flush() { if (co) { n++; if (!pc) bad++ } co = 0; pc = 0 }
    /^      - / { flush() }
    /^  [[:alnum:]_-]+:/ { flush() }
    /uses:[[:space:]]*actions\/checkout@/ { co = 1 }
    /^[[:space:]]+persist-credentials: false$/ { pc = 1 }
    END { flush(); exit (n == 0 || bad > 0) }
  ' "$CI"
}
check "every checkout in ci.yml has persist-credentials: false" ci_checkouts_drop_credentials
# Dependabot waits 3 days after a release before proposing it (a compromised release is usually pulled by then).
DEPENDABOT="$ROOT/.github/dependabot.yml"
dependabot_cooldown_everywhere() {
  local n c
  n="$(grep -cE '^  - package-ecosystem:' "$DEPENDABOT")"
  c="$(grep -cE '^    cooldown:$' "$DEPENDABOT")"
  [ "$n" -gt 0 ] && [ "$c" -eq "$n" ] && [ "$(grep -cE '^      default-days: 3$' "$DEPENDABOT")" -eq "$n" ]
}
check "every Dependabot ecosystem has a 3-day cooldown" dependabot_cooldown_everywhere
# @next/env moves with next: Dependabot never proposes a major of it on its own (task 144, PR #162).
dependabot_ignores_next_env_majors() {
  awk '
    /^  - package-ecosystem:/ { npm = ($0 == "  - package-ecosystem: npm"); ign = 0; ent = 0 }
    !npm { next }
    /^    [a-z-]+:/ { ign = ($0 == "    ignore:"); ent = 0 }
    ign && /^      - / { ent = ($0 ~ /^      - dependency-name: "@next\/env"$/) }
    ign && ent && /^        update-types: \[.*"version-update:semver-major".*\]$/ { ok = 1 }
    END { exit !ok }
  ' "$DEPENDABOT"
}
check "Dependabot ignores semver-major updates of @next/env" dependabot_ignores_next_env_majors
# The e2e gate (task 138), the check the merge rule reads: it runs whatever happened to the jobs it needs
# (if: always()), hands every one's result to ci-e2e-gate.sh, and that fails unless each succeeded; skipped passes
# only on a docs-only PR. Text checks on the job, then the script's verdicts.
GATE_JOB="$(awk '/^  [[:alnum:]_-]+:/ { inside = ($0 == "  e2e:") } /^[^ ]/ { inside = 0 } inside' "$CI")"
e2e_gate_fails_unless_every_needed_job_succeeded() {
  local needs n gate="$ROOT/infra/scripts/ci-e2e-gate.sh"
  grep -qxF '    if: always()' <<<"$GATE_JOB" || return 1
  needs="$(grep -E '^    needs: \[[a-z, _-]+\]$' <<<"$GATE_JOB" | sed -E 's/.*\[//; s/\]//; s/,/ /g')"
  for n in changes playwright db; do grep -qw -- "$n" <<<"$needs" || return 1; done
  # The script is the job's last step and runs always. Its arguments: the changes job's result and docs_only
  # output, then <job>="$VAR" for exactly the other needed jobs, each VAR set to that job's result.
  local last run args want a v
  last="$(awk '/^      - / { s = "" } { s = s $0 "\n" } END { printf "%s", s }' <<<"$GATE_JOB")"
  grep -qxF '        if: always()' <<<"$last" || return 1
  grep -qxF '          CHANGES: ${{ needs.changes.result }}' <<<"$last" || return 1
  grep -qxF '          DOCS_ONLY: ${{ needs.changes.outputs.docs_only }}' <<<"$last" || return 1
  run="$(grep -E '^        run: bash infra/scripts/ci-e2e-gate\.sh "\$CHANGES" "\$DOCS_ONLY"( [a-z_-]+="\$[A-Z_]+")+$' <<<"$last")" ||
    return 1
  args="$(grep -oE '[a-z_-]+="\$[A-Z_]+"' <<<"$run")"
  want="$(tr ' ' '\n' <<<"$needs" | grep -vx changes | grep . | sort)"
  [ "$(sed -E 's/=.*//' <<<"$args" | sort)" = "$want" ] || return 1
  while IFS= read -r a; do
    n="${a%%=*}"; v="${a#*=\"\$}"; v="${v%\"}"
    grep -qxF -- "          $v: \${{ needs.$n.result }}" <<<"$last" || return 1
  done <<<"$args"
  # The verdicts.
  bash "$gate" success false playwright=success db=success || return 1
  bash "$gate" success true playwright=skipped db=skipped || return 1
  local bad
  for bad in "success false playwright=failure db=success" "success false playwright=success db=cancelled" \
    "success false playwright=skipped db=success" "success false playwright=success db=skipped" \
    "success true playwright=failure db=skipped" "success true playwright=skipped db=cancelled" \
    "failure '' playwright=skipped db=skipped" "skipped true playwright=skipped db=skipped" \
    "cancelled false playwright=success db=success" "success false"; do
    eval "bash \"\$gate\" $bad" && return 1
  done
  return 0
}
check "the e2e gate runs even when a needed job fails, is cancelled or is skipped, and fails unless every needed job succeeded (skipped only on a docs-only PR)" \
  e2e_gate_fails_unless_every_needed_job_succeeded
# verify's own checks skip only on a docs-only PR: never on the script-inputs output, a literal, or anything else.
VERIFY_JOB="$(awk '/^  [[:alnum:]_-]+:/ { inside = ($0 == "  verify:") } /^[^ ]/ { inside = 0 } inside' "$CI")"
verify_checks_skip_only_on_docs_only() {
  local cmd step
  grep -qxF '      - id: changes' <<<"$VERIFY_JOB" &&
    grep -qxF '        run: bash infra/scripts/ci-changes.sh "$GITHUB_EVENT_NAME"' <<<"$VERIFY_JOB" || return 1
  for cmd in 'pnpm install --frozen-lockfile' 'pnpm lint' 'pnpm typecheck' 'pnpm test' 'pnpm build-storybook'; do
    step="$(awk -v c="      - run: $cmd" '/^      - / { inside = ($0 == c) } inside' <<<"$VERIFY_JOB")"
    [ -n "$step" ] || return 1
    [ "$(grep -E '^ +if:' <<<"$step")" = "        if: steps.changes.outputs.docs_only != 'true'" ] || return 1
  done
}
check "verify's install, lint, typecheck, tests and Storybook build skip only on a docs-only PR" verify_checks_skip_only_on_docs_only
# The shards: the matrix is 1..N with nothing else, and every shard divides by the matrix's size.
PW_JOB="$(awk '/^  [[:alnum:]_-]+:/ { inside = ($0 == "  playwright:") } /^[^ ]/ { inside = 0 } inside' "$CI")"
shards_cover_the_suite() {
  local list i=0 x
  grep -qxF '    name: playwright (${{ matrix.shard }}/${{ strategy.job-total }})' <<<"$PW_JOB" || return 1
  grep -qxF '      E2E_SHARD: ${{ matrix.shard }}/${{ strategy.job-total }}' <<<"$PW_JOB" || return 1
  grep -qxF '      - run: pnpm test:e2e --shard="$E2E_SHARD"' <<<"$PW_JOB" || return 1
  # The matrix block holds only "shard: [1, 2, ..., N]".
  [ "$(awk '/^      matrix:$/ { inside = 1; next } inside && /^        / { print; next } { inside = 0 }' <<<"$PW_JOB" |
    grep -c .)" -eq 1 ] || return 1
  list="$(grep -E '^        shard: \[[0-9, ]+\]$' <<<"$PW_JOB" | sed -E 's/.*\[//; s/\]//; s/,/ /g')"
  [ -n "$list" ] || return 1
  for x in $list; do i=$((i + 1)); [ "$x" -eq "$i" ] || return 1; done
  [ "$i" -ge 2 ]
}
check "the Playwright shards are 1..N of the matrix's size N, so together they run every scenario" shards_cover_the_suite
# The change detection (ci-changes.sh) on throwaway repositories: a base commit with apps/x.md, a PR commit with the
# given changes, and HEAD on GitHub's merge commit (or on the PR commit itself: "plain").
ci_changes_says() { # expected output on one line, event, merge|plain, changes (a path to write, or mv:<old>:<new>)...
  local want="$1" event="$2" kind="$3" r code; shift 3
  r="$(mktemp -d)"
  (
    set -e; cd "$r"
    g() { git -c user.email=t@example.com -c user.name=t -c commit.gpgsign=false "$@"; }
    g init -q -b main; mkdir apps; echo a > apps/x.md; g add -A; g commit -qm base; g checkout -qb pr
    for f in "$@"; do
      case "$f" in
        mv:*) f="${f#mv:}"; mkdir -p "$(dirname "${f#*:}")"; g mv "${f%%:*}" "${f#*:}" ;;
        *) mkdir -p "$(dirname "$f")"; echo x >> "$f"; g add -- "$f" ;;
      esac
    done
    g commit -qm pr
    if [ "$kind" = merge ]; then g checkout -q --detach main; g merge -q --no-ff -m merge pr; fi
    [ "$(GITHUB_OUTPUT='' bash "$ROOT/infra/scripts/ci-changes.sh" "$event" | tr '\n' ' ')" = "$want " ]
  ); code=$?
  rm -rf "$r"; return "$code"
}
ALL="docs_only=false scripts=true"
# Inside a probe they run only when the probe changed ci-changes.sh (they take a few seconds each time).
if [ -z "${TEST_WORKFLOWS_PROBE:-}" ] || [ -n "${PROBE_CI_CHANGES:-}" ]; then
check "ci-changes: a PR changing only docs/ is docs-only, without script tests" \
  ci_changes_says "docs_only=true scripts=false" pull_request merge docs/tasks/1-x.md docs/PLAN.md
check "ci-changes: a PR changing docs/features/ runs e2e" ci_changes_says "docs_only=false scripts=false" pull_request merge docs/features/a.feature
check "ci-changes: a PR changing a root README.md runs e2e" ci_changes_says "docs_only=false scripts=false" pull_request merge README.md
check "ci-changes: a PR moving a file from apps/ to docs/ runs e2e" \
  ci_changes_says "docs_only=false scripts=false" pull_request merge mv:apps/x.md:docs/x.md
check "ci-changes: a PR changing a script input runs the script tests" ci_changes_says "$ALL" pull_request merge docs/a.md scripts/x.sh
check "ci-changes: a PR changing the root package.json runs the script tests" ci_changes_says "$ALL" pull_request merge package.json
check "ci-changes: a PR changing apps/<x>/package.json doesn't" ci_changes_says "docs_only=false scripts=false" pull_request merge apps/a/package.json
check "ci-changes: a push runs everything (even docs-only)" ci_changes_says "$ALL" push merge docs/PLAN.md
check "ci-changes: a PR whose HEAD isn't a merge commit runs everything" ci_changes_says "$ALL" pull_request plain docs/PLAN.md
fi

# --- Workload Identity: which workflow gets which deployer (task 083) ---
# The provider's deploy_target mapping in infra/main.tf, evaluated for GitHub token claims (wif-deploy-target.mjs).
# The repository is a made-up one: the mapping must take it from var.github_repository.
WIF_REPO="acme/app"
wif_claims() { # event, ref, workflow file (or "-" for no workflow_ref claim), [repository of the workflow_ref],
              # [ref in the workflow_ref, default the ref claim]
  local wr=""
  [ "$3" = "-" ] || wr=",\"workflow_ref\":\"${4:-$WIF_REPO}/.github/workflows/$3@${5:-$2}\""
  printf '{"repository":"%s","event_name":"%s","ref":"%s"%s}' "$WIF_REPO" "$1" "$2" "$wr"
}
deploy_target_is() { # expected, then wif_claims' arguments
  local got
  got="$(node "$ROOT/infra/scripts/wif-deploy-target.mjs" "$WIF_REPO" "$(wif_claims "${@:2}")")" || return 1
  [ "$got" = "$1" ]
}
deploy_target_isnt_a_deployer() { ! deploy_target_is main "$@" && ! deploy_target_is preview "$@"; }
check "WIF: deploy.yml on a push to main gets deployer-main" deploy_target_is main push refs/heads/main deploy.yml
check "WIF: ci.yml on a push to main gets no deployer" deploy_target_is none push refs/heads/main ci.yml
check "WIF: preview-cleanup.yml on a push to main gets no deployer" deploy_target_is none push refs/heads/main preview-cleanup.yml
check "WIF: another workflow file on a push to main gets no deployer" deploy_target_is none push refs/heads/main x-deploy.yml
check "WIF: deploy.yml of another repository's path gets no deployer" deploy_target_is none push refs/heads/main deploy.yml other/app
check "WIF: deploy.yml on a push to another branch gets no deployer" deploy_target_is none push refs/heads/feature deploy.yml
check "WIF: deploy.yml on workflow_dispatch gets no deployer" deploy_target_is none workflow_dispatch refs/heads/main deploy.yml
check "WIF: deploy.yml on a pull_request gets deployer-preview" deploy_target_is preview pull_request refs/pull/7/merge deploy.yml
check "WIF: preview-cleanup.yml on a pull_request gets deployer-preview" \
  deploy_target_is preview pull_request refs/pull/7/merge preview-cleanup.yml
# A workflow file may be named deploy.yml@x.yml: its workflow_ref starts with ".../deploy.yml@" too.
check "WIF: a file named deploy.yml@x.yml on a pull_request gets no deployer" \
  deploy_target_is none pull_request refs/pull/7/merge deploy.yml@x.yml
check "WIF: a file named preview-cleanup.yml@x.yml on a pull_request gets no deployer" \
  deploy_target_is none pull_request refs/pull/7/merge preview-cleanup.yml@x.yml
# The preview rule doesn't tie the workflow_ref's ref to the ref claim (a closed PR's runs may differ).
check "WIF: preview-cleanup.yml on a pull_request with another ref in its workflow_ref gets deployer-preview" \
  deploy_target_is preview pull_request refs/pull/7/merge preview-cleanup.yml "" refs/pull/7/head
check "WIF: ci.yml on a pull_request gets no deployer" deploy_target_is none pull_request refs/pull/7/merge ci.yml
check "WIF: another workflow file on a pull_request gets no deployer" deploy_target_is none pull_request refs/pull/7/merge check.yml
check "WIF: deploy.yml of another repository's path on a pull_request gets no deployer" \
  deploy_target_is none pull_request refs/pull/7/merge deploy.yml other/app
check "WIF: deploy.yml on pull_request_target gets no deployer" deploy_target_is none pull_request_target refs/heads/main deploy.yml
check "WIF: a push to main without a workflow_ref claim gets no deployer" deploy_target_isnt_a_deployer push refs/heads/main -
check "WIF: a pull_request without a workflow_ref claim gets no deployer" deploy_target_isnt_a_deployer pull_request refs/pull/7/merge -
# --- Storage CORS (task 085) ---
# The headers createUploadUrl sends: Content-Type and the keys of its extensionHeaders, lowercased.
upload_headers() {
  { echo content-type
    awk '/const extensionHeaders = \{/ { inside = 1 } inside { print } inside && /\};/ { inside = 0 }' \
      "$ROOT/packages/storage/src/index.ts" | grep -oE '"x-goog-[a-z-]+":' | tr -d '":'
  } | tr '[:upper:]' '[:lower:]' | sort -u
}
# ci.yml starts the server in more than one job (task 138): each one must allow every header. Comments don't count.
ci_cors_lines() { grep -vE '^[[:space:]]*#' "$CI" | grep -oE -- '-cors-headers [^ ]+'; }
ci_cors_headers() { ci_cors_lines | sed -n "${CORS_NTH}p" | awk '{ print $2 }' | tr ',' '\n'; }
every_ci_cors_allows_upload_headers() {
  local n; n="$(ci_cors_lines | grep -c .)"
  [ "$n" -gt 0 ] || return 1
  for CORS_NTH in $(seq "$n"); do allows_upload_headers ci_cors_headers || return 1; done
}
compose_cors_headers() { grep -oE -- '"-cors-headers", "[^"]+"' "$ROOT/docker-compose.yml" | sed -E 's/.*", "//; s/"$//' | tr ',' '\n'; }
tf_cors_headers() { grep -E '^[[:space:]]*files_cors_response_headers[[:space:]]*=' "$ROOT/infra/storage.tf" | grep -oE '"[^"]+"' | tr -d '"'; }
allows_upload_headers() { # list function
  local allowed h n=0
  allowed="$("$1" | tr '[:upper:]' '[:lower:]')"
  for h in $(upload_headers); do
    grep -qxF -- "$h" <<<"$allowed" || return 1
    n=$((n + 1))
  done
  [ "$n" -ge 3 ]   # content-type, x-goog-if-generation-match, x-goog-content-length-range at least
}
check "createUploadUrl's headers are found (content-type and at least two x-goog- headers)" \
  test "$(upload_headers | grep -c .)" -ge 3
check "ci.yml's fake-gcs-server allows every header createUploadUrl sends (in every job)" every_ci_cors_allows_upload_headers
check "docker-compose.yml's fake-gcs-server allows every header createUploadUrl sends" allows_upload_headers compose_cors_headers
check "infra/storage.tf's bucket CORS allows every header createUploadUrl sends" allows_upload_headers tf_cors_headers

# --- Release for the logs (task 141) ---
# deploy-service.sh sets RELEASE on every revision; the Environment step derives it from the commit the run builds
# (GITHUB_SHA, also BUILD_CONTEXT's) and exports it to the later steps, before the first deploy.
ENV_STEP="$(awk '/^      - / { inside = ($0 ~ /^      - name: Environment$/) } /^[^ ]/ { inside = 0 } inside' "$WF")"
check "the Environment step exports RELEASE, the commit's short SHA" \
  grep -qE -- '^ +echo "RELEASE=\$\{GITHUB_SHA::7\}" >> "\$GITHUB_ENV"$' <<<"$ENV_STEP"
release_before_deploy() {
  local r d
  r="$(grep -nE 'RELEASE=\$\{GITHUB_SHA::7\}' "$WF" | head -1 | cut -d: -f1)"
  d="$(grep -nE 'infra/scripts/deploy-service\.sh ' "$WF" | head -1 | cut -d: -f1)"
  [ -n "$r" ] && [ -n "$d" ] && [ "$r" -lt "$d" ]
}
check "RELEASE is set before the first deploy-service.sh" release_before_deploy

# --- Image sources (task 146) ---
# Docker Hub's anonymous rate limit and outages failed whole CI runs, so no image the workflows, docker-compose.yml
# or the Dockerfile pull comes from Docker Hub (a bare name:tag, name/name:tag, docker.io/…, index.docker.io/…,
# registry-1.docker.io/…, any of them with a :port, library/…), except the repositories below, whose publishers push
# to Docker Hub only; those must be pinned by digest. Image references read: image: keys, bare or quoted, in a key
# position (block or flow style, and a folded/literal block scalar's next line), a job's container: <image>
# shorthand (at a job's indent, 4 spaces, which the indentation check holds every workflow to, or after { or , in
# flow style), uses: docker://<image>, driver-opts image=, docker run/create/pull arguments (after docker's global
# options too; split into shell words), each of these read with and without trailing comments; and the
# Dockerfile's FROM, --from= and # syntax= lines. A reference made of a variable can't be told apart, so it fails
# too. Not read (infra/README.md, "Container images"): an image: whose value is on the next plain line, flow
# sequences, YAML explicit keys (? image) and quoted keys with escapes ("im\x61ge"), a "docker \" continued before
# its run/create/pull, other tools (podman, crane, skopeo, buildx --build-context docker-image://) and the images
# inside third-party container actions.
DOCKER_HUB_EXCEPTIONS=(
  # CI's and compose's local storage server. fsouza's release workflow (.github/workflows/docker-push.yml) logs in
  # to Docker Hub only; nothing at ghcr.io/fsouza or public.ecr.aws/fsouza.
  fsouza/fake-gcs-server
  # BuildKit, deploy.yml's docker/setup-buildx-action (docker-container driver, driver-opts: image=). moby's release
  # workflow (.github/workflows/buildkit.yml) pushes to docker.io only.
  moby/buildkit
)
# Prints each image reference in a file, a tab, its Docker Hub repository ("-": another registry; "?": a
# variable; never empty, so read splits the tabs right), a tab, and where it was found (FROM, --from, syntax,
# image:, container:, uses:, image=, docker).
image_refs() {
  perl -MText::ParseWords=shellwords -0777 -ne '
    sub hub { my $r = shift; return "?" if $r =~ /\$/; $r =~ s/\@.*//; my @p = split m{/}, $r; $p[-1] =~ s/:[^:]*$//;
      return "library/$p[0]" if @p == 1;
      (my $host = lc $p[0]) =~ s/:\d+$//;   # docker.io:443/… is still Docker Hub
      if ($host =~ /^(docker\.io|index\.docker\.io|registry-1\.docker\.io|registry\.hub\.docker\.com)$/) {
        shift @p; unshift @p, "library" if @p == 1; return lc join "/", @p }
      return lc join "/", @p if $p[0] !~ /[.:]/ && $p[0] ne "localhost";
      return "-" }
    my @refs;
    if ($ARGV =~ m{(^|/)Dockerfile[^/]*$}) {
      s/\\\n/ /g; my %stages;
      for my $l (split /\n/) {
        # A parser directive names the frontend image (read anywhere, not only at the top: stricter is fine).
        if ($l =~ /^\s*#\s*syntax\s*=\s*(\S+)/i) { push @refs, [$1, "syntax"]; next }
        next if $l =~ /^\s*#/; my @w = split " ", $l; next unless @w;
        if (uc $w[0] eq "FROM") {
          my $i = 1; $i++ while $i < @w && $w[$i] =~ /^--/; my $img = $w[$i] // "";
          push @refs, [$img, "FROM"] unless $stages{lc $img} || $img eq "scratch" || $img eq "";
          for my $j ($i + 1 .. $#w - 1) { $stages{lc $w[$j + 1]} = 1 if uc $w[$j] eq "AS" }
          next;
        }
        for my $w (@w) {
          next unless $w =~ /(^|,)--?from=/ || $w =~ /^--mount=.*from=/;
          (my $img = $w) =~ s/.*from=//; $img =~ s/,.*//;
          push @refs, [$img, "--from"] unless $stages{lc $img} || $img =~ /^\d+$/;
        }
      }
    } else {
      # Whole-line comments go; a trailing " #…" goes too, but it may sit inside a quoted shell string
      # (echo "step #1"; docker pull x), so docker commands are also read from the text with it kept ($kept).
      s/^[ \t]*#.*$//mg; my $kept = $_; s/[ \t]+#.*$//mg;
      # The key (bare or quoted) in a key position only: at the start of a line (after "- " too), or right after
      # { or , in flow style; so "- name: Push the image: x" and "echo image: x" are text, not keys.
      my $key = sub { my $k = shift; qr/(?:^[ \t]*(?:-[ \t]+)?|[{,][ \t]*)(?:$k|"$k"|\x27$k\x27)[ \t]*:/m };
      # A job'"'"'s container: <image> shorthand at a job'"'"'s indent (4 spaces under jobs.<id>; the check below holds
      # every workflow to 2-space indentation), or after { or , (a flow-style job); an action'"'"'s with: input of
      # that name sits deeper. The mapping form is an image: key.
      my ($image, $container) = ($key->("image"), qr/(?:^    |[{,][ \t]*)(?:container|"container"|\x27container\x27)[ \t]*:/m);
      # Each kind is read from the text without trailing comments and from the text with them kept (a " #" may sit
      # inside a quoted value: {name: "a #b", image: x}); the union, each reference once per kind.
      my %seen;
      my $add = sub { push @refs, [$_[0], $_[1]] unless $seen{"$_[1]\t$_[0]"}++ };
      for my $text ($_, $kept) {
        # image: in block or flow style, or as a >- / | block scalar (its next line).
        $add->($1, "image:") while $text =~ /$image[ \t]*(?:[>|][-+1-9]*[ \t]*\n\s*)?["\x27]?([^"\x27\s,{}\[\]]+)/mg;
        $add->($1, "container:") while $text =~ /$container[ \t]*["\x27]?([^"\x27\s,{}\[\]]+)/mg;
        $add->($1, "uses:") while $text =~ /uses:[ \t]*["\x27]?docker:\/\/([^"\x27\s]+)/mg;
        $add->($1, "image=") while $text =~ /(?:^|[\s,"\x27|])image=([^\s,"\x27]+)/mg;
      }
      # docker run/create options that take a value. An option missing here fails safe: its value is read as the
      # image, which resolves to Docker Hub (a bare word) and fails the check; add the option here then.
      my %valued = map { $_ => 1 } qw(-p --publish -v --volume -e --env --env-file --name --network --net -w --workdir
        -u --user --entrypoint --platform --mount -l --label --label-file --health-cmd --health-interval
        --health-timeout --health-retries --restart -m --memory --cpus --add-host -h --hostname --log-driver --log-opt
        --tmpfs --device --ulimit --shm-size --pull --cap-add --cap-drop --security-opt --stop-signal --stop-timeout
        --group-add --dns --expose --link --volumes-from --ipc --pid --runtime --gpus -a --attach);
      # docker'"'"'s global options (--context x, -H host, --debug, …) may come before the command.
      # Read with and without the trailing-comment strip, and take the union (fails safe: a comment that names
      # a docker command is read as one). Each line is split into words like a shell would (shellwords: -v "my
      # dir:/x" is one value); a line with an unbalanced quote falls back to splitting on spaces.
      for my $text ($_, $kept) {
        while ($text =~ /\bdocker(?:\s+-\S+(?:\s+[^-\s]\S*)?)*\s+(?:container\s+|image\s+)?(?:run|create|pull)\b/g) {
          my $skip = 0;
          LINE: for my $l (split /\n/, substr($text, pos($text))) {
            my @w = shellwords($l); @w = split " ", $l unless @w;
            for my $w (@w) {
              $w =~ s/^["\x27]+|["\x27]+$//g;
              next if $w eq "\\" || $w eq "";
              if ($skip) { $skip = 0; next }
              if ($w =~ /^-/) { $skip = ($w !~ /=/ && $valued{$w}) ? 1 : 0; next }
              $add->($w, "docker"); last LINE;
            }
          }
        }
      }
    }
    print "$_->[0]\t", hub($_->[0]), "\t$_->[1]\n" for @refs;
  ' "$1"
}
no_docker_hub_images() { # files...
  local f ref hub kind n=0 bad=0
  for f in "$@"; do
    while IFS=$'\t' read -r ref hub kind; do
      n=$((n + 1))
      [ "$hub" = "-" ] && continue
      if [ "$hub" != "?" ] && printf '%s\n' "${DOCKER_HUB_EXCEPTIONS[@]}" | grep -qxF -- "$hub"; then
        # An exception is still pinned: a digest, so a tag moved on Docker Hub can't change what runs.
        [[ "$ref" =~ @sha256:[0-9a-f]{64}$ ]] && continue
        echo "Docker Hub exception without a digest: $ref (${f#"$ROOT"/})"; bad=1; continue
      fi
      echo "from Docker Hub: $ref ($kind, ${f#"$ROOT"/})"; bad=1
    done < <(image_refs "$f")
  done
  [ "$n" -gt 0 ] && [ "$bad" -eq 0 ]
}
COMPOSE="$ROOT/docker-compose.yml"
# The container: shorthand above is read at 4 spaces: so every workflow indents its jobs by 2 (each job a block
# mapping, `  <id>:` alone on its line) and each job's keys by 4. A job at 3 or 4 spaces, or a flow-style job
# ({runs-on: x, container: y}), fails here.
two_space_jobs() { # files...
  local f
  for f in "$@"; do
    perl -ne '
      if (/^jobs:[ \t]*(#.*)?$/) { $in = 1; $first = 1; $jobs++; next }
      next if !$in || /^[ \t]*(#.*)?$/;   # outside jobs:, a blank line or a comment
      if (/^\S/) { $in = 0; next }         # the next top-level key
      /^([ \t]*)/; my $i = length $1; my $t = $1 =~ /\t/;
      if ($first) { $bad++ if $i != 2; $first = 0 }   # the first job sets the indent: 2 spaces
      if ($i < 4 || $t) { $bad++ unless !$t && $i == 2 && /^  ["\x27]?[A-Za-z_][\w-]*["\x27]?:[ \t]*(#.*)?$/; $want = 1; next }
      if ($want) { $bad++ if $i != 4; $want = 0 }
      END { exit !($jobs == 1 && !$bad) }
    ' "$f" || return 1
  done
}
check "every workflow indents by 2 spaces (each job a block at 2 spaces under jobs:, its keys at 4)" two_space_jobs "${WORKFLOWS[@]}"
check "no image in the workflows, docker-compose.yml or the Dockerfile comes from Docker Hub (but the exceptions, by digest)" \
  no_docker_hub_images "${WORKFLOWS[@]}" "$COMPOSE" "$DOCKERFILE"
# Every external image in the Dockerfile (FROM, and COPY --from= / RUN --mount=…,from= naming an image rather than a
# stage) is node:22-alpine from ECR Public's mirror of the Docker official images, by one digest (the digest check
# above accepts any registry, so a third-party copy pinned by digest would pass it).
node_from_the_mirror() {
  local refs
  refs="$(image_refs "$DOCKERFILE" | awk -F'\t' '$3 == "FROM" || $3 == "--from" { print $1 }')"
  [ -n "$refs" ] && ! grep -vqE '^public\.ecr\.aws/docker/library/node:22-alpine@sha256:[0-9a-f]{64}$' <<<"$refs" &&
    [ "$(sort -u <<<"$refs" | grep -c .)" -eq 1 ]
}
check "every external image in the Dockerfile (FROM, --from=) is public.ecr.aws/docker/library/node:22-alpine@sha256:…, all on one digest" \
  node_from_the_mirror
# Every docker/setup-buildx-action step names its BuildKit image (driver-opts: image=) by version and digest; without
# it the action pulls moby/buildkit:buildx-stable-1, a moving tag.
buildx_pins_buildkit() { # files...
  perl -ne '
    sub done { if (defined $s && $s =~ /uses:[ \t]*["\x27]?docker\/setup-buildx-action\@/) { $n++;
        $bad++ unless $s =~ /image=moby\/buildkit:v\d+\.\d+\.\d+\@sha256:[0-9a-f]{64}(?![0-9a-f])/ } undef $s }
    s/(^|[ \t])#.*//; next unless /\S/;
    /^([ \t]*)/; my $i = length $1;
    if (defined $s && $i > $ind) { $s .= $_; next }   # a line of the current step
    done(); if (/^[ \t]*- /) { $s = $_; $ind = $i }
    END { done(); exit !($n > 0 && $bad == 0) }
  ' "$@"
}
# deploy.yml must have one: its image builds use the docker-container driver.
deploy_sets_up_buildx() { grep -vE '^[[:space:]]*#' "$WF" | grep -qE 'uses:[[:space:]]*["'\'']?docker/setup-buildx-action@'; }
check "every docker/setup-buildx-action step pins its BuildKit image (driver-opts: image=moby/buildkit:v…@sha256:…), and deploy.yml has one" \
  eval 'buildx_pins_buildkit "${WORKFLOWS[@]}" && deploy_sets_up_buildx'
# docker-compose.yml only runs images: no build: (a local Dockerfile, or dockerfile_inline: with its own FROM, would
# pull a base image the check above never reads), no include: and no extends: with a file: (another compose file the
# checks never read), and no other compose file at the root (docker compose merges docker-compose.override.yml, and
# compose.yaml would be picked first).
compose_images_only() {
  local other
  other="$(cd "$ROOT" && ls -d docker-compose*.yml docker-compose*.yaml compose*.yml compose*.yaml 2>/dev/null | grep -vxF docker-compose.yml)"
  [ -z "$other" ] || return 1
  grep -vE '^[[:space:]]*#' "$COMPOSE" | grep -qE '(^|[{,[:space:]])["'\'']?(build|dockerfile_inline|include)["'\'']?[[:space:]]*:|dockerfile_inline' &&
    return 1
  # extends: with a file:, in flow style on its line or in its block (the deeper lines after it).
  perl -ne '
    s/(^|[ \t])#.*//; next unless /\S/; /^([ \t]*)/; my $i = length $1;
    if (defined $ext && $i > $ext) { $bad++ if /(^|[{,\s])["\x27]?file["\x27]?[ \t]*:/; next }
    undef $ext;
    if (/(^|[{,\s])["\x27]?extends["\x27]?[ \t]*:(.*)/) { my $v = $2; $bad++ if $v =~ /[{,\s]["\x27]?file["\x27]?[ \t]*:/; $ext = $i }
    END { exit !!$bad }
  ' "$COMPOSE"
}
check "docker-compose.yml uses image: only (no build:, dockerfile_inline, include: or extends: file:), and is the root's only compose file" \
  compose_images_only
# The references to one repository (its last path segment) in a file.
refs_named() { image_refs "$1" | cut -f1 | grep -E -- "(^|/)$2(:|@|\$)"; }
# Postgres is the 16.15 of ECR Public's mirror of the Docker official images, pinned by digest, everywhere.
postgres_from_the_mirror() {
  local refs
  refs="$(refs_named "$CI" postgres; refs_named "$COMPOSE" postgres)"
  [ "$(grep -c . <<<"$refs")" -ge 2 ] &&
    ! grep -vqE '^public\.ecr\.aws/docker/library/postgres:16\.15@sha256:[0-9a-f]{64}$' <<<"$refs"
}
check "every Postgres image in ci.yml and docker-compose.yml is public.ecr.aws/docker/library/postgres:16.15@sha256:…" \
  postgres_from_the_mirror
# Local and CI run the same images: one reference in ci.yml (however many jobs use it), the same in compose.
same_image_in_ci_and_compose() { # repository name
  local ci compose
  ci="$(refs_named "$CI" "$1" | sort -u)"; compose="$(refs_named "$COMPOSE" "$1" | sort -u)"
  [ -n "$ci" ] && [ "$(grep -c . <<<"$ci")" -eq 1 ] && [ "$ci" = "$compose" ]
}
for image in postgres fake-gcs-server; do
  check "ci.yml and docker-compose.yml use one and the same $image image" same_image_in_ci_and_compose "$image"
done

# --- Probes: each check above catches the change it is for ---
# A copy of the files these checks read, with one change, must fail the named check. A clean copy passes.
if [ -z "${TEST_WORKFLOWS_PROBE:-}" ]; then
  PROBE_DIR="$(mktemp -d)"; trap 'rm -rf "$PROBE_DIR"' EXIT
  probe() { # expected FAIL text (empty: the copy must pass; PASS: the change must change something and pass), command
    local dir="$PROBE_DIR/p$((pass + fail))" out
    mkdir -p "$dir/.github/workflows" "$dir/infra/scripts" "$dir/packages/storage/src"
    cp "$ROOT"/.github/workflows/*.yml "$dir/.github/workflows/"
    cp "$ROOT/docker-compose.yml" "$dir/"; cp "$ROOT/infra/storage.tf" "$dir/infra/"
    cp "$ROOT/packages/storage/src/index.ts" "$dir/packages/storage/src/"
    mkdir -p "$dir/e2e"; cp "$ROOT/e2e/playwright.config.ts" "$dir/e2e/"
    [ ! -e "$ROOT/.github/dependabot.yml" ] || cp "$ROOT/.github/dependabot.yml" "$dir/.github/"
    cp "$ROOT"/Dockerfile "$ROOT"/.dockerignore "$ROOT"/.gitignore "$dir/"
    cp "$ROOT"/infra/scripts/*.sh "$dir/infra/scripts/"
    cp "$ROOT"/infra/scripts/*.mjs "$dir/infra/scripts/"
    cp "$ROOT"/infra/*.tf "$dir/infra/"
    (cd "$dir" && eval "$2") || return 1
    # The change must have changed something (a probe whose edit matches nothing proves nothing).
    if [ -n "$1" ]; then
      diff -rq "$ROOT/.github/workflows" "$dir/.github/workflows" >/dev/null &&
        diff -q "$ROOT/Dockerfile" "$dir/Dockerfile" >/dev/null && diff -q "$ROOT/.dockerignore" "$dir/.dockerignore" >/dev/null &&
        diff -q "$ROOT/infra/scripts/get-cloud-sql-proxy.sh" "$dir/infra/scripts/get-cloud-sql-proxy.sh" >/dev/null &&
        diff -q "$ROOT/infra/scripts/get-gitleaks.sh" "$dir/infra/scripts/get-gitleaks.sh" >/dev/null &&
        diff -q "$ROOT/infra/scripts/ci-e2e-gate.sh" "$dir/infra/scripts/ci-e2e-gate.sh" >/dev/null &&
        diff -q "$ROOT/infra/scripts/ci-changes.sh" "$dir/infra/scripts/ci-changes.sh" >/dev/null &&
        diff -q "$ROOT/infra/main.tf" "$dir/infra/main.tf" >/dev/null &&
        diff -q "$ROOT/.github/dependabot.yml" "$dir/.github/dependabot.yml" >/dev/null &&
        diff -q "$ROOT/docker-compose.yml" "$dir/docker-compose.yml" >/dev/null &&
        [ "$(cd "$dir" && ls -d docker-compose*.y*ml compose*.y*ml 2>/dev/null)" = docker-compose.yml ] &&
        diff -q "$ROOT/infra/storage.tf" "$dir/infra/storage.tf" >/dev/null &&
        diff -q "$ROOT/packages/storage/src/index.ts" "$dir/packages/storage/src/index.ts" >/dev/null && return 1
    fi
    local changes=""
    diff -q "$ROOT/infra/scripts/ci-changes.sh" "$dir/infra/scripts/ci-changes.sh" >/dev/null || changes=1
    out="$(TEST_WORKFLOWS_PROBE=1 PROBE_CI_CHANGES="$changes" bash "$dir/infra/scripts/test-workflows.sh" 2>&1)"
    if [ -z "$1" ] || [ "$1" = PASS ]; then grep -q ', 0 failed$' <<<"$out"; else grep -qF -- "FAIL - $1" <<<"$out"; fi
  }
  DEPLOY=.github/workflows/deploy.yml
  first_ctx='s/context: \$\{\{ env\.BUILD_CONTEXT \}\}/'
  check "probe: an unchanged copy passes" probe "" true
  check 'probe: context: "." is caught' probe "every docker/build-push-action step" "perl -0pi -e '${first_ctx}context: \".\"/' $DEPLOY"
  check 'probe: context: ${{ github.workspace }} is caught' probe "every docker/build-push-action step" \
    "perl -0pi -e '${first_ctx}context: \\\${{ github.workspace }}/' $DEPLOY"
  check 'probe: context: . # x is caught' probe "every docker/build-push-action step" "perl -0pi -e '${first_ctx}context: . # x/' $DEPLOY"
  check "probe: a build step without context: is caught" probe "every docker/build-push-action step" \
    "perl -0pi -e 's/\n *context: \\\$\{\{ env\.BUILD_CONTEXT \}\}//' $DEPLOY"
  check "probe: BUILD_CONTEXT on a moving ref is caught" probe "BUILD_CONTEXT is the Git URL" \
    "perl -0pi -e 's/#\\\$\{\{ github\.sha \}\}/#\\\${{ github.ref }}/' $DEPLOY"
  check "probe: BUILD_CONTEXT reassigned in a step is caught" probe "BUILD_CONTEXT is the Git URL" \
    "printf '      - run: echo \"BUILD_CONTEXT=.\" >> \"\$GITHUB_ENV\"\n' >> $DEPLOY"
  check "probe: RELEASE from a moving ref is caught" probe "the Environment step exports RELEASE" \
    "perl -pi -e 's/RELEASE=\\\$\{GITHUB_SHA::7\}/RELEASE=\\\$\{GITHUB_REF_NAME\}/' $DEPLOY"
  check "probe: a run: docker buildx build step is caught" probe "no other image build" \
    "printf '      - run: docker buildx build -t x .\n' >> $DEPLOY"
  check "probe: docker/bake-action is caught" probe "no other image build" \
    "printf '      - uses: docker/bake-action@0123456789abcdef0123456789abcdef01234567 # v6.0.0\n' >> $DEPLOY"
  check "probe: an action by tag is caught" probe "every uses: is pinned" \
    "perl -pi -e 's/checkout\@[0-9a-f]{40}.*/checkout\@v4/' .github/workflows/ci.yml"
  check "probe: a pinned action without its version comment is caught" probe "every uses: is pinned" \
    "perl -pi -e 's/(checkout\@[0-9a-f]{40}) #.*/\$1/' .github/workflows/ci.yml"
  check "probe: FROM docker.io/library/node:22-alpine is caught" probe "every external image in the Dockerfile" \
    "perl -pi -e 's/^FROM public\.ecr\.aws\/docker\/library\/node:22-alpine\@sha256:[0-9a-f]+ AS base/FROM docker.io\/library\/node:22-alpine AS base/' Dockerfile"
  check "probe: COPY --from=<unpinned image> is caught" probe "every external image in the Dockerfile" \
    "printf 'COPY --from=node:22-alpine /usr/local/bin/node /tmp/node\n' >> Dockerfile"
  check "probe: npx in the Dockerfile is caught" probe "no ad hoc package runs" "perl -pi -e 's/RUN pnpm turbo prune/RUN npx turbo prune/' Dockerfile"
  check "probe: pnpm exec turbo@2 in the Dockerfile is caught" probe "no ad hoc package runs" \
    "perl -pi -e 's/RUN pnpm turbo prune/RUN pnpm exec turbo\@2 prune/' Dockerfile"
  check "probe: pnpm dlx in the Dockerfile is caught" probe "no ad hoc package runs" \
    "perl -pi -e 's/RUN pnpm turbo prune/RUN pnpm dlx turbo prune/' Dockerfile"
  check "probe: mode=max is caught" probe "no build cache exports intermediate layers" "perl -0pi -e 's/mode=min/mode=max/' $DEPLOY"
  check "probe: an unchecked wget of the proxy is caught" probe "$DEPLOY checks the cloud-sql-proxy sha256" \
    "printf '      - run: wget -O cloud-sql-proxy https://example.com/cloud-sql-proxy && chmod +x cloud-sql-proxy\n' >> $DEPLOY"
  check "probe: an unchecked curl of the proxy from another host, over two lines, is caught" probe \
    "$DEPLOY checks the cloud-sql-proxy sha256" \
    "printf '      - run: |\n          curl -fsSL -o cloud-sql-proxy \\\\\n            https://mirror.example/x\n          chmod +x cloud-sql-proxy\n' >> $DEPLOY"
  check "probe: a sha256 check ending in || true is caught" probe "infra/scripts/get-cloud-sql-proxy.sh checks the cloud-sql-proxy sha256" \
    "perl -pi -e 's/sha256sum -c --quiet -; then/sha256sum -c --quiet - || true; then/' infra/scripts/get-cloud-sql-proxy.sh"
  check "probe: a workflow overriding the proxy URL is caught" probe "the workflows never override" \
    "printf '      - run: CLOUD_SQL_PROXY_URL=https://x infra/scripts/get-cloud-sql-proxy.sh\n' >> $DEPLOY"
  check "probe: .dockerignore without gha-creds-*.json is caught" probe ".dockerignore ignores gha-creds-*.json" \
    "grep -vxF 'gha-creds-*.json' .dockerignore > i.tmp; mv i.tmp .dockerignore"
  CIW=.github/workflows/ci.yml
  check "probe: a workflow without top-level permissions: is caught" probe "$CIW has a top-level permissions:" \
    "perl -0pi -e 's/^permissions:\n(  .*\n)+//m' $CIW"
  check "probe: contents: write in ci.yml is caught" probe "ci.yml's top-level permissions are contents: read" \
    "perl -0pi -e 's/^permissions:\n  contents: read/permissions:\n  contents: write/m' $CIW"
  check "probe: an extra top-level permission in ci.yml is caught" probe "ci.yml's top-level permissions are contents: read" \
    "perl -0pi -e 's/^permissions:\n  contents: read\n/permissions:\n  contents: read\n  pull-requests: write\n/m' $CIW"
  check "probe: an audit at critical is caught" probe "the security job runs the audit" \
    "perl -pi -e 's/--audit-level=high/--audit-level=critical/' $CIW"
  check "probe: an audit ending in || true is caught" probe "the security job runs the audit" \
    "perl -pi -e 's/(pnpm audit --prod --audit-level=high)\$/\$1 || true/' $CIW"
  check "probe: continue-on-error in ci.yml is caught" probe "ci.yml never lets a step fail quietly" \
    "perl -pi -e 's/^(      - run: pnpm audit.*)\$/\$1\n        continue-on-error: true/' $CIW"
  check "probe: a shallow checkout in the security job is caught" probe "the security job checks out the whole history" \
    "perl -pi -e 's/fetch-depth: 0/fetch-depth: 1/' $CIW"
  check "probe: scanning only the head commit is caught" probe "the scan's base is the PR's base" \
    "perl -pi -e 's/github\.event\.pull_request\.base\.sha/github.event.pull_request.head.sha/' $CIW"
  check "probe: a deploy that also runs on Dependabot PRs is caught" probe "deploy.yml runs on every push to main" \
    "perl -pi -e \"s/ && github\\.actor != 'dependabot\\[bot\\]'//\" $DEPLOY"
  check "probe: a deploy that skips every Dependabot run (pushes too) is caught" probe "deploy.yml runs on every push to main" \
    "perl -pi -e \"s/^    if: github\\.event_name != 'pull_request' \\|\\| \\((.*)\\)\\\$/    if: github.actor != 'dependabot[bot]' && (github.event_name != 'pull_request' || \\\$1)/\" $DEPLOY"
  check "probe: a gitleaks sha256 check ending in || true is caught" probe "infra/scripts/get-gitleaks.sh checks the gitleaks sha256" \
    "perl -pi -e 's/sha256sum -c --quiet -; then/sha256sum -c --quiet - || true; then/' infra/scripts/get-gitleaks.sh"
  check "probe: extracting gitleaks before its sha256 check is caught" probe "infra/scripts/get-gitleaks.sh checks the gitleaks sha256" \
    "perl -0pi -e 's/^(curl .*\n)/\$1tar -xzf gitleaks.tar.gz gitleaks\n/m' infra/scripts/get-gitleaks.sh"
  CLEANUPW=.github/workflows/preview-cleanup.yml
  check "probe: a preview cleanup that runs for Dependabot is caught" probe "preview-cleanup.yml skips fork PRs and Dependabot runs" \
    "perl -pi -e \"s/ && github\\.actor != 'dependabot\\[bot\\]'//\" $CLEANUPW"
  check "probe: cancelling main's CI runs is caught" probe "ci.yml cancels in-progress runs on pull requests only" \
    "perl -pi -e 's/^  cancel-in-progress: .*/  cancel-in-progress: true/' $CIW"
  check "probe: one concurrency group for all of main's pushes is caught" probe "ci.yml gives each push to main its own concurrency group" \
    "perl -pi -e 's/^  group: ci-.*/  group: ci-\\\${{ github.ref }}/' $CIW"
  check "probe: a checkout that keeps its credentials is caught" probe "every checkout in ci.yml has persist-credentials: false" \
    "perl -0pi -e 's/\n *persist-credentials: false//' $CIW"
  check "probe: an ecosystem without a cooldown is caught" probe "every Dependabot ecosystem has a 3-day cooldown" \
    "perl -0pi -e 's/\n    cooldown:\n      default-days: 3//' .github/dependabot.yml"
  check "probe: Dependabot without the @next/env ignore is caught" probe "Dependabot ignores semver-major updates of @next/env" \
    "perl -pi -e 's/^      - dependency-name: \"\\@next\\/env\"\$/      - dependency-name: \"next\"/' .github/dependabot.yml"
  check "probe: ignoring only @next/env minors is caught" probe "Dependabot ignores semver-major updates of @next/env" \
    "perl -pi -e 's/version-update:semver-major/version-update:semver-minor/' .github/dependabot.yml"
  check "probe: a workflow overriding gitleaks' URL is caught" probe "the workflows never override gitleaks" \
    "printf '      - run: GITLEAKS_URL=https://x bash infra/scripts/get-gitleaks.sh\n' >> $CIW"
  check "probe: deployer-main without the workflow_ref check is caught" probe "WIF: ci.yml on a push to main gets no deployer" \
    'perl -pi -e "s/ && assertion\\.workflow_ref == .[^\x27]*. \\?/ ?/" infra/main.tf'
  check "probe: deployer-preview without the workflow file check is caught" probe "WIF: ci.yml on a pull_request gets no deployer" \
    'perl -pi -e "s/ && \\(assertion\\.workflow_ref\\.startsWith.*?\\)\\) \\?/ ?/" infra/main.tf'
  check "probe: a hard-coded repository in the workflow path is caught" probe "WIF: deploy.yml on a push to main gets deployer-main" \
    'perl -pi -e "s/github_workflows = .\\$\\{var\\.github_repository\\}/github_workflows = \x22dror-rash\/mng-projects/" infra/main.tf'
  check "probe: JavaScript-only syntax (===) in the mapping is refused" probe "WIF: deploy.yml on a push to main gets deployer-main" \
    'perl -pi -e "s/assertion\\.event_name == .push./assertion.event_name === \x27push\x27/" infra/main.tf'
  check "probe: a bare claim (JavaScript truthiness, a CEL error) in the mapping is refused" probe \
    "WIF: deploy.yml on a push to main gets deployer-main" \
    'perl -pi -e "s/= .assertion\\.event_name == .push. &&/= \x22assertion.workflow_ref \&\& assertion.event_name == \x27push\x27 \&\&/" infra/main.tf'
  check "probe: ci.yml's fake-gcs-server without x-goog-content-length-range is caught" probe \
    "ci.yml's fake-gcs-server allows every header" "perl -pi -e 's/,x-goog-content-length-range//' $CIW"
  check "probe: docker-compose.yml's fake-gcs-server without x-goog-content-length-range is caught" probe \
    "docker-compose.yml's fake-gcs-server allows every header" "perl -pi -e 's/,x-goog-content-length-range//' docker-compose.yml"
  check "probe: the buckets' CORS without x-goog-content-length-range is caught" probe \
    "infra/storage.tf's bucket CORS allows every header" "perl -pi -e 's/, \"x-goog-content-length-range\"//' infra/storage.tf"
  check "probe: a new header signed by createUploadUrl but not allowed by CORS is caught" probe \
    "ci.yml's fake-gcs-server allows every header" \
    "perl -pi -e 's/^(\s*)(\"x-goog-if-generation-match\": \"0\",)/\$1\$2\n\$1\"x-goog-meta-probe\": \"1\",/' packages/storage/src/index.ts"
  check "probe: createUploadUrl's headers not found is caught" probe "createUploadUrl's headers are found" \
    "perl -pi -e 's/const extensionHeaders = \{/const signedHeaders = {/' packages/storage/src/index.ts"
  check "probe: one of ci.yml's fake-gcs-servers without x-goog-content-length-range is caught" probe \
    "ci.yml's fake-gcs-server allows every header" "perl -0pi -e 's/,x-goog-content-length-range//' $CIW"
  E2E_GATE="the e2e gate runs even when a needed job fails"
  check "probe: an e2e gate without if: always() is caught" probe "$E2E_GATE" \
    "perl -0pi -e 's/(\n  e2e:\n    needs: \[[^\]]*\]\n)    if: always\(\)\n/\$1/' $CIW"
  check "probe: an e2e gate that doesn't need db is caught" probe "$E2E_GATE" \
    "perl -pi -e 's/^    needs: \[changes, playwright, db\]\$/    needs: [changes, playwright]/' $CIW"
  check "probe: an e2e gate step that runs only on success is caught" probe "$E2E_GATE" \
    "perl -0pi -e 's/        if: always\(\)\n(        env:\n          CHANGES:)/\$1/' $CIW"
  check "probe: a gate that passes a skipped job on any PR is caught" probe "$E2E_GATE" \
    "perl -pi -e 's/if \[ \"\\\$changes\" = success \] && \[ \"\\\$docs_only\" = true \]; then/if true; then/' infra/scripts/ci-e2e-gate.sh"
  check "probe: a gate that passes a cancelled job is caught" probe "$E2E_GATE" \
    "perl -pi -e 's/^    success\\) /    success|cancelled) /' infra/scripts/ci-e2e-gate.sh"
  check "probe: a gate whose DOCS_ONLY is a literal is caught" probe "$E2E_GATE" \
    "perl -pi -e 's/^          DOCS_ONLY: .*/          DOCS_ONLY: \"true\"/' $CIW"
  check "probe: a gate that doesn't pass db's result is caught" probe "$E2E_GATE" "perl -pi -e 's/ db=\"\\\$DB\"//' $CIW"
  check "probe: a gate argument fed another job's result is caught" probe "$E2E_GATE" \
    "perl -pi -e 's/^          DB: .*/          DB: \\\${{ needs.playwright.result }}/' $CIW"
  VERIFY_SKIP="verify's install, lint, typecheck, tests and Storybook build skip only on a docs-only PR"
  check "probe: lint skipped with the script tests is caught" probe "$VERIFY_SKIP" \
    "perl -0pi -e 's/(      - run: pnpm lint\n        if: ).*/\\\${1}steps.changes.outputs.scripts == \x27true\x27/' $CIW"
  check "probe: unit tests turned off by a literal is caught" probe "$VERIFY_SKIP" \
    "perl -0pi -e 's/(      - run: pnpm test\n        if: ).*/\\\${1}false/' $CIW"
  SHARDS="the Playwright shards are 1..N"
  check "probe: a hard-coded shard divisor is caught" probe "$SHARDS" \
    "perl -pi -e 's/^      E2E_SHARD: .*/      E2E_SHARD: \\\${{ matrix.shard }}\/4/' $CIW"
  check "probe: a gap in the shard list is caught" probe "$SHARDS" "perl -pi -e 's/^        shard: \\[1, 2, 3, 4\\]/        shard: [1, 2, 4, 5]/' $CIW"
  check "probe: a second matrix dimension is caught" probe "$SHARDS" \
    "perl -pi -e 's/^(        shard: .*)/\\\$1\n        os: [a, b]/' $CIW"
  check "probe: docs/features/ counted as docs is caught" probe "ci-changes: a PR changing docs/features/ runs e2e" \
    "perl -pi -e 's/docs\\/features\\/\\*\\) docs_only=false ;; //' infra/scripts/ci-changes.sh"
  check "probe: diffing a PR commit that isn't a merge commit is caught" probe "ci-changes: a PR whose HEAD isn't a merge commit" \
    "perl -pi -e 's/wc -w\\)\" -eq 3/wc -w)\" -ge 2/' infra/scripts/ci-changes.sh"
  check "probe: a rename counted by its new path only is caught" probe "ci-changes: a PR moving a file from apps/ to docs/" \
    "perl -pi -e 's/ --no-renames//' infra/scripts/ci-changes.sh"
  check "probe: a missing script input is caught" probe "ci-changes: a PR changing a script input" \
    "perl -pi -e 's/^SCRIPT_INPUTS=\\(scripts\\/ /SCRIPT_INPUTS=(/' infra/scripts/ci-changes.sh"
  HUB="no image in the workflows, docker-compose.yml or the Dockerfile comes from Docker Hub"
  check "probe: a Dockerfile FROM on Docker Hub, pinned by digest, is caught" probe "$HUB" \
    "perl -pi -e 's/^FROM public\.ecr\.aws\/docker\/library\/(node:22-alpine\@sha256:[0-9a-f]+ AS runner)/FROM \$1/' Dockerfile"
  check "probe: COPY --from=<Docker Hub image pinned by digest> is caught" probe "$HUB" \
    "printf 'COPY --from=busybox@sha256:%064d /bin/sh /tmp/sh\n' 0 >> Dockerfile"
  check "probe: a ci.yml service on postgres:16.15 is caught" probe "$HUB" \
    "perl -0pi -e 's/image: public\.ecr\.aws\/docker\/library\/(postgres:16\.15)\S*/image: \$1/' $CIW"
  check "probe: compose's Postgres from index.docker.io is caught" probe "$HUB" \
    "perl -pi -e 's/image: public\.ecr\.aws\/docker\/(library\/postgres)/image: index.docker.io\/\$1/' docker-compose.yml"
  check "probe: a docker pull from Docker Hub in a workflow is caught" probe "$HUB" \
    "perl -pi -e 's/^(      - run: pnpm db:migrate)\$/      - run: docker pull --quiet redis:7\n\$1/' $CIW"
  check "probe: a docker run of an unlisted Docker Hub image, after its options, is caught" probe "$HUB" \
    "perl -0pi -e 's/fsouza\/fake-gcs-server:1\.52\.2\S* -scheme/someone\/gcs:1 -scheme/' $CIW"
  check "probe: a docker run of a variable image is caught" probe "$HUB" \
    "perl -0pi -e 's/fsouza\/fake-gcs-server:1\.52\.2\S* -scheme/\"\\\$IMAGE\" -scheme/' $CIW"
  check "probe: buildx driver-opts image= on Docker Hub is caught" probe "$HUB" \
    "perl -pi -e 's/image=moby\/buildkit:\S+/image=docker.io\/someone\/buildkit:v1\@sha256:$(printf %064d 0)/' $DEPLOY"
  check "probe: an exception (fake-gcs-server) by tag only is caught" probe "$HUB" \
    "perl -pi -e 's/(fake-gcs-server:1\.52\.2)\@sha256:[0-9a-f]+/\$1/' docker-compose.yml"
  check "probe: a job's container: <Docker Hub image> shorthand is caught" probe "$HUB" \
    "perl -0pi -e 's/^(    timeout-minutes: \d+\n)/\$1    container: node:22-alpine\n/m' $CIW"
  check "probe: a flow-style container: {image: <Docker Hub image>} is caught" probe "$HUB" \
    "perl -0pi -e 's/^(    timeout-minutes: \d+\n)/\$1    container: {image: node:22-alpine}\n/m' $CIW"
  check "probe: compose's Postgres as an image: >- block scalar from Docker Hub is caught" probe "$HUB" \
    "perl -pi -e 's/^(    image: )public\.ecr\.aws\/docker\/library\/(postgres\S+)/\$1>-\n      \$2/' docker-compose.yml"
  check "probe: uses: docker://<Docker Hub image> is caught" probe "$HUB" \
    "perl -pi -e 's/^(      - run: pnpm db:migrate)\$/      - uses: docker:\/\/alpine:3.20\n\$1/' $CIW"
  check "probe: docker --context <x> run <Docker Hub image> is caught" probe "$HUB" \
    "perl -pi -e 's/^(      - run: pnpm db:migrate)\$/      - run: docker --context default run --rm redis:7 true\n\$1/' $CIW"
  check "probe: docker -H <host> pull <Docker Hub image> is caught" probe "$HUB" \
    "perl -pi -e 's/^(      - run: pnpm db:migrate)\$/      - run: docker -H unix:\/\/\/var\/run\/docker.sock pull redis:7\n\$1/' $CIW"
  check "probe: compose's Postgres from docker.io:443 is caught" probe "$HUB" \
    "perl -pi -e 's/image: public\.ecr\.aws\/docker\/(library\/postgres)/image: docker.io:443\/\$1/' docker-compose.yml"
  check "probe: compose's Postgres from registry-1.docker.io is caught" probe "$HUB" \
    "perl -pi -e 's/image: public\.ecr\.aws\/docker\/(library\/postgres)/image: registry-1.docker.io\/\$1/' docker-compose.yml"
  check "probe: a Dockerfile # syntax= on Docker Hub is caught" probe "$HUB" \
    "perl -0pi -e 's/^/# syntax=docker\/dockerfile:1\n/' Dockerfile"
  check "probe: a docker pull after a quoted \" #\" in the same run: line is caught" probe "$HUB" \
    "perl -pi -e 's/^(      - run: pnpm db:migrate)\$/      - run: echo \"step #1\"; docker pull redis:7\n\$1/' $CIW"
  check "probe: compose's quoted \"image\": key on Docker Hub is caught" probe "$HUB" \
    "perl -pi -e 's/^    image: public\.ecr\.aws\/docker\/library\/postgres\S+/    \"image\": redis:7/' docker-compose.yml"
  check "probe: ci.yml's quoted 'image': key on Docker Hub is caught" probe "$HUB" \
    "perl -pi -e 's/^(        )image: public\.ecr\.aws\/docker\/library\/postgres\S+/\$1\x27image\x27: mongo:7/' $CIW"
  INDENT="every workflow indents by 2 spaces"
  check "probe: a workflow indented by 4 spaces, its job on a Docker Hub container:, is caught" probe "$INDENT" \
    "printf 'name: x\non: push\npermissions:\n    contents: read\njobs:\n    d:\n        runs-on: ubuntu-latest\n        container: redis:7\n        steps:\n            - run: true\n' > .github/workflows/x.yml"
  check "probe: a job at 3 spaces with a Docker Hub container: is caught" probe "$INDENT" \
    "printf '   d3:\n      runs-on: ubuntu-latest\n      container: redis:7\n      steps:\n        - run: true\n' >> $CIW"
  check "probe: a flow-style job's container: <Docker Hub image> is caught" probe "$HUB" \
    "printf '  d: {runs-on: x, container: nginx:1}\n' >> $CIW"
  check "probe: uses: \"docker://<Docker Hub image>\" in a flow-style step with a \" #\" in its name is caught" probe "$HUB" \
    "perl -pi -e 's/^(      - run: pnpm db:migrate)\$/      - {name: \"step #1\", uses: \"docker:\/\/redis:7\"}\n\$1/' $CIW"
  check "probe: a flow-style compose service's image: after a \" #\" in a quoted value is caught" probe "$HUB" \
    "perl -pi -e 's/^(  storage:)\$/  db2: {name: \"a #b\", image: redis:7}\n\$1/' docker-compose.yml"
  check "probe: docker run -v \"my dir:/x\" <Docker Hub image> is caught" probe "$HUB" \
    "perl -pi -e 's/^(      - run: pnpm db:migrate)\$/      - run: docker run -v \"my dir:\/x\" redis:7\n\$1/' $CIW"
  check "probe: a step named \"Build the image: x\", an echo of \"image: \$TAG\" and a with: container: input still pass" \
    probe PASS "perl -pi -e 's/^(      - run: pnpm db:migrate)\$/      - name: Build the image: x\n        run: echo \"built image: \\\$TAG\"\n      - uses: .\/x\n        with:\n          container: my-name\n\$1/' $CIW"
  check "probe: compose's Postgres as an image: >- block scalar with the mirror reference on the next line still passes" \
    probe PASS "perl -pi -e 's/^(    image: )(public\.ecr\.aws\/docker\/library\/postgres\S+)/\$1>-\n      \$2/' docker-compose.yml"
  COMPOSE_ONLY="docker-compose.yml uses image: only"
  check "probe: a compose service with build: is caught" probe "$COMPOSE_ONLY" \
    "perl -pi -e 's/^(  storage:)\$/  web:\n    build: .\n\$1/' docker-compose.yml"
  check "probe: a compose service with build: dockerfile_inline: is caught" probe "$COMPOSE_ONLY" \
    "perl -pi -e 's/^(  storage:)\$/  web:\n    build:\n      dockerfile_inline: |\n        FROM redis:7\n\$1/' docker-compose.yml"
  # dockerfile_inline: on its own (an x- extension field, no build: key), so its half of the pattern is tested too.
  check "probe: a compose dockerfile_inline: without build: is caught" probe "$COMPOSE_ONLY" \
    "perl -pi -e 's/^(services:)\$/x-web:\n  dockerfile_inline: FROM redis:7\n\$1/' docker-compose.yml"
  check "probe: a compose include: is caught" probe "$COMPOSE_ONLY" \
    "perl -pi -e 's/^(services:)\$/include:\n  - other.yml\n\$1/' docker-compose.yml"
  check "probe: a compose extends: with file: (block) is caught" probe "$COMPOSE_ONLY" \
    "perl -pi -e 's/^(  storage:)\$/  web:\n    extends:\n      file: other.yml\n      service: web\n\$1/' docker-compose.yml"
  check "probe: a compose extends: {file:, service:} (flow) is caught" probe "$COMPOSE_ONLY" \
    "perl -pi -e 's/^(  storage:)\$/  web:\n    extends: {service: web, file: other.yml}\n\$1/' docker-compose.yml"
  check "probe: a compose extends: of a service in the same file still passes" probe PASS \
    "perl -pi -e 's/^(  storage:)\$/  db2:\n    extends: db\n    ports: []\n\$1/' docker-compose.yml"
  check "probe: a docker-compose.override.yml at the root is caught" probe "$COMPOSE_ONLY" \
    "printf 'services:\n  db:\n    image: redis:7\n' > docker-compose.override.yml"
  check "probe: a compose.yaml at the root is caught" probe "$COMPOSE_ONLY" \
    "printf 'services:\n  db:\n    image: redis:7\n' > compose.yaml"
  NODE="every external image in the Dockerfile (FROM, --from=) is public.ecr.aws/docker/library/node:22-alpine"
  check "probe: a FROM on a third-party registry's node, pinned by digest, is caught" probe "$NODE" \
    "perl -pi -e 's/^FROM public\.ecr\.aws\/docker\/library\/(node:22-alpine\@sha256:[0-9a-f]+ AS runner)/FROM ghcr.io\/x\/\$1/' Dockerfile"
  check "probe: the two FROM lines on different digests are caught" probe "$NODE" \
    "perl -pi -e 's/^(FROM \S+node:22-alpine\@sha256:)[0-9a-f]+( AS runner)/\${1}$(printf %064d 1)\$2/' Dockerfile"
  check "probe: COPY --from=<a third-party registry's image, pinned by digest> is caught" probe "$NODE" \
    "printf 'COPY --from=ghcr.io/x/node:22-alpine@sha256:%064d /usr/local/bin/node /tmp/node\n' 0 >> Dockerfile"
  check "probe: RUN --mount=…,from=<a third-party registry's image> is caught" probe "$NODE" \
    "printf 'RUN --mount=type=bind,from=ghcr.io/x/tools@sha256:%064d,target=/t true\n' 0 >> Dockerfile"
  BUILDX="every docker/setup-buildx-action step pins its BuildKit image"
  # ci.yml's copy gains deploy.yml's pinned step first, so the pinning half still has a step and passes: only the
  # deploy.yml-has-one half can fail.
  check "probe: deploy.yml without a docker/setup-buildx-action step (a pinned one in ci.yml) is caught" probe "$BUILDX" \
    "step=\"\$(perl -0ne 'print \$& if /^      - uses: docker\/setup-buildx-action\S+.*\n(        .*\n)*/m' $DEPLOY)\" &&
     STEP=\"\$step\" perl -pi -e 's/^(      - run: pnpm db:migrate)\$/\$ENV{STEP}\n\$1/' $CIW && grep -q setup-buildx-action $CIW &&
     perl -0pi -e 's/^      - uses: docker\/setup-buildx-action\S+.*\n(        .*\n)*//m' $DEPLOY"
  check "probe: setup-buildx-action without driver-opts: image= is caught" probe "$BUILDX" \
    "perl -0pi -e 's/^        with:\n(          #.*\n)*          driver-opts: image=moby\S+\n//m' $DEPLOY"
  check "probe: setup-buildx-action's BuildKit by tag only is caught" probe "$BUILDX" \
    "perl -pi -e 's/(image=moby\/buildkit:v[0-9.]+)\@sha256:[0-9a-f]+/\$1/' $DEPLOY"
  check "probe: compose's Postgres by tag only is caught" probe "every Postgres image in ci.yml and docker-compose.yml" \
    "perl -pi -e 's/(postgres:16\.15)\@sha256:[0-9a-f]+/\$1/' docker-compose.yml"
  check "probe: another Postgres tag in one ci.yml job is caught" probe "ci.yml and docker-compose.yml use one and the same postgres image" \
    "perl -0pi -e 's/postgres:16\.15\@sha256:[0-9a-f]{64}/postgres:16.15\@sha256:$(printf %064d 1)/' $CIW"
  check "probe: compose's fake-gcs-server on another version is caught" probe \
    "ci.yml and docker-compose.yml use one and the same fake-gcs-server image" \
    "perl -pi -e 's/fake-gcs-server:1\.52\.2/fake-gcs-server:1.52.1/' docker-compose.yml"
fi

echo "# $pass passed, $fail failed"
[ "$fail" -eq 0 ]
