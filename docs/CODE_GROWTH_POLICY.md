# JavaScript growth check

Advances Milestone 1 / OPS-3 and OPS-4. Run `npm run check:code-growth` before
submitting a candidate; the pull-request workflow runs the same command and
`node --test scripts/tests/check-code-growth.test.js`.

The previous 110,000-line cap included generated shape and emoji data and was
already exceeded by the existing candidate. Its individual-file ceilings also
predated accepted functionality. This made the pull-request check reject the
existing code without identifying new growth.

The November 5, 2026 working-source baseline has 114,442 handwritten JavaScript
lines, excluding 15,911 generated shape/emoji data lines and distribution files.
The new total ceiling is 115,000 lines: 558 lines of headroom, under 0.5% of the
baseline. Existing handwritten files over 1,000 lines are capped at their
measured line counts in `scripts/code-growth-baseline.json`; other files may not
exceed 1,000 lines. A future baseline change needs explicit review and a reason,
not an automatic refresh. These limits control source growth; they do not
replace the separate transferred-bundle or performance budgets.

The recorded baseline describes the working source reviewed on November 5. It
must be checked against the exact public release candidate before the workflow
can qualify that candidate. A successful local check is not remote CI evidence.

## November 8 folder-transform allowance

Explicit source review for the owner-approved FEAT-6/FEAT-4/UI-6 feature permits
115,500 handwritten lines (500 above the prior ceiling). The implementation
keeps its geometry and gesture transaction in two separate editor-only modules.
Small delegation changes increase the existing TransformController, CanvasEvents
and CanvasRenderer ceilings; SelectionRenderer's folder frame is explicitly
allowed just above 1,000 lines. This is a bounded feature allowance, not a refresh
of unrelated file limits. The editor raw-source bundle allowance increases by
30 KB to 2,185 KB; reader/shared limits and charter timing targets are unchanged.
Verification must include ResourceLoader's compressed output: source lint alone
did not catch its handling of an optional-chain callback in CanvasRenderer.

November 9 bounded follow-up review permits six additional CanvasEvents lines
for completing folder touch gestures before double-tap handling and four
LayersEditor lines to map a storage refusal to its existing localized message.
Other file limits and the total/bundle allowances stay unchanged.

## November 11 durable-draft fallback review

The owner approved the IndexedDB fallback and exact warning on November 10
(DATA-1, DATA-3, HIST-4, UI-7). Review keeps the transactional database adapter
and dual-store facade separate from the existing lifecycle modules. Their
commit/readback, writer isolation, recovery and rollback paths need explicit
code; neither a synchronous storage substitution nor fire-and-forget writes
meet the approved behavior.

The reviewed change permits 116,000 handwritten lines, 500 above the folder
ceiling, with measured source near 115,840. APIManager gains three lines net for
the shared database/store factory and warning dispatch; LayersEditor gains six
net for the approved warning and awaited Close completion. Their ceilings become
2,074 and 2,604; other existing per-file ceilings stay unchanged.

The base editor measures 2,186.1 KB; its limit rises by 2 KB to 2,187 KB for that
integration. Most fallback code belongs to `ext.layers.editor.pageOwned`, which
previously had no explicit bundle budget. Add a 920 KB limit for its measured
approximately 915 KB total, including its existing 49 files. This closes a
coverage gap in the size check rather than treating the module as free growth.
Reader/shared limits and charter timing targets remain unchanged. Exact-candidate
ResourceLoader/browser and performance qualification still apply.

## November 18 gradient regression repair

FEAT-4, HIST-4 and DATA-1 require the existing gradient controls, glyph painting
and native Save to work together. The shared LayerRenderer ceiling increases
from 1,003 to 1,006 lines for three lines connecting its existing gradient
renderer to plain text. All other file ceilings, the 116,000-line total and
bundle budgets remain unchanged.

## November 18 approved recovery choices

The owner approved Continue draft, confirmed Discard draft and open saved
version, and Cancel returning to the page. HIST-4, DATA-1, DATA-3 and UI-7
require exact selected-backup deletion, rollback on storage failure, native
saved-editor preflight and a fresh editing session. Review permits a bounded
500-line total increase to 116,500 and two APIManager wiring lines to 2,076.
The implementation measures approximately 116,161 handwritten lines. The
page-owned editor budget increases by 15 KB to 935 KB for measured 929.9 KB.
The same acceptance journey identified server-canonicalized gradient key order
after Save. Four PropertiesForm lines compare values independently of object key
order; its bounded ceiling becomes 1,024. Other per-file, base-editor,
reader/shared and timing budgets stay unchanged.

## November 18 Save/Close timing repair

HIST-4 and DATA-1 require Close to await the existing publication and its final
backup instead of offering a conflicting second Save. LayersEditor adds 12 net
lines for a shared pending Save and its Close continuation; its ceiling becomes
2,616 and the base-editor bundle allowance increases by 1 KB to 2,188 KB.
Recovery now captures the loaded editor's witnesses before the decision and
rebuilds the selected old timeline only after Continue. Its small bridge witness
fits the existing page-owned budget. Total source, reader and timing ceilings
are unchanged.

## November 19 approved gradient envelope controls

The owner approved the full-diagonal radial basis, 0–200% radius and Center X/Y
sliders with numeric percentages. FEAT-2 and FEAT-3d require shared rendering,
including zero-radius paint and plain Text linear projection. The editor bundle
allowance increases by 2 KB to 2,190 KB for the compact shared percentage-control
builder, labels and layout, plus property-history settlement after an active
Save. The native regression reproduced an uncaught history refusal when that
timer fired during publication. Eleven editor lines defer/coalesce the history
step until the same Save settles, retain newer edits and keep uncertain bases
held; its bounded ceiling becomes 2,627. Total handwritten source and
shared/reader ceilings stay unchanged; shared rendering fits its existing budget.

## November 21 approved PC accessibility repair

The owner approved the PC accessibility brief (UI-3). Review keeps the focus
boundary and shared layer-control naming/state in two small editor-only modules.
They isolate the underlying wiki, admit body-mounted dialogs/menus, restore
focus and original background attributes, and expose independent layer controls.
Theme-aware PDF counter colours retain the existing labels and status meanings.
The measured editor grows from 2,190.0 KB to approximately 2,197.9 KB of raw
source; its bounded allowance rises by 9 KB to 2,199 KB. This is an explicit
feature allowance rather than an automatic baseline refresh. Handwritten source
remains within 116,500 lines and existing per-file ceilings; reader/shared,
page-owned-editor and charter timing limits stay unchanged. Native ResourceLoader,
keyboard, theme/contrast and content-preservation checks remain required.

The November 21 recovery follow-up advances DATA-1 and HIST-4. The page-owned
editor uses a compact content digest to identify the reviewed backup across
navigation and checks its storage locations again after editor initialization.
The page-owned editor's raw-source allowance increases from 935 KB to 937 KB
for this change. The picker and keyboard changes fit the existing editor limit.

## December 19 · earlier drafts on existing layer sets

DATA-1/2/3, HIST-2, SEC-2 and UI-10. Reviewed against the previous
integration checkpoint 5c7b28bf. The existing editor lacked a safe
way to identify earlier work after the owner page changed. Recovery
now checks both revisions, the exact target, verified backup and
explicit publication hold. It shares the draft stores, picker,
transactional history restoration and revision comparison.

The page-owned editor grows from 931.3 to 942.7 KB of raw source.
Allow 944 KB, up 7 KB from 937 KB. Handwritten JavaScript grows
from 116,378 to 116,608 lines. Allow 116,650, up 150 lines. Keep
every large-file ceiling and the reader, shared and general editor
budgets intact. The 18 fresh-tab replays exercised native
ResourceLoader delivery on localhost without Cargo or Page Forms.

## December 19 · simplified recovery and visual comparison

DATA-1/2/3, UI-3/7, SEC-2, OPS-3/4. Against d8063076, the approved
editor adds a comparison dialog, localized recovery choices, a three-way
comparison of layer identities and guards against stale responses.
The dialog shares the existing renderer. The merge uses the existing
history and recovery transactions. Reader delivery, storage format for
wiki revisions and all individual large-file limits remain unchanged.

The page-owned editor grew from 942.7 KB to 980.1 KB of raw source.
Allow 981 KB, up 37 KB from 944 KB. Handwritten JavaScript grew from
116,608 to 117,386 lines. Allow 117,400 lines, up 750 from 116,650.
Keep viewer, shared, general editor and timing limits unchanged.

## December 19 · M5 on-page links

**FEAT-8, UI-3/10, SEC-5, OPS-3/4.** The owner approved the
[link interaction](M5_LAYER_LINK_BEHAVIOUR_BRIEF.md). The editor now
needs an undoable property, help text and a specific refusal on PDF
Save. The article uses native anchors over visible layers with keyboard
focus, hover and cleanup on replacement. These additions take handwritten
JavaScript from 117,386 to 117,697 lines. Set the overall limit to
117,700. Keep every individual file limit unchanged.

The first trial sent the geometry helper to all readers. The composition
test caught that cost. Split its existing 8 KB out of the 40 KB shared
allowance. Editors and page-owned readers use the same implementation.
Keep ordinary viewer and rendering limits unchanged. Budget 2,203 KB
for the full editor (up 4 KB), 88 KB for history scripts (up 8 KB)
and 3 KB for history styles (up 1 KB). These are raw module sizes.
Retain the existing timing and transferred-size checks.

## December 19 · M5 interactive areas and text

FEAT-1/2/4/6/8/9, UI-3/10 and OPS-3/4. The approved
[shape and text interactions](M5_SHAPE_AND_TEXT_LINKS_BRIEF.md) add the
freeform tool, shared edge geometry, reader contours, selected-word controls
and a paint-time fragment index. The combined review measured 118,735
handwritten lines. Allow 118,750. ResizeCalculator adds ten lines for
rotated vertices, CanvasRenderer four for editor outlines, LayersEditor
sixteen for literal property changes and unfinished points, and
TextBoxRenderer four to report painted fragments. Keep new code in
separate modules. Reuse measured layout and existing shape paths.
Do not load editor controls on reader pages. The raw module allowances
are recorded separately. Timing and delivered payload targets still apply.

## December 19 · M5 polygon controls on small screens

FEAT-6/8, UI-3/10 and OPS-3/4. The [approved placement repair](M5_FREEFORM_CONTROL_PLACEMENT_BRIEF.md)
adds 31 editor lines to preserve focus while moving the strip, observe
panel height and release listeners. Allow the measured 118,766 lines,
16 above the previous ceiling. No file limit or transfer budget changes.
The editor measures 2,228.9 KB against 2,229 KB. The reader is unchanged.

## December 19 · PDF draft validation after Save

DATA-1–3, SEC-2 and OPS-3/4. Allow six more lines for checking the
contents of the saved base when a PDF reopens with reordered JSON keys.
The measured ceiling is 118,772. The page-owned editor measures 980.8 KB
of 981 KB. No reader, per-file or bundle limit changed.

## December 19 · Filter unchanged PDF backups

DATA-1–3, UI-7 and OPS-3/4. Reuse the validator for complete PDF
drafts before displaying a choice. The extra two lines bring the
measured ceiling to 118,774. The page-owned editor is 980.9 KB
of 981 KB. No module budget or per-file limit changed.

## December 19 · Keep PDF navigation stable during recovery

DATA-1–3, UI-3/7, HIST-2, SEC-2 and OPS-3/4. The [approved navigation
repair](M5_PDF_RECOVERY_NAVIGATION_BRIEF.md) adds 26 handwritten lines.
Allow 118,800 total and one extra line in LayersEditor (2,644) for
refusing a turn before a tool can finish. Existing toolbar and API
manager limits still fit. The editor and page-owned editor now measure
2,229.4 and 981.8 KB raw. Increase each ceiling by 1 KB to 2,230 and
982 KB. Reader budgets and transferred-size limits stay unchanged.

## December 19 · Save during PDF recovery

DATA-1–3, UI-3/7, SEC-2 and OPS-3/4. The [approved Save guard](M5_PDF_RECOVERY_SAVE_BRIEF.md)
adds 12 lines to block early Save before editor side effects and keep
the version check in charge of publication. Set the measured total to
118,812 and LayersEditor to 2,646 for both entry points. The page-owned
editor is 982.3 KB raw, so allow 983 KB. The full editor remains within
2,230 KB at 2,229.6 KB. Reader and transferred-size limits stay unchanged.

## December 19 · Line and Pen links

FEAT-8, UI-3/10, OPS-3/4. The [stroke repair](M5_OPEN_STROKE_LINK_BRIEF.md)
adds 26 handwritten lines to position the open path and use the larger
of its rendered width and the minimum pointer target. The measured
ceiling becomes 118,838. The history module measures 98.5 KB raw.
Allow 99 KB, up 1 KB. Keep the stylesheet limit at 5 KB and all
transferred-size, timing and editor budgets unchanged.

## December 19 · Complete revision comparisons

HIST-2/6, UI-7, SEC-2 and OPS-3/4. The [comparison repair](HISTORY_COMPARISON_LOADING_BRIEF.md)
shares the existing 50-binding batch logic with inline views. The 18 net
handwritten lines cover per-revision grouping, matching replies to the
requested layer set, clearing a failed loading state and releasing earlier
views if the reader leaves. Set the measured total to 118,856. The history
module fits the existing 99 KB raw limit at 98.9 KB. No module or transfer
budget changes.

## December 20 · Insert wiki image

FEAT-3c, HIST-4/6, UI-3/7, SEC-2/3 and PERF-7. Allow 448 net handwritten
lines for the approved picker, insertion and private image reads. The
measured total becomes 119,304. Eight lines in LayersLightbox bring it
to 2,397 for the incomplete warning and Print and Download checks.
The editor measures 2,241.3 KB raw and history 99.3 KB. Allow 2,242 KB
and 100 KB respectively. Keep the remaining raw module budgets,
transfer budgets and timing targets unchanged.

The PDF follow-up adds 14 handwritten lines for the active member and
fresh unsaved selection checks. Eight lines in PageOwnedEditorSession
bring its ceiling to 2,321. The measured total becomes 119,318. The
page-owned editor fits at 982.8 KB. No module allowance changes.

The approved M6 image delivery notices add 30 handwritten lines for
grouping failures, keeping access warnings and announcing editor warnings
and preventing incomplete exports. The total is 119,348. LayersLightbox adds two lines to reach
2,399. All other file ceilings and module and transfer budgets stand.

## December 21 · Local image input

FEAT-3b, FEAT-5 and UI-7 add 171 handwritten lines. The canvas input
controller accounts for 158 including the foreground error class. Event registration and reuse of the existing
file picker path account for 13. The controller scopes clipboard events
to the editor, positions images in the visible canvas and rejects late
file reads after a destination change. No clipboard library or second
decoder is needed. Set the total to 119,519 and keep all individual file
ceilings. The editor measures 2,247.8 KB raw. Allow 2,248 KB for that
module only. Transfer and performance targets stay unchanged.

## December 21 · Empty paste safeguard

FEAT-5 and UI-7 add eight handwritten lines for a fresh Copy or Cut
identifier and a visible refusal. Comparing the identifier leaves all
layer data inside the editor and requires no HTML parser or permission.
The total is 119,527. The raw editor measured 2,248.3 KB, so its budget
is 2,249 KB. Individual file ceilings, all other module limits and
transfer and timing targets stay unchanged.

## December 22 · Complete folders and selected JSON

FEAT-3a, FEAT-5, HIST-6 and SEC-2 share a transfer planner for Paste,
Cut, Duplicate and JSON. It validates both directions of folder membership
and assigns independent IDs before changing the canvas. Replacing the
separate clipboard and duplicate loops saves 38 lines at the first
folder checkpoint. The combined implementation adds 177 lines over
119,527, including destination, media access and file validation.
Set the total ceiling to the measured 119,704 lines. The editor measures
2,256.5 KB raw, up 7.5 KB against the former budget. Set only this
module to 2,257 KB. Keep all per-file limits and delivery targets.

Development tests use parse5 8.1.1 through an npm override because jsdom
26 still requests 7.x. Use Node 20.19 or newer for the test tools.
Recheck the override when upgrading the Jest DOM environment. It has no
runtime role in Layers.

## December 22 · Undo availability during a check or Save

UI-7, HIST-6 and DATA-1 add 27 handwritten lines for a shared operation
guard, a toolbar refresh on entry and exit and one keyboard notice per
operation. Keep the history guard for non-keyboard callers. The reviewed
total is 119,731. All per-file ceilings stay fixed. The editor measures
2,256.9 KB raw and the page-owned module 982.7 KB within existing limits.

## December 22 · Plain text on the canvas

FEAT-5, FEAT-9, HIST-6 and SEC-2 add 81 handwritten lines for focused
clipboard dispatch, validation before insertion, placement and the
PDF loading guard. Reuse the shared token expression, canvas geometry
and the one-step selection commit. The measured total is 119,812.
The editor measures 2,260.4 KB raw, so its ceiling moves from 2,257
to 2,261 KB. Keep all file ceilings and other module limits unchanged.
The page-owned module measures 982.9 KB against its 983 KB cap.

## December 22 · Page-owned PDF transfers and resize history

FEAT-5, TYPES-2, HIST-6 and DATA-1 need both page timelines to change
together on transfer and recovery. Keep selection planning, the dialog
and replay checks in PdfPageTransfer, loaded only for page-owned editing.
The total grows by 339 handwritten lines to 120,151. PageOwnedEditorSession
gets 20 lines for rollback and PageOwnedPdfCreationHost is capped at
1,014 for staging both pages before first Save. LayerPanel gets three
lines above its cap to route right-click for eligible PDFs. FEAT-4 and
UI-7 require the complete resize comparison in TransformController, two
lines above its cap. Raw editor and page-owned scripts measure 2,262.4
and 996.7 KB. Cap them at 2,263 and 997 KB. Leave other limits in place.

## December 22 · First PDF Save after Import

HIST-6, TYPES-2/4 and UI-3 need the approved pre-Save editing limit
message when an imported PDF is checked. The two read paths share
the existing Save refusal and retry behaviour. The explicit error
classification adds 12 handwritten lines for a total of 120,163.
The page-owned module measures 997.3 KB raw against a revised 998 KB
ceiling. Keep other module and file ceilings unchanged.

## December 22 · Live clipboard between editors

FEAT-5, HIST-6 and SEC-2 add 189 handwritten lines for one in-memory
transfer between authorized editors. Both entry points share validation,
image checks and placement with selected JSON and local Paste. Allow
120,352 handwritten lines and 2,270 KB for the editor (2,269.7 KB
measured). Keep all other ceilings unchanged.

## December 22 · Paste before first PDF Save

FEAT-5 and SEC-2 need an access check before a new PDF has a saved
layer set. Reuse the PDF editor's native read with an account assertion.
Allow 20 additional handwritten lines for a total of 120,372. Both
modules remain inside their existing size limits.

## December 22 · Identify saved editing history

HIST-6, DATA-1 and UI-7 distinguish a verified Undo or Redo history
from changes that still need saving. Reuse the existing draft validators
and dialog. Allow 50 handwritten lines (120,422 total) and 1,001 KB for
the page-owned module (1,000.9 KB measured). The editor measured
2,269.9 KB at this point.

## December 22 · Final wiki image access before Paste

SEC-2 and FEAT-5 move the existing upload check after both editors
authorize Paste. Retain the final selection check and the JSON import
check. Allow seven further handwritten lines (120,429 total) and
2,271 KB for the editor (2,270.1 KB measured).

## December 22 · Complete clipboard checks before insertion

FEAT-5 and SEC-2 require a live source after the last image read and
one permission decision for a multi-image editor selection. FEAT-3a
requires rejecting unsupported links before changing a legacy set.
Allow 27 additional handwritten lines (120,456 total). Keep the editor
and shared module budgets unchanged.

## December 22 · Explain the PDF editing limit during Paste

UI-7 and FEAT-5 require the approved advice when either open editor
hits the PDF editing limit. SEC-2 requires a refusal to stay distinct
from both layer data and a positive confirmation. Reviewed the 17
additional lines in EditorClipboard.js for the local error mapping,
reply validation and notification. Allow 120,473 handwritten lines.
Keep all individual file and transfer budgets unchanged.

## December 22 · Verified slide Save and history review

HIST-6, DATA-1, UI-7 and FEAT-5 require proof that an outgoing Save
and a later confirmation from the same tab contain identical edits
and history. Review the saved slide and the actual adjacent steps
before offering the existing history controls. Allow 120,555 handwritten
lines (+82) and 1,006 KB for ext.layers.editor.pageOwned (1,005.6 KB
measured). Keep all individual file and other module limits unchanged.

## December 22 · Transparent images and reader links

FEAT-3b, FEAT-5, FEAT-8 and UI-6/7/8 require preserving transparency,
constructing a native link around visible pixels, one dismissible label
and optional appearance controls. The owner approved A, B and C.
The contour, label and rendering state are separate small modules.
Review allows up to 420 additional handwritten lines (120,975 total).
Individual file limits are unchanged. Allow 3 KB of additional raw
editor source and 8 KB in history for the controls and article behaviour.
The shared renderer stays within 497 KB. Retain the configured image
limits, timing targets and existing read-only and export boundaries.

### December 22 · FEAT-8, UI-8/10, OPS-3/4

The approved arrow targets reuse the canvas paths and preserve the 12/24
CSS pixel minimum on narrow shafts. Handwritten JavaScript grew from
120,944 to 120,992 lines. Allow 121,000 overall (+25) and 110 KB (+2)
for history (109.6 KB measured). The renderer stays within its existing
file and bundle limits. Editor, style and timing limits stay unchanged.

### December 22 · FEAT-8, UI-8/10, SEC-5, OPS-3/4

The approved personal mouse preference and hover continuity add 26
handwritten JavaScript lines, bringing the total to 121,018. The
ceiling increases by 25 to 121,025. Allow 111 KB (+1) for the history
reader at 110.6 KB raw. The preference uses MediaWiki's existing user
options. Style, renderer, editor and timing limits stay unchanged.

### December 23 · K124 · DATA-1, HIST-6, UI-3/7/8, OPS-3/4

A confirmed PDF Save can include a page that started blank. Earlier
backups need both halves of the blank record checked against the saved
page and its original revision before recovery. The two capture paths
now share that bookkeeping. The page-owned editor measures 1,007.9 KB
raw. Allow 1,009 KB (+3). The layer panel reuses the existing live
region and the main editor stays within 2,274 KB. Handwritten JavaScript
grew from 121,005 to 121,049 lines. Increase the overall ceiling by 25
to 121,050. Leave the per-file, reader and timing limits in place.

### December 23 · K126 · FEAT-3b/5, UI-7, HIST-6

Firefox can send a canvas Paste to the toolbar. The editor now checks
focus and the destination at both ends of the shortcut. A first PDF Save
also needs the page indicator to read a settled edit. These two approved
repairs add 25 handwritten lines, from 121,049 to 121,074. Allow 121,075
lines (+25) and 2,275 KB (+1) for the main editor at 2,274.9 KB raw.
Keep all other module, individual file and timing limits unchanged.

### December 23 · K132 · Reader text and mixed direction

UI-2/3/4/5/9/10 and SEC-2. The approved reader change collects only
painted runs on the authorized surface, orders them and clears them
on disposal. Share this logic across history, articles and lightboxes.
The owner language travels with display data, outside saved content.

Handwritten code grew from 121,074 to 121,222 lines. Set that as the
ceiling. Allow 2,402 lines for LayersLightbox, 2,244 for CanvasManager
and 1,135 for TextBoxRenderer for direction, export isolation and run
capture. The viewer core measured 185.3 KB raw with the reader helper.
Raise its ceiling from 181 to 186 KB. Keep all other limits unchanged.

### December 23 · K134 · Complete instructions and mixed text

UI-3/4/5/9/10, HIST-6 and DATA-1. Share the measured sentence layout
across linked text, field runs and clipped reader output. The viewer
checks words at rotated edges and respects the saved reading order.
Inline editing keeps styled quantities together on mixed lines.

Set the measured handwritten ceiling to 121,399 lines and allow 1,150
lines for TextBoxRenderer. The editor, render and viewer core measured
2,275.5, 499.7 and 187.0 KB raw. Allow 2,276, 500 and 188 KB respectively.
Keep other file and bundle limits and all timing targets unchanged.

### December 23 · K136 · Mixed quantities on entering text edit

UI-4/5/9 and DATA-1. Apply the canvas quantity rule across formatted
text before focus. Keep fields and hard breaks separate and leave
native selection, input and history alone. Allow the measured 121,447
handwritten lines. The editor measured 2,277.1 KB raw, so allow 2,278 KB.
The render bundle remains within 500 KB. Other ceilings are unchanged.

### December 23 · K139 · Covered words and long procedures

UI-3/4/8/9/10, SEC-2/4 and OPS-3/4. Allow 121,702 handwritten lines
for the approved reader changes. Reuse the existing painter, its
authorized inputs and a single temporary canvas for both paths. The
word coverage check brings viewer core to 192.2 KB raw (193 KB limit).
The slide queue brings the history module to 114.5 KB raw (115 KB
limit). Both 120-item article tests still needed only two Layers
reads. Other file and bundle limits stay in place.

### December 23 · K141 · Covered links and printed instructions

UI-3/4/9/10, SEC-2 and OPS-3/4. Reuse the measured word masks for
the owner-approved link and browser print repairs. Allow 121,780
handwritten lines, including 1,160 in TextBoxRenderer for precise
phrase association and print checks on rich and plain runs. Viewer
core measured 194.1 KB raw (195 KB limit), history 115.3 KB (116 KB)
and render 500.3 KB (501 KB). No new dependency or asset is required.

### December 24 · K142 · Recheck linked words after font loading

UI-3/4/9 and OPS-3/4. Allow 121,789 handwritten lines for watching
a new font load started by a decoded image or PDF. Each surface
reuses its painter and tracks one readiness promise. The history
bundle measured 115.6 KB raw. Keep all bundle and file limits.

### December 24 · K143 · Refused viewer revisions

SEC-2/4 and UI-3/4/9. Reuse the lightbox cleanup path for a definitive
MediaWiki refusal and preserve the dialog and focus return. Allow
121,826 handwritten lines, including 2,439 in LayersLightbox. Viewer
core measures 195.5 KB raw (196 KB limit). Other budgets are unchanged.

## December 27 · review and exact-source repairs

SEC-2/6, DATA-1–4, HIST-6, FEAT-3a/3d/4 and UI-3/4/7/10. The owner-approved
whole JSON Import repair retains the existing transfer and validator paths,
adds destination capture, safe historical property admission and rollback,
and measures 2,296.9 KB raw in the editor. Allow 2,298 KB (+19 KB). The
viewer repairs add accessible status, endpoint focus and exact-row admission
and measure 206.7 KB raw in viewer core. Allow 207 KB (+4.7 KB). The new
retained-row adapter and exact legacy fallback are registered in `ext.layers`,
which measures 132.3 KB against its unchanged 285 KB limit. Page-owned
readers do not pay for that adapter. Keep other module and timing budgets.

The measured handwritten total is 122,411 lines. Set the reviewed total
ceiling to 122,450 (+433). The specific affected large files now measure
2,550 lines in `LayersLightbox` and 1,428 in `ViewerManager`; those are their
new ceilings. No generic increase for other files. A static gzip approximation
increased the editor by 5,609 bytes and core viewer by 1,245 bytes. This is not
ResourceLoader transfer or interaction timing evidence. See the [fresh
review](FRESH_CODEBASE_REVIEW_2026_12_27.md#code-quality-and-measured-performance).

### December 27 · remaining review repairs

SEC-2/6, DATA-1/3, HIST-4/6, PERF-4/6, FEAT-3d/6 and UI-3/4/5/6/7/8/10.
The follow-up uses the existing native source, rendering, history, export and
dialog paths. The approved author dialogs, recovery checks and import admission
measure 2,318.8 KB in the editor (allow 2,319 KB, +21 KB); immediate zoom with
bounded raster scheduling and isolated export measure 209.2 KB in viewer core
(allow 210 KB, +3 KB). The legacy module measures 136.1 KB and shared render
500.9 KB, both within their existing ceilings. No new dependency or asset.

Set the handwritten ceiling to 123,010 (measured 123,003; prior 122,411).
Allow exactly 2,591 lines for LayersLightbox, 1,208 for SlideController,
1,480 for ViewerManager, 1,257 for CanvasRenderer and 2,346 for
PageOwnedEditorSession. Other file, bundle and timing limits remain in force.
See the [measured follow-up results](REMAINING_REVIEW_RESULTS_2026_12_27.md).

The live ResourceLoader minifier replay led to a further consolidation of the
identical rounded-rectangle clipping cases. The handwritten total drops to
122,991 and the editor to 2,318.3 KB. Keep the approved ceilings.

### December 27 · Legacy cached-embed and export authorization

SEC-2/6, DATA-1/3, HIST-6, PERF-2 and FEAT-3d. The deferred legacy reader
has its own module and uses the existing viewer paint and overlay paths.
Opening-source admission also covers File-page fallback, editor reads and
mutations, and PDF page/navigation/export requests. The legacy reader bundle
measures 148.8 KB within its existing 285 KB budget. Allow 2,321 KB for the
editor (measured 2,320.1 KB) and 215 KB for viewer core (measured 214.2 KB).
The measured handwritten total is 123,380. Set the ceiling to 123,400,
including exact file caps of 2,642 for LayersLightbox, 1,522 for ViewerManager
and 2,108 for APIManager. Other module and timing limits remain in force.
See the [security follow-up evidence](LEGACY_SECURITY_FOLLOWUP_2026_12_27.md).

### December 27 · Source-bound drafts and complete native PDF author history

DATA-1/3, HIST-4/6, SEC-2, UI-7/10. The approved legacy recovery requires
independent exact-source records, safe supersession and a recoverable
transaction. Native PDF history needs complete working fields across each
page, group Import, first Save, recovery, reconciliation and Undo/Redo.
The shared working-set helper retains one layer array per timeline entry
and reuses the existing native StateManager transaction and admission paths.

The handwritten total measures 124,048 lines (previous 123,380). Allow
124,060, including measured caps of 2,216 for DraftManager, 1,546 for
HistoryManager, 2,368 for PageOwnedEditorSession, 1,074 for
PageOwnedPdfCreationHost and 1,035 for PageOwnedWholePdfImportApplication.
The editor modules measure 2,336.7 and 1,023.6 KB raw. Allow 2,337 and
1,024 KB respectively. The shared snapshot adapter adds the exact PDF
working-state entry point by reusing its existing validation. The history
reader module measures 116.4 KB, so allow 117 KB. Other module limits and
timing targets stay fixed. The complete
reader and editor qualification is recorded in the
[draft and PDF follow-up](DRAFT_PDF_QUALIFICATION_FOLLOWUP_2026_12_27.md).

### December 27 · Witnessed legacy viewport admission

PERF-6/2, UI-3/8/10, SEC-2. The shared observer and request lifecycle reuse
the existing exact-source reader, five-request limit and viewer initialization.
The added code tracks observed instances, focus/interaction, native print,
pending refresh, marker changes and pagehide cleanup. The measured handwritten
total is 124,241 (previous 124,048). Allow 124,260 and a 1,534-line
ViewerManager cap. The legacy reader module measures 156.6 KB raw within its
existing 285 KB budget. All module and timing budgets stay fixed. The
[viewport performance and compatibility report](READER_VIEWPORT_COMPATIBILITY_2026_12_27.md)
records measured request savings and qualification.

December 27 ResourceLoader correction (PERF-2, OPS-3/4): review permits two
additional ViewerManager comment lines to explain classic-script dependency
resolution. The per-file ceiling becomes 1,536. The exact corrected source
measures 124,243 handwritten lines within the 124,260 total. The reader
module remains within its 285 KB raw-source limit at 156.8 KB.

## December 28 · Keyboard ownership and independent reader focus

DATA-1, FEAT-4, UI-3/4/8/10 and PERF-6. The owner approved separating native
media links and authorized toolbar controls, restoring keyboard command
ownership, and keeping focus on a pan control at its boundary. Review permits
only the measured common viewer lifecycle additions, including the rare
mixed-link external host path, shared positioning dispatcher, owned name
and cleanup, and revalidation of a removed media occurrence. The viewer
logic adds 189 net handwritten lines; the editor command and visible-list
repairs reduce seven net lines by reusing the existing navigation lookup.
The combined total is 124,425 compared with 124,243 at the prior
checkpoint. A bounded total 124,450 and ViewerManager 1,537-line allowance
cover the reviewed implementation. ViewerOverlay is 1,000 lines, within its
existing per-file ceiling. Raw measured editor is 2,338.0 KB (allow 2,338),
core viewer 223.6 KB (allow 224), and viewer styles 19.3 KB (allow 19.5).
Other module budgets and all charter timing targets stay fixed. Qualify the
actual transferred gzip closures separately and preserve exact reader
admission. See the [startup and accessibility review](STARTUP_ACCESSIBILITY_REVIEW_2026_12_28.md).

### December 28 · Presets keyboard, confirmation and viewport access

UI-3/6/7/8/9. The owner approved the [Presets disclosure repair](PRESET_DROPDOWN_KEYBOARD_BEHAVIOUR_BRIEF_2026_12_28.md)
and [theme-transition correction](PRESET_THEME_CONTRAST_BEHAVIOUR_BRIEF_2026_12_28.md).
Independent native browser evidence required individual Apply and management
buttons, local keyboard command ownership, focused-action restoration,
correct prompt Cancel/OK and IME behavior, 24-pixel management targets,
readable focus contrast, and the established Arrange viewport-fitting pattern
to keep the popup outside the narrow toolbar's scroll clip. The implementation
adds 153 net handwritten lines (124,578 total compared with 124,425).
Allow 124,590 and 2,346 KB of raw editor source (measured 2,345.6 KB,
previously 2,337.9 KB). Reader, shared, per-file and charter timing limits stay
fixed. No new dependency or ResourceLoader module is needed.

### December 28 · Truthful initial saved-layer count

UI-3/7/8. The owner approved the [initial layer-count announcement](INITIAL_LAYER_COUNT_BEHAVIOUR_BRIEF_2026_12_28.md)
after Narrator announced an addition during existing saved-set hydration.
Explicit startup admission flags protect subsequent named-set loads, draft
recovery and author changes. A one-shot weak array identity marker follows
the exact admitted state even if StateManager queues its application, and
the deferred PDF status still takes priority for an actual changed page.
This adds 19 net handwritten lines (124,607 total compared with 124,588).
The reviewed ceiling becomes 124,610, with only `APIManager.js` at 2,112
lines and `LayerPanel.js` at 2,218 lines adjusted individually. Editor raw
source is 2,403,376 bytes (2,347.046875 KB), including 1,084 additional bytes;
allow 2,347.1 KB. Page-owned editor raw source is 1,048,383 bytes within
its existing 1,024 KB ceiling. Reader/shared budgets and charter timing
targets stay unchanged. No new module, dependency, translation or state
history field is introduced.

### December 29 · Visible-viewport viewer layout

UI-3/8/10. The owner approved the [visible-viewport viewer repair](VISIBLE_VIEWPORT_VIEWER_BEHAVIOUR_BRIEF_2026_12_29.md)
after installed Chrome and Edge reproduced clipped viewer controls in a
320 × 568 visual viewport with expanded Minerva layout. Coalesced native
viewport events update the existing overlay's normal-scale geometry, preserve
browser magnification and maintain the backdrop and close/refusal lifecycle.
The measured handwritten total is 124,698 (91 additional lines), and
`LayersLightbox.js` measures 2,733 lines. The exact reviewed ceilings are
124,698 and 2,733 respectively. Viewer core source is 232,491 bytes
(227.042 KB); allow 227.1 KB. Viewer core styles are 21,287 bytes (20.788 KB);
allow 20.8 KB. This adds no dependency, feature, module or wording. All
other module/source limits, transferred reader gzip and charter timing
targets retain their existing bounds. Qualify the actual installed device
workloads and native browser magnification separately.

The December 29 native Arabic Minerva follow-up revealed an RTL fixed-layout
origin that moved as the article overflow grew without a visual-viewport
event, plus ResourceLoader's physical CSS flip. Calibrating the stage from
the stable logical inline-start edge and covering the union of the layout
and stage requires 10 additional handwritten JavaScript lines, 550 bytes of
viewer core and 466 bytes of viewer styles. The reviewed ceilings are
124,708 total lines, 2,743 `LayersLightbox.js` lines, 233,041 bytes of viewer
core (227.579 KB, allow 227.6 KB), and 21,753 bytes of viewer core styles
(21.243 KB, allow 21.3 KB). All other limits, timing targets and transferred
reader gzip bounds retain their existing values. Native CSSJanus and the
MediaWiki CSS minifier must retain the two scoped logical geometry rules.

### December 29 · On-demand full-size viewer

PERF-1/2/6, UI-3/4/8/10, SEC-2, DATA-1 and OPS-3/4. The owner
approved the [on-demand viewer brief](PAGE_OWNED_VIEWER_ON_DEMAND_BEHAVIOUR_BRIEF_2026_12_29.md).
The existing 233,041-byte viewer core splits into 52,296 bytes of inline
reader code and 180,745 bytes of deferred full-size viewer code. The
activation coordinator adds 6,970 bytes and 180 handwritten lines.
The existing page-owned bootstraps add 2,098 bytes and 17 lines for
exact occurrence and comparison admission. Status styling adds 698
bytes. Handwritten JavaScript is 124,902 lines, an increase of 197
from the exact baseline of 124,705. The reviewed ceiling is 124,902.
The resulting raw-source limits are 57.9 KB for the new eager inline
module (59,266 bytes), 176.6 KB for full-size viewer core (180,745),
118.7 KB for history (121,454) and 22 KB for viewer styles (22,451).
The page-owned initial source closure loses 170,979 raw bytes. This
is a source inventory measurement. Retain the 150 KB gzip transfer
limit and the existing reader and Save/history timing gates, and
qualify actual ResourceLoader delivery independently.

## December 30 embedded raster limits

**SEC-3/4/6, PERF-7, OPS-3.** The owner-approved pre-decode admission
adds 323 handwritten lines, including three in the shared LayerRenderer
to enforce the per-render budget. Set the ceilings to the measured
125,225 total and 1,009 for LayerRenderer. The separate bundle allowance
is already recorded in `bundlesize.config.json`. The native Parsoid
changes are PHP and add no JavaScript allowance.

## December 30 exact native media delivery

**SEC-2/6, DATA-1, HIST-6, UI-4/10, OPS-3.** Native exact-ID readers require
the existing private source before image or PDF display. Archive bindings
wait for the exact authorized rendition before replacing the native image.
The handwritten JavaScript ceiling grows by 61 to the measured
125,286 lines. File limits follow the measured growth in LayersLightbox (2,748), ViewerManager (1,540), ViewerOverlay (1,004).
The affected raw ResourceLoader limits are `ext.layers.history` 120.3 KiB (123,157 bytes measured), `ext.layers.viewer.inline` 58.2 KiB (59,571 bytes measured), `ext.layers.viewer.core` 176.9 KiB (181,096 bytes measured).

## December 30 exact named and default repeats

**SEC-2/6, DATA-1, HIST-6/8, UI-4/10, PERF-6, OPS-3.** Native repeated
occurrences now require authorized original bytes. The PDF renderer moves
into its own on-demand module so inline PDF work keeps full-size viewer
controls off the article startup path. The measured handwritten budget
is 125,526 lines, 240 above the previous ceiling.
The existing file limits change only for LayersLightbox (2,762), ViewerManager (1,551).
Raw module budgets follow the measured sizes in `ext.layers.history.read` (3.2 KiB, 3,198 bytes), `ext.layers.history` (124.9 KiB, 127,803 bytes), `ext.layers.viewer.core` (158.1 KiB, 161,883 bytes), `ext.layers.viewer.pdf` (19.6 KiB, 20,066 bytes).

## December 30 archived PDF preview recovery

**SEC-2/6, DATA-1, HIST-6/8, UI-4/8/10, PERF-6, OPS-3.** The approved
preview uses a separate ResourceLoader module for the native error
recovery and the existing on-demand PDF renderer. The measured handwritten
ceiling is 125,821 lines, 295 above the preceding ceiling.
The legacy reader's ownership check sets the ViewerManager ceiling to
1,552 lines. Raw module budgets follow the
measured sizes in `ext.layers.history` (126.4 KiB, 129,385 bytes), `ext.layers.history.pdfPreview` (12.7 KiB, 12,972 bytes).

## December 30 native form and source preview base

**SEC-2, DATA-1, HIST-6, FEAT-9, CARGO-4, UI-4/8, PERF-6.** The reader
uses the existing verified preview owner, saved revision and draft field
metadata in one shared context. Page-specific PDF readers use the same
read-only admission, and keep the native media on refusal. The handwritten
JavaScript budget increases by one line to 125,822. The measured raw module
sizes are `ext.layers.history.read` 3.2 KiB (3,274 bytes),
`ext.layers.history` 126.8 KiB (129,805 bytes), and
`ext.layers.history.pdfPreview` 12.8 KiB (13,042 bytes). The early read
budget remains within its current limit.

## December 31 · Exact native creation and polygon point history

**SEC-2, HIST-1/4/6, DATA-1, UI-3/6/10, FEAT-1, PERF-6, OPS-3/4.**
Native repeated and generated creation requires separately verified private
media before controls appear. The private delivery client runs on demand,
with viewport admission, a three-operation queue and exact occurrence
cancellation. Polygon point edits use bounded private history until Done,
including recovery from interrupted pointer drags. The measured handwritten
JavaScript budget grows by 413 to 126,235 lines. HistoryManager grows to
1,563 lines and PageOwnedEditorSession to 2,375. Exact creation publication
keeps original source proof through first Save and confirmed reconciliation.
The measured raw modules are `ext.layers.editor.pageOwned` 1,053,412 bytes
(1,028.8 KiB ceiling), `ext.layers.editor` 2,407,690
bytes (2,351.3 KiB), `ext.layers.history` 133,059 bytes (130.0 KiB ceiling)
and the on-demand `ext.layers.history.creation` 6,165 bytes (6.1 KiB ceiling).
The latter module is outside the eager history dependency closure.

## December 31 · Exact PDF editor backgrounds

**SEC-2/6, DATA-1/3, HIST-1/4/6/8, UI-10, TYPES-2, PERF-5/6, OPS-3/4.**
The editor's existing transaction stages verified original PDF pages through a
shared, cancellable 169-line helper. Missing-source navigation, saved-session
handoff and recovery validate native page geometry, permission-bound URLs and
source identity before committing background pixels and history. The measured
handwritten JavaScript budget grows by 231 to 126,466 lines. CanvasManager
and PageOwnedPdfCreationHost are capped at 2,246 and 1,086 lines. The general
editor raw source measures 2,407,925 bytes (2,351.5 KiB ceiling, +235 bytes);
`ext.layers.editor.pageOwned` measures 1,066,487 bytes (1,041.5 KiB ceiling,
+13,075 bytes). The PDF.js renderer loads on demand for exact editor pages.
Existing reader-module budgets and their transfer targets continue to apply.

## January 1 · Stable-release accessibility, Save reliability and Print repair

**UI-3/4/7/8/10, DATA-1–3, HIST-1/2, TYPES-2/3/4, OPS-3/4.** The owner-approved stable defects require 62 additional handwritten lines (126,528 total). LayerPanel grows to 2,226 lines to restore exact visible rename focus and composition/activation ownership. The existing normal and initial-PDF durable capture paths sequence at most one fresh waiting capture behind the active transaction. Marker M and the existing angle/dimension shortcuts are recorded consistently. On-demand viewer Print fits both paper axes. The measured module source is `ext.layers.editor` 2,408,943 bytes (2,352.5 KiB ceiling), `ext.layers.editor.pageOwned` 1,068,264 bytes (1,043.3 KiB ceiling), `ext.layers.viewer.core` 161,921 bytes (158.2 KiB ceiling). Raw ceilings are rounded up to the next tenth of a KiB. No eager reader limits grow. See [stable release qualification](V2_STABLE_QUALIFICATION_2027_01_01.md).

## January 1 · Single-step inline rename history follow-up

**UI-3/4/10, DATA-1/3, FEAT-6, OPS-3/4.** The approved installed replay exposed a duplicate named property checkpoint. A narrowly scoped discrete named action preserves the earlier property checkpoint and uses the existing publication guards. The measured handwritten total is 126,539 lines and updated large-file caps are LayersEditor.js 2650. The general editor raw module is 2,409,704 bytes (ceiling 2353.3 KB). Reader, viewer and page-owned-specific module limits are unchanged. See [stable qualification](V2_STABLE_QUALIFICATION_2027_01_01.md).

## January 1 · Graph-safe Delete

**UI-3/4/7/10, DATA-1/3, FEAT-4/6, OPS-3/4.** The approved graph-safe Delete transaction consolidates the existing folder and selection deletion paths, validates the reciprocal hierarchy and gathers all confirmations before changing the working model. The measured handwritten JavaScript total is 126,483 lines (-56 from the preceding ceiling). Changed large-file allowances: no increased large-file caps. Measured adjusted modules: `ext.layers.editor` 2,410,589 bytes (2354.1 KB ceiling). No new reader source is introduced. See [the approved behavior](FOLDER_DELETE_INTEGRITY_BEHAVIOUR_BRIEF_2027_01_01.md).

## January 1 · Folder disclosure and immediate property history

**UI-3/4/7/10, DATA-1/3, FEAT-4/6, OPS-3/4.** The two approved repairs synchronize the existing reused folder-row indicators only on expansion changes and settle an admitted pending property checkpoint before the actual editor history transition. The measured handwritten JavaScript total is 126,533 lines (+50 from the previous measured graph repair). Changed large-file allowances: HistoryManager.js 1,572. Measured adjusted modules: `ext.layers.editor` 2,412,683 bytes (2356.2 KB ceiling). The native query-form ArticlePath proof is maintained in the existing PHP Parsoid extension path. See the [folder disclosure](FOLDER_DISCLOSURE_STATE_BEHAVIOUR_BRIEF_2027_01_01.md) and [property history](PENDING_PROPERTY_UNDO_BEHAVIOUR_BRIEF_2027_01_01.md) briefs.

## January 1 · Committed number field history follow-up

**UI-3/4/10, DATA-1/3, FEAT-4/6, OPS-3/4.** Actual trusted browser keyboard activation found that a previously scheduled property-form number preview could reapply an already committed edit after Undo. The focused change makes its existing debounce cancelable, cancels the obsolete preview at valid commitment and binds delayed callbacks to the current live form. The measured JavaScript total is 126,539 lines, equal to the existing ceiling. PropertiesForm.js grows only six net lines to 1,030. The editor raw module adds 286 bytes (2,412,969 total, 2356.5 KB ceiling). Other source and module ceilings and the existing reader performance targets remain. See the [pending-property brief](PENDING_PROPERTY_UNDO_BEHAVIOUR_BRIEF_2027_01_01.md).

## January 1 · Approved earlier-draft read-selection restoration

**UI-4/7/10, DATA-1/3, HIST-1/2, OPS-3/4.** The owner-approved earlier recovery preview repair restores the exact previous read selector and fallback reader after candidate enumeration or review ends without applying recovery, including exceptional release. The existing writer, recovery lifecycle and exact source guards remain the admission path. One focused editor-only file grows eight net handwritten lines (363→371), for a global measured total and ceiling of 126,547. The `ext.layers.editor.pageOwned` raw source grows by 379 bytes to 1,068,643 bytes, rounded to a 1043.6 KB ceiling. Other measuring limits, reader modules and performance targets are unchanged. The native scripted-thumbnail repair resides in PHP Parsoid source. See the [approved earlier-draft brief](EARLIER_DRAFT_PREVIEW_READ_SELECTION_BEHAVIOUR_BRIEF_2027_01_01.md).

## January 2 confirmed-success native editor return

**HIST-1/2/4/6/8, DATA-1, UI-7/10, OPS-3/4.** The owner-approved completed Save→Close return retains the actual acknowledged newer native revision on the existing private editor visit, and its native return uses a precomputed current-article marker only on completed Close. The precise implementation adds 27 handwritten JavaScript lines, with the total measured at 126,574. The affected large-file ceiling for LayersEditor.js is 2,664 lines. The general editor module adds 1,059 raw bytes for 2,414,028 bytes (cap 2357.5 KiB), and the page-owned editor module adds 462 raw bytes for 1,069,105 bytes (cap 1044.1 KiB). The latter is the measured durable confirmed-publication path for ordinary and initial PDF editing. The other reader, viewer and editor limits retain their existing values. See the approved [confirmed-success return brief](CONFIRMED_SAVE_CLOSE_RESTORE_RETURN_BEHAVIOUR_BRIEF_2027_01_02.md).
