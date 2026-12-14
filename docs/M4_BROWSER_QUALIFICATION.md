# M4 browser qualification

**December 14, 2026 · OPS-1/2/3/4, DATA-1, HIST-4/5/6/8, TYPES-2/3/4, SRCH-1/2 and CARGO-1/3.**
Use the local synthetic fixtures in [Release checks](RELEASE_CHECKS.md#local-browser-fixtures).
Never point missing configuration at the shared wiki or production.

## Targeted follow-up

**December 14 · PDF markers and migration · TYPES-2/4, FEAT-4, HIST-4/8, DATA-1, OPS-1/3/4.**
Local `7defa8ee` restores [Auto-number across PDF pages](PDF_MARKER_NUMBERING.md).
On a synthetic v1.83 checkout with the seven runtime changes, new and
existing page-owned sets counted 1 through 7 across page turns, Save
and reopen. The [legacy loading issue](PDF_PAGE_LOADING_BEHAVIOUR_BRIEF.md)
is separate and awaits behavior review. No production changes.

Local `26c5b2f1` implements the [approved migration safeguard](MIGRATION_NAMESPACE_BEHAVIOUR_BRIEF.md).
The previously failing case passed in isolation, including 17 embed
comparisons. A separate late edit stopped completion. Scoped Undo and
retry passed. The full JavaScript suite passed 19,300 tests in 339 suites.

**M4 stays open.** The [last full run](#latest-full-run)
on `6010d3ac` remains 230 of 231. Follow the
[next assignment](#next-assignment) on a
fresh combined candidate. Preserve standalone operation. Keep report
visibility, owner review, S7 and exact-commit hosted checks open.
The owner handles the Cargo maintainer conversation.

## Latest full run

Local `6010d3ac8bf574273f94d31bfa5bac929e58c815` executed every case
from fresh discovery. **230 passed, one failed, zero skipped, retried or
flaky.** All 223 previous passes held. All 231 case IDs and 42 test files
matched. The [eight previously skipped cases](#eight-previously-skipped-cases)
now have direct evidence. The complete run used one Chromium worker
and took 21 minutes 20 seconds. Playwright and the release coverage verifier
returned nonzero. This run did not qualify the release. See the [targeted follow-up](#targeted-follow-up).

**HIST-8 · Migration acceptance is open.** The command lists
`namespace-not-enabled` when an excluded page cannot receive a copy.
Scoped migration still showed the image annotation. Completing the
wiki changed how bare names resolve everywhere. The unchanged Project
and Template pages then had no page-owned copy to display. Their
revision IDs did not reveal the loss. The ordinary page using the same
template received a copy and still showed the annotation.

In the controlled run, the layer canvas on each affected page contained
551 dark text pixels before completion. Afterwards the canvas and
`layer_anatomy` were both absent. Only 0.64% of the whole thumbnail changed.
The original 10% image tolerance alone would have passed. The test
checks the actual layer data and visible text as well. The separate
spaced slide name was invalid before conversion. It produced a creation
control after conversion. That is a transition for an invalid input. No saved slide existed for that name.

**Upgrade guidance.** Stop at preview when an excluded page displays a
shared annotation. Confirm whether each affected namespace can own
layer sets. Include custom namespaces such as `CC:`. Check templates
both on their own pages and on the ordinary pages that use them.
Do not change the default namespaces or switch an active installation
to work around the failure. See the [approved safeguard](MIGRATION_NAMESPACE_BEHAVIOUR_BRIEF.md).

### Next assignment

1. **OPS-3/4.** Rebuild all twelve disposable sites with both fixes
   present. Run the complete suite from discovery. Keep the previous
   failed report intact. Require zero failures, skips, retries or flaky
   cases. Confirm the migration comparisons include Project, Template,
   both CC displays and the consumer. Check both PDF members.
2. **TYPES-2, FEAT-4.** Repeat the [marker sequence](PDF_MARKER_NUMBERING.md)
   on the combined candidate. Check both first Save and an existing set.
   On the legacy site wait for the matching page image and data. Keep
   the [early-click case](PDF_PAGE_LOADING_BEHAVIOUR_BRIEF.md) separate.
   Do not change click handling without owner approval.
3. **HIST-8, OPS-1.** Review the blocked command output and the reader
   screenshots. Rehearse recovery separately for an already switched site.
   Do not treat success on a fresh installation as a recovery procedure.
4. Keep existing report visibility, visual and S7 decisions and
   exact-commit hosted qualification open. Continue the independent
   work while the owner handles the Cargo maintainer conversation.

### Synthetic SOP comparison

A separate Cargo-free fixture on `6010d3ac` used custom namespaces
`CC:` (3000, excluded) and `CCEnabled:` (3002, enabled). Each had one
direct image, the same step template and a plain image. The template
call was `{{StepFrame|StepImage=Training.png|layerset=001}}`. There was
no Page Forms submission or Cargo lookup in this comparison.

| Owner scope | Direct image | Template image | Plain control |
| --- | --- | --- | --- |
| Excluded | Revision 4 remained, label disappeared | Revision 5 remained, label disappeared | Revision 6 stayed plain |
| Enabled | 7 → 11, label retained | 8 → 12, label retained | Revision 9 stayed plain |

Before conversion the four annotated views showed the same instruction.
The preview identified both excluded pages. After conversion the enabled
pages retained the exact layer, name, page identity and wikitext. For
the enabled pages the viewer replaced the original image element with
a bound canvas. The first diagnostic expected the image element to stay
present. The resumed inspection checked the visible canvas and its exact
binding against the original evidence. All six results repeated without
another revision. See `tmp/m4-browser/cc-6010/cc-complete.json` and
the before and after captures. This proves the risk under the stated
configuration. It does not identify any production namespace settings.

A second positive control enabled Main, Project, File and Template on
a separate installation before conversion. The Project page, template
and transcluding article retained their own bindings, original layer
data and wikitext. Repeating the migration added no revision. See
`tmp/m4-browser/mig7410/scope-positive/capture.json`.

### Independent checks on the candidate

All twelve sites ran MediaWiki 1.45.3. Eleven were Cargo-free.
All 1,965 runtime files on every site matched the candidate.
The private branch changed browser checks and fixtures only.
The JavaScript suite passed 19,296 tests in 339 suites. All 22 release
controls and 13 benchmark controls passed. The package contained
3,013 files and 234 ResourceLoader references and still identifies
as 1.8.3. The separate Cargo-free MySQL 8.4.6 run passed all seven
schema tests and 25 assertions, including both column-type upgrades.

Independent API queries verified the complete revision chains and
both original slots on 27 history owners and two unchanged witnesses.
The joint adoption case recorded 83 → 128 → 129 → 130 → 131 → 132 → 133 → 134 → 135 → 136 → 137. Its second owner recorded
85 → 127 → 138. Both Copy destinations returned to baseline. Their
sources and witness kept their original IDs. The search term cleared,
the Cargo tables emptied and the report owners returned to their
original slots. The scoped PDF source and destination were restored
and the concurrent edit survived. The test installations were removed
after verification. The root wiki's identity and extension list matched.

See `tmp/m4-browser/adopt-full/` in the local qualification checkout.
Open `review.html` for the screenshots and histories. See
`browser-ledger.md` for the inventory, `editor/release/independent.json`
and `editor/release/copy-search-cargo.json` for independent readback,
and `editor/release/results.json` for the unfiltered attempt.
The report's SHA-256 is
`e739b54356b6523a28c3e4d52d2add6081e4790ff0f3c2791528944f5cc8c7e5`.

## Previous full run on `68ed8a11`

On December 13 local `68ed8a11076fb88642da319a6e2f7a3b5d36800d`
matched all 231 Chromium case IDs in 42 files from the previous run.
**223 passed, eight skipped, no failures, retries or flaky cases.**
All 219 previous passes held. The four new passes were the three editor
journeys and Move. The unfiltered run used one worker and took 17 minutes 44 seconds.
Playwright exited 0. The coverage verifier exited 1 because eight cases still lacked a pass.

All six synthetic sites on localhost:8080 ran MediaWiki 1.45.3 without
Cargo. Their 1,965 runtime files matched the candidate. Independent reads
verified the revision chains and both restored slots on 25 seeded owners
and both untouched witnesses. The separate PDF destination and source were
restored exactly. The stale Save could not replace the newer font size 46.
The accessibility run reported zero violations on the tested elements.
The legacy site removed seven test layer sets. The temporary installations
for both attempts were removed and the shared site's identity and extension
list matched the initial checks.

See `tmp/m4-browser/solid-full/` in the local qualification checkout.
Open `review.html` for the screenshots and revision histories. See
`browser-ledger.md` for each file's results, `editor/release/independent.json`
for the readback and `editor/release/results.json` for the complete report.
The report's SHA-256 is
`3f18781c61fa8e2c0dbee5388bf5eb057c22797a4ffd6e5921e1af5cd677e1a5`.

## Editor and Move qualification

**December 13 · FEAT-4, DATA-1/3, HIST-4/6, UI-3/7 and OPS-3/4.**
The four tests passed together on local `68ed8a11` in 89 seconds with
one Chromium worker, no retries and no Cargo. Each test used a separate
owner. The table lists the targeted run's revision chains. The last
revision of each chain restores the test fixture. Never configure another
run with these IDs.

| Journey | Revisions, oldest first | Independent checks |
| --- | --- | --- |
| Tools and formatting | 38 → 135 → 136 → 137 → 138 | The slide showed the saved shapes and formatted text in the article, history and visual diff. A second Save changed only the selected rectangle's stroke. |
| Layer types | 40 → 139 → 140 → 141 → 142 → 143 | Saved the marker, symbol, emoji, image and group. Hiding the group removed its members from view. Restore recovered the exact visible layer set from 140. |
| Move | 44 → 144 → 145 → 146 → 147 → 148 → 149 | Both moves kept the page ID and left no redirect. The edit moved the rectangle one pixel. Restore returned it to its original position. |
| Properties | 42 → 150 → 151 → 152 | All eight layers retained their property values, including false and zero. The rectangle retained its solid fill and the explicit clear marker. Saving without changes returned 151 again. |

Fresh API reads confirmed the revision parents, the saved values, both
original slots on all four pages and the unchanged independent witness.
Six offline controls refused writes after an unexpected parent, author,
unconfirmed revision, intervening Save, changed move source or occupied
destination. The runner leaves interrupted batches unused. In the initial
setup one batch was refused during seeding. Its partial pages were never
used as a baseline. The [fixture guide](RELEASE_CHECKS.md#editor-and-move-fixtures)
describes the disposable sites and account setup.

### Why the earlier runs failed

- The original tests looked for the retired edit link and assumed a fixed
  page ID. Use the visible overlay for the recorded binding and revision.
  Verify the destination and the loaded editor against those same values.
- Navigating away directly kept recoverable editing history. A diagnostic
  found the saved and local editor states matched. The supported **Close**
  action ends that session. After Save and Close the editor reopened without
  a recovery prompt. The existing interrupted-session checks still apply.
- The property test used synthetic change events while a field had focus.
  Committing the input on blur before clicking visibility or lock made the
  real controls reliable. The test proves a linear gradient existed before
  choosing Solid Color and checks that selection again after reopening.
- The older Properties check expected an absent gradient. An attempted
  editor change in `8541490e` passed that narrow check but broke the
  existing Solid Color journey during the unfiltered run. The
  [November contract](GRADIENT_REGRESSION_REPAIR_2026-11-18.md#solid-color-follow-up)
  requires the native Save to keep `gradient: null`. Commit `d720875c`
  reverted the runtime change. The corrected Properties check requires
  that exact marker and rejects a missing property. The additional image
  and slide integration checks retain unrelated imported nulls, metadata,
  sibling surfaces and source citations. The simpler bridge without
  working-copy history still has its own serialization test.

The superseded attempts in `tmp/m4-browser/journey-0382/` and
`journey-full/` are diagnostic only. Discard the entire superseded
unfiltered run for qualification. Its runtime had the rejected change,
and test files were subsequently corrected while that run finished.
Use only the new full run from a fixed checkout and fresh sites.

### Local checks on the corrected candidate

- All 19,296 JavaScript tests in 339 suites passed. The 79 focused
  checks included both editor publication paths. ESLint on the changed
  browser files, the code growth check, version and compatibility checks,
  22 release controls and 13 benchmark controls passed.
- The local package had 3,005 files and 234 ResourceLoader references.
  Its SHA-256 was
  `f018adb6da3945e37c5bf1bad7eda47f58f010815c33da3b6247e6461df9d725`.
  Every runtime file matched `0382f360`. The package still identifies as
  1.8.3. No new release was built for distribution.
- On MediaWiki 1.45.3 with MySQL 8.4.6 and no Cargo, the complete
  `ForeignIdentifierSchemaUpgradeTest` passed **7 tests and 25 assertions**,
  including both text and binary column upgrades. The final run used
  MediaWiki's case-sensitive `includes/composer` path for the test loader.
  It produced no bootstrap warning and no skips. Each disposable schema,
  user and fixture was removed. See `mysql-clean.xml` and `mysql-clean.log`.
  The previous full SQLite run remains evidence for its own commit.
  Repeat the native matrix and both hosted jobs on the exact public SHA.

## Previous full run on `f79be57e`

On December 13, local commit `f79be57ee2dad23a5d72bf7714af0ba18b1ab961`
matched all 231 discovered Chromium cases in 42 files. **219 passed and
12 were skipped. Zero failures, retries or flaky cases.** One worker
completed the unfiltered run in 16 minutes 42 seconds. Playwright exited 0.
The coverage verifier exited 1 because the remaining 12 still need a
pass. All six synthetic MediaWiki 1.45.3 installations on localhost:8080
matched the candidate's 1,965 runtime files and ran without Cargo.

| Previously skipped | Passed in this run |
| --- | ---: |
| [History and recovery](#nine-history-and-recovery-cases) | 9 |
| Bindings, rename and template fields | 7 |
| Creation, namespaces and adoption | 5 |
| Accessibility | 1 |

Independent readback verified the revision chains, both original slots
on all 21 seeded owners and the unchanged witness on each history site.
In the PDF conflict, revision 21 could not overwrite 22. Font size 46
survived. Restored revisions 23 and 24 matched both original slots at 3
and 5, and the witness stayed at 7. On the accessibility site, both slots
at 7 matched 4. Axe recorded zero violations for the tested elements.
Legacy teardown removed seven temporary layer sets. All six browser sites
and the native test installation were removed after verification. The
shared site's identity and extension list matched their original state.

Local evidence on `codex/v2-cargo-optional` is under
`tmp/m4-browser/history-full/`. Open `review.html` for the 12 screenshots,
21 revision chains and outstanding cases. See `browser-ledger.md` for the
inventory and `editor/release/independent.json` for the revision checks.
The SHA-256 of `editor/release/results.json` is
`0b7ef45e58b1628f25bbace7bab06bbf56768eff21b7b0adbaa2708635e45a6e`.

### Additional M4 coverage

**HIST-3/4/6/7/8, DATA-1, FEAT-9, UI-3 and OPS-3/4.** The seven binding,
rename and template field cases passed in one targeted run. Both migration
states rendered the supplied pressure correctly. The historical viewer
preserved the saved token. The unmarked duplicate stayed plain beside the
named image. The five creation, namespace and adoption cases passed in a
second targeted run. A separate API client verified every parent, the
original main and Layers slots and both witnesses in each group.

The empty-slide control found a runtime issue. On `ed705a7b`, a request
for a slide with no layer set passed a null name into a method requiring
a string. The API reported `infofailed`. Local fix `a80ff189` skips the
revision query when there is no matching set. The native regression failed
before the repair and passed afterward. It also verifies that two existing
named sets remain discoverable, that selection by name and by ID still works
and that asking for a missing name returns no revisions. The browser used
the same lookup before creating and after removing a temporary shared slide.

The first-Save cases exercised real slide and image overlays. The main
namespace allowed a new layer set and the Project namespace refused the
same operation. The pre-migration cases exercised the retained adoption
form by its exact URL, including the pinned image version. They verify
confirmation, keyboard use, cancellation and a stale submission. The old
links box is retired. These results establish no article entry point for
adoption and authorize no interface change.

The normal fixture seeder uses create-only edits. It verified 18 migrated
and five pre-migration pages including an independent witness on each site.
It refused both an occupied batch and a root URL on each configuration.
All raw captures and local fixture scripts stay out of the release package.

### Native and package verification

The six independent native batches on MediaWiki 1.45.3 and SQLite
without Cargo accounted for 1,991 tests and 27,288 assertions. There
were 1,973 passes, 18 skips, no failures, errors or warnings. The full
suite includes the new slide lookup check. On a separate pass with
stock Cargo 3.8.5, all 76 focused tests passed with 2,427 assertions.
Comparing JUnit case IDs confirmed passes for all 16 Cargo skips.
The two remaining native skips require MySQL text and binary column
upgrade checks. The earlier MySQL evidence belongs to its original SHA.

The local package inspection of `f79be57e` covered 3,004 files and 234
ResourceLoader references. SHA-256 was
`ad6bdd99a0397d2f598605ed899acd8b90ddafaf21aec5e7c309909575cccbfc`.
All 22 offline release controls passed. ESLint on the changed browser
tests and helpers, PHP syntax and style, PHP class references, MediaWiki
compatibility and the JavaScript growth check also passed. The qualification
branch is local. The previous hosted checks on `ed705a7b` cover that commit
only. Do not publish this private branch or local evidence. Prepare the
reviewed changes separately for the public qualification branch and repeat
the checks on its exact SHA.

## Previous full run on `ed705a7b`

On December 13 the unfiltered run on [ed705a7b](https://github.com/slickdexic/Layers/commit/ed705a7b2299971dbd32b036e80fe69e316d7ed9)
matched all 231 discovered Chromium cases in 42 files. **197 passed,
34 explicitly skipped in 27 files, zero failures, retries or flaky cases.**
Playwright exited 0 in 13 minutes 44 seconds. The coverage verifier exited
1 because 34 cases still need a pass. The three synthetic sites all used
MediaWiki 1.45.3 without Cargo. Both hosted workflows passed this commit.
Keep the local review in `tmp/m4-browser/review.html` and the case ledger
in `tmp/m4-browser/ed705a7b/browser-ledger.md` in the qualification checkout.
The full JSON report has SHA-256
`9d0010099233d9197a72150726477ffa4d4074e8da5122babe76d49a4be61b2e`.

The corrected scoped PDF, copy and recovery journey passed within this run.
Revision 21 could not overwrite 22. The recovered font size remained 46.
Independent API reads matched the main and Layers slots of revisions 23 and
24 exactly to 3 and 5, with the witness unchanged at 7. The legacy suite
removed seven test layer sets. The original failed run remains below.

### Accessibility follow-up

Local test commit `2ade0ae5` on `codex/v2-cargo-optional` passed separately
on the same runtime. Axe reported zero violations for the tested Layers
elements across **14 pre-migration and 12 post-migration screen and theme
combinations**. Both runs checked the article, full-size slide and image,
selected-layer properties, historical Restore and diff. The seventh screen
before migration was the compatibility confirmation form. The editor opened
through its real overlay. The compatibility form used a direct URL.
Independent reads matched both slots of revision 7 to 4 on each site.
The five temporary installations were removed and the shared site identity
and extension list matched their initial state.

## Checkpoint

The qualification tree `0e497de8` has two runtime changes. The editor keeps the
[approved draft choices](KEEP_DRAFTS_EDITING_BEHAVIOUR_BRIEF.md) open when
Escape cancels discard confirmation. A canvas with a selection leaves the arrow
shortcuts to the editor. With no selection, arrows still pan. Check both
the selected layer's position and its actual stacking order. A layer count
alone cannot establish either.

The old suite used Ctrl+brackets, drew only one of the intended rectangles
and sometimes checked nothing. Use the advertised Alt+Up/Down commands,
confirm the exact layer IDs in panel order, and check keyboard focus. The
shape tests now require every category and compare titles and SVG previews
to the shape index. The 11 categories have 1,385 shapes. The obsolete
list included five missing categories and treated a missing button as success.

## Nine history and recovery cases

**December 13 · HIST-1/2/4/6, DATA-1, OPS-3/4.** Local test commit
`8e3b5e30` advances these checks on the `ed705a7b` runtime. No runtime
files changed. All nine cases passed in one 76-second, one-worker
Chromium run on a fresh migrated MediaWiki 1.45.3 fixture without Cargo.
Zero retries, failures and skips. A separate API client compared both
original slots with the final slots on every owner. All matched.
It also checked every parent and the unchanged witness revision 61.

| Case | Oldest through newest in the targeted run | What passed |
| --- | --- | --- |
| Draft recovery | 43 | Cancelling navigation preserved the live editor. Continue draft recovered the changed position. There was no Save. |
| Concurrent editors | 45 → 234 → 235 | The first Save won. The other editor retained its local position and checking the saved page did not publish again. |
| Earlier revision | 47 → 236 → 237 | The new position was saved once and the historical viewer opened the previous layer set read-only. |
| Visibility | 49 → 238 → 239 | Both false values survived Save, reopen and historical viewing. The original true values returned on the latest revision. |
| Lost response | 51 → 240 → 241 → 242 | One committed Save lost its response. A second click did not duplicate it. Check saved page adopted 240 and a deliberate new edit used 240 as its parent. |
| Summary | 53 → 230 → 231 → 232 → 233 | Automatic, rename and typed summaries appeared on the expected tagged revisions. |
| Diff and Restore | 55 → 216 → 217 → 218 → 219 → 220 | The visual diff showed changed layers. A text-only change omitted the layer diff. Restore preserved unrelated data and a stale repeat was refused. |
| History tools | 57 → 221 → 222 → 223 → 224 → 225 → 226 | Undo on changed and newly added sets, core text Undo, rollback, three feeds and watch-state restoration passed. Anonymous readers and a signed-in text editor without layer editing had no Layers Undo. |
| Refused Save | 59 → 227 → 228 → 229 | The editor named the offending property, retained local work and published the corrected change once. |

These revision numbers belong to the disposable targeted run. The last
revision in each edited chain restores the fixture. Never reuse the IDs
as setup values. The two initial workflow failures came from using Down
while focus was in the layer list. Up and Down navigate that list. The
tests now move left and right and assert the actual coordinates.
The previous cleanup could take an arbitrary newer revision as its base.
It now requires an acknowledged Save and checks its parent and author.
The [setup guide](RELEASE_CHECKS.md#history-and-recovery-fixtures)
covers the two seeded installations, receipt checks and synthetic roles.
Keep the local report and independent readback under
`tmp/m4-browser/history-367a/history-nine/`.

## Earlier run on `0e497de8`

Before the scoped test correction, on the Cargo-free MediaWiki 1.45.3 test installation, Playwright 1.58.2
ran Chromium with one worker, no test filters and zero retries. All 231
case IDs matched fresh discovery in 42 files. **196 passed, 34 skipped
and one failed.** The release verifier correctly refused the run. The local
ledger is `tmp/m4-browser/browser-ledger.md` in the qualification checkout.
Do not combine the earlier 230-case runs with this report.

- The recovery regression passed the second Escape, failed destination,
  intact backup and healthy reopen. No saved slot changed.
- All 13 pre-migration cases passed in the same unfiltered run. Teardown
  removed seven test sets and retained the original inventory. A separate
  earlier attempt saw a connection reset during login. Keep the failed
  record and use the subsequent complete run as evidence.
- The PDF history test restored the removed page while retaining a later
  unrelated slide change. The annotated PDF matched the reference bytes.
- All 339 Jest suites passed, with 19,294 tests. Grunt, all twelve additional
  project checks, 22 release checks and the package inspection passed. The
  inspected archive contained 2,996 files. It was a local check, not a release.
- The scoped preflight passed. The combined scoped journey expected the
  retired `.layers-page-edit-link` selector. Cleanup restored both baseline
  slots on the destination and source and verified the independent witness.
  The failed run still counts as failed.

### Follow-up evidence

[ea39aff0](https://github.com/slickdexic/Layers/commit/ea39aff0e3b6d7bccbe871b80b198699454582df)
corrected the scoped test. Match the editor overlay to its owner, exact
revision and surface. A blank page in a saved PDF uses the PDF anchor
with target page three. After Save, the same page has its own binding.
Use the editor's Close control when testing a saved reopen. Raw navigation
can offer recovery of the editing history. Use the accessible name
**Rename layer set** to distinguish the command from Import.

The test forced draft storage before the font-size history entry was ready.
A separate ten-surface probe observed live size 44 with history still at 36
at 300 ms. Normal history and storage reached 44 by the next observation
at 1.3 seconds. Wait for the actual stored values, 44 and 46, in the
two scopes. Do not sleep for a fixed interval. Both draft recoveries
passed on that probe. An immediate read of a Save also missed the tag
that appeared later on the same revision. Poll only while the expected
owner and revision still match.

General CI on `ea39aff0` stopped at the existing JavaScript growth limit.
[ed705a7b](https://github.com/slickdexic/Layers/commit/ed705a7b2299971dbd32b036e80fe69e316d7ed9) consolidated four equivalent pan branches.
The limit remains 116,500 lines. The corrected tree measures 116,495.
All nine focused keyboard and overlap cases passed without retries.
The test wiki matched all 1,965 runtime files. The 2,996-file archive
passed inspection with SHA-256
`6ec951529cf12ce83769cb61687876953edc247485aa072a4a2b2c6224b3ce2e`.
Keep the original 231-case result separate from these later checks.

### Separate two-case replay

[ed705a7b](https://github.com/slickdexic/Layers/commit/ed705a7b2299971dbd32b036e80fe69e316d7ed9) on `codex/v2-m4-qualification` passed
[general CI](https://github.com/slickdexic/Layers/actions/runs/49154305499)
and [native MediaWiki CI](https://github.com/slickdexic/Layers/actions/runs/49154305410).
In this separate replay the two scoped cases passed on that commit with no skips or retries.
The PDF retained separate notes on pages one and two. Page three started
blank, gained its own annotation and took the new layer-set name together
with the other pages. Copy preserved the previewed revision, then created
the distinct second copy. An editor on revision 66 could not overwrite 67.
The conflict retained the recovered size 46. Independent API reads matched
both slots at 68 and 69 to the original revisions 3 and 5, and the witness
remained at 7. Local screenshots are in `tmp/m4-browser/review.html`
under the unserved qualification checkout.

## Eight previously skipped cases

One worker, no retries. The following results refer to the same complete
run. Run the [fixture setup](RELEASE_CHECKS.md#local-browser-fixtures)
before repeating them. Case IDs and titles remain stable across the two
inventories, even where a historical title uses retired terminology.

| File | Result | What the checks establish |
| --- | --- | --- |
| `page-owned-journey-acceptance.spec.js` | Pass | The same owner adopted a slide, image and PDF page two using the direct confirmation route. Each overlay opened the exact saved surface. A one-pixel edit showed different edges at the two revisions. Both revisions were tagged. The second page retained its shared versions. |
| `page-owned-copy.spec.js` | Pass | The direct compatibility URL showed the pinned source. Cancel wrote nothing. The copied slide and later edit belonged to the destination. |
| `page-owned-copy-from-list.spec.js` | Pass | The picker, keyboard, filtering, empty result, duplicate naming and stale confirmation refusal worked. Both sources and the control page were unchanged. |
| `page-owned-search-pdf-gallery.spec.js` | Pass | Native search found the owner, the PDF used page two and two gallery images retained their selections without Cargo. The test waits for actual search results without waiting for unrelated jobs. |
| `shown-set-search.spec.js` | Pass | Before migration the search index followed the displayed shared text through edits and deletion. |
| `bare-names-after-migration.spec.js` | Pass | After migration the overlays, Save, history and search used page-owned sets. |
| `page-owned-cargo.spec.js` | Pass | With stock Cargo 3.8.5 and its own SQLite file, both public row modes followed editing, hiding a layer, Restore, isolation and removal. This does not cover archived uploads or restricted owners. |
| `migration-fixtures.spec.js` | Fail | The preview matched the corrected expectations and reruns were idempotent. Two excluded pages lost visible text after completion. The template consumer and both members of the PDF set were correct. |

### Earlier attempts and boundaries

- **Adoption.** Uppercase file selectors were refused on the first two
  fixtures. `DirectEmbeddingSelection` deliberately rejects these ambiguous
  legacy selectors. The passing case uses lowercase names. The form was
  opened directly. No article adoption link was reinstated or claimed.
  The PDF has a landscape first page and portrait second page. A missing
  PDF or skipped page-two phase now fails the test.
- **Copy.** An immediate same-second article edit could redisplay the prior
  revision. The scripted embed edit waits for the next MediaWiki timestamp
  second, then checks the displayed revision. This isolates the Copy
  assertions. A separate [stock MediaWiki reproduction](MEDIAWIKI_SAME_SECOND_REVALIDATION.md)
  confirmed the stale response for anonymous Chromium without Layers or
  Cargo. The HTTP issue remains open. Keep the separate rapid-edit evidence.
- **Cargo.** Shared-file SQLite stalled during stock table creation.
  Keep the successful separate-file fixture distinct from that failure.
  The report test reads six surface fields and eight per-layer fields.
  It does not certify grouped cache freshness or visibility changes.
- **Migration.** Pages 1 and 3 belong to one PDF layer set named `notes`.
  Each keeps its page-specific data. Names are scoped to the file or
  slide, so an existing slide called `anatomy` does not rename a copy on a
  different image. The earlier test expected separate PDF names and owner
  IDs in migrated wikitext. Preserving valid existing bare names is required.
  The conversion verifies thirteen repeat commands, including a whole-wiki
  repeat, with no extra saved revisions.

### Routes to check before enabling a case

At `ed705a7b`, 17 browser test files mention an old Edit, Create, Copy
or Adopt link. Some are negative assertions. Read each use in context.
The [approved overlay behavior](PAGE_OWNED_OVERLAY_ENTRY_POINTS.md)
and commit `57c87554` explain the removal of the links box.

- To edit a saved layer set, match the overlay to the page ID, surface
  ID and exact revision before clicking it. Check the editor destination.
  To test a first Save, start with an explicit eligible embed and verify
  the saved binding on return. Check that the plain control stays plain.
- For Copy, test the editor's picker and preview revision. Keep tests of
  older direct links separate. To test a pre-migration adoption form,
  use the exact owner, revision, raw embed and its UTF-8 byte offset and
  the shared set's ID. Reaching that form directly proves only that the
  compatibility URL still works. Do not claim an article link exists.
- Keep negative checks meaningful. Also include a positive control using
  the current overlay so a missing viewer cannot satisfy the test.
- If a workflow has no documented equivalent, record the exact task the
  user can no longer perform. Seek an owner decision before changing the
  interface or removing the acceptance requirement.

### Working rules for each group

1. Read every setup, action and cleanup path. Record the expected wiki
   script path, migration state, uploads and exact main and Layers slots.
   Use a dedicated owner per incompatible baseline. Preserve the existing
   quiet period and any stricter preconditions. Stop on a mismatch.
2. Resolve web and API calls against the same explicit script directory.
   Keep the original root-only route separate. A test that drops the
   subdirectory can reach another wiki. Never enable the old migration
   command on a shared site.
3. Require the actual visible control, the correct owner and revision,
   and an independent witness. Preserve a newer unrelated edit. Restore
   only test-owned revisions with a known parent. Record refused cleanup.
4. Run the group first, then the unfiltered suite from a fixed candidate.
   Run the [browser verifier](RELEASE_CHECKS.md#reconcile-browser-cases)
   on complete JSON reports from that candidate. A later targeted pass
   cannot erase a failure. Keep raw reports local and publish no accounts
   or session material.
