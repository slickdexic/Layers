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

### Local browser fixtures

Use Chromium and one worker. Never point the suite at production. Each
site below runs on `http://localhost:8080` with synthetic data, an isolated
database and uploads, an ordinary test editor, the same Layers runtime
and its own script directory. When running without a pilot configuration,
set `LAYERS_ACCEPTANCE_CONFIG` to a known nonexistent local path so the
default configuration is not loaded. Keep test credentials in process
environment variables and raw reports outside the web root.

1. Set `CI=true`, `LAYERS_E2E_DISPOSABLE=1` and `TEST_ALL_CATEGORIES=1`.
   Set `MW_SERVER` to the migrated wiki including its script directory and
   supply `MW_USERNAME` and `MW_PASSWORD` for that site. Use the CI editor
   seed on `Layers_browser_acceptance` with the empty `presentation` slide.
   Set both `LAYERS_ACCESSIBILITY_OWNER` and `LAYERS_VIEWPORT_OWNER` to
   the separate keyboard fixture. Set the corresponding `_SURFACE` values
   to its saved slide with an unlocked text layer.
2. Set `LAYERS_PDF_RESTORE_OWNER` on the same site to a dedicated page
   starting with `Layers_pdf_restore_acceptance_`. Include the marker
   `Dedicated PDF history restore acceptance fixture.` and embed page one
   of the local two-page test PDF with a named layer set. Seed one PDF
   member on page one and a separate slide with an editable text layer.
   Verify both slots after cleanup. The first page is 416 × 208 and the
   second is 208 × 416 in the local PDF handler.
3. Use `LAYERS_LEGACY_SERVER` with path `/layers_e2e_legacy_<id>`
   for the **unmigrated** wiki. Set its own `LAYERS_LEGACY_USERNAME`
   and `LAYERS_LEGACY_PASSWORD`. Set `TEST_FILE` to its dedicated
   800 × 600 image and seed set `001`. Verify migration is false.
   After the run verify every starting set remains and all run-prefixed
   sets are gone.
4. Use `LAYERS_SCOPED_SERVER` with path `/layers_m4_scoped_<id>` on
   a separate migrated wiki. Use its own `LAYERS_SCOPED_USERNAME` and
   `LAYERS_SCOPED_PASSWORD`. Provision both exact main texts from
   `page-owned-scoped-identity.spec.js`, one Welcome Slide with ID
   `presentation` on the destination and an empty snapshot on the source.
   Include the independent witness, `B010.jpg` and the three-page
   `Layers migration fixture B.pdf`. Leave both owners quiet for ten
   minutes before preflight. The original wiki's special baseline IDs do
   not apply here. Verify both restored owners and the unchanged witness.
5. **Accessibility follow-up** uses `LAYERS_A11Y_SERVER` at
   `/layers_e2e_a11y_<id>`, with its own `LAYERS_A11Y_USERNAME` and
   `LAYERS_A11Y_PASSWORD`. Provision a separate owner named
   `Layers_browser_acceptance` with exactly
   `Dedicated automated Layers history acceptance page.` as the main slot
   and a saved, empty Welcome Slide with ID `presentation`. Include one
   800 × 600 PNG and enable Vector 2022. Leave the owner quiet for ten
   minutes. Run before and after migration on independent fixtures. Require
   seven screens in both themes before migration and six in both themes
   after migration. Check the restore revision against both original slots.
   The pre-migration check also verifies deletion of the temporary shared
   slide. Retain axe output for each mode. Do not count the targeted runs
   toward unfiltered coverage.
6. Do not enable root-only tests by pointing a shared configuration at a
   disposable path. First port each test's fixture checks, writes and
   cleanup together. In particular, migration maintenance must use the
   same isolated settings as its web requests. Preserve the original
   configuration checks and require independent evidence for every skip.
