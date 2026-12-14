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

### History and recovery fixtures

Use two disposable installations on `http://localhost:8080` with script
paths matching `/layers_m4_history_<id>`. Both need Layers, Vector 2022 and
an 800 × 600 PNG named `LegacyCanvas.png`. Keep one site migrated and the
other pre-migration. Neither needs Cargo. Use a fresh context per test.
Do not point these variables at the root wiki.

1. Set `LAYERS_E2E_DISPOSABLE=1`, a fresh lower-case alphanumeric
   `LAYERS_HISTORY_BATCH`, `LAYERS_HISTORY_SERVER` and
   `LAYERS_HISTORY_SHARED_SERVER`. Include the script directory in each URL.
   Set `LAYERS_HISTORY_SEED` and `LAYERS_HISTORY_SHARED_SEED` to **new**
   local JSON paths outside the served web tree.
2. Supply an ordinary setup editor in `LAYERS_SEED_USERNAME` and
   `LAYERS_SEED_PASSWORD` on the migrated site. Run
   `node tests/e2e/fixtures/seed-history-fixtures.js migrated`.
   Switch the setup editor to the pre-migration site and run the same command
   with `shared`. Remove setup credentials from the test process.
   The seeder creates pages with the Action API, checks both saved slots,
   then writes page names, IDs and revision IDs to the two receipts.
   After any interrupted seed, investigate the created pages and use a new
   batch. Never reset an existing page to make a check pass.
3. Provide five synthetic account pairs. Append `USERNAME` and `PASSWORD`
   to each prefix. Use `LAYERS_HISTORY_` for a normal layer editor,
   `LAYERS_HISTORY_TOOLS_` for a different layer editor with rollback,
   `LAYERS_HISTORY_LIMITED_` for an editor with text editing but no
   `editlayers`, `LAYERS_HISTORY_SHARED_` for the pre-migration editor and
   `LAYERS_HISTORY_MOVE_` for the editor with move and suppressredirect.
   Keep the rollback tester distinct from the setup editor. Anonymous
   readers on the migrated fixture can read but cannot edit.
4. Wait at least ten minutes after the last seed revision. Run the five
   `page-owned-workflow` cases and the `page-owned-summary`,
   `page-owned-history-tools`, `page-owned-diff-restore` and
   `page-owned-refusal-message` specs first. Check that each owner ends
   with its original two slots, every intervening revision has the expected
   editor and parent and the witness remains unchanged. Review the
   `history-readback` attachments. Stop on an unconfirmed Save. Use a
   new batch for the unfiltered run. Preserve failed reports separately.
5. On unused owners in the same batch, run the seven cases in
   `page-owned-{binding,file-binding,named-embeds,rename,fields}.spec.js`
   followed by the five in
   `page-owned-{create,default-on,adoption,file-adoption}.spec.js`.
   Expand the lists into individual file names. Run one Chromium worker
   with retries disabled. Check the pre-migration field, slide and image
   cases on the shared-set fixture. An adoption form reached by its
   compatibility URL is a separate check from opening an article overlay.
6. Each seed batch contains 22 migrated and five pre-migration pages,
   including a witness per site. The namespace case also creates a pair
   of previously absent main and Project pages. Retain these probes until
   the independent readback. Inspect the original 21 attachments plus
   the four [editor and Move cases](#editor-and-move-fixtures). For each site, query the seeded IDs with `rvslots=*` and compare
   the complete revision chain, both final slots and the untouched witness
   against that site's receipt and original revisions. A draft without
   a Save must still have the same revision ID.
7. For the full run use the two newly seeded sites alongside the editor,
   legacy image, scoped PDF and accessibility sites. Keep the general pilot
   configuration unset with no fallback file present. Use the same commit
   and inventory throughout. Check the original reports, independent reads
   and fixture cleanup before removing the six disposable installations.

### Editor and Move fixtures

**OPS-3/4, UI-3/7, HIST-4/6.** The migrated seed now reserves four
additional owners named `formats`, `types`, `properties` and `move`.
Each starts with the same recorded two-slot baseline and its own page ID.
Use the history setup above. Require a fresh batch if seeding is interrupted.
Check the receipt for 22 pages before starting the ten-minute quiet period.
Leave the reserved batch for the complete suite untouched.

1. Give a dedicated synthetic editor `move` and `suppressredirect` on the
   disposable site only. Supply `LAYERS_HISTORY_MOVE_USERNAME` and
   `LAYERS_HISTORY_MOVE_PASSWORD`. Check effective rights for each account
   through `meta=userinfo`. The text-only control must have `edit` and lack
   `editlayers`. Explicit fixture groups can separate those rights.
2. With the same local environment, run the four specs together.
   `npx playwright test --workers=1 --retries=0 "page-owned-journey-(drawing-tools|layer-types|properties|move)\.spec\.js"`
   Use a new output directory and retain the JSON report. The real overlay
   must open the expected page ID, surface and revision. Confirm the URL,
   editor initialization, `no-store` response and absence of a recovery dialog.
   Use **Close** after saving. Direct navigation can retain editing history.
3. For Move, the destination is the seeded title with `_moved` appended.
   Stop on an occupied destination, unconfirmed publication, wrong author
   or intervening edit. Verify the original ID and both slots through any
   null revision created by MediaWiki. Check the moved page, history,
   Restore and return move. Leave no redirect in either direction.
4. Read the wiki again from an independent client. Verify the actor and
   immediate parent on each step. Compare the final main and Layers slots
   with the baseline, and check the witness. Keep failed attempts separate
   and unmodified. Never reset a page to its last observed revision.
5. Confirm a linear gradient reaches the model before choosing Solid Color.
   The page-owned editor with working-copy history saves `gradient: null`.
   Require that exact marker and the chosen fill through readback and reopen.
   An unchanged Save must return success with the existing revision and both
   original slots for that revision. Waiting for a timer alone proves nothing.
   Keep the separate [Solid Color regression](GRADIENT_REGRESSION_REPAIR_2026-11-18.md#solid-color-follow-up)
   for arrows, text, Undo, Redo and draft recovery in the full run.
