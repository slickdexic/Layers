# Optional Cargo acceptance for Layers 2.0

**December 15 · M4.4 · FEAT-9, UI-3, TYPES-2/4, HIST-6, OPS-3/4, CARGO-4.**
[Candidate 9231514f](IMPLEMENTATION_HANDOFF_PLAN.md#pdf-save-checkpoint-on-9231514f)
passed [CI](https://github.com/slickdexic/Layers/actions/runs/49685000723)
and [Native MediaWiki](https://github.com/slickdexic/Layers/actions/runs/49685000721).
The [approved PDF Save notice](PDF_CREATION_SAVE_BEHAVIOUR_BRIEF.md)
passed a real refusal and manual retry without either optional extension.
One child revision retained the recovered textbox.
[Local qualification on 9231514f](IMPLEMENTATION_HANDOFF_PLAN.md#local-qualification-on-9231514f)
records the independent runtime checks and the test-only changes.
The [S7 comparison](UPGRADE_PATH_ACCEPTANCE.md#s7-history-comparison-on-9231514f)
found the original saves in storage without a normal viewing route.
The [local S7 repair](UPGRADE_PATH_ACCEPTANCE.md#shared-history-acceptance)
adds View, Compare and Restore to migrated pages without either optional
extension. Owner screen review and hosted checks on the new code remain open.

## SOP and upgrade controls after the catalogue repair

**M4.4 · FEAT-9, CARGO-1/2/3/4, SEC-2, OPS-1.** All candidate
sites matched the same 1,979 runtime files used in the
[native tests](NATIVE_REGRESSION_TESTING.md#catalogue-repair-qualification).
On MediaWiki 1.45.3, Page Forms 6.0.3 worked first on its own, then
with Cargo 3.8.5. The form checks included reordering and removing
steps, draft and ordinary source previews, stale bases and publication.
Final checks covered 21 SOP revisions, two card revisions, six
templates and both ordinary Cargo rows.

All seven mixed-report checks passed. Preview, two rebuilds,
replacement and restore preserved one ordinary SOP row. The active
and replacement tables for both Layers report modes remained empty.
Preflight still identified the declarations. After reviewing prior
publication, the ordinary v1.84 site upgraded and retained its result.
The separate publisher stayed on v1.84. Keep the
[upgrade hold](SHARED_REPORT_UPGRADE.md) in place. Empty tables on
the candidate cannot prove removal of old publisher data or caches.

The four disposable fixtures were removed. Shared metadata matched.
See `tmp/shared-hold-fbc7/evidence.json`, `runtime.json` and
`cleanup.json` in the candidate checkout.

## Local SOP and upgrade controls on 9231514f

**December 15 · CARGO-1/2/3/4, FEAT-9, SEC-2, OPS-1.** The three
upgraded or newly installed sites matched all 1,974 candidate runtime
files. A fourth synthetic publisher stayed on v1.84.

* With Page Forms alone, then with Cargo, repeat the SOP edits,
  reordered and missing rows, draft and source previews, cancellation,
  stale base and publication. Readback matched 21 SOP revisions, two
  card revisions, six templates and both ordinary Cargo rows.
* On the mixed owner, compare the warning with the ordinary form.
  Preview, two rebuilds, replacement and restore left one ordinary
  SOP row. Both shared report tables and both replacements held
  zero rows. Preflight still identified the declarations.
* On v1.84, review prior publication and caches before changing
  files. The ordinary site cleared review and preserved the SOP row
  and query through upgrade. The publisher remained on hold after
  review. Its separate restore matched 2,998 files, 72 tables and
  the original four surface rows, five layer rows and one SOP row.

All four fixtures were removed after verification. Shared wiki
metadata matched. See `tmp/m44-hold-9231/evidence.json` and
`cleanup.json`. Keep the [shared report hold](SHARED_REPORT_UPGRADE.md).

**December 15 · M4.4 combined candidate · CARGO-1/2/3/4, OPS-1/3/4,
FEAT-9, SEC-2.** [Local qualification on efa3da5d](IMPLEMENTATION_HANDOFF_PLAN.md#combined-qualification-on-efa3da5d)
covered all 247 browser and 2,024 native cases across configurations.
The retained SOP showed native values and saved tokens with both
extensions removed. Both remain optional. Separate ordinary PDF editing
from archive work in the [fixture schedule](M4_BROWSER_QUALIFICATION.md#combined-qualification-on-efa3da5d).
Keep the shared report hold. Review the PDF refusal, working screens
and hosted results before exit. The hosted evidence below covers the
earlier build only.

**December 15 · M4 engineering checkpoint · OPS-1/3/4, CARGO-1/2/3/4,
SEC-2, HIST-4/6/8, SRCH-1/2, TYPES-2/4, UI-3.** Both hosted workflows
and all 231 Chromium cases passed on
[`f8aeb96a`](https://github.com/slickdexic/Layers/commit/f8aeb96ab3cbb0bfaf214709d98755dfe33d3499).
The [qualification record](M4_BROWSER_QUALIFICATION.md#combined-qualification-on-f8aeb96a)
includes the full native inventories, MySQL controls, Page Forms,
report hold and [S7 comparison](UPGRADE_PATH_ACCEPTANCE.md).
This supersedes earlier assignments to integrate the hold or rerun the
preview checkpoint. **M4 remains open for M4.4 and owner review.**

1. Open `tmp/m4-qual-efa3da5d/Review.html` in the qualification
   checkout. Record the decision, build and any differing screen for
   Page Forms, report warnings, S1 image history, S3 slides and S7.
   Review the corrected PDF display page by page. Arrange a fresh
   isolated login for hands-on legacy history review. Keep historical
   screenshots identified by build. S1 link interactions belong in M5.
2. Confirm the upgrade scope. Keep Cargo optional. Ordinary fields,
   templates and gallery selections remain supported. Keep both shared
   report writers paused. Existing report publishers must stay on
   their current version. Review [the inventory](SHARED_REPORT_UPGRADE.md)
   before installing files. A new build cannot retract older rows or
   cached results. No outside ticket or maintainer reply is required.
3. **M4.4 · Data-bound text fields · FEAT-9, CARGO-2/4, HIST-6, UI-3.**
   The [field brief](DATA_BOUND_TEXT_FIELDS_BEHAVIOUR_BRIEF.md) is approved. Follow the
   [Field results and next assignment](IMPLEMENTATION_HANDOFF_PLAN.md#pdf-save-checkpoint-on-9231514f).
   Include the [retained SOP](M4_BROWSER_QUALIFICATION.md#optional-fields-on-a-disposable-sop)
   when testing removal. A warm page can outlive the extension that supplied its input.
   Start without Cargo or Page Forms. Check the exact build for owner
   acceptance and hosted results. Repeat local checks if the code changes.
4. After M4 exit and explicit approval of the [M5 behaviour brief](M5_LAYER_LINK_BEHAVIOUR_BRIEF.md),
   start with the Link field, Undo, Redo and Save on a single selected
   layer. Then test on-page keyboard, pointer and touch activation on
   images, PDFs and slides. Verify historical targets and diffs. Keep
   unlinked media unchanged. Show the owner the finished screens.
5. At release preparation align the version, manifests and release
   notes. The branch still reports 1.8.3. Repeat clean installation,
   supported upgrade, full native, MySQL, Chromium, package and both
   hosted checks on the exact release SHA. No release or promotion
   is implied by this checkpoint.

**December 14 · Page Forms checkpoint · FEAT-9, HIST-6, TYPES-2/4, UI-3, CARGO-2/4, OPS-3/4.**
The [preview](PAGE_FORMS_PREVIEW_BRIEF.md) is on
[`codex/v2-cargo-optional` at `2016eb00`](https://github.com/slickdexic/Layers/commit/2016eb0062a52a74ef5d08e6d29717dcf5c8bb2a).
[General CI](https://github.com/slickdexic/Layers/actions/runs/49467631034)
and [native MediaWiki CI](https://github.com/slickdexic/Layers/actions/runs/49467631025)
passed that exact commit. See [checkpoint results](M4_BROWSER_QUALIFICATION.md#page-forms-checkpoint-2016eb00).

The fresh SOP replay passed with and without Cargo. All eight review
screens matched before and after the size fix. Five targeted browser
cases passed without retries, including three migration checks. All
231 case IDs matched discovery. Full release coverage remains open.

The earlier `2016eb00` preview checkpoint still contained the pilot
writer. Keep its evidence separate from the combined qualification.
Owner screens are in `tmp/m4-pf-2016eb00/Preview-review.html`.

**December 14 · Page Forms SOP · FEAT-9, TYPES-2/4, HIST-2/6, SRCH-1/2, CARGO-2/3/4.**
The [nested SOP test](PAGE_FORMS_SOP_ACCEPTANCE.md) passed saved-page
checks without Cargo and with optional ordinary Cargo input. Inline and
full-size text boxes followed their own file and set. Form edits, reorder,
removal and return preserved the five saved surfaces. Deleting a form row
does not delete its saved slide text from search. Readback covered 19
revisions on two pages. The separate Cargo card changed from 8 to 9 bar
without a card Save. Keep the shared report hold in force.

**December 14 · Page Forms preview · FEAT-9, HIST-6, TYPES-2/4, UI-3, CARGO-4.**
The [approved preview](PAGE_FORMS_PREVIEW_BRIEF.md#local-verification)
passed the [Station 7 replay](PAGE_FORMS_SOP_ACCEPTANCE.md#form-preview)
on synthetic 8080 with Cargo absent and installed. Draft pressures
followed the correct saved sets. Both slides and PDF page 2 rendered
read-only. Cancel preserved both slots. Stale forms stayed unbound.
The new native regression also ran without Page Forms or Cargo.

**December 14 · Approved shared report trial · CARGO-1/3/4, SEC-2, OPS-1/3.**
The owner approved the [publication hold](SHARED_REPORT_UPGRADE.md).
Local changes follow `b23cf628`. That commit's green workflows cover
the earlier writer. Keep Cargo optional and continue native, field and
gallery qualification independently of upstream work.

- Check existing wikis **before** changing code. The v1.84 fixture stopped
  with both declarations detected and its 4 / 5 report rows and one SOP
  row intact. An isolated offline restore matched 2,992 files and ten
  tables. Existing reporting installations remain on hold.
- Fresh stock Cargo fixtures retained the ordinary SOP row and published
  zero Layers rows to either active or replacement tables. Preview warned
  once across both modes. Ordinary preview and two reader visits did not
  warn. The ordinary-only inventory passed after historical review.
- **Next.** Review the local screens, repeat native and browser checks
  on the release SHA and confirm both hosted jobs. Preserve the old
  publisher fixtures as baseline evidence only. A transition for existing
  publishers still needs separate proof of audience, withdrawal and
  rollback. Never bypass a hold with a rebuild or by disabling Cargo.

**Local verification · MediaWiki 1.45.3, stock Cargo 3.8.5 where installed.**
The Cargo-free CI selection ran 587 tests with 9,175 assertions, 18 expected
skips and all 22 required checks passing. The focused store class passed
all 18 tests with 249 assertions with Cargo. It ran 14 with four skips
without Cargo. The earlier runner setup failures were resolved by loading
the existing MediaWiki test helper in the isolated test bootstrap.

Chromium discovered 231 cases and executed two. Search, PDF and native
gallery coverage passed without Cargo. The first reporting run stopped
before an owner edit because Cargo required an alias for `_pageID`.
After adding the alias, the report case passed on two fresh tables using
the unchanged seed revisions. It verified Save, visibility changes,
Restore, rebuilds and removal of the declarations from the owner.
Independent readback matched all 18 revisions on three pages. Keep both
runs in `tmp/m4-hold-1214`. This is a focused replay, not a new full run.

Review `mixed/proof/warning0.png` for both modes together, `warning3.png`
for the ordinary SOP preview and `article1.png` for the reader. Use
`upgrade/release.log` for the pre-upgrade decision. The backup comparison
was offline. No existing reporting installation was upgraded or reopened.

**December 12, 2026 · M4 · CARGO-1–4, FEAT-9, SRCH-1/2, TYPES-4, HIST-2/6, UI-10, SEC-2.**
[Charter §5.9](PROJECT_CHARTER.md#59-cargo-cargo) governs the scope.
Use synthetic fixtures on the existing local test installation only.
Record the candidate SHA, MediaWiki and extension versions, loaded extensions,
account role, revisions, browser, results, skips and cleanup for each run.

## What to use for an SOP

| Need | Where the value lives | How to check it |
| --- | --- | --- |
| Find a note typed in a slide cell | The owning page revision stores the layer text. | Use MediaWiki search. Expect a page hit. Multiple matching cells can share that hit. |
| Show the step or pressure already recorded by a form | The template passes a value to `#layers_fields`. It can come directly from a parameter or from an existing Cargo query. The layer stores a token such as `{{step}}`. | Check the rendered value and separately inspect the saved token. A dynamic value is not automatically indexed as saved layer text. |
| List or filter SOPs by area, equipment or approval | Keep structured fields in the wiki's existing SOP table if it uses Cargo. | Use the existing query. No Layers reporting table is needed. |
| Display the selected set on an image or gallery card | The embed or query row selects the file and layer set. | Check the particular card, full-size view and authorised editor, including a repeated file. |
| Group arbitrary notes typed on slides by page | Shared publication is on hold in the trial. | Preserve existing declarations. Expanded reporting remains deferred. Native search does not provide grouped rows or a structured cell export. |

## Run in this order

1. **Core first · CARGO-4, SRCH-1/2, TYPES-4.** Start with Cargo absent,
   including its tables. Verify clean install and upgrade separately. Run the
   [native suite](NATIVE_REGRESSION_TESTING.md) and inspect skipped cases.
   Create an SOP with three independent slide cells and distinct invented
   words in visible text layers. Keep these words out of page text, titles
   and file names. Save and reopen. Search each word and check the exact
   owner. Change one word, then restore the earlier version. After normal
   indexing verify the new and retired words trade places each time and the
   other two still match. Record time to each result. Copy a cell to another
   page and prove later edits are independent. Check history, diff, viewer,
   Print and Download on the slide, an image and a two-page PDF.
2. **Template inputs · FEAT-9, CARGO-2/3.** Use a reusable template with
   two distinct files sharing one layer set name. Supply different
   instructions from ordinary template arguments. Edit and reorder the
   rows. Match by file and set, never by position. Include a literal slide
   value and different station labels on both PDF pages. Without adding
   any Layers store declaration, repeat with stock Cargo and the ordinary
   SOP table. Change a query result from 12 bar at A to 137 kilopascals
   at B. Current B must show B. In a fresh historical A after B the saved
   station stays A and an unresolved dynamic pressure stays the saved token.
   Reject B in A. Verify inline, full-size, page turns, exports, history and
   diff according to their respective display rules. Rendering must leave
   the saved slots unchanged.
3. **Generated media · CARGO-2/4, UI-10.** Check a template image and
   a standalone Cargo gallery with two rows selecting different sets on
   the same file. Reverse the rows. Repeat with a PDF and navigate 1 → 2 → 1.
   Check cold and warm reads, signed-out and authorised readers, overlay
   permissions and exact editor destination. Include native gallery and
   direct embeds without Cargo as controls. Keep an unmarked legacy backup
   PDF plain. Never introduce an edit action just because Cargo is loaded.
4. **Disable and return · CARGO-4, HIST-6.** In an isolated configuration
   restart with Cargo disabled against the same saved revisions. Compare
   both slot hashes before editing. Reopen, search, export, edit and restore
   the native controls. Verify template parameters still work. A template
   invoking Cargo needs Cargo for that part of its output. Check for no
   Layers exception, unwanted save or replacement of a stored token. Restore
   the original configuration and repeat the optional controls. Never remove
   an operator's tables to run this check.
5. **Shared reports · CARGO-1/3, SEC-2.** Follow the
   [approved trial](SHARED_REPORT_UPGRADE.md). Preserve v1.84 data by
   stopping before deployment. For fresh stores check empty results
   alongside a working ordinary SOP. The following checkpoints describe
   earlier builds and retain their original expectations.

## December 14 · Checkpoint b23cf628

**CARGO-1–4, HIST-2/6, SRCH-1/2, TYPES-2/4, OPS-1/3, SEC-2.**
Synthetic installations on localhost:8080 used MediaWiki 1.45.3 and
stock Cargo 3.8.5 with a separate SQLite database where installed.
The hosted native lane runs without Cargo. These are separate checks.

### Preserve a working installation

1. Start on v1.84 (`3ba239d4`). Use the existing six-field surface and
   eight-field layer declarations plus an ordinary two-field SOP template
   on the same owner. Save a slide, an image and two PDF members. Include
   a layer with a link only. Record the three template revision IDs,
   owning page and revision, wikitext, Layers slot and exact pins.
2. Compare every declared field and Cargo owner ID in SQL and the
   anonymous API against the saved data. Expect four surface rows, five
   layer rows and one SOP row. Compare unordered rows with multiplicity.
   Repeat after stock population of all three tables.
3. Install `b23cf628` over the tag and run MediaWiki's normal update.
   Compare SQL before any population, then compare the API and slots.
   Populate all three tables again and repeat the checks.
4. Change only the slide note. Verify the new parent, all five layer
   rows' revision IDs, the original saved snapshot and the unchanged
   template revisions. Repeat population twice. Expect exactly one
   copy of every expected row and the same SOP values.

**Result.** Seven SQL/API comparisons passed. Complete SQL rows also matched across the updater before population. Owner revision 7 advanced
to 8. The unchanged SOP row survived every step. Both runtime manifests
matched all 1,965 files. Keep `tmp/m4-upgrade-b23cf628/proof` local.
The tag reports 1.8.4 and this development branch reports 1.8.3.
Use the SHA for qualification. Verify release metadata before packaging
and repeat the upgrade against the actual release build.

### Work with Cargo absent and bring it back

The signed-in SOP rehearsal covered image Save, edit, diff and Restore,
three slide cells, a same-session Copy after Save and Close, independent
copy edits, native search, a direct page-2 PDF embed and a plain backup.
Both gallery orders selected the correct editor on four repeated cards.
The current article displayed the revised instructions. Historical
inline and full-size views retained the saved tokens.

Removing Cargo preserved 20 revisions on five pages. While absent, the
editor exported the image and slide at 800 × 600. Both downloaded PDF
pages contained the corresponding Print images byte for byte in order.
An image edit and Restore brought the total to 22. Re-enabling Cargo
without a rebuild preserved every checked revision, parent, pin and
snapshot and restored the expected current and historical article views.
The [earlier return procedure](#december-14--disable-and-return) applies.
Review 21 captures in `tmp/m4-return-b23cf628/owner.html`. The offline
packet passed narrow-screen, keyboard zoom and Escape checks. Owner
acceptance remains separate.

**Limits.** Public synthetic data proves compatibility for these cases.
The upgrade does not establish safe delivery across audiences or withdrawal
of old rows and cached results. Do not infer either from matching SQL,
a rebuild, or restoration. Neither SOP field inputs nor gallery selection
requires a Layers reporting table.

## December 14 · Report writes

**Published in `b23cf628` · CARGO-1/3/4, SEC-2, OPS-3.**
This is the write-side part of step 5. The [read contract](CARGO_READ_CONTRACT.md#authorized-consumption)
describes its limits. The extension manifest, services, schemas, template
syntax, gallery selection and field inputs are unchanged. Cargo remains optional.

Use [PageOwnedCargoStoreTest](../tests/phpunit/core/PageOwnedCargoStoreTest.php)
on disposable localhost:8080 fixtures. Run the complete class once without
Cargo and once with stock Cargo. Use a normal editor for publication and
keep the two existing table layouts. Compare the full six and eight declared
fields and Cargo owner ID, including duplicates, after each operation.

| Stage | Surface / layer rows | Acceptance |
| --- | --- | --- |
| Baseline | 4 / 5 | Two pinned PDF pages, a sibling slide and a second owner's control slide. One layer points only to the source. |
| Make the archived pin unavailable, Save, then populate twice | 4 / 4 | Keep both notes and the independent link. Omit the source-only layer. Check actual SQL nulls even with distinct template fallback values. |
| Restore the pin and repopulate | 4 / 5 | Original identifiers and link-only row return once. |
| Revoke public owner access and repopulate | 1 / 1 | Only the second owner remains. |
| Restore owner access and repopulate | 4 / 5 | Both modes match their eligible rows exactly. |

The native fixture changes visibility flags and uses a temporary read rule.
It measures what Layers supplies during subsequent writes. Separate checks
cover an older parser record, a denied file title, a hidden image, an
independent link with a similar filename, and ordinary members-only storage.
All six checks are required by the Cargo-free test verifier.

**Evidence.** On MediaWiki 1.45.3 with Cargo 3.8.5 and separate SQLite
storage the focused suite passed 153 tests and 2,438 assertions. Local
Cargo-free native results are recorded in [native verification](NATIVE_REGRESSION_TESTING.md#december-14--local-report-candidate).
The former 231-case browser run and hosted checks predate this PHP change.

**Delivery review remains separate.** Use the existing private evidence.
Require the correct report audience for each owner, including signed-in
readers and any reader allowed to see a report page. Check results already
in storage and cached reports at access change and after restoration.
Keep clean controls for direct parameters, native search, field values and
generated cards. Do not use a forced rebuild or purge as proof of immediate
visibility. No production testing, private fork or new service is required.

## December 14 · Disable and return

**CARGO-2/3/4, TYPES-2/4, HIST-2/6, SRCH-1/2, FEAT-9, DATA-1.**
Step 4 passed on a second disposable MediaWiki 1.45.3 installation at
`06f3ed80`. Use the same local roles, browser and separate SQLite files
as in the editor rehearsal below. Keep all tables and uploads in place.
Revision numbers here belong to this second fixture only.

| Stage | Expected and observed |
| --- | --- |
| Baseline | Create the image, three cells, copy and PDF without Cargo. Enable stock 3.8.5, add the gallery and change its input. Record all five owners and 20 revisions. Capture both card orders and inline and full-size text. |
| Disable | Confirm the Cargo query module is absent and Layers publication remains available. Compare page and revision IDs, parents and every available slot hash. All 20 matched. The three cells rendered. All six native search controls passed. |
| Export | Use the full-size controls for Pressure, the station image and the two-page PDF. The slide painted `bravolume Bench A` and the image painted `amberwick`. PNG downloads and Print frames were 800 × 600. Mean absolute differences per colour channel stayed below 1.25 on a 0–255 scale. Both PDF Print images occurred byte for byte in the downloaded PDF in order at 1600 × 800 and 1600 × 3200. The test captured the browser print handoff without a physical printer. |
| Edit and Restore | In the image editor change the callout and Save. Check search, diff and Restore. Revision 28 followed 6. Restore created 29 with the original layers. Search followed the change both ways. The original 20 revisions and all other owners matched. |
| Re-enable | Restore the existing configuration without updating, rebuilding or purging. Confirm both API modules. Compare all 22 revisions and both gallery orders again. Current 27 displayed Beta Check outlet then Alpha Close inlet. Earlier 24 displayed Alpha then Beta with their saved tokens. Every inline and full-size value matched its baseline. |

All 1,965 runtime files matched before and after the transitions. The
disposable roots were removed and shared site metadata matched preflight.
The local evidence in `tmp/m4-return-06f3/` includes the four revision
comparisons and the export checks in `day/comparison.json`. Retain the
separate review of existing reports. No Layers reporting table was used.

## December 14 · Editor rehearsal on 06f3ed80

**HIST-2/4/6, DATA-1, SRCH-1/2, FEAT-9, TYPES-2/4, CARGO-2/3/4, UI-10.**
MediaWiki 1.45.3, SQLite, Chromium 145.0.7632.6, synthetic localhost:8080.
A signed-in autoconfirmed editor used the normal controls. API and maintenance
helpers prepared articles, templates, media, optional gallery data and jobs.
Read back revisions independently. All 1,965 runtime files matched the
[pushed checkpoint](https://github.com/slickdexic/Layers/commit/06f3ed8032c327ce6e6870b0129278753bea2ea6).
The manifest still reports 1.8.3. Identify this build by SHA.

| Repeat in order | Observed result |
| --- | --- |
| S1 without Cargo · Add an arrow and callout. Save, reopen, edit the callout, compare and Restore. | 3 → 4 → 5 → 6. The text changed from `amberwick` to `elmbright`. The diff identified both versions. Restore reproduced 4 with parent 5. Search followed both terms and the page text stayed unchanged. |
| S3 without Cargo · Use the toolbar to add text, a shape and an imported image to each of three cells. Fit each image with Properties. | Setup, Pressure and Review were saved separately. Compare 7 → 8 → 9 → 10 → 12 → 13 → 14. The template supplied Bench A at 11. The Pressure canvas painted `bravolume Bench A` and the saved text kept `bravolume {{station}}`. Open the middle slide full size. |
| Copy Pressure to an owner with an existing Inspection slide. Edit only the copy. | 15 → 16 → 17 → 18. Copy produced its own ID. Search found both owners before editing. Afterward the three original terms found only the source and `deltarunez` found only the destination. The source and Inspection stayed intact. |
| Put a named PDF page 2, named image and plain PDF page 1 on one page using direct embeds. Open both named editors. Turn 2 → 1 → 2 and save a rectangle. | 22 → 25. Only page 2 had a saved member and the backup stayed plain. This is separate from the CC template controls. |
| Enable stock Cargo 3.8.5 with separate SQLite storage. Reverse two rows selecting one file. Edit the supplied instruction and create a fresh article revision. | 32 → 33 → 35. Both orders matched on first and repeat views and all four editor targets matched. Inline and full-size canvases at 35 showed Beta Check outlet and Alpha Close inlet. At 32 both showed their own saved tokens. All three layer slots matched. No Layers reporting table was needed. |
| Disable Cargo on the same database. Compare all five chains before new editing. | All 20 revision IDs, parents, page identities and every available slot digest matched. Six anonymous native search checks passed. New slide Saves and recovery worked without Cargo. |

**Recovery control · HIST-4, DATA-1.** Quick and delayed Save followed by
Close and reopen needed no recovery. Browser navigation can leave a local
session with Undo history even when Save succeeded. Continue draft at 41
restored one rectangle. Undo removed it locally and Redo returned to clean.
A fresh untouched session at 43 offered no draft. At 45, an extra unsaved
rectangle recovered with the first. Undo returned to one and Redo to two.
No recovery action published. Preserve the approved recovery choices.
The first probe assumed every clean session lacked useful local state.
The Undo control disproved that assumption.

**Review and limits.** Open `tmp/m4-ui-06f3/owner.html` in the local
qualification checkout. All 24 captures loaded offline. The temporary
installation was removed and shared site metadata matched preflight.
Record the owner's S1 and S3 decisions separately. S1 links belong to M5.
Imported PNG bytes do not establish file references, usage or deduplication
under FEAT-3c and PERF-7. A fresh article revision does not demonstrate
automatic refresh of an unchanged report. The separate run above completes step 4. No production test is needed.

## December 13 · Signed-in rehearsal

**M4 · S1/S3, HIST-2/6, SRCH-1/2, CARGO-2/3/4, TYPES-2/4, UI-10.**
This was an engineering run with ordinary editor accounts and anonymous
search. The owner has not signed off. Recreate the disposable wiki before
the owner review. Use only synthetic fixtures at localhost:8080.

The local MediaWiki 1.45.3 fixture used PHP 8.3.31, SQLite and Chromium 145.
The extension came from [ecebd3d8](https://github.com/slickdexic/Layers/commit/ecebd3d8bfc564bc7145024f2371ee643713de55).
Installation, update and migration ran with Cargo absent. The trial used
a synthetic 800 × 600 station image and a two-page fixture PDF. No shared
account or page was used. The temporary web and storage directories were
removed, and the shared wiki's version and extension list matched its baseline.

| Check | Result and repeat instructions |
| --- | --- |
| S1 · Image | Wait for the image's own first-Save overlay to mount. Hover and open the editor. Save an arrow and a callout with a unique word. In this trial Save 4 contained `amberwick`. A supported API edit changed it to `elmbright` in 5. Both diff canvases and captions identified the correct revision. History Restore created 6 with parent 5, the original layers and unchanged wikitext. Anonymous native search followed both words through the changes. |
| S3 · Slides | The publication API created three cells with text, shapes and embedded image content in revision 8. The middle cell retained a token and displayed Bench A in the inline and full-size views. The normal copy confirmation created revision 10 on a second owner with a distinct layer set ID. The copied word found both pages. Editing only the copy through the API created 11. Three original words found the source and the fourth found only the copy. The original revision and layer content matched. |
| Stock Cargo 3.8.5 · Optional input | The table held ordinary SOP fields. No Layers report declaration was required. Check both orders on first and repeat requests. At 14 and 15 the same image selected Alpha and Beta in opposite orders. All four editor destinations matched. After changing the supplied instruction, a new article revision 21 showed Check outlet. Earlier 14 showed the saved token. The layer snapshots were identical. This does not prove automatic refresh of an unchanged cached article. |
| Restart without Cargo | Confirm that the Layers module is present and the Cargo query module absent. Reopen the three cells. Compare both owners and the restored image. All six anonymous search expectations matched. |
| PDF | On the same page, put the named PDF on page 2, a named image and a plain backup on page 1. Verify the overlay identity for each named occurrence. Open PDF page 2, turn to 1 and back to 2, add a rectangle and save. Revision 24 stored one page-2 member. Only that occurrence painted a layer canvas. The plain backup had no Layers controls. |

**Storage finding.** The initial Save into the shared SQLite file left an
empty table. Explicit Cargo population established the baseline. On later
edits the old instruction remained in storage with and without Layers.
The updated value used a separate SQLite comparison. See the
[reproduction](CARGO_SQLITE_SHARED_UPSTREAM.md). Do not count a manual
population as an automatic update. This test covers ordinary SOP inputs
only. The two shipped-report visibility decisions remain independent.

**Earlier review.** The December 14 rehearsal above repeated the image,
slide and copy edits through the UI. Retain the December 13 packet
`tmp/m4-s13/owner.html` for comparison. Confirm the applicable M4 results
separately. S1 still needs the M5 link. The S3 trial loaded an uploaded
PNG as embedded bytes. FEAT-3c and PERF-7 still require references, file
usage and proof that unrelated edits do not duplicate image data.

## Three-cell regression

**December 12 · S3, SRCH-1/2, HIST-2/5/6, FEAT-9, CARGO-4.**
`tests/phpunit/core/SlideCellSearchTest.php` is required
in the Cargo-free CI report. Run it first with `--filter SlideCellSearchTest`
using the native test guide. Use the full suite for the report check.

| Operation | Required observation |
| --- | --- |
| Save Setup, Pressure and Review in three table cells | Each original word finds only the SOP. The parser associates all three cells with the correct set IDs in order and the exact viewed revision. |
| Replace the middle word | The original middle word stops matching and its replacement finds the SOP. Setup and Review still resolve. |
| Restore Pressure | The original word returns and the new word disappears from search. The edited revision still opens with its own bindings. |
| Copy Pressure to a second page | The original word now finds both pages. The copy has a new identity. |
| Edit the copy, then edit the source | Each word finds its own page. Neither edit advances the other page’s revision. |

**Separate restart check.** Use the [documented migration](UPGRADING.md)
even on an empty installation. Running the database updater alone can leave
bare slide names in legacy mode even when search returns the correct owner.
The native fixture simulates completed migration in isolated test tables.
For install and upgrade evidence run the normal maintenance steps.

Save the three cells with `{{station}}` after the middle word. Supply
`station` from an ordinary template through `#layers_fields` using that
cell’s key. Use separate PHP processes on the same disposable database.
Record the two slot hashes before and after an upgrade and on each reload.
Enable stock Cargo, edit the middle word, disable Cargo, reopen that exact
edit and restore it. Edit and restore again while disabled, then re-enable
and repeat. Check the four search queries, three bindings, value map and
both sides of the diff. The current middle cell displays the template value.
The visual diff retains the saved token. Compare the actual exported content.

**Local result.** The three-cell native regression passed with and without
Cargo on MediaWiki 1.45.3. A separate SQLite rehearsal covered a fresh
Layers schema, an upgrade from v1.83 and the restart sequence. Chromium
replayed captured parser output and anonymous API responses with the viewer.
The subsequent mixed-media check also exercised fresh article, history,
diff, viewer and export requests for slides in both Cargo configurations.
Physical printing and the full S3 owner review remain open.

## Image and whole-PDF regression

**December 12 · S1/S2, CARGO-4, SRCH-1/2, HIST-2/4/6, TYPES-1/2/4, UI-10.**
Run `--filter SopMediaSearchTest` in the [native harness](NATIVE_REGRESSION_TESTING.md)
for a focused check. The full Cargo-free report must include
`testImageAndWholePdfFollowEditAndRestore` with positive assertions.

Use synthetic media after completing the page-history migration. Put an
image and both pages of a PDF in one native gallery. Give the two files
the same layer set name. List page 2 before page 1 in the automated case
to catch position-based selection. Include a separate backup PDF without
a layer set parameter and an unrelated slide. Pick seven unique search
words, one per original surface and one per changed image or PDF member.
Keep them out of the main text and filenames.

| Step | Observation to require |
| --- | --- |
| A · Save with Cargo absent | All four words find the owner. Both page bindings are exact. Opening the second PDF page selects page 2 in a two-page viewer. |
| B · Change the image | Only the image word changes in search. Enable stock Cargo in a fresh isolated process and compare both slot hashes before editing. |
| C · Change both PDF notes in one Save | Both PDF terms change and the image edit survives. Disable Cargo, retain its tables and read the exact same revision. |
| D · Restore A from PDF page 2 | Both PDF notes revert in one revision. Both slots match B. Re-enable Cargo and read D again. |
| E · Restore the image from A | Both slots match A. The slide is intact throughout. The backup never gains a Layers action. |

At each step compare both slots, parent and exact search hits. Use the same
page and revisions across configuration changes. For the browser run use a
legible panel and a PDF with visibly different page geometries. Navigate
2 → 1 → 2 and count PDF source requests. Require one per opening before
export. Compare decoded content and page order for Print and Download.
Require an unchanged export for an unchanged set and a changed export for
an edited set. Follow C from page history, open its single PDF history
entry and inspect both members on both sides of the C → D diff. Separate
reader checks from editor controls and physical print acceptance.

## Two-image SOP template regression

**December 12 · CARGO-2/3/4, FEAT-9, HIST-6, UI-10.**
Run `--filter SopTemplateFieldsTest` in the [native harness](NATIVE_REGRESSION_TESTING.md).
The full Cargo-free report must include
`testImageFieldsFollowTemplateRowsAcrossReorderAndEdits`. It uses a real
MediaWiki template and requires neither Page Forms nor Cargo.

Start with two different images on the same owner. Save one text layer
containing `Step: {{step}}` on each, with the same layer set name on both
images. Pass the bare filename in `StepImage`. For the trial use this body
in `Template:Station row` with a nonempty named set.

```wikitext
[[File:{{{StepImage}}}|360px|link=|layerset={{{layerset}}}]]
{{#layers_fields:file=File:{{{StepImage}}}|layerset={{{layerset}}}|step={{{SOPStep|}}}}}
```

Use a multiple-instance form or edit the calls in wikitext.

```wikitext
{{Station row|StepImage=Station inlet.png|layerset=Notes|SOPStep=Close inlet}}
{{Station row|StepImage=Station outlet.png|layerset=Notes|SOPStep=Open outlet}}
[[File:Station archive.pdf|page=1|150px]]
```

1. Swap the rows. Change only the outlet to `Check outlet`. Clear the
   inlet instruction. Check both `SOPStep=` and omission, as Page Forms
   can omit an empty input. Expect just the prefix on the inlet. Keep
   the backup PDF outside the template and free of Layers actions.
2. Check the exact file, owner, revision and set in each editor link.
   An anonymous reader without edit rights gets neither edit link.
   Compare inline and full-size labels and the exported image content.
   Only an edited instruction should change an image. Check Print against
   Download. Require the original layer slot bytes throughout.
3. With Cargo, use the existing SOP table or a disposable equivalent.
   Use a unique step key in the example below. On a real wiki scope the
   query to a single SOP and step. Verify one exact result for each file.
   `limit=1` alone can include a continuation label in the field value.
   No Layers reporting declaration is involved.

```wikitext
{{Station row|StepImage=Station inlet.png|layerset=Notes|SOPStep={{#cargo_query:tables=LayerStepInputs|fields=SOPStep=step|where=StepKey='inlet'|format=list|no html}}}}
```

4. For a standalone gallery replace the embed calls with one field
   assignment per file and one gallery. Use the same owner and saved
   sets. The gallery table needs `StepImage` of type File and `layerset`
   of type String. Use String for `StepKey` and Wikitext for `SOPStep`.

```wikitext
{{#layers_fields:file=File:Station inlet.png|layerset=Notes|step={{#cargo_query:tables=LayerStepInputs|fields=SOPStep=step|where=StepKey='inlet'|format=list|no html}}}}
{{#layers_fields:file=File:Station outlet.png|layerset=Notes|step={{#cargo_query:tables=LayerStepInputs|fields=SOPStep=step|where=StepKey='outlet'|format=list|no html}}}}
{{#cargo_query:tables=LayerStepInputs|fields=StepImage,layerset|order by=StepKey ASC|format=gallery}}
```

5. Warm the gallery. Edit the source instruction alone and compare SQL,
   anonymous API and the next article response before any purge. Check
   that a repeat uses a correct cached parse. Change ASC to DESC on the
   owner. Check the two cards again and open the earlier owner revision.
   Dynamic template and query values in that historical view must fall
   back to the saved token. A current owner can reflect changes to its
   input page without a new owner revision.

**Template portability.** Prefer passing the existing form parameter
directly when the instruction already exists in that row. In the local
trial, switching Cargo off left the query expression as a literal field
value in parser output and produced no Cargo gallery cards. Replace query
calls in the site template with ordinary values and native embeds before
disabling their provider. Switching back to ordinary arguments recovered
the original two images and matching exports with no change to the layer
slot. Layers itself needs no Cargo configuration.

## Repeated gallery selections

**CARGO-2/4, UI-10.** In the native harness run
`--filter testNativeGalleryKeepsRepeatedFilesAndWholePdfSetsAcrossReorder`.
The Cargo-free CI report requires this case. It selects two different
layer sets on the same image and the same two-page PDF. The second edit
also changes both PDF cards to page 2. The viewer must return both members
of the selected set, and the editor must be able to select the other page.

For an independent browser check use a disposable owner. Create Alpha and
Beta on each file. Give each image and each of the four PDF members a
different visible text layer. Use the following as the only gallery.
The backup must have no layer set parameter.

```wikitext
<gallery>
File:Station panel.png|layerset=Alpha
File:Station panel.png|layerset=Beta
File:Station manual.pdf|layerset=Alpha
File:Station manual.pdf|layerset=Beta
</gallery>
[[File:Station archive.pdf|page=1|150px]]
```

1. With Cargo absent, test the order above and then reverse the four lines.
   Keep both PDF cards on page 1 in this replay to isolate order alone.
2. Enable stock Cargo. Use an ordinary table called `StationCards` with
   `StepKey=String`, `StepImage=File` and `layerset=String`. Store the four
   rows above with ascending keys k0 through k3 and bare filenames. Compare
   SQL and anonymous Cargo API output. Replace the gallery with this call
   and repeat with DESC. Keep the backup unchanged.

```wikitext
{{#cargo_query:tables=StationCards|fields=StepImage,layerset|order by=StepKey ASC|format=gallery}}
```

3. For each order require one fresh article parse and a cached read.
   Compare the visible cards, their exact saved labels and full-size views.
   Follow each PDF through 1 → 2 → 1. Wait for both page indication and
   the destination label. A transition can repaint the previous page.
   Verify the editor links with an authorised test actor and check that
   anonymous readers without edit rights see no edit controls. Verify
   the owner, revision and set on every link. Keep the backup plain.
4. Compare decoded PNG and Print pixels by set and page across all four
   runs. Verify the Print images occur in the downloaded PDFs in order.
   Alpha and Beta must differ on each page. Reordering or switching the
   provider must leave the saved layer slot byte-identical.

## Historical slide and PDF values

**CARGO-2/3, FEAT-9, HIST-6.** Use the same two-page file and a new
owner. Follow the ordinary Cargo table creation workflow with the declaration
below on a disposable template named `Layers M4 field values`. Put one call
on a separate source page, initially with `fixture_key=pressure` and
`fixture_value=12 bar`. Verify the source page ID and one exact value in
the anonymous API before each owner Save.

```wikitext
<noinclude>{{#cargo_declare:_table=Layers_m4_field_values|fixture_key=String|fixture_value=String}}</noinclude><includeonly>{{#cargo_store:_table=Layers_m4_field_values|fixture_key={{{fixture_key|}}}|fixture_value={{{fixture_value|}}}}}</includeonly>
```

Use the native fixture publisher with an 800 × 600 slide and two PDF
members pinned to the same upload, each at its handler dimensions. Each
member has three black text layers at x=10 and y=20, 48 and 76, size 13.
Save `Station {{station}}`, `Pressure {{pressure}}` and the respective
witness text. Use the following keys and labels in the synthetic fixture.

| Saved key | Set | Page | Witness at A |
| --- | --- | --- | --- |
| m4-fields-slide | Pressure control | Slide | Slide witness A |
| m4-fields-pdf-1 | Pressure PDF | 1 | PDF 1 witness A |
| m4-fields-pdf-2 | Pressure PDF | 2 | PDF 2 witness A |

```wikitext
{{#Slide:Pressure control}}
[[File:Station manual.pdf|page=1|200px|layerset=Pressure PDF]]
[[File:Station manual.pdf|page=2|200px|layerset=Pressure PDF]]
{{#layers_fields:m4-fields-slide|station=Slide bench A|pressure={{#cargo_query:tables=Layers_m4_field_values|fields=fixture_value=pressure|where=fixture_key='pressure'|format=list|limit=2|default=M4-Cargo-value-missing|no html}}}}
{{#layers_fields:m4-fields-pdf-1|station=PDF inlet A|pressure={{#cargo_query:tables=Layers_m4_field_values|fields=fixture_value=pressure|where=fixture_key='pressure'|format=list|limit=2|default=M4-Cargo-value-missing|no html}}}}
{{#layers_fields:m4-fields-pdf-2|station=PDF outlet dock A|pressure={{#cargo_query:tables=Layers_m4_field_values|fields=fixture_value=pressure|where=fixture_key='pressure'|format=list|limit=2|default=M4-Cargo-value-missing|no html}}}}
```

1. Record A as current. Then change the source value to `137 kilopascals`.
   Save B on the owner, changing the final A to B in each station and each
   witness. Keep both tokens, IDs, pins and query text unchanged.
2. Verify the slide and both PDF pages inline and full-size, including
   navigation from each PDF entry page and back. Check the three labels on
   each surface. Verify Print and Download separately from the screen.
3. Reopen A via `oldid` after B. For this fixture expect A stations, A
   witnesses and `Pressure {{pressure}}`. Require a trace of the actual
   article parse after B. A separate parser test cannot prove that the
   browser received a fresh response. Reject B's pressure in A in any view.
4. Follow A's slide and PDF links from page history. Here both tokens
   remain literal. Compare each side of the visual diff to the saved
   tokens and the witnesses on that side. Compare both revisions' slot
   hashes with their pre-view values. Preserve any discrepancy for review.

## Existing store upgrade control

**CARGO-1/3.** Use a separate test database. This check applies only to
wikis already using the [two existing store modes](WIKITEXT_USAGE.md).
The template input and gallery cases above need no Layers reporting table.

1. Run the v1.83 tag with stock Cargo. Complete the page history migration.
   Create the documented `Page_layer_sets` and `Page_layer_rows` templates,
   with default table inference for the first and explicit `_rows=layers`
   for the second. Put both calls on one synthetic owner alongside an
   ordinary SOP template storing `Area` and `SOPStep` in a separate table.
2. Give the owner a slide with a text layer and a rectangle whose only
   reportable value is a link. Add one image and both members of a PDF
   with distinct text. Use the same set name on the image and PDF. Require
   four surface rows, five layer rows and one SOP row. Compare every field
   in SQL and the anonymous API. Include the link, layer revision, PDF
   page numbers, full file titles and blank columns. Normalise only the
   API's space-separated column labels and its empty representation of NULL.
3. Record the owner and template revisions, both slot hashes and all rows.
   Rebuild all three tables using stock Cargo. Switch only the Layers
   checkout to the candidate and run the updater. Compare before the first
   candidate rebuild and again after it. No template changes are needed.
4. Edit just the slide text in Layers. Require the prior owner as parent,
   the same main slot, the revised text and the new revision ID on every
   layer row. Rebuild twice. Reject missing, stale or duplicated rows.

**December 12 local results.** On MediaWiki 1.45.3, PHP 8.3.31 and
SQLite, the repeated gallery checks passed in Chromium 145 with Cargo
absent and with stock Cargo 3.8.5. The pressure checks passed on the
same installation. A fresh historical A after B retained the A stations
and literal pressure token. The separate v1.83 upgrade check preserved
all three stores through the edit and rebuilds. The runtime under test
was `a204aebc` plus regression coverage only. These results cover normal
readable content. Report visibility, grouped cache invalidation and
undelete remain separate release checks.

**December 12 · CARGO-1/3/4 and OPS-3 on 1.44.6.** Repeated the store
upgrade locally on PHP 8.3.31, MySQL 8.4.6 and stock Cargo 3.8.5
(`7bee551c`). Compared v1.83 (`2f5511ce`) with the runtime at
`f6d0433b`. SQL and anonymous API reads matched every expected column
for four surface rows, five layer rows and one independent SOP row.
Checked the baseline and rebuild at revision 6, the first read after
the updater without a purge, another rebuild, a layer text edit at
revision 7 and two further rebuilds. Both PDF pages and the rectangle's
link survived. The edit updated the intended text and owning revision IDs.
The owner's main slot and all three template revisions stayed unchanged.
The Cargo-free SQLite run and the MySQL run with Cargo are separate
checks. This upgrade exercise says nothing about hidden sources or
cached grouped queries.

## Decision at review

Hand in a row for each step with expected and actual observations and a
link to reproducible evidence. Separate baseline issues from regressions.
Keep release safety, compatibility and the two supported integrations in
scope. Reopen expanded reporting only for a demonstrated recurring need
that native search and the SOP table cannot answer, with a supported
design and an accepted upgrade and visibility plan. No automatic slide
mirroring, new table, private fork or background service is required.
