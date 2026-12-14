# M4 browser qualification

**December 13, 2026 · OPS-3/4, UI-3/7, DATA-1/3, HIST-1/2/3/4/6/7/8, TYPES-4, FEAT-9.**
Use the local synthetic fixtures in [Release checks](RELEASE_CHECKS.md#local-browser-fixtures).
Do not point a missing setup at the shared wiki. Never use production.

## Latest full run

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

### Next assignment

**OPS-3/4, UI-3/7, DATA-1 and HIST-4/6.** Start with the three
[editor journeys](#uncovered-fixture-work). Add a dedicated seeded owner
for each to `tests/e2e/fixtures/seed-history-fixtures.js`. Use the existing
`historyFixture` helper for account and script path checks. Preserve the
ten-minute quiet period and require each Save's parent and author before
cleanup. Open the current overlay and verify its target. Never recreate a
retired article link to satisfy a selector. Keep the present 21-owner
readback as a regression check. Add the three new chains separately.
Run these cases together first, then repeat the complete suite on a fresh
batch. Require a passing result for every discovered ID before sign-off.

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

## Uncovered fixture work

These 12 cases in 12 files need passing evidence. File names omit
`.spec.js`. Prefix the files in rows 1–4 and 6 with `page-owned-`. Begin with the
three editor cases in the first row. Preserve the original acceptance
conditions when replacing setup code and retired selectors.

| Order | Cases | Files | Setup and acceptance |
| --- | ---: | --- | --- |
| 1 | 3 | `journey-drawing-tools`, `journey-layer-types`, `journey-properties` | Add three isolated migrated owners to the seeder. Test every tool, text format and property through the visible editor. Verify saved values, false and zero, gradient removal and no revision for an unchanged Save. Reopen, compare the diff and test Restore where specified. |
| 2 | 2 | `journey-acceptance`, `journey-move` | Exercise shared slide, image and PDF page two before migration. Keep a separate untouched owner. For Move, use a disposable source and a verified unused destination, move without a redirect, track the page ID through Save and Restore, then verify the move back. |
| 3 | 2 | `copy`, `copy-from-list` | Seed distinct source and destination owners plus the expected file. Check the preview's exact source revision, independent edits, collision handling and unchanged source. Keep compatibility URLs distinct from the current editor picker. |
| 4 | 1 | `search-pdf-gallery` | Use a migrated site with the multipage fixture and two separate images. Check search results against each PDF page and verify the named, unmarked and never-annotated gallery cards individually. |
| 5 | 3 | `migration-fixtures`, `bare-names-after-migration`, `shown-set-search` | Start on a disposable pre-migration database with all three uploads and both shared slides. Test shared search before migration. Verify the web and maintenance settings refer to that same database and uploads. Only then run migration and check bare names, history and search. |
| 6 | 1 | `cargo` | Use a separate stock Cargo installation for the existing two reporting modes. Check the recorded values and revision after each Save. Keep the standalone fixtures Cargo-free. No maintainer response is needed to prepare this case. |

Do not run the existing root-only migration command. Use the same isolated
settings file as the HTTP fixture and verify both its wiki ID and script
path. Never enable all remaining tests by supplying a shared pilot account.
Use the [fixture guide](RELEASE_CHECKS.md#history-and-recovery-fixtures)
and preserve a fresh batch for the complete replay.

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
