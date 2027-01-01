#!/usr/bin/env bash
# Exact isolated before/after reader and named-set browser phases.
set -euo pipefail
if [[ ${CI:-} != true || ${GITHUB_ACTIONS:-} != true || ${LAYERS_E2E_DISPOSABLE:-} != 1 ||
      ${LAYERS_E2E_READER_HOSTED:-} != 1 || $# != 1 ]]; then
  echo 'Requires one hosted synthetic reader phase' >&2
  exit 1
fi
lane=$1
case "$lane" in
  named)
    file=named-sets.spec.js
    export TEST_FILE=Test_image.png
    ;;
  a11y-pre|a11y-post)
    file=accessibility.spec.js
    prefix=LAYERS_A11Y_PRE_
    if [[ $lane == a11y-post ]]; then prefix=LAYERS_A11Y_POST_; fi
    for setting in SERVER USERNAME PASSWORD SEED; do
      variable="$prefix$setting"
      export "LAYERS_A11Y_$setting=${!variable:?}"
    done
    export LAYERS_A11Y_HOSTED_LANE="$lane"
    export LAYERS_E2E_CASE_TIMEOUT=300000
    ;;
  scoped)
    file=page-owned-scoped-identity.spec.js
    export LAYERS_E2E_CASE_TIMEOUT=720000
    ;;
  *)
    echo 'Unknown hosted reader phase' >&2
    exit 1
    ;;
esac
# Revalidate the live fixture identity before time is spent waiting for the
# ordinary history quiet rule. Named shared-set tests do not need that wait.
node - "$lane" <<'NODE'
const assert = require('node:assert/strict');
const { lanes, hostedReceipt } = require('./tests/e2e/helpers/hosted-reader-site');
(async () => {
  const lane = process.argv[2];
  const prefix = lanes[lane].prefix;
  const receipt = await hostedReceipt(lane, process.env[prefix + 'SERVER'], process.env[prefix + 'SEED']);
  assert.equal(Number(process.env[prefix + 'QUIET_UNTIL']), receipt.quietUntil);
  assert(Number.isSafeInteger(receipt.quietUntil));
  if (lane !== 'named') {
    const wait = Math.max(0, receipt.quietUntil - Date.now() + 1000);
    assert(wait <= 601000);
    await new Promise(resolve => setTimeout(resolve, wait));
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
NODE
status=0
outcome=passed
bash tests/e2e/helpers/run-hosted-selected-phase.sh "$lane" "$file" || { status=$?; outcome=failed; }
bash tests/e2e/helpers/run-hosted-fixture.sh tests/e2e/fixtures/verify-hosted-reader-sites.js "$lane" "$outcome" || status=$?
exit "$status"
