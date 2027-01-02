# Qualifying the release package and browser suite

## Hosted synthetic matrix qualification

Before a reviewed hosted workflow update, run the official [actionlint](https://github.com/rhysd/actionlint) semantic validator against the exact workflow and check the release checksum for the downloaded tool. The January 1 first attempt confirmed that YAML parsing and Bash syntax alone do not detect unavailable GitHub expression contexts. The owner approved hosted disposable synthetic fixture expansion and the exact sanitized candidate push. The [qualification record](V2_HOSTED_BROWSER_EXPANSION_2027_01_01.md) tracks actual coverage against the full discovery. Each targeted phase must independently prove every case in its explicitly named spec files against current unfiltered discovery. Use exactly one actual JSON report per selected phase. For example:

```bash
python3 scripts/verify-browser-suite.py smoke-results.json --required-file smoke.spec.js --required-file modules.spec.js --required-file opacity-controls.spec.js
```

This selected-phase gate refuses missing/extra cases, any skip in a required spec, a retry, an unsuccessful result and invalid runner totals. Its output states the selected count against the complete inventory. One selected phase is partial qualification. The owner-approved hosted fixture matrix can establish complete sharded browser case coverage by verifying all 36 actual required phases and comparing their complete pass union with fresh unfiltered discovery. After downloading the complete artifacts for the exact reviewed GitHub event, run:

```sh
python3 scripts/verify-hosted-browser-matrix.py DOWNLOADED_ARTIFACTS --commit PUBLIC_COMMIT --receipt COMPLETE_MATRIX_RECEIPT.json
```

The complete-matrix gate requires all fixture-conditioned cases in each appropriate legacy, Parsoid, reader, history and provider phase, all exact browser IDs/files/projects from current unfiltered discovery, all native lane runtime receipts and the exact offline smoke commit, zero unexpected/retried/flaky results, and the same reviewed runtime source or its locally available documentation-only equivalent. Even a full case union fails if an applicable required phase is missing or unsuccessful. The normal `scripts/verify-browser-suite.py FIRST.json SECOND.json ...` remains available for complete unfiltered complementary reports. Both coverage paths still require independent actual fixture identity, source/owner/revision, provider/ownership conditions, migration and saved-data cleanup proof, the applicable native dependency qualification and the other release gates. The retired local recipes below are prior evidence; provision the reviewed new fixture configurations only on disposable hosted runners.

## Post-Beta1 stable acceptance

The [stable qualification record](V2_STABLE_QUALIFICATION_2027_01_01.md) separates the exact published Beta1 hosted results, full current browser discovery, new guarded native accessibility/migration/reliability evidence and open full-suite reconciliation. Historical local disposable-wiki recipes below are evidence of previous runs. Follow the maintained-environment policy in [development environments](DEVELOPMENT_ENVIRONMENTS.md) when selecting fixtures. Use the existing maintained root and isolated native tables for appropriate new checks, and obtain the owner's approval before creating a new local installation, port or container. The exact full browser inventory requires complementary clean runs rather than treating targeted hosted results or discovery as coverage.

## December 31 · Complex expansion and supported-version upgrades

The [supported upgrade and native expansion qualification](V2_TEMPLATE_EXPANSION_AND_SUPPORTED_UPGRADE_2026_12_31.md) records the verified literal gallery and native prose-group proof, database CHECK correction, exact released 1.8.5-to-candidate upgrade rehearsals on supported 1.47.2 and 1.46.6, and owner-approved maintained compatibility lane. Unresolved complex frames and historical migration paths retain their explicit acceptance boundaries.

The existing obsolete-core compatibility lanes retain their purpose. Check current supported core and PHP lifecycle and the actual upgrade, package, native, browser and data witnesses before final release. The published Beta1 exact hosted native matrix passed. Repeat the applicable workflow matrix on the eventual stable candidate.

Include the [native activation and complex-context qualification](V2_PARSOID_COMPLEX_CONTEXTS_AND_NATIVE_ACTIVATION_2026_12_31.md) for the actual default article parser, native gallery captions, independently witnessed template siblings, exact historical media and submitted form preview. Keep the existing labels and controls, and preserve refusal of unproved occurrences.

Include the [native expansion and default-Parsoid qualification](V2_PARSOID_EXPANSION_AND_DEFAULT_QUALIFICATION_2026_12_31.md) for the actual default page cache, role-specific control, revision-owned search/link and template-dependent caption proof. Run the final candidate in the supported native and compatibility configurations.

**Before deploying the 2.0 trial** run the [shared report inventory](SHARED_REPORT_UPGRADE.md) against the old installation. Keep affected or uncertain upgrades on hold.

These checks advance OPS-3 and OPS-4. Run them from the clean candidate
checkout. Keep reports local with the commit SHA, wiki version, browser,
loaded extensions, scenario, role and cleanup record.

## December 30 · Supported upstream runtime prerequisite

**SEC-6/7, OPS-1/3.** Check the exact candidate's MediaWiki release, PHP
SAPI and patch level against current upstream advisories and support
dates before signing off a production release. Current local 1.44.6
and 1.45.3 results are compatibility evidence. The official lifecycle
lists 1.44 as obsolete and 1.45 at its December 31, 2026 support end.
The existing local Docker interpreter inventory is also below PHP's
October 2026 critical fixes. Keep this deployment prerequisite open
until an authorized supported-core and vendor-patched interpreter
qualification passes on the reviewed candidate. Preserve the
maintained compatibility lanes, owner fixture data and exact
rollback backups. [MediaWiki lifecycle](https://www.mediawiki.org/wiki/Version_lifecycle/en)
and [PHP security release](https://www.php.net/archive/2026.php#2026-10-21-5).

The current supported qualification target is the official MediaWiki
1.47 LTS line. Review enabled extension and skin compatibility, signed
core provenance and actual PHP patch/module inventory first. Use the
existing main lane only after owner approval and backup verification.
Require native update, links/search/job maintenance, exact package and
revision/multislot data witnesses, source/REST/legacy permission checks,
and installed browser qualification before recording a supported
result. [MediaWiki upgrade guidance](https://www.mediawiki.org/wiki/Manual:Upgrading).

The current supported-core witness is the [8080 1.47 LTS qualification](V2_MEDIAWIKI_147_QUALIFICATION_2026_12_30.md).
Use its installed package identity and distinguish the unchanged compatibility
and reference lanes from the supported gate when recording release evidence.

Require default-Parsoid acceptance separately from legacy-parser qualification
on the supported core. The temporary setting on 8080 preserves the accepted
reader experience while the native reader and editor gates remain open.
[Parsoid reader qualification](NATIVE_PARSOID_QUALIFICATION_2026_12_30.md).
Include the [native VisualEditor media checks](V2_PARSOID_VISUALEDITOR_QUALIFICATION_2026_12_30.md) for
edited options, stock browser transport, revision ancestry and the Layers slot.
Include the [native exact-source checks](V2_PARSOID_EXACT_SOURCE_QUALIFICATION_2026_12_30.md) for retained upload bytes,
archive reauthorization and ordinary-media fallback.
Include the [exact repeat checks](V2_PARSOID_NAMED_REPEAT_QUALIFICATION_2026_12_30.md) for the witnessed current legacy upload,
private owner originals, viewport admission and immutable PDF output.
Include [archived PDF recovery](V2_PARSOID_ARCHIVED_PDF_PREVIEW_QUALIFICATION_2026_12_30.md) for native fallback, empty and saved
pages, suppression, link focus and full-size navigation.
Include the [native form and source preview checks](V2_PARSOID_FORM_PREVIEW_QUALIFICATION_2026_12_30.md) for submitted
base verification, layer-only revision invalidation and read-only fallback.
Include [native creation and optional extension qualification](V2_PARSOID_NATIVE_CREATION_QUALIFICATION_2026_12_30.md)
for exact current first-Save admission, source replacement, noedit,
whole-PDF publication and all four Cargo/Page Forms registration combinations.
Include [native repeated/template creation and polygon history](V2_PARSOID_REPEATED_TEMPLATE_CREATION_AND_POLYGON_2026_12_31.md)
for independently verified missing media, conditional native controls,
private source bytes, active point Undo/Redo, one-entry Done semantics and
healthy replay after native rollback.
Include [exact PDF editor and complex native template expansion](V2_PARSOID_PDF_EDITOR_AND_TEMPLATE_EXPANSION_2026_12_31.md)
for private PDF backgrounds, refusal and retry, saved and sparse page
navigation, source-bound first-Save handoff and verified caption provenance.

## Check the archive

With Node dependencies installed and Python 3.12 or newer, run
`python3 scripts/check-release-package.py FULL_COMMIT_SHA` using the full
output of `git rev-parse HEAD`. CI uses the event SHA. The command builds a
temporary source archive, checks its receipt, counts files, compares the
extension manifest with Git and verifies the extracted assets. It does
not publish or retain a release. The normal release builder remains separate.

## Measure a disposable local benchmark

**PERF-0/2/5, OPS-3, DATA-1.** Use a separate synthetic wiki on
`http://localhost:8080/layers_m4_bench_<id>` with lowercase letters,
digits and underscores in the ID. Check that siteinfo reports the
exact script path. Serve the standard logo and check that static
files load without redirecting to the root wiki.

1. Use a migrated site with the candidate runtime, a synthetic
   800 × 600 PNG as the first image and a dedicated test editor.
   Seed `Layers_browser_acceptance` with the exact main text and
   Welcome Slide from `tests/perf/benchmark.spec.js`. Check both
   slots. Keep the owner quiet for ten minutes after another author.
2. Set `LAYERS_E2E_DISPOSABLE=1` and point `LAYERS_ACCEPTANCE_CONFIG`
   at a private temporary JSON file containing `base`, `username`
   and `password`. Use the full script URL above with no trailing
   slash. Both writable tests check the path before login. An
   unexpected path or root target in disposable mode must fail.
3. From the checkout run
   `npx playwright test -c tests/perf benchmark.spec.js j105-perf5-profile.spec.js --workers=1 --retries=0`.
   Preserve the five iterations and exact first sample. Match the
   first red pixel against core image load separately from full
   page load. A missing image, canvas or timing witness is a failure.
4. For server timings, record the ten labelled `X-Layers-Perf5`
   requests on that fixture only. Pair each Save and historical read
   with its revision IDs. Confirm all five editor Save parents and
   both restored slots after each suite. Keep browser and server
   intervals separate. Remove the temporary configuration, timing
   code and synthetic site after checking readback.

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
other pre-migration. On the latter, enable PdfHandler and upload
`tests/fixtures/assets/test-multipage.pdf` as `JourneyM4.pdf`. Check the
two pages render at 416 × 208 and 208 × 416. Neither site needs Cargo. Use a fresh context per test.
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
6. Each seed batch contains 22 migrated and seven pre-migration pages,
   including a witness per site. The namespace case also creates a pair
   of previously absent main and Project pages. Retain these probes until
   the independent readback. Inspect the original 21 attachments plus
   the four [editor and Move cases](#editor-and-move-fixtures) and two
   [adoption readbacks](#adoption-and-history). For each site, query
   the seeded IDs with `rvslots=*` and compare
   the complete revision chain, both final slots and the untouched witness
   against that site's receipt and original revisions. A draft without
   a Save must still have the same revision ID.
7. For the unfiltered run combine the two history sites with the editor,
   legacy image, scoped PDF, accessibility, Copy, search, optional Cargo,
   shown-set, migration and bare-name fixtures. Use fresh sites or untouched
   batches. Keep the general pilot configuration unset with no fallback
   file present. Check the original reports, independent reads and cleanup
   against one commit and inventory before removing the twelve sites.

### Adoption and history

**HIST-4/6/8, TYPES-2/4, DATA-1.** Run
`npx playwright test --workers=1 --retries=0 page-owned-journey-acceptance.spec.js`
on the pre-migration history site after the quiet period. Keep the dedicated
`journey`, `isolation` and `witness` pages separate.

1. Require an unused shared slide, image layer set and page-two PDF layer
   set. The second owner embeds the same three originals. The retained
   adoption form is reached directly. Check the destination page ID,
   base revision, exact raw embed, UTF-8 byte offset, shared version ID
   and the file timestamp where applicable.
2. For each adoption use the saved overlay to open the exact surface.
   Move the rectangle one pixel right, Save and Close. Check both tagged
   revisions, shifted pixels in the current article and unshifted pixels
   in the old revision. Require the same file hash, page and rendition
   URL. The portrait second PDF page must be exercised.
3. Verify the second page and the shared versions after each step. Check
   both restored slots on both owners before deleting only this test's
   shared versions. A failed or uncertain publication requires review.
   Independently verify 11 revisions including the original and cleanup
   for `journey` and three for `isolation`. Verify the unchanged witness.

### Copy fixtures

**HIST-5, TYPES-3, UI-3.** Use a dedicated migrated installation without
Cargo at `http://localhost:8080/layers_m4_history_copy_<id>`. Upload an
800 × 600 `LegacyCanvas.png`. Use the same disposable flag and setup
account variables as the history seeder. Set `LAYERS_COPY_SERVER`,
`LAYERS_COPY_BATCH` and `LAYERS_COPY_SEED` to the site URL, fresh batch
and unused private receipt path. Run
`node tests/e2e/fixtures/seed-copy-fixtures.js`. Replace setup credentials
with `LAYERS_COPY_USERNAME` and `LAYERS_COPY_PASSWORD` for a different
layer editor. After ten minutes run both `page-owned-copy.spec.js` and
`page-owned-copy-from-list.spec.js` with one worker and no retries.

Check the direct confirmation and the editor picker separately. Verify
Cancel, the pinned preview and summary, keyboard actions, empty results,
duplicate names and refusal after a concurrent edit. Inspect both
`copy-readback` attachments. Recheck the two original source revisions,
file upload, restored destinations and untouched witness independently.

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

### Native search and optional Cargo fixtures

**SRCH-1/2, CARGO-1/3, TYPES-2/4.** Use two migrated installations.
Keep the search site Cargo-free. Use a separate site with stock Cargo
for the report case. Each site uses a different setup and test editor.

1. Use `http://localhost:8080/layers_m4_search_<id>` and
   `http://localhost:8080/layers_m4_cargo_<id>`. Give the search site
   two distinct 800 × 600 JPEGs named `B010.jpg` and `B020.jpg` and the
   multipage `Layers migration fixture B.pdf` with 384 × 288 point pages
   that render at 800 × 600. Generate these files offline with
   `node tests/e2e/fixtures/generate-search-media.js <new-directory>`.
   Run MediaWiki jobs for native indexing. The local proof used a
   separate SQLite file for stock Cargo via `$wgCargoDBfilePath`.
   Creation stalled in a shared file. This qualification covers the
   separate-file setup. Do not make it a Layers requirement.
2. Set the disposable flag and setup credentials as for history. Set
   `LAYERS_SEARCH_SERVER`, `LAYERS_SEARCH_BATCH` (1–12 lowercase letters
   or digits) and `LAYERS_SEARCH_SEED` (new private receipt path). Run
   `node tests/e2e/fixtures/seed-report-fixtures.js search`. Repeat with
   the Cargo site's credentials, replacing `SEARCH` with `CARGO` and
   passing `cargo` to the seeder. Remove setup credentials.
3. After the quiet period, put the receipt's JSON text in
   `LAYERS_SEARCH_ACCEPTANCE` and set `LAYERS_SEARCH_ACCEPTANCE_USER`
   and `LAYERS_SEARCH_ACCEPTANCE_PASSWORD`. Set the corresponding
   `CARGO` variables. Only the report site's test editor needs
   `recreatecargodata` and `runcargoqueries`.
4. Run `page-owned-search-pdf-gallery.spec.js` and
   `page-owned-cargo.spec.js`. Check search results, page two and gallery
   cards independently of Cargo. Require both report modes to stay empty
   after Save, Hide, Restore, rebuilds and template removal. Confirm exact
   slot restoration and parent chains. Keep both installations until
   independent readback. These checks cover ordinary public content.

### Three migration fixtures

**HIST-4/8, SRCH-1/2, OPS-1/4.** These are local test-environment paths.
The extension itself has no container dependency.

1. Prepare three empty pre-migration SQLite installations without Cargo
   on the test wiki. For each lane (`shown`, `bare`, `migration`) use
   a fresh ID of the form `layers_m4_mig<id>_<lane><digits>_<suffix>`.
   Use lowercase letters and digits in the ID and suffix. Set the
   database name to the ID and the script path to `/<wikiid>`.
2. In the local `mediawiki-145` test container use MediaWiki under
   `/var/www/html` and separate `/tmp/<wikiid>/` directories containing
   `db`, `uploads`, `LocalSettings.php` and the candidate `Layers` checkout.
   After installation, require the site's own
   `Layers/tests/e2e/fixtures/migration-identity.php` in its temporary
   settings only. Enable PdfHandler, uploads and replacement, slides,
   native jobs and layer editing. Give each site its own test editor.
   Stop if the web or maintenance process disagrees on the installation.
3. Set `LAYERS_E2E_DISPOSABLE=1`, the site's `LAYERS_SEED_USERNAME`
   and `LAYERS_SEED_PASSWORD` and a new private receipt path in
   `LAYERS_M4_<LANE>_SEED` with the lane in uppercase. For each site run
   `node tests/e2e/fixtures/seed-migration-sites.js <lane> http://localhost:8080/<wikiid>`.
   Keep the three receipts. For each site, pass the **same editor that
   wrote its seed revisions** through `LAYERS_M4_<LANE>_USERNAME` and
   `LAYERS_M4_<LANE>_PASSWORD`. Keep these values in the local process
   and clear the setup variables. Never include them in a receipt or log.
   Allow ten minutes after the last seed edit on any site. Before launch,
   check the authenticated username against the owner revision on `bare`
   and `shown` and the file revisions on `migration`. A second editor
   with identical rights still fails the author check. Preserve the
   report and use new sites if an author differs.
4. Run `shown-set-search.spec.js` before conversion on its own site.
   The `bare` seeder converts only its site for
   `bare-names-after-migration.spec.js`. The `migration` site stays
   unconverted until `migration-fixtures.spec.js` runs. Check the plan,
   stored surfaces, upload versions, rendered results and repeat run.
   On the migration fixture leave the original namespace scope in place
   through preview, refusal and scoped writes. The test explicitly enables
   the affected namespaces only on that disposable site for the resumed
   run. Keep the marker file absent at setup. Check both CC displays,
   Project, Template, the consumer and both plain controls. Record the
   visible layer text or shapes and the source pins as well as revisions.
   For another attempt use new sites. Keep failed evidence separate.
