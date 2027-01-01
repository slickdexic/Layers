# Source-bound drafts, PDF reading order and release qualification · December 27, 2026

This review follows `0eb41b92c6364d2f3e9944c4970e1113d5d440f5` and the
[legacy access and export security work](LEGACY_SECURITY_FOLLOWUP_2026_12_27.md).
The owner approved the [source-bound recovery brief](LEGACY_SOURCE_DRAFT_RECOVERY_BEHAVIOUR_BRIEF.md)
and the earlier [author reading-order behavior](REMAINING_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md#author-reading-order-r27-13).

## Legacy source-bound backup recovery

**DATA-3, HIST-4, SEC-2, UI-7.** The legacy file editor writes v3 records
with exact upload witness, SHA-1 and wiki/user/file/layer-set/PDF-page identity.
Each snapshot has a random immutable key. An editor reads back its replacement
before retiring its own previous record. Independent open tabs retain their
own backups, including records for the same file and page. A recent readable
exact-source draft uses the dated recovery prompt with explicit Cancel,
Discard and Recover. Confirmed Save retires only its owned or explicitly
recovered exact record. A source change, even an identical-byte re-upload with
a new witness, cannot silently recover the original record into the replacement.

Old unpinned and partially verified records remain available for explicit
preserved-draft review when their known identities agree. Known conflicting
identities are excluded. Unverified originals can be exported or explicitly
imported, and their raw bytes remain available. Malformed readable storage is
preserved for review when possible. The warning's light-theme text contrast
increased from 3.46:1 to 6.43:1, with the dark-theme contrast at 10.99:1.

All 222 focused tests pass, including concurrent same-source writers, a
replacement upload, matching and conflicting partial identity, distinct PDF
pages, storage failures, exact Save retirement and undoable recovery. An
injected state or history commit failure preserves the previous working state
and history branch where the editor can restore them, leaving the backup
available. Canvas and layer-panel refresh happen after Undo is recorded,
so a presentation failure leaves the applied recovery reversible. An
actual Chromium replay used the installed MediaWiki minifier and OOUI, the
candidate draft manager and its stylesheet, and shared browser storage in
two synthetic same-origin tabs. It verified the dated choices, Cancel and
Escape focus restoration, exact selective Discard, a successful recovery of
an empty layer list, original JSON download with byte equality and explicit
Import while retaining the original. The private captures are
`tmp/draft-pdf-followup-20261227/legacy-source-draft-exact.png`,
`legacy-source-draft-review.png` and `legacy-source-draft-probe-results.json`.
The release's manual and full installed-editor browser acceptance remain open.

## Native PDF author reading order

**DATA-1/3, HIST-4/6, UI-3/4/5/8/10.** The existing reading-order dialog
can operate on a qualified native PDF page's working copy. A complete PDF
timeline checkpoint carries the canvas and optional reading order alongside
its existing layer snapshot. The absence of an explicit order and an empty
explicit list are distinct values. Ordinary edits retain the order and prune
deleted IDs. Undo restores the original order as well as the layers, and an
order-only edit becomes one native history step without changing paint order.
The page-turn, draft and publication paths carry these exact checkpoints.

Whole-document Import and first-Save handoff preserve the per-page states and
existing group-history barriers. Recovery verifies layer IDs, dimensions,
source and admitted working fields. Earlier layer-only timeline entries remain
readable. A verified ordinary current checkpoint can be upgraded with its
exact working state; an unqualified group or transfer checkpoint cannot grant
the author action. Independent revision reconciliation retains a single-sided
order change, including automatic order, and refuses incompatible concurrent
order changes using the established conflict path.

History restoration prepares the display and complete writable timeline before
changing the working copy. A failed display commit rolls back the model, and
presentation refresh uses the already committed state. The authoring action
is gated by writable qualified history and ready recovery/publication services.

Focused qualification passed all 198 tests across six affected suites, then
all four final atomicity and qualification edge cases. The previous
compatibility rerun passed 378 tests. The earlier focused run exposed
incomplete first-Save and recovered-state comparisons, which now preserve
the complete working fields while verifying immutable source and geometry.
The targeted revision-reconciliation and layer-merge suites also passed.

The first complete JavaScript replay ran 20,315 tests and found three
compatibility failures outside the initial focused selection. Standalone
history required an unnecessary PDF helper, authorized recovery needed to
retain invalid-but-finite local edits for correction, and a delayed revision
confirmation needed to retain them through Undo. The compatibility repair
keeps that recovery behavior with a narrowly scoped PDF history transaction;
the ordinary working-copy and native publication validation continue to reject
invalid content. The six affected suites passed all 207 tests. Five additional
PDF history and recovery checks pass, including state admission, finite invalid
local values through Undo/Redo and a refused invalid publication that keeps
the unsaved work. The Chromium dialog replay also passed after the repair.

Chromium exercised the actual native editor session, PDF coordinator, adapter,
state and history managers and accessible dialog on a synthetic admitted
PDF page at 1,024 × 768, 360 × 740 and 320 × 568. Only the logical sequence
changed, Undo and Redo restored exact values, and focus returned to the opener.
The capture `tmp/draft-pdf-followup-20261227/native-pdf-reading-order-manual-360.png`
and `native-pdf-reading-order-results.json` record the bounded UI replay.
The existing native publication test independently verifies the server slot.

## Native qualification and coverage

**OPS-2/3/4, CARGO-4, SEC-2/6, HIST-6.** The native publication test now
checks two PDF pages with logical order distinct from paint order, followed
by an order-only revision. The exact previous slot, article text, geometry,
layer stacking and the other PDF page are preserved. The isolated MediaWiki
1.45.3 test run passed 2 tests and 43 assertions.

The mandatory Cargo-free report check now requires 97 named native cases
selected across 68 test classes, including the ordinary deferred legacy
reader, exact source and PDF export reauthorization, private cache and
source-suppression regressions and PDF publication. The report verifier
rejects missing, skipped, duplicate and zero-assertion mandatory results.
All 23 offline release and packaging tests pass.

The final exact JavaScript replay passed 20,316 tests in 376 suites.
Coverage is 93.79% statements, 87.26% branches, 94.92% functions and 95.06%
lines. All 1,803 standalone PHP tests passed with 4,581 assertions; changed
PHP files pass syntax and style. Grunt ESLint, stylelint and localization
checks pass, with the same five existing JavaScript lint warnings. TypeScript,
compatibility, API class references, parallel lists, atomicity, filename,
state-key, rate-limit, shipped-asset and emoji checks pass. The installed
MediaWiki minifier and Node parser accept all 249 registered JavaScript
sources. The reviewed code-growth and bundle limits pass without changing
the performance timing targets.

The candidate was loaded through MediaWiki's own extension registry in an
isolated native test process, using the existing test tables and repository
fixtures. The process verified that neither Cargo nor Page Forms was loaded.
The previous 73-case mandatory selection ran 80 tests and 2,302 assertions,
with two failures. The API reference had `sourcewitness` and `width` out of
alphabetical order, and the pre-migration File namespace test depended on
the previously used parser state. The reference and test fixture are repaired.
The expanded selection ran all 112 tests and 2,718 assertions successfully,
and the report verifier confirmed all 96 mandatory cases at that checkpoint.
The final reader-registration repair adds one more mandatory case. Its
combined Cargo-free native replay ran 191 tests and 4,533 assertions with
179 passes and 12 expected Cargo-specific gallery skips. All 97 mandatory
cases passed. The 49 gallery and named-selection tests replayed with Cargo
enabled passed with 1,675 assertions, including the 12 skipped cases.
Existing wiki content totals and the empty job queue matched before and afterward.

## Accessibility and performance investigation

**UI-3/4/5/8/10, PERF-6.** A controlled Chromium run exercised the actual
JPEG export, folder transfer and image/slide reading-order dialogs. Keyboard
focus cycling, escaping the dialog, shortcut isolation and compact layout
checks passed at 1,024, 360 and 320 pixels. The complementary replay used
right-to-left English fallback, the nighttime class and emulated tap input.
Axe reported zero violations against the tested WCAG 2.0, 2.1 and 2.2 A/AA
rules in 12 dialog states. This is bounded dialog evidence. Physical-device,
full MediaWiki-skin, screen-reader and language acceptance remains open.

The witnessed legacy reader still eagerly starts layer requests for every
deferred card. In a controlled 20-card Chromium page, three cards were
visible and all 20 were fetched and painted before scrolling. Peak requests
were five, visible pixel color was correct, and no synthetic task exceeded
50 ms. Seventeen offscreen requests fail the charter's PERF-6 deferral rule.
The [viewport behavior brief](LEGACY_READER_VIEWPORT_BEHAVIOUR_BRIEF.md)
records the repair and native article printing trade-off for owner approval.
Representative wiki and reference-hardware timing still needs acceptance.

**PERF-2, actual maintained wiki baseline.** The existing synthetic 100-layer
image owner `Layers release performance 20261119` (page 282, revision 2987)
on 8080 has a white original pixel at (50, 50) and a deliberately opaque
magenta layer at that coordinate. The repository's guarded native benchmark
verified the exact page and revision, pixel, successful native API read and
no external or non-GET requests. In two runs on `0eb41b92`, first scored
image-to-layer paint took 8,834.2 ms and 7,980.9 ms. The second run's five
scored samples were 7,980.9, 7,837.8, 8,807.7, 8,624.9 and 8,763.1 ms against
the unchanged 300 ms target. The recorded warm-up took 7,964.1 ms.
The Chromium 145.0.7632.6 resource waterfall showed serial ResourceLoader
startup (5,140–5,863 ms), the combined core/skin/Layers script response
(2,231–2,663 ms) and one private `layersread` response (671–801 ms).
This local measured environment misses the gate substantially. It warrants
server and module-registration profiling, including the legacy modules on
the page-owned fixture. The test did not change live settings or content.
Results reside in `tmp/draft-pdf-followup-20261227/native-reader-8080-baseline-report.json`.
The [reader-module repair](READER_MODULE_QUALIFICATION_2026_12_27.md) avoids
loading the legacy reader and modal on an owner-only page while retaining
actual legacy and mixed-page activation. Its targeted current-parser cache
refresh and preserved configuration address the unnecessary payload. The
server startup and authorized request wait still need separate profiling.

## Compatibility and deployment qualifications

The owner subsequently approved the viewport and native article print
behavior and the reviewed 8082 installation. The
[reader viewport and compatibility record](READER_VIEWPORT_COMPATIBILITY_2026_12_27.md)
tracks the new work and qualification.

The maintained MediaWiki 1.44.6 release-installation lane on port 8082 runs
the stable `0c2c6b0e` Layers image. A reviewed candidate package and approved
installation are necessary to qualify its changed code on that lane. The
existing persistent data volume, site configuration, upload paths, accounts
and combined Compose override are protected. [Development environments](DEVELOPMENT_ENVIRONMENTS.md#work-on-the-maintained-wikis)
records the maintained procedure. The MediaWiki 1.45.3 Cargo-free result above
covers the exact candidate's native PHP behavior on the latest core lane.
