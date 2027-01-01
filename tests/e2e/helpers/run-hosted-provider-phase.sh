#!/usr/bin/env bash
# Run one exact, explicitly provider-conditioned hosted browser phase.
set -euo pipefail
[[ ${CI:-} == true && ${GITHUB_ACTIONS:-} == true && ${LAYERS_PROVIDER_HOSTED:-} == 1 && $# == 1 ]]
[[ $(git rev-parse HEAD) == "${GITHUB_SHA:?}" ]]
phase=$1
media=page-owned-media-fields.spec.js
optional=page-owned-optional-fields.spec.js
rate='PDF creation limit preserves both unsaved pages and allows a same-tab retry'
filter=()
case "$phase" in
  native) lane=native; file=$media; filter=(--grep-invert "$rate") ;;
  rate) lane=rate; file=$media; filter=(--grep "$rate") ;;
  archive) lane=archive; file=page-owned-archive-fields.spec.js ;;
  both) lane=both; file=$optional ;;
  cargoonly) lane=cargoonly; file=$optional ;;
  forms-only|neither) lane=both; file=$optional ;;
  cargo-report) lane=report; file=page-owned-cargo.spec.js ;;
  search) lane=report; file=page-owned-search-pdf-gallery.spec.js ;;
  *) echo 'Unknown hosted provider phase' >&2; exit 1 ;;
esac
if [[ $lane != report ]]; then
  prefix="LAYERS_PROVIDER_${lane^^}_"
  key=${prefix}SERVER; export LAYERS_FIELD_TEST_SERVER=${!key:?}
  key=${prefix}IDENTITY; export LAYERS_FIELD_TEST_IDENTITY=${!key:?}
  key=${prefix}USER; export LAYERS_FIELD_TEST_USER=${!key:?}
  key=${prefix}PASSWORD; export LAYERS_FIELD_TEST_PASSWORD=${!key:?}
  key=${prefix}CARGO; export LAYERS_TEST_CARGO=${!key:?}
  key=${prefix}FORMS; export LAYERS_TEST_FORMS=${!key:?}
  export LAYERS_FIELD_TEST_LANE=$lane
  export LAYERS_TEST_PDF_TURN_LIMIT=0
  [[ $phase != rate ]] || export LAYERS_TEST_PDF_TURN_LIMIT=1
  if [[ $phase == forms-only || $phase == neither ]]; then
    [[ ${LAYERS_TEST_RETAINED_REVISION:?} =~ ^[1-9][0-9]*$ ]]
    [[ ${LAYERS_TEST_CARGO} == 0 ]]
    [[ $phase != forms-only || ${LAYERS_TEST_FORMS} == 1 ]]
    [[ $phase != neither || ${LAYERS_TEST_FORMS} == 0 ]]
    node -e 'const assert=require("node:assert/strict");const deadline=Number(process.env.LAYERS_PROVIDER_BOTH_NOT_BEFORE); const wait=Math.max(0,deadline-Date.now());assert(Number.isFinite(deadline)&&wait<=61000);setTimeout(()=>{},wait);'
  else
    unset LAYERS_TEST_RETAINED_REVISION
  fi
else
  unset LAYERS_FIELD_TEST_SERVER LAYERS_TEST_RETAINED_REVISION
  node -e 'const assert=require("node:assert/strict");const deadline=Number(process.env.LAYERS_PROVIDER_REPORT_QUIET_UNTIL); const wait=Math.max(0,deadline-Date.now()+1000);assert(Number.isFinite(deadline)&&wait<=601000);setTimeout(()=>{},wait);'
fi
mkdir -p playwright-json
private_results=$(mktemp -d "${RUNNER_TEMP:?}/layers-provider-${phase}.XXXXXX")
export PLAYWRIGHT_HTML_OUTPUT_DIR="$private_results/html-report"
export PLAYWRIGHT_JSON_OUTPUT_FILE="$private_results/provider-${phase}.json"
export LAYERS_HOSTED_RESULTS_DIR="$private_results/test-results"
status=0
console_log="$private_results/console.log"
node tests/e2e/helpers/hosted-browser-diagnostics.js start "$private_results/native-offsets.json" "provider-${phase}"
npx playwright test "tests/e2e/$file" "${filter[@]}" --workers=1 --retries=0 --timeout=240000 \
  --reporter=./tests/e2e/helpers/hosted-reporting-guard.js,github,html,json --trace=off \
  --output="$LAYERS_HOSTED_RESULTS_DIR" >"$console_log" 2>&1 || status=$?
if node tests/e2e/helpers/hosted-reporting-guard.js "$console_log"; then
  [[ ! -f $PLAYWRIGHT_JSON_OUTPUT_FILE ]] || mv "$PLAYWRIGHT_JSON_OUTPUT_FILE" "playwright-json/provider-${phase}.json"
  [[ ! -d $PLAYWRIGHT_HTML_OUTPUT_DIR ]] || mv "$PLAYWRIGHT_HTML_OUTPUT_DIR" "playwright-provider-${phase}-report"
  [[ ! -d $LAYERS_HOSTED_RESULTS_DIR ]] || mv "$LAYERS_HOSTED_RESULTS_DIR" "test-results-provider-${phase}"
else
  echo 'Provider diagnostics could not be sanitized; refusing to upload them' >&2
  node tests/e2e/helpers/hosted-browser-diagnostics.js failure "$private_results/native-offsets.json" "provider-${phase}" || true
  exit 1
fi
python3 scripts/verify-provider-browser-phases.py --phase "$phase" "playwright-json/provider-${phase}.json" || status=$?
if (( status != 0 )); then
  node tests/e2e/helpers/hosted-browser-diagnostics.js failure "$private_results/native-offsets.json" "provider-${phase}" || status=1
fi
exit "$status"
