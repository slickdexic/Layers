# Optional Cargo acceptance for Layers 2.0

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
| Group arbitrary notes typed on slides by page | This is an optional report over saved text. | Preserve existing declarations. Expanded reporting remains deferred. Native search does not provide grouped rows or a structured cell export. |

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
5. **Existing reports · CARGO-1/3, SEC-2.** Separately compare the shipped
   and proposed versions with existing surface and `_rows=layers` declarations.
   Check column names, default granularity, eligible rows, links, ordinary
   rebuild and mixed templates. Require no conversion, silent drop, duplicate
   caused by upgrade or change to unrelated SOP fields. Test owner and source
   visibility across stored and cached output. Retain independently readable
   text when only the pinned source is unavailable. Withhold source identifiers.
   Unreadable owners must not surface. Escalate any unresolved exposure in a
   shipped path before sign-off. Do not deploy a prototype or mark a failure
   passed because the feature is optional.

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

**Owner review.** In the local qualification checkout, open
`tmp/m4-s13/owner.html`. During the normal-login replay also perform
the API-assisted edits in the UI. Confirm the applicable M4 results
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
