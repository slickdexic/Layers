# Native page-history regression tests

## Final hosted native and browser results

The [hosted compatibility report](V2_HOSTED_COMPATIBILITY_QUALIFICATION_2027_01_01.md) records all 125 required Cargo-free tests per legacy core and all 38 on 1.47 default native Parsoid, zero native failures or errors, and all 46 hosted browser cases passing. The hosted SQLite optional-free matrix complements the maintained installed optional-provider and MySQL tests.

## Pending Save and contextual layer action browser qualification

The [hosted compatibility follow-up](V2_HOSTED_COMPATIBILITY_QUALIFICATION_2027_01_01.md) documents the actual disabled Save during a held response, duplicate pointer and keyboard attempts, exact post-reload draft backup comparisons with the one allowed departing-writer timestamp, and global editor action availability alongside selection-dependent movement. Preserve these outcome assertions when maintaining browser tests.

## Existing-draft browser qualification

The [hosted compatibility follow-up](V2_HOSTED_COMPATIBILITY_QUALIFICATION_2027_01_01.md) records the actual current recovery dialog, native reload evidence, approved Recover changes, Discard changes, Keep draft, Discard draft and Cancel actions, and the independent accessibility job condition. Use the exact existing-draft or creation context and assert actual dialog visibility before an action. Keep the existing Save and storage assertions.

## Hosted compatibility follow-up

The [hosted compatibility qualification](V2_HOSTED_COMPATIBILITY_QUALIFICATION_2027_01_01.md) records the first actual hosted execution and the required core-generated PHPUnit configuration for MediaWiki 1.46 and 1.47, preserving the native test suites and report guards. The older-core native publication and special-page restriction tests cover explicit current-parent identity, denied direct dispatch, authorized history and Slides controls and exact preserved data.

## December 31 · Native history, preview and helper proofs

The [native expansion and beta readiness qualification](V2_BETA_READINESS_AND_SECURITY_2026_12_31.md) records the required historical and verified submitted Template default, generated/gallery-only helper ordering, repeated-frame refusal, hidden option and invalid metadata cases, and full migration admission. The native suites cover default and explicit expansion, exact saved source, native serialization, preview authorization and both supported installed cores. The current report identifies unsupported contexts and the hosted workflow status.

## December 31 · Dynamic source and full migration regressions

The [dynamic template and full migration qualification](V2_DYNAMIC_TEMPLATE_AND_FULL_MIGRATION_2026_12_31.md) records the newly mandatory exact dynamic gallery full/selective cases, nested defaulted and panel contexts, the standalone Template default, ordered gallery hints and exact native migration selection, and unindexed excluded/enrolled owner preflight. The 1.47 default-native selection includes `FileNamespaceCheckTest` and `PlainGalleryMigrationTest`. The complete earlier-release MySQL rehearsals use actual registered old release code and native commands with private synthetic ordinary tables and verified cleanup.

## December 31 · Supported core native CI and installed compatibility

The native CI workflow retains the historical `REL1_44` compatibility cohort and includes current `REL1_46` and `REL1_47`. MediaWiki 1.47 runs the existing legacy parser baseline and a separate default native Parsoid cohort (`tests/phpunit/ci-native-parsoid.xml`) with `LAYERS_REQUIRE_CARGO_FREE=1`. The same report guard accepts `--parsoid` for required native media/expansion/archive/cache cases and rejects skipped or unexecuted required cases. The installed 1.46.6 compatibility rehearsal uses its exact shipped core test bootstrap, private generated test configuration, isolated tables and verified native helper versions. See [the supported version and expansion qualification](V2_TEMPLATE_EXPANSION_AND_SUPPORTED_UPGRADE_2026_12_31.md) for the actual exact tests and remaining hosted release gate.

The supported-core follow-up exercises the real whole-page EditPage preview on 1.46 and 1.47, including a transformed signature, same-text distinct content rejection, one-shot wrong-target rejection and stale current-base handling. The 1.44/1.45 smoke checks instantiate the registered compatible native ContentTransformer. The report records the complete installed 1.46 result and the corrected supported 1.47 matrix.

**2.0 trial · CARGO-1/3/4, SEC-2, OPS-1.** Check the [shared report hold](SHARED_REPORT_UPGRADE.md) before deploying files. Both report projections remain testable. The trial publishes neither to Cargo. Earlier writer results below apply only to the named builds.

These tests advance the independent page-history release's OPS-2/OPS-3 gate.
They use MediaWiki's integration harness, real revision storage and native media
handlers. They are separate from the extension's standalone PHPUnit suite.
The [release acceptance ledger](RELEASE_1_8_ACCEPTANCE.md) remains authoritative;
passing this suite does not qualify HTTP, browser or owner acceptance.

## Plain gallery regression and full discovery

**December 16, 2026 · M4 · UI-10, HIST-4/8, OPS-1/3/4, DATA-1, CARGO-4.**
The [approved gallery migration](MIGRATION_PLAIN_GALLERY_BEHAVIOUR_BRIEF.md)
preserves a plain card even if another card for a different file
explicitly selects a layer set. Check the rendering and migration
tests independently.

**Published gallery repair.** Both workflow logs record checkout of
[412ad788](https://github.com/slickdexic/Layers/commit/412ad78803c8e4b022d0b48265cb200a7e933205)
on `codex/v2-cargo-optional`. [CI](https://github.com/slickdexic/Layers/actions/runs/49888634908)
passed 19,387 JavaScript tests across 344 suites, 94.07% statement coverage,
1,716 standalone PHP tests, 15 benchmark controls and 23 package checks.
The 3,067-file archive matched the local SHA-256
`cb08c1f79ffff3e140355d4a4a66d00e89a4c0201ada2fe38152916cf5ab0f24`.
[Native MediaWiki 1.44](https://github.com/slickdexic/Layers/actions/runs/49888634785)
ran 647 tests with 9,944 assertions and 18 expected skips. All 65
required Cargo-free cases passed. That selection omitted the older
mixed-gallery test found in full discovery.

**Native test correction.** With Cargo absent and with Cargo and
Page Forms installed, full 1.45.3 discovery exposed the same obsolete
expectation in `BareNamesAfterMigrationTest`. The original assertion
expected two owner copies. The actual page had a named card, an
unselected card for another file carrying hidden data and a third
file with no data. Only the named card requested the gallery viewer.
The approved migration preserves exactly one visible selection.

Keep both payloads and both legacy search references in the test.
Require gallery-only activation, one opted-in card, one planned
copy, exactly one saved label and one matching owner binding.
All seven methods in the class now run in the short native suite.
The gallery case is mandatory. Test the verifier with a copy of
the JUnit report. Removing, duplicating, skipping or clearing the
assertions of the gallery case must fail. All four controls passed.

**Fresh native discovery with the three test changes.** Use six
fresh PHP processes per configuration. Require the same 2,059 case
identities once each and no errors, failures or warnings. Every one
of the 1,979 runtime files matched `412ad788` in these rehearsals.

| MediaWiki and optional extensions | Passed | Assertions | Expected skips |
| --- | ---: | ---: | ---: |
| 1.44.6 without Cargo or Page Forms | 2,039 | 28,346 | 20 |
| 1.45.3 without Cargo or Page Forms | 2,039 | 28,420 | 20 |
| 1.45.3 with Cargo 3.8.5 and Page Forms 6.0.3 | 2,056 | 28,701 | 3 |

The 18 Cargo cases skipped in each standalone run passed with Cargo.
The case requiring an unexpanded query passed without Cargo.
The two remaining skips in all three reports were the MySQL column
upgrades. Comparing the exact class, method and data set against all
four MySQL reports confirmed a passing execution for every discovered
case. The expanded local 1.45.3 CI selection ran 655 tests with 10,236
assertions and 18 expected skips. All 66 mandatory cases passed.

**Database upgrades.** On private 8080 fixtures without optional
extensions, MediaWiki 1.44.6 and 1.45.3 both passed the MySQL 8.4.6
upgrade checks with utf8mb4 and binary database defaults. Each of
four runs passed seven tests and 25 assertions without skips, including
both VARCHAR and VARBINARY identifier conversions. The two upgrade
cases skipped on SQLite therefore have separate MySQL coverage.
The temporary schemas and accounts were removed.

## Gallery setup after template discovery

**December 16 · M4 · HIST-4/8, TYPES-1/2, OPS-3/4, CARGO-4.**
The full MediaWiki 1.45.3 run on `98ff56b2` discovered 2,052 cases.
The short hosted selection passed, but three tests in
`UnnamedGalleryPreservationTest` failed in the full run. The setup
used an incomplete search property to decide which sets a page owned.
Fresh discovery also found selections in the gallery text itself.

For a renderer test, create the intended named sets using direct embeds,
migrate those references and save the original gallery text on the same
owner. Verify its file, label and PDF page tuples before checking the
rendered bindings. Keep omitted, explicit, ambiguous, missing, nested
and other-owner expectations intact. The focused class passed ten tests
with 269 assertions. Repeating the entire affected batch gave 373
passes and one expected skip. Across the six batches, substituting
the repaired batch gave 2,032 passes and 20 expected skips with 28,278
assertions. Preserve the initial report alongside that replay.

Use the [separate MySQL rehearsal](UPGRADE_PATH_ACCEPTANCE.md#mysql-rehearsal-on-98ff56b2)
to check the real switch. The [separate migration case](#plain-gallery-regression-and-full-discovery)
checks a card carrying a hidden legacy payload.

## Catalogue repair qualification

**M4 · HIST-8, SEC-2, OPS-1/3/4, CARGO-4.** The local runtime on
`9231514f` includes the [indexed slide lookup](M4_BROWSER_QUALIFICATION.md#large-slide-catalogue-on-the-local-candidate).
All 1,979 runtime hashes agreed across fixtures. Fresh discovery found
the same 2,037 cases on each installation with no lost cases, errors or
failures. Each case passed in at least one configuration.

| Installation | Passed | Assertions | Expected skips |
| --- | ---: | ---: | ---: |
| MediaWiki 1.44.6 without Cargo | 2,017 | 27,832 | 20 |
| MediaWiki 1.45.3 without Cargo | 2,017 | 27,914 | 20 |
| MediaWiki 1.45.3 with Cargo 3.8.5 | 2,034 | 28,189 | 3 |

The two Cargo-free runs skipped 18 Cargo cases and two MySQL cases.
With Cargo, the missing-parser control and both MySQL cases skipped.
MySQL 8.4.6 passed the utf8mb4 and binary column upgrades separately
on each MediaWiki version. All four runs passed seven tests with
25 assertions each. See `tmp/shared-qualification/comparison.json`,
`verified.json`, the four MySQL reports and `cleanup.json`.

The full inventory included shared history but the shorter hosted
selection omitted it. The subsequent CI-only change adds
`SharedLayerHistoryTest` to `tests/phpunit/ci-native.xml`.
The 12 behaviour cases are mandatory, alongside the previous 37.
The additional PHPUnit coverage annotation check is outside that
mandatory count. The revised verifier accepted both full Cargo-free
reports and rejected 24 altered reports, one omission and one skip
for each new required case.

The updated short suite ran locally on 1.44.6 without Cargo.
It reported 625 cases, 9,681 assertions, 18 expected Cargo skips
and all 49 required passes. See `tmp/m4-catalogue-lead/ci144.xml`
and `ci-cleanup.json`. Run `python3 -m unittest discover -s tests/release`
to check that every required class is selected. The new offline control
omits and skips each of the 49 cases in turn and expects rejection.
All 23 release controls passed. Hosted checks remain open.

## Shared history on the local candidate

**December 15 · HIST-2/4/8, OPS-1, DATA-1, SEC-2, TYPES-4.** The
13 new `SharedLayerHistoryTest` cases passed with 222 assertions
each on MediaWiki 1.44.6 and 1.45.3 without Cargo. They exercise
the Special page, original save identity, retained field tokens,
renamed slides with conflicting labels, uncertain dates, source and
revision visibility, permissions, incomplete PDFs, Restore and Undo.

On 1.45.3 without Cargo the full SQLite run discovered 2,037 cases.
Six fresh processes reported 2,017 passes, 27,913 assertions and
20 expected skips across the suite. The skips were 18 Cargo checks
and two MySQL upgrade cases. No failures or errors. See
`tmp/shared-native/full/full.xml`, `offers2.xml` and `compat144.xml`.
The standalone suite passed 1,716 cases with 4,264 assertions.
See [S7 on MySQL](UPGRADE_PATH_ACCEPTANCE.md#engineering-results)
for the independent browser exercise. Full 1.44, Cargo-enabled and
column-type runs on this exact candidate remain release checks.

## Native qualification on 9231514f

**December 15 · OPS-1/3/4, HIST-8, SEC-2, CARGO-4, FEAT-9.**
Fresh discovery matched 2,024 tests in each installation, including
all 37 mandatory cases. Each installation used six independent PHP
batches. The inventory matched `efa3da5d`. All cases passed somewhere
across the matrix.

| MediaWiki configuration | Passed | Assertions | Expected skips |
| --- | ---: | ---: | ---: |
| 1.44.6 without Cargo | 2,004 | 27,615 | 20 |
| 1.45.3 without Cargo | 2,004 | 27,689 | 20 |
| 1.45.3 with Cargo 3.8.5 | 2,021 | 27,969 | 3 |

The first two runs skipped 18 Cargo cases and two MySQL upgrades.
With Cargo, the token fallback test for an absent query parser and
the two MySQL cases skipped. MySQL 8.4.6 covered both column types
on both MediaWiki versions. Each of the four runs passed seven cases
and 25 assertions with no skips. See `tmp/m44-native-9231/comparison.json`
for the archive and report hashes. Check the separate [S7 result](UPGRADE_PATH_ACCEPTANCE.md#s7-history-comparison-on-9231514f)
for the legacy version controls.

## M4.4 combined native qualification

**December 15 · OPS-1/3/4, CARGO-4, HIST-8, FEAT-9, SEC-2.** The
local commit `efa3da5d9a854e4e640921a3f29c1f6a18385a32` added
23 cases to the previous 2,001. No earlier case disappeared. Each
of the three installations used the same Git archive. Six fresh PHP
batches per installation matched the same 2,024 discovered case names.
There were no errors or failures. Page Forms was absent throughout.

| MediaWiki | Cargo | Passed | Assertions | Skipped |
| --- | --- | ---: | ---: | ---: |
| 1.44.6 | absent | 2,004 | 27,613 | 20 |
| 1.45.3 | absent | 2,004 | 27,690 | 20 |
| 1.45.3 | 3.8.5 | 2,021 | 27,972 | 3 |

All 37 mandatory Cargo-free checks passed on both versions. The 20
skips there were 18 Cargo tests and two MySQL-specific cases. With
Cargo present all 18 ran. The inverse test for an unavailable Cargo
parser and the two MySQL cases skipped. MySQL 8.4.6 passed both column
defaults (utf8mb4 and binary) on each MediaWiki version. Each of the
four reports contained seven cases and 25 assertions. Across all
configurations every discovered case passed at least once.

Use `tmp/m44-native-qual/comparison.json`, the original JUnit files
and `cleanup.json` in the qualification checkout. Reconcile case IDs
and skipped names before comparing aggregate counts. Never add the
passes from different installations to count distinct tests.

## December 15 · Draft and saved values

**FEAT-9, SEC-2, HIST-6, CARGO-4.** The [draft preview trial](IMPLEMENTATION_HANDOFF_PLAN.md#draft-previews-and-export-access)
adds `PageFormsPreviewTest::testPreviewRequiresTheVerifiedBaseEvenWhenOnlyLayersChanged`
to the mandatory native inventory. Require all 33 in the latest JUnit
report. The test exercises two equal pressures, a reordered draft,
an unrelated value, missing and stale bases and a layer-only Save.
The latest complete native run had 608 tests, 9,435 assertions and
18 expected skips with Cargo and Page Forms absent. Real form submissions
are covered separately in the browser trial.

## December 15 · Field visibility

**Local M4.4 · SEC-2, HIST-6, CARGO-4.** On MediaWiki 1.45.3 with
SQLite and neither optional extension, `PageFieldPublicationTest` passed
five cases with 71 assertions. The new
`testHiddenSourceRevisionIsRecheckedAfterSuccessfulFieldReads` primes
reads, changes revision visibility in test tables, checks ordinary and
restricted hides and restores access. Verify a newer revision separately.
The full `tests/phpunit/ci-native.xml` run recorded 608 tests, 9,430
assertions and 18 expected Cargo skips. Run `python scripts/verify-cargo-free.py`
with its JUnit path. All 32 required checks passed. Local evidence is in
`tmp/m44-discovery/ciVisibility.xml` and `fieldVisibility.log`.
This complements the [browser access trial](IMPLEMENTATION_HANDOFF_PLAN.md#pdf-editing-and-field-history).

## December 15 · Complete discovery on f8aeb96a

**CARGO-4, OPS-1/3/4, HIST-8.** Both isolated SQLite installations
ran the full `scripts/run-native-suite.py` inventory in six fresh PHP
batches without Cargo. Test names and skipped cases matched exactly.
No failures or errors. Use `tmp/m4-qual-f8aeb96a/native/comparison.json`
and the corresponding JUnit reports for the independent comparisons.

| Local MediaWiki | Cases | Passed | Assertions | Conditional skips |
| --- | ---: | ---: | ---: | ---: |
| 1.44.6 | 2,001 | 1,981 | 27,301 | 20 |
| 1.45.3 | 2,001 | 1,981 | 27,379 | 20 |

The 18 Cargo cases all passed among 84 tests with 2,605 assertions on
1.45.3 and stock Cargo 3.8.5. The other two cases require MySQL. On
each core version both utf8mb4 and binary database defaults passed
seven schema checks and 25 assertions per run. The temporary MySQL
accounts and schemas were removed. No permanent extra database is needed.

The [hosted native selection](https://github.com/slickdexic/Layers/actions/runs/49473782147)
on 1.44.6 reported 589 tests, 8,959 assertions and 18 Cargo skips.
The same selection on local 1.45.3 reported 589 tests, 9,191 assertions
and the same 18 skips. Both verified all 22 mandatory Cargo-free checks.
Repeat full discovery, paired integrations and the hosted workflows on
any new release candidate.

## December 14 · Report checkpoint

**CARGO-1/3/4, SEC-2, OPS-3.** [Hosted 1.44.6](https://github.com/slickdexic/Layers/actions/runs/49381660924)
on `b23cf628` ran 585 tests with 8,934 assertions, 17 expected skips
and all 22 required checks passing. Local assertion counts differ.
The two isolated SQLite installations on localhost:8080 ran the native
CI selection with Cargo absent. Both ran 585 cases with 568 passes and
17 Cargo-only skips. MediaWiki 1.44.6 reported 9,119 assertions and 1.45.3
reported 9,163. The case lists and skips matched. Both passed all 22
mandatory checks. Marking each new required case skipped in a copy of
the results caused six separate rejections.

The [stock Cargo write checks](OPTIONAL_CARGO_ACCEPTANCE.md#december-14--report-writes)
used MediaWiki 1.45.3 with Cargo 3.8.5. All 17 skips had passing results
in the installed runs. The native CI selection is a subset of the full
suite. Repeat full discovery and hosted workflows on the release SHA.

## Required Cargo-free run

CARGO-4 applies to every candidate. From the MediaWiki root with Layers and
PdfHandler loaded, use an isolated test database without Cargo. In the
native test environment below, run

```sh
LAYERS_REQUIRE_CARGO_FREE=1 vendor/bin/phpunit --do-not-cache-result \
  -c extensions/Layers/tests/phpunit/ci-native.xml --log-junit layers-native.xml &&
python3 extensions/Layers/scripts/verify-cargo-free.py layers-native.xml
```

The bootstrap checks the loaded extension registry and the availability of
Cargo's store and gallery classes. The CI report check requires assertions
from the named slide, field, gallery, parser and search cases. A skipped
required case fails even when other tests in its class passed. Review all
other skips separately. Python is a CI tool only.

Leave the flag unset for the separate optional integration run. Also verify
saved content across a restart with Cargo disabled. Preserve both revision
slots, native search, template values and media controls. Cargo queries
need their provider. Do not evaluate independence by expecting those
queries to run without it.

## Local release check · December 12, 2026

On MediaWiki 1.44.6 with PHP 8.3.31 and PdfHandler, the expanded selection
on SQLite without Cargo ran 545 cases with 8,666 assertions, 529 passes
and 16 Cargo-only skips. All 14 required cases passed, including publication
of links from the production slot and link-target search (FEAT-8, SRCH-3).
The report checker rejected 56 altered reports, one for each required case
with a skip, omission, duplicate or zero assertions. On MySQL 8.4.6 with
Cargo 3.8.5 all 545 passed with 8,845 assertions and no skips.

The earlier full 1.44.6 diagnostic ran 1,987 cases with 76 failures,
33 errors and 18 skips. Before the template repair, a 1.45.3 comparison
passed 109 of 110 with only the numbered PDF migration case failing.
The full rerun is recorded below. These are local results only.

## Repeated PDF template check

**December 12 · HIST-8, HIST-6, TYPES-4, UI-10, CARGO-4, OPS-3.**
The [approved repair](PDF_TEMPLATE_SELECTION_BEHAVIOUR_BRIEF.md) retains
the owning revision's selection for each template PDF. No form or
template rewrite is needed. Include both of these cases in Cargo-free CI.

- `WholeSetPageCopyMigrationTest::testDirectAndUnchangedTemplateMustResolveTheSameGroup`
  must cover all four combinations, including competing names. Before
  the fix the numbered case found one page-2 binding instead of three
  on both versions. Require three plus one page-1 binding, all at the
  expected revision, and no creation marker.
- `CreationOverlayControlsTest::testTemplatePdfNumberingIsScopedToTheOccurrenceAndRevision`
  uses the exact saved wikitext. Run with two files, repeated rows,
  `noedit`, an empty internal page, ambiguous names, `on`, an explicit
  owner and a new exact name. Check the old revision again. Require
  first-Save identities for the missing bare name and Default.

| Local SQLite run | Tests | Assertions | Skips |
| --- | ---: | ---: | ---: |
| MediaWiki 1.44.6 without Cargo | 579 | 9,060 | 16 Cargo-only |
| MediaWiki 1.45.3 without Cargo | 579 | 9,105 | 16 Cargo-only |
| MediaWiki 1.45.3 with Cargo 3.8.5 | 579 | 9,283 | 0 |

All selected runs had zero errors and failures. The checker required
16 named cases and rejected all 64 altered reports per Cargo-free run.
This selection does not cover every case in `core.xml`.

**Repeat in Chromium with synthetic files on the local test wiki.**

1. Save `Notes 2` with distinct content on each page of a two-page PDF.
   Embed page 2 once directly with its exact name, twice through a
   template with `layerset=Notes`, and page 1 directly as a control.
2. Open the article twice anonymously. Confirm a parser cache hit.
   Require all three full-size views to show page 2 of the same saved
   layer set. Repeat with Page Forms and Cargo enabled. Check both form
   instances still contain the original file and bare name.
3. As an editor, change a page-2 text layer's font size from 11 to 16
   through the first template. Save once, wait for the save to complete
   and use the editor's Close button. Navigating away can retain a
   recovery draft. Check the parent revision, unchanged main slot and
   template revision, both member IDs and the unchanged page-1 member.
4. Verify size 16 on all three copies and size 11 at the prior revision.
   Confirm history has no Edit layers action. Reopen the second template
   in the same tab. Require `Notes 2`, page 2 and size 16. Confirm the
   same revision is current after reopening.

**Shorter upload follow-up.** On both Cargo-free versions, a separate
HTTP upload changed the current file from two pages to one. The API
reported the previous hash on the archived two-page file. All three
page-2 views kept the saved source on the first, warm and historical
reads without a manual purge. Before jobs ran, requests for the old
page-1 and page-2 thumbnail URLs returned 404 on the temporary static
file route. The final Layers views still rendered. After normal jobs,
the article reparsed, the thumbnail errors cleared and the full-size
checks passed again.

**Local server comparison · December 12.** With Layers enabled and again
with both Layers and Cargo absent, the two ordinary PDF thumbnails were
visibly broken on first and repeat reads before jobs. The local server
redirected the obsolete URLs to HTML. The PNG was intact. After jobs the
plain positions both showed the current single page. With Layers enabled,
the direct and two template selections kept the saved second page,
including in full size. The [plain PDF reproduction](MEDIAWIKI_PDF_THUMBNAIL_FOLLOWUP.md)
records the separate upstream follow-up. No manual purge or Layers fallback
is part of this workflow.

## Full native run · OPS-3, HIST-6/8, TYPES-4, CARGO-4

Keep the guarded CI selection above. Run the entire `core.xml` inventory
separately. From the MediaWiki root on the isolated local test installation,
use PHPUnit 9 and Python 3 with a new output directory on every run.

```sh
LAYERS_REQUIRE_CARGO_FREE=1 python3 extensions/Layers/scripts/run-native-suite.py \
  /tmp/layers-full-144
```

Point `--phpunit` at the local PHPUnit script if it is installed elsewhere.
Use the branch containing the runner. Keep the same core, extensions,
bootstrap, temporary repository and database configuration across batches.
Do not run two suites against the same test tables concurrently.

The runner discovers the tests once with `--list-tests`, keeps each class
together and starts a fresh PHP process per group of about 400 cases.
It retains the inventory, logs and JUnit files. A missing, extra or duplicate
case, PHPUnit failure or nonzero exit fails the run. A successful Cargo-free
run also checks the 22 required cases against the combined `full.xml`.
These include owner, pinned image and PDF report checks that run without
Cargo. Verify the separate saved-row and rebuild case with Cargo enabled.
Require a zero exit **and** account for every skip. A skipped test needs
a separate result from a suitable environment. Keep failures for diagnosis.
If one batch changes, report any combined evidence as such. Never represent
a filtered retry as a new full run. Run the tool's offline controls from
the Layers checkout with `python3 -m unittest discover -s tests/release`
after installing development dependencies.

### December 12 evidence

The single-process runs on SQLite, PHP 8.3.31 and PdfHandler reached all
1,991 cases. On 1.44.6 they had 31 errors and 62 failures. On 1.45.3 they
had 31 errors and 65 failures. Failures started in the pinned PDF tests
after more than 1,500 cases. Each process held over 1,200 descriptors,
mostly for the same MediaWiki UUID file. Do not interpret these counts
as individual PDF defects.

In an isolated CLI control on each version, retain 0, 600, then 1,027
`GlobalIdGenerator` instances after calling `newUUIDv1()` on each. Run
`convert -version` through MediaWiki Shell after each step. Release the
instances and repeat. With 6, 606, 1,033 and 6 open descriptors the exit
codes were 0, 0, −1 and 0. Shellbox reported that `stream_select` exceeded
PHP's 1,024 descriptor limit. This reproduces the command failure. It
does not identify who retained each object in the suite. The test runner
bounds the lifetime of the PHP process. It changes no runtime setting.

**Migration fixture.** On 1.45.3 the fifth batch initially returned no
refusal reasons in `testPriorSourceVersionImportBlocksAnAutomaticNewVersionBranch`.
Eight isolated repeats and 70 reads instrumented for the replacement
timestamp passed. The original failure's cause remains unconfirmed.
The fixture now establishes the simulated next request with
`assertFixtureReplacement`. It checks the new timestamp, changed hash,
no plan error, no already-imported current members, both refusal reasons
and no writes. Never expire a real file's metadata for this test.

**Sparse PDF fixture.** After the migration change a fresh 1.45.3
run passed all six groups with 27,266 assertions and 18 expected skips.
A fresh 1.44.6 run found one anchor instead of two in the direct
page-2 case of `SparsePdfPageEntryTest`. All 120 isolated repeats passed.
As in the migration case, the specific cause is unconfirmed. Both sparse
tests now check the simulated reader's timestamp, hash and one-page count
after replacement. The two original anchor and read-only checks remain.
The stronger controls passed 30 repeats per version.

**Combined results.** On both versions the affected 389-case group was
rerun in full with both fixture changes. Groups 1–4 and 6 come from the
fresh runs. All original cases match by class, method and data set.
Both reports passed the 16-case Cargo-free guard. Keep these combined
totals distinct from a clean rerun of the final checkout. Repeat from
discovery on the exact release candidate. Any recurrence
blocks sign-off. Before retrying, capture the parsed HTML, current and
archived timestamps, the requested page and the migration plan's
`done` and `notMoved` entries using only synthetic data.

| SQLite without Cargo | Cases | Passed | Assertions | Skipped | Errors or failures |
| --- | ---: | ---: | ---: | ---: | ---: |
| MediaWiki 1.44.6 | 1,991 | 1,973 | 27,204 | 18 | 0 |
| MediaWiki 1.45.3 | 1,991 | 1,973 | 27,287 | 18 | 0 |

A separate 1.45.3 selection with Cargo 3.8.5 passed 185 tests with 4,260
assertions. This covers all 16 Cargo-only skips by exact case name. The
other two skips require MySQL. See the fresh qualification below.
To repeat, run the following on the dedicated MySQL
test database using the settings described below. Require both the
`text column` and `binary column` data sets to run with assertions and
no skips. Preserve the JUnit file with the other candidate evidence.

```sh
php vendor/bin/phpunit --do-not-cache-result -c tests/phpunit/core.xml \
  --filter ForeignIdentifierSchemaUpgradeTest --log-junit /tmp/layers-identifiers.xml
```

The standalone suite passed 1,716 tests with 4,264 assertions. All 16
release-tool tests passed, including five for full-suite reporting.

## December 12 · Fresh M4 qualification

**OPS-1/3, HIST-6/8, TYPES-4, CARGO-4.** Tested local commit
`17a0d7a3c0779779b8efc0c7d72f42921c8c8562` on the 8080 test service,
using PHP 8.3.31, PdfHandler and separate SQLite fixtures without Cargo.
Both runs started from discovery and completed all six batches without
substituting any retries. The class, method and data set inventories
matched the earlier combined results. Both 16-case guards passed.
Neither intermittent case recurred. Keep the earlier failures below.

| MediaWiki | Cases | Passed | Assertions | Expected skips | Failures or errors |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.44.6 | 1,991 | 1,973 | 27,204 | 18 | 0 |
| 1.45.3 | 1,991 | 1,973 | 27,282 | 18 | 0 |

Sixteen skips per version correspond to cases already exercised in the
separate 185-case Cargo run on 1.45.3. The two others are the text and
binary file-identifier upgrades. On MySQL 8.4.6, the committed class
passed seven tests with 19 assertions on each version under a UTF-8
database default. Each run used an isolated schema and account.

**Fixture correction after the checkpoint.** The initial 1.45 MySQL
run with a binary database default returned `varbinary(64)` where the
text case expected `varchar(64)`. The temporary table inherited the
database character set. Its declaration now specifies `utf8mb4` and
the test checks the actual type at 32, 48, a repeated 48 and the wider
64. It still checks preservation and insertion of the full foreign
identifier. No runtime SQL changed. A first comparison using a partial
test tree failed during discovery. The direct native class run passed
seven tests with 25 assertions on **each** combination of 1.44.6 and
1.45.3 with binary and UTF-8 database defaults. This is separate from
the complete runs on the original commit. The revised class also passed
five SQLite cases on each version with the two expected MySQL skips.
All temporary test schemas, accounts and fixture directories were removed.

The local `tmp/rc17-qual/` folder retains both full reports, individual
batch logs and inventories, MySQL results and a self-contained PDF
review page. The page collects prior synthetic screens from the same
runtime. It does not establish a new browser run, export verification
or owner acceptance. Keep these files out of the distribution.

## Diagnosing the full suite · OPS-3, HIST-6/8, TYPES-4

`ci-native.xml` is the required selection. Run the wider `core.xml`
separately against the same isolated installation. A green selection
cannot close a failure in the wider run. Record the PHP, core, database
and extension versions and retain both JUnit files locally.

1. For a single-process comparison, use `--log-junit` with a fresh path.
   For each failing class, repeat in a new PHP process with
   `--filter ClassName`. Keep the same fixtures, environment and assertions.
   Compare by class, method and data set. Record the first divergence
   and include the preceding class in the next replay. Keep the original
   failures even when a filtered run passes.
2. In the December 12 diagnostic on 1.44.6, 16 of 24 affected classes
   passed separately before corrections. Trace the process exit values
   (32 assertions saw -1 instead of 0) and any leaked service or repository
   state. Keep this separate from deterministic expectation failures.
3. Replacement tests use a temporary repository. MediaWiki normally
   invalidates file metadata at pre-commit. In the enclosing PHPUnit
   transaction the simulated next request can see the prior upload.
   `assertFixtureReplacement` expires just that fixture's file key, then
   asserts the new timestamp before the reader runs. Keep the two
   occurrence checks and the page count, source hash and revision checks.
   Separately test two committed uploads in distinct HTTP requests with
   normal caching on the local test wiki. Never transfer this fixture
   operation into the extension or the deployment procedure.
4. Preserve the [numbered PDF migration case](PDF_TEMPLATE_SELECTION_BEHAVIOUR_BRIEF.md).
   Rerun the entire suite after repairs. Include both 1.44 and 1.45
   results before release.

## Prepare the maintained version's test environment

Reuse the [maintained version wikis](DEVELOPMENT_ENVIRONMENTS.md). The owner's
local setup has one installed wiki per target MediaWiki version; a new task does
not require a new wiki, container or web port. The installation notes below also
apply when another developer prepares their own version environment once.

- Use a supported MediaWiki checkout with its integration-test development
  dependencies, and load Layers in that wiki's settings. Install the extension's
  development dependencies too. Match PHP to that MediaWiki version.
- Use the version's dedicated test database and an account restricted to it.
  Do not grant the test account access to an ordinary or production wiki.
  Allow the native test harness to manage its isolated test tables.
- Give this wiki dedicated writable upload, archive/deleted-file, temporary,
  session and cache directories. Its repository/backend configuration must point
  only to those directories. Some tests upload, replace, suppress or temporarily
  remove fixture media; they must never use an installed wiki's repository.
- Route MediaWiki and Layers logs to this wiki's own directory, including both
  `Layers` and `layers` debug groups. Check loaded settings and directory ownership
  before running tests; a separate database alone does not isolate files or logs.
- Enable the native image and PDF handlers used by the release. PDF tests require
  the handler's normal PDF metadata/rendering programs and image support. Use the
  same handler requirements as a supported MediaWiki deployment.

Docker is one possible development environment, not an extension dependency.
Do not copy private credentials, database exports or local acceptance captures
into the repository to reproduce a test.

## Run from the Layers checkout

Set `MW_INSTALL_PATH` to the maintained test MediaWiki checkout and `MW_CONFIG_FILE`
to its dedicated settings file. For example, in a POSIX shell:

```sh
MW_INSTALL_PATH=/path/to/test-mediawiki \
MW_CONFIG_FILE=/path/to/test-settings/LocalSettings.php \
php vendor/bin/phpunit --do-not-cache-result -c tests/phpunit/core.xml
```

Use a PHPUnit version compatible with that checkout. The core bootstrap refuses
to run without MediaWiki's integration bootstrap. Do not run `core.xml` through
the standalone stub bootstrap, disable native validation, or point these commands
at production settings. Avoid concurrent runs sharing a test database/repository.

On MySQL, native permission checks may query one test table more than once in a
`UNION`. MySQL rejects that query when the harness uses temporary tables
(`Can't reopen table`). Set `PHPUNIT_USE_NORMAL_TABLES=1` for that environment:
MediaWiki still uses its isolated `unittest_` tables, but creates them as ordinary
test tables. This does not authorize using installed wiki tables. Verify the
checkout's test prefix and dedicated database before enabling this mode.

The shared legacy-migration fixture installs a framework-owned temporary upload
repository and checks that boundary before every upload. Existing guarded test
repositories are reused; an unguarded installed repository cannot receive these
fixture uploads. Keep the installed upload inventory unchanged when checking a
maintained version environment.

For the release-package regression slice:

```sh
MW_INSTALL_PATH=/path/to/test-mediawiki \
MW_CONFIG_FILE=/path/to/test-settings/LocalSettings.php \
php vendor/bin/phpunit --do-not-cache-result -c tests/phpunit/core.xml \
  --filter '(GalleryLayerSetOccurrenceTest|PageCopyPublicationGuardTest|PageViewerReadServiceTest|PinnedPdfDeliveryBoundaryTest|PinnedPdfHandlerTest|PinnedPdfPrivacyHooksTest|PinnedPdfRegistrationTest|PinnedPdfSourceTest|ShownPdfMetadataProducerTest|SpecialEditLayersPageImageTest|ViewerPinnedRenditionTest|ApiLayersReadTest|MigrationUndoTest)'
```

The stream and thumbnail-selection unit tests run separately without a wiki:

```sh
php vendor/bin/phpunit --do-not-cache-result -c phpunit.xml \
  --filter '(PinnedPdfStreamTest|ThumbnailProcessorTest)'
```

## What the package slice covers

| Tests | Boundary |
| --- | --- |
| `PageCopyPublicationGuardTest` | Native preparation/save hooks, source permission/visibility changes, competing edits and refusal preservation during migration/copy. |
| `PageViewerReadServiceTest`, `ViewerPinnedRenditionTest` | Exact saved file version, grouped PDF members, dimensions and unavailable-source refusal. |
| `PinnedPdfSourceTest`, `PinnedPdfDeliveryBoundaryTest`, `PinnedPdfStreamTest` | Private capture, original bytes after reupload, fresh authorization, resource cleanup and same-handle delivery. |
| `PinnedPdfHandlerTest`, `PinnedPdfPrivacyHooksTest`, `PinnedPdfRegistrationTest` | Native endpoint registration, request/response objects, privacy scope and refusal contracts. |
| `GalleryLayerSetOccurrenceTest`, `ShownPdfMetadataProducerTest` | Native occurrence association, linked captions, PDF page selection and existing hint/metadata behavior. Cargo characterization does not qualify the future Cargo milestone. |
| `SpecialEditLayersPageImageTest` | Owning-page editor return and native image Save preservation. |
| `ApiLayersReadTest`, `MigrationUndoTest` | Viewer/control privacy, current authorization, hidden historical reads and migration undo with native deferred updates. |
| `ThumbnailProcessorTest` | Effective native PDF page selection and transform-parameter precedence. |

Relative helper and media dependencies are maintained under `tests/phpunit/core`
and `tests/fixtures/assets`. The slice needs no private PDF or task directory.
Existing optional evidence-output variables may write extra captures when an
explicit dedicated directory is supplied; they are not required for assertions.

Record the exact source commit, MediaWiki/PHP versions, selected classes, result
counts and fixture isolation with each run. A native response-object pass does
not establish final web-server headers, physical Print behavior, a concurrency
stress test or every supported MediaWiki/device combination.

The candidate [native CI workflow](../.github/workflows/native-phpunit.yml)
uses MediaWiki 1.44 and a disposable SQLite wiki to run the selected
`tests/phpunit/ci-native.xml` history-access, publication and batched-read
classes on pushes and pull requests. The same test selection passed locally
on MediaWiki 1.44 / MySQL (47 tests / 132 assertions), using the installed
candidate with the current reader and source-resolver files preloaded. The
GitHub-hosted SQLite execution also [passed on candidate commit 0fd1a24](https://github.com/slickdexic/Layers/actions/runs/40809337201)
with 47 tests / 132 assertions. The full native suite,
other supported versions, HTTP and browser journeys remain separate checks.

## Recorded package qualification — October 25, 2026

On published runtime baseline `5d8f162`, 201 native cases / 3360 assertions
across thirteen classes completed with zero failures and two optional Cargo
skips on MediaWiki 1.44.6 / PHP 8.3.33. Stream unit tests passed 9 / 45; thumbnail
unit tests passed 40 / 76. Native counts combine the unaffected first-run
classes with the corrected gallery and additional API/undo run; this was not a
repeat of the entire slice.

The original first run retained one gallery fixture failure: a directly
constructed LocalRepo owns a different WAN cache from the service cache. The
fixture now clears its own cache; all assertions remain. The complete original
JUnit was recovered after the command observer timed out, without repeating that
batch. The follow-up command exited successfully. Cargo was not installed, so
its two conditional cases remain unqualified.

This is the bounded package slice, not the complete native suite, a second
MediaWiki-version qualification or actual HTTP/browser acceptance. Shipped
fixture/helper dependencies were checked. Application runtime was unchanged.

## Shared migration fixture refresh — October 26, 2026

The guarded-repository change was exercised across all 24 shared-fixture
consumers and three affected publication classes on MediaWiki 1.44.6 / PHP
8.3.33. The normal-test-table run completed 337 cases / 3,809 assertions with
two optional Cargo skips and one copy-list fixture setup error. Configuring
that fixture's public-read/editor-only permissions before service/admission
registration corrected the error; its complete five-case class then passed
32 assertions. Qualification combines those unchanged classes with the
corrected class, rather than claiming a second complete suite run.

The earlier temporary-table failures and the service-reset setup error remain
recorded. All original installed upload files and installed-table witnesses
remain unchanged. The native configuration now includes core's standard
`MediaWikiTeardownPHPUnitExtension`: a single-case check passes and verifies
that the framework removes its own normal test tables after the suite. Without
that extension, the bootstrap alone left the isolated test tables behind.
