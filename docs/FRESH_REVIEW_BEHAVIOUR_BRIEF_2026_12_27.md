# December 27 review · proposed behaviour repairs

**Owner approved December 27, 2026.** These repairs address existing controls
and the 2.0 charter. The owner selected exact-source historical display, safe
Import and the viewer accessibility repairs after reviewing the industry
recommendation. Review the resulting screens on all affected media before
closing them.

## 1. Explicit legacy layer-set IDs and file versions

**SEC-2/6, HIST-6/8, DATA-4.** Preserve `layersetid` and `id:N` inputs and
existing history and viewer entry points. For a matching, readable current
file and layer set, readers and editors see their normal media and controls.
When a layer-set ID identifies an older readable upload, its existing history
route must still use that exact upload, with its real dimensions and layers.

Approved article behaviour for an explicit old ID whose upload differs from
the current file is to display the exact readable archived media and its saved
layers. A hidden,
deleted, ambiguous or mismatched source must never disclose the old layer data,
name or pixels. The API uses the existing `setnotfound` response and the
article retains its lawful ordinary media. No automatic substitution of another
layer set. Stored migration and revision data remain intact.

Verify current, visible archived, suppressed archived, deleted, wrong-title,
unknown and foreign-source cases in isolated native fixtures before and after
migration. Exercise ordinary readers, authorized revision access, both parser
hook paths, cached pages and the existing history links. Retain exact source
identity and compare the stored rows before and after. Ambiguous foreign-file
identities must be refused when the exact stored source cannot be verified.

**Temporary safeguard, also December 27.** After discussing the shared page
cache and native file selection boundary, the owner delegated the interim
decision to the engineer. Keep exact-current legacy embeds available. Where
an old ID differs from its currently rendered source, withhold the layer set
from the article and retain ordinary current media while the exact archived
article pathway is engineered. Readable archive IDs remain available through
the authorized API and history route. This temporary restriction leaves the
approved archived article behavior open. Complete per-request authorization,
source rendition and viewer/link binding with cached-page controls before
closing SEC-2, HIST-6 or UI-10 for this path.

**Legacy PDF explicit-ID detail, owner approved December 27.** A legacy numeric
ID identifies one saved PDF page, whereas the normal viewer opens the whole
PDF. Retain page navigation, Print and Download.
Show the selected layers on their saved internal page, and the other pages
as the exact authorized original PDF without layers from another ID or current
upload. Include only these selected layers when printing or downloading the
whole original PDF. A source-authorization failure uses the existing unavailable
message and refuses the export. Page-owned whole-PDF sets retain their existing
complete multi-page behavior. Verify both directions of navigation, zoom,
Print, Download, cache and visibility changes, including an original PDF whose
replacement has different geometry and page count.

The design follows the distinction between pinned and live-linked content in
[Photoshop's placement guidance](https://helpx.adobe.com/photoshop/desktop/create-open-import-images/import-files/place-a-file-in-photoshop.html)
and [GitHub's exact-version links](https://docs.github.com/en/repositories/working-with-files/using-files/getting-permanent-links-to-files).

## 2. Whole-layer-set JSON Import and destination changes

**DATA-1/2, HIST-6, FEAT-3a/4, UI-7.** Preserve the existing Import and
Export controls, confirmation, array and object formats, and importing a valid
empty layer set. Capture the destination when Import starts. If the editor
changes media, layer set, PDF page, or content while the file is being read,
leave the destination and Undo/Redo intact. Display:

> Import cancelled because the destination changed. Select the intended layer
> set or PDF page and try Import again.

Validate the complete payload against the supported layer schema and transfer
limits before replacement. Preserve literal text and names, including angle
brackets. Refuse unsupported or malformed layers atomically, using the existing
localized invalid-import message where applicable. A successful Import remains
one Undo step with the existing background and destination semantics.

Verify delayed confirmation/file reads, page and layer-set switches, edits,
cancellation, very large files, malformed data, literal text, valid historical
JSON, empty sets, and Undo/Redo on slides, images and PDFs.

## 3. Full-size viewer keyboard and status

**UI-3/4/5/7/8/10.** Preserve every existing viewer action and unmodified
keyboard shortcut. Leave browser Ctrl/Meta zoom, search and other modified
shortcuts to the browser. Keep Shift+Arrow panning where supported. When a PDF
page change disables the focused Previous or Next button, focus the remaining
available paging control or the page counter. Announce the localized existing
page number once. Keep the reset-zoom button and its percentage, with an
accessible name that includes the current zoom. Expose loading and errors to
assistive technology without repeating announcements. Use this localized
image-load failure message:

> Could not load this image. Close the viewer, then try again.

Verify keyboard and browser-level magnification, both page endpoints, single
page documents, RTL, zoom and error announcements, Escape/reopen, touch and
all existing print/download actions in light and dark themes.

Reference [WAI keyboard interface practices](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/)
and [WCAG 2.2 status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html).

## 4. Named reads and legacy mutations · owner approved December 27

**SEC-1/2/6, DATA-1/4.** Keep ordinary named reads and the existing legacy
Delete and Rename controls. A name selects its set on the verified current
upload. A legacy foreign-file identifier may still select that same source
when its exact identity can be established. If the set is missing or the
only candidate belongs to an ambiguous or different upload, use the existing
no-set response for reads and existing unavailable-set refusal for mutations.
Do not load, rename or delete an unrelated retained row. Explicit historical
reads retain the authorized exact-file route in section 1.

A legacy foreign identifier derived solely from the filename cannot establish
an upload's identity after replacement. A repeated local hash also cannot
distinguish legacy rows with no saved upload timestamp when matching retained
or deleted uploads exist. Refuse these ambiguous selections and retain their
stored rows. Real verified current foreign hashes continue to work.

Verify with current and replaced uploads, older named rows, equal names on
different sources, exact current foreign identifiers, legacy foreign fallback
identifiers, and ambiguous sources. For writes, preserve ordinary permission,
CSRF, creator/admin and migration-completed restrictions. Compare every
affected row before and after and confirm refusal leaves all rows intact.

## 5. Pre-migration Save and legacy server export · owner approved December 27

**SEC-2/3/6, DATA-1/3/4, FEAT-3d.** Keep the existing legacy Save and export
controls, including the named-set and PDF routes. A shared-file Save must
target the verified current upload and must not create a filename-only foreign
identity that the corrected reader cannot establish. Legacy server export and
its cached delivery must verify the intended file source on each request.
An unavailable or ambiguous source uses the existing refusal message or API
error. Keep the editor's unsaved work and draft. Keep all existing stored rows
and do not substitute a different upload or previously cached export.

Verify normal exact current local and foreign Saves and exports, foreign
filename-only identifiers, replaced or suppressed uploads, named layers,
cached delivery and no mutation on refusal. Preserve the existing CSRF,
permissions, rate limits, migration completion and rendering fidelity.
