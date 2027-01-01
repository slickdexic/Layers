#!/usr/bin/env bash
# Run one explicitly selected hosted browser phase and validate its actual JSON.
set -euo pipefail

if [[ ${CI:-} != true || ${GITHUB_ACTIONS:-} != true || $# -lt 2 ]]; then
  echo 'Hosted CI and at least one exact test file are required' >&2
  exit 1
fi
phase=$1
shift
if [[ ! $phase =~ ^[a-z0-9-]+$ ]]; then
  echo 'Invalid selected phase name' >&2
  exit 1
fi
files=()
required=()
for file in "$@"; do
  if [[ ! $file =~ ^[a-z0-9-]+\.spec\.js$ || ! -f tests/e2e/$file ]]; then
    echo 'Invalid or missing selected test file' >&2
    exit 1
  fi
  files+=("tests/e2e/$file")
  required+=(--required-file "$file")
done
mkdir -p playwright-json
private_results=$(mktemp -d "${RUNNER_TEMP:?}/layers-${phase}.XXXXXX")
native_offsets=
if [[ ${LAYERS_E2E_DISPOSABLE:-} == 1 ]]; then
  native_offsets="$private_results/native-offsets.json"
  node tests/e2e/helpers/hosted-browser-diagnostics.js start "$native_offsets" "$phase"
fi
publish_native_failure() {
  if [[ -n $native_offsets ]]; then
    node tests/e2e/helpers/hosted-browser-diagnostics.js failure "$native_offsets" "$phase"
  fi
}
export PLAYWRIGHT_HTML_OUTPUT_DIR="$private_results/html-report"
export PLAYWRIGHT_JSON_OUTPUT_FILE="$private_results/${phase}.json"
export LAYERS_HOSTED_RESULTS_DIR="$private_results/test-results"
status=0
# Failed tests still produce their real reports. Keep reports out of upload
# patterns until diagnostics have been sanitized, including failures.
console_log="$private_results/console.log"
npx playwright test "${files[@]}" --workers=1 --retries=0 --timeout="${LAYERS_E2E_CASE_TIMEOUT:-180000}" \
  --max-failures="${LAYERS_E2E_MAX_FAILURES:-0}" \
  --reporter=./tests/e2e/helpers/hosted-reporting-guard.js,github,html,json --trace=off \
  --output="$LAYERS_HOSTED_RESULTS_DIR" >"$console_log" 2>&1 || status=$?
if node tests/e2e/helpers/hosted-reporting-guard.js "$console_log"; then
  if [[ -f $PLAYWRIGHT_JSON_OUTPUT_FILE ]]; then
    mv "$PLAYWRIGHT_JSON_OUTPUT_FILE" "playwright-json/${phase}.json"
  fi
  if [[ -d $PLAYWRIGHT_HTML_OUTPUT_DIR ]]; then
    mv "$PLAYWRIGHT_HTML_OUTPUT_DIR" "playwright-${phase}-report"
  fi
  if [[ -d $LAYERS_HOSTED_RESULTS_DIR ]]; then
    mv "$LAYERS_HOSTED_RESULTS_DIR" "test-results-${phase}"
  fi
else
  echo 'Hosted diagnostics could not be sanitized; refusing to upload them' >&2
  publish_native_failure || true
  exit 1
fi
python3 scripts/verify-browser-suite.py "playwright-json/${phase}.json" "${required[@]}" || status=$?
if (( status != 0 )); then publish_native_failure || status=1; fi
exit "$status"
