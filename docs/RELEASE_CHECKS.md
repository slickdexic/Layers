# Qualifying the release package and browser suite

These checks advance OPS-3 and OPS-4. Run them from the clean candidate
checkout. Keep reports local with the commit SHA, wiki version, browser,
loaded extensions, scenario, role and cleanup record.

## Check the archive

With Node dependencies installed and Python 3.12 or newer, run
`python3 scripts/check-release-package.py FULL_COMMIT_SHA` using the full
output of `git rev-parse HEAD`. CI uses the event SHA. The command builds a
temporary source archive, checks its receipt, counts files, compares the
extension manifest with Git and verifies the extracted assets. It does
not publish or retain a release. The normal release builder remains separate.

## Reconcile browser cases

1. Provision the matching runtime and synthetic fixtures on the local test
   wiki. Verify the test accounts, configuration and cleanup for each suite.
   Use separate runs for conditions such as Cargo installed and Cargo absent.
   Keep the checkout, Playwright version and project names the same.
2. Set `PLAYWRIGHT_JSON_OUTPUT_FILE` to a new local file for each run.
   Use `npx playwright test --workers=1 --retries=0 --reporter=json`
   with no filters. Keep the exit code. A failed run requires investigation
   and a fresh run after correction. Do not mix different revisions.
3. Run `python3 scripts/verify-browser-suite.py FIRST.json SECOND.json`
   with the actual complete reports. One file suffices if every case ran.
   The verifier discovers the inventory again. Every run must contain the
   exact inventory. An explicit skip needs a pass in another run. A retry,
   failure, interruption, empty result or missing case fails reconciliation.
4. Inspect which configuration passed each required journey. The verifier
   measures case coverage only. It cannot attest to the deployed runtime,
   fixture quality, required passes in both configurations, visual approval
   or cleanup. Keep those checks separate. A targeted CI run only covers
   its selected cases.

Run the offline controls with `python3 -m unittest discover -s tests/release`.
