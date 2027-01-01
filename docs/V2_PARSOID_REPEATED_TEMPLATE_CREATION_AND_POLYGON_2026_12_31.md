# Native repeated and template media creation and polygon point history

December 31, 2026 · SEC-2, DATA-1, HIST-1/4/6, UI-3/6/10, FEAT-1,
TYPES-1/2/4, PERF-6, OPS-2/3/4.

The owner prioritized exact native creation for repeated and template-generated
media and reported missing Undo after adding a point to an existing freeform
polygon. The existing [template first-Save behavior](TEMPLATE_PDF_FIRST_SAVE_BEHAVIOUR_BRIEF.md)
and [polygon editing brief](M5_SHAPE_AND_TEXT_LINKS_BRIEF.md) authorize the
associated native controls, first-Save routes, Done/Cancel behavior and Undo/Redo.

## Exact creation source and occurrence

The previous native implementation admitted missing layer sets when a single
literal occurrence matched the saved source span. Repeated title-level native
file metadata cannot establish each occurrence's rendered upload. A template
expansion also has no complete literal file span in the saved main slot.
The native creation repair independently checks the authored selection, owner,
revision, local file, effective PDF page and whether a matching set already
exists. Literal occurrences require the complete saved source range and
ordered options. Generated occurrences require actual native expansion
provenance and an exact image/PDF selection matched against one current
saved-owner compatibility parse. A current source replacement or template-only
retarget invalidates the old control/source selection on reauthorization.

The new exact marker requires the request-authorized creation entry before
controls can appear. Repeated media and supported generated media receive a
private source route derived from the same current saved occurrence. Read
permission, owner/source identity, saved-set absence, source digest, page
geometry and current bytes are checked independently. The private original
raster route reuses the existing missing-PDF delivery admission, body hash,
rate and response header safeguards, with PNG/JPEG/GIF/WebP eligibility and
existing 64 MiB and 40-million-pixel source metadata boundaries. The raster
body capture also checks its actual byte length and full hash. Viewer and Edit URLs are scoped
by current owner/revision and exact compared source. The source comparison
digest is never a publication authority. An editor route with that digest
re-prepares and checks the exact source, and first Save verifies the existing
source pin, selection, owner revision and publication permissions again.
The new exact creation editor carries the source comparison through its
initial publication and the native publisher repeats the exact selection
check after core preparation. A stale selection or upload receives the
existing edit-conflict result while the editor retains its draft. A
confirmed publication allows subsequent ordinary revision editing. A
newer owner base without a verified saved set cannot silently renew an
unsaved creation's original proof. The retained draft stays available to the existing recovery controls.
Reopening the current occurrence obtains fresh source admission, and
historical template-draft rebinding still needs its own proof.
Missing-PDF Import also rechecks the current target selection before its
commit, including when only a template dependency has changed.
The actual native precommit regression confirmed an independent replacement
upload and refreshed the fixture's exact current metadata before the source
verification. The attempted old-source Save was refused, followed by a
successful fresh image Save and a sparse PDF Save that omitted its empty
opening page.

The `ext.layers.history.creation` client is loaded only for exact native
creation occurrences. It defers private image/PDF transfer until visibility
or native link focus, and uses a bounded three-operation queue. The original
native media, link and caption persist until the detached verified picture
decodes. A denied or changed source, refused asset, stale context or disposed
occurrence leaves the native picture available. No layer controls mount
against an unverified replacement. The full-size PDF uses the exact original
with the selected page and the existing page-aware viewer. Per-host `noedit`
remains independent of other equivalent editable occurrences. Ordinary,
blank, omitted, off, conflicting and unavailable selections retain the
applicable native presentation. Private media operations abort and their
object URLs/renderers are cleaned up on disposal. The earlier approved
viewport print preparation limitation remains applicable to an asynchronous
exact rendition.

## Polygon point-history repair

The installed baseline on 8080 reproduced the owner's report in the real
editor. Adding a fifth vertex to a four-point polygon retained five points
in the active point draft after Ctrl-Z, while document history removed the
committed working-copy polygon. Saved fixture slots remained identical.
The point editor intentionally keeps edits private until Done, so document
history had no point snapshot to undo.

Undo and Redo now address the active point edit's bounded private history.
Insert, Delete, actual drag and keyboard nudges create reversible point
changes. Local history at its boundary cannot fall through into document
Undo. A completed gesture creates one point entry and a zero-change or
interrupted gesture creates none. Pointer cancellation and capture loss
restore the last complete geometry, including when busy interaction blocks
new input. Done records the edited polygon in one normal document history
entry. Escape/Cancel abandons the private editing session, and ordinary
creation Undo point and document Undo/Redo retain their existing actions.
Keyboard and toolbar actions share the same active history owner.

## Native rollback and healthy replay

The broader native suite found eight rollback/replay errors across the
ordinary layer Import and missing-image/PDF Import APIs and services. The
same eight methods failed on the previous exact installed integration tree.
The injected source suppression rolled back the physical database as intended,
but the next authorized Save saw the cached provisional page revision and
reported a stale base. In MediaWiki 1.47.2, a primary-read Title can receive
a request-local LinkCache row retained from that rollback.

`PageHistoryAccess` now admits the current parent through the native
primary `RevisionLookup` using an exact local page reference, and checks
the returned owner, revision ID, visibility and content. The writer still
performs its native parent compare-and-set and final authorization. The
focused replay of the eight originally failing cases and two included
guards passed ten tests and 110 assertions, and the saved row and file
witnesses matched. The local page-reference method is also present in the
maintained MediaWiki 1.44 core. Existing MediaWiki 1.47 `WikiPage::newPageUpdater`
Authority deprecation notices need their own restricted-authority-preserving
compatibility review. The same-request cache behavior has a local MediaWiki 1.47.2 reproduction. A focused upstream issue search did not establish a matching report. An upstream report remains pending.

The corrected exact native package passed the following isolated runs.

| Optional extensions | Tests | Assertions | Expected skips |
| --- | ---: | ---: | ---: |
| Both optional extensions | 467 | 6,870 | 0 |
| Without Cargo or Page Forms | 86 | 1,291 | 1 |

The two PHPUnit reports recorded no failures, errors or warnings. Existing core deprecation notices in the broader run are recorded above.
- Without Cargo or Page Forms skipped `testNativePageFormsUsesExactSavedRevisionForSubmittedPreview`.

The exact staged tree was `0aeee3585a71d0528a919a2ddf928d250de5005c`. The native
archive digests for the two runs were `ad3f634e009b6da9cc02fc7a65dff24ca71953db325a57eb387cc7f100ac6376` and
`8ab95defa194a63f66b4933eeb76f6ce3bff2d21d9028f9d7622e1e3d937de23`. Both isolated runs matched the live saved
rows, table count, nine pre-existing historical test tables and the full
hashes of 7,515 original and archived media files. The broad PHP process
finished eleven seconds after the host runner timed out. Its complete JUnit
report and synthetic fixtures were recovered from the exact private root;
its before/after full table-name list was not retained across the host
timeout. The optional-free run additionally compared the full table list.
Private isolated work was removed after verification. An earlier native run identified a hardcoded
PDF surface kind in the generalized image/PDF reader. The corrected image
kind is exercised by the native byte and editor-route tests.


The final JavaScript suite passed 20,642 tests across 384 suites with 93.76%
statement, 87.41% branch, 95.01% function and 95.10% line coverage. The
focused point-history tests include real editor keyboard and toolbar
ownership, rotation, addition/deletion/nudge/drag, interrupted gestures,
no-op history and one-entry Done. The exact creation client tests cover
private raster and PDF page paint, mixed noedit/Edit access, deferred
module admission, stale and mutated metadata, source changes, removal,
queue cancellation and intact native link/caption markup. The source-bound
Save client exercises retry, valid first publication, a newer unsaved base
refusal and exact saved-source reconciliation, including sparse PDFs.

Standalone PHP passed 1,811 tests and 4,625 assertions. All staged PHP
files passed syntax and PHPCS; MediaWiki compatibility, PHP class references,
shipped assets, module size, code-growth, atomicity and rate-limit checks
passed. The existing offline release suite passed 24 tests. The initialized
browser working-copy baseline used only the existing synthetic acceptance
owner and left its saved slots exactly unchanged. The installed browser
replay of the polygon and actual isolated native HTML is part of final
8080 publication verification.

## Remaining native release gates

The exact private original now protects repeated and supported generated
creation reader/viewer paint. Missing-PDF editor admission compares the exact
source and revalidates the owner, template selection, current page geometry
and source pin at page preparation and publication. Its existing editor
background still consumes a native PDF thumbnail URL, which can change
between the authorized response and browser image fetch. The private PDF
renderer must be integrated with the creation host's atomic initial and
subsequent page pipeline, draft recovery and publication handoff before
claiming end-to-end exact PDF editor pixels. Source-pin mismatch still
refuses publication in this window. Complex displaced generated captions
whose expansion frame is absent also remain open. Native gallery creation,
foreign files, unsupported exact-raster formats, and any repeated or
generated occurrences lacking the verified native/compatibility selection
proof retain native media without new creation controls.

Continue full default-Parsoid owner acceptance, native form and VisualEditor
journeys, viewport performance under realistic repeated media, compatibility
installation/upgrade qualification and physical device testing. 8080
retains the owner-approved temporary legacy article parser while these
release gates remain open.

The [exact PDF editor and complex template follow-up](V2_PARSOID_PDF_EDITOR_AND_TEMPLATE_EXPANSION_2026_12_31.md) records the subsequent qualification and current remaining gates.
