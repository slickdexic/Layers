#!/usr/bin/env bash
# Capture raw fixture output privately and register only validated masks live.
set -euo pipefail
if [[ ${CI:-} != true || ${GITHUB_ACTIONS:-} != true || ${LAYERS_E2E_DISPOSABLE:-} != 1 || $# -lt 1 ]]; then
  echo 'Requires an explicit hosted synthetic fixture command' >&2
  exit 1
fi
case "$1" in
  tests/e2e/seed-page-owned-fixture.js|tests/e2e/helpers/verify-hosted-import.js|\
  tests/e2e/fixtures/provision-hosted-provider-sites.js|tests/e2e/fixtures/transition-hosted-provider-site.js|\
  tests/e2e/fixtures/verify-restored-provider.js|tests/e2e/fixtures/verify-hosted-provider-sites.js|\
  tests/e2e/fixtures/qualify-hosted-cargo-cache.js|tests/e2e/fixtures/diagnose-hosted-native-validator.js|\
  tests/e2e/fixtures/provision-hosted-history-copy-sites.js|tests/e2e/fixtures/verify-hosted-history-copy-sites.js|\
  tests/e2e/fixtures/provision-hosted-reader-sites.js|tests/e2e/fixtures/verify-hosted-reader-sites.js|\
  tests/e2e/fixtures/provision-hosted-migration-sites.js|tests/e2e/fixtures/seed-pdf-restore.js|\
  tests/e2e/fixtures/verify-hosted-migration-sites.js)
    ;;
  *)
    echo 'Unrecognized hosted fixture script' >&2
    exit 1
    ;;
esac
umask 077
private_dir=$(mktemp -d "${RUNNER_TEMP:?}/layers-fixture.XXXXXX")
console_log="$private_dir/console.log"
set +e
node "$@" 2>&1 | tee "$console_log" | node tests/e2e/helpers/hosted-fixture-console.js register-masks
statuses=("${PIPESTATUS[@]}")
set -e
if [[ ${statuses[1]} != 0 || ${statuses[2]} != 0 ]]; then
  echo 'Hosted fixture diagnostic capture failed; refusing raw output' >&2
  exit 1
fi
server_log=()
if [[ ${statuses[0]} != 0 ]]; then
  server_log=("$RUNNER_TEMP/layers-server.log")
fi
node tests/e2e/helpers/hosted-fixture-console.js publish "$console_log" "${server_log[@]}" || exit 1
exit "${statuses[0]}"
