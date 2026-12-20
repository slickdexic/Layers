# Wiki images by reference · engineering plan

## December 20 · First implementation and evidence

**Approved design.** Native File usage stays. MediaWiki can reveal a
filename in its image lists even if the upload is hidden. This is the
same boundary as ordinary file embeds. In the owner's raw revision, store
only the local file page ID, UTC upload timestamp and native base-36 SHA-1
in `wikiImage` on a normal image layer. Never store the filename, a URL
or the image bytes in that object. A page ID is an identifier, not a
secret. Resolve its canonical File title on the server. Reject a different
upload, a redirect, mixed `src` and `wikiImage`, and any unexpected keys.
Require file read access as well as exact revision, surface and layer
identity for saved viewer requests. Use native image tracking before
MediaWiki snapshots the image link table. Leave unrelated sets editable.

**Current limits.** The candidate uses local PNG and JPEG, up to 8 MiB
and 40 million pixels per file. Initial tests use PNG. Enable
`$wgLayersWikiImages = true;` only on the disposable wiki during these
checks. Default false. The approved archive and usage policy is separate
from activation. No conversion of imports, added slot, worker or extra
database table. No public proxy or shared thumbnail is needed.

| Evidence under the integration checkout’s `tmp/` | Observed in separate synthetic 8080 fixtures |
| --- | --- |
| `wiki-usage-k78/README.md` | Native usage revealed the file name even on a control with no name in its text. The raw slot and XML expose any stored parent title. |
| `wiki-older-writer-k79/proof.json` | The previous page-owned writer refused a submitted intact pin. A client that removes the property first can pass validation. Avoid mixed deployments. |
| `wiki-image-k80/browser3`, `full3` | Both revisions held 748 bytes including a sibling. Four pixels matched the 150,313-byte original in each article and the downloaded PNG. The browser prepared a 560 × 300 Print frame. Simulated 403s prevented a second print and download and showed the incomplete warning. |
| `wiki-image-k81/README.md` | Two references counted once. Removing the last cleared usage. Historical reads left it cleared. Re-publishing restored it. A replacement preserved A. Hiding A blocked changes to its set and allowed a sibling edit. 24 successful reads and 18 refusals across access checks were private. |
| `wiki-image-k82/Review.html` | Touch and keyboard insertion, cancel, move, Undo, Redo, Save and reopening on a slide. The 614-byte request document and slot contained no image bytes. |

MediaWiki 1.45.3 and SQLite ran without Cargo or Page Forms. These are
working-tree trials over `8f8f9f00`, with separate manifests. The Print
probe intercepted the browser print call. No physical printer or phone
was used. Repeat against one exact checkpoint before acceptance.

### Work required before enabling reference writes on shared pages

1. Use the same PNG and a JPEG on an image and multiple PDF pages.
   Turn away from an unsaved insertion, recover a draft, move, rotate,
   link, duplicate and delete. Exercise Copy, Undo and the real history
   Compare and Restore controls. Check sibling and older revision pixels.
2. Repeat the owner, revision, title and upload denials while the browser
   is already open and during response preparation. Check warmed and
   delayed delivery, image links, blocked exports and restored access.
   Measure 10 and 50-image pages against the information request limit.
3. Test a move, delete, undelete and consistent backup restore. A foreign
   XML import may remap a file page ID. Require the exact identity or
   refuse display. Do not recover by matching only a filename.
4. Test real legacy and Parsoid refreshes and a delayed earlier job on
   MediaWiki 1.44 and 1.45. The missing-metadata probe alone is insufficient.
   Recheck fields, galleries, imports and the optional providers.
5. Run both hosted workflows on the complete candidate. Record the screen
   decision and rollback rehearsal. Then review the activation default.

## Keep the two image cases separate

| Input | Current behaviour | Decision to verify |
| --- | --- | --- |
| File on the author's computer | Import Image stores a data URL. The editor can reopen it without an original wiki file. | Preserve old content and current import. Text-only changes can still repeat bytes. Keep PERF-7 open on this path. |
| File already uploaded on this wiki | Existing source resolution pins the background of a file-based set. A slide has no parent file. | Add an independent reference for an inserted image on an image, PDF page or slide. Persist no image bytes or temporary delivery address in that representation. |

Do not revive the experimental extra revision slots. The
[isolated trials](EMBEDDED_IMAGE_STORAGE_REVIEW.md) showed older writers
could produce ambiguous content. The reader could reuse some cached raw
responses after permission changes. Solving those problems for pasted
bytes is a separate decision. A local wiki upload already has native
storage and version history.

## December 20 · baseline for existing imports

On `8f8f9f00`, an isolated MediaWiki 1.45.3 wiki on localhost:8080
used SQLite without Cargo or Page Forms. The slide stored an inline
copy of the same 150,313-byte PNG used by an ordinary file embed on
a separate page. Editing “Station A” to “Station B” changed one byte.
Revisions 5 and 6 each stored the full 200,442-byte data URL in a
200,864-byte Layers slot. Their content IDs differed. The main slot
was reused. These are serialized sizes before compression.

Chromium showed the expected text and matching image pixels in both
revisions. File usage listed only the ordinary embed, as expected for
a slide containing independent bytes. A real wiki reference must also
register the owning page. Keep this control when running A0. These results preceded the reference trials above. Fixture cleanup
passed. See `tmp/wiki-image-baseline-8f8f-k77/README.md` and
`physical.json` in the integration checkout.

## Assignment A0 · evidence before implementation

1. Create two visibly distinct valid PNG uploads, A then B under one
   title. Retain the original bytes, upload timestamps and native hashes.
   Use A for the first insertion and upload B only after the first Save.
2. The owner page contains one slide and no ordinary file embed, template
   transclusion of that image, caption, category or link naming it. Add
   a sibling slide with unique text. On **a different page** use an
   ordinary file embed to prove native file usage works.
3. Run the current local-import control with the same PNG. Record old and
   new revision IDs, slot roles, decoded content lengths, payloads and
   usage after a one-word edit. Treat an unchanged URL string inside
   two JSON revisions as repeated data. Measure the persisted content
   as well as the request. Use a decodable image, not padding alone.
4. Record the current fact pattern before evaluating any new code. Repeat
   the same fixture on the proposed reference branch with the hashes in
   the evidence log. Do not change the shared site's files or pages.

## Assignment A1 · source and compatibility design

- Follow `resources/ext.layers.editor/Toolbar.js` from Import Image to
  layer creation. `resources/ext.layers.shared/ImageLayerRenderer.js`
  consumes the rendered source. Keep presentation data separate from
  stored layer data, Autosave, Undo, comparison snapshots and Copy.
- Trace `src/Validation/ServerSideLayerValidator.php` and
  `src/Revision/DocumentSchema.php`. Keep the existing data-URL
  validator. Design a mutually exclusive alternative for image layers,
  with a local file page ID, upload timestamp and verified native
  content identity. No raw URLs, relative paths, browser-selected
  repository names, arbitrary remote sources or mixed representations.
  Resolve the selected version again on Save. Do not convert old content.
- Study `src/Revision/SourceVersionResolver.php` and
  `src/Revision/PageAssetService.php`. Both currently address parent
  media. A nested image needs its own identity and permission check.
  Check the exact owner revision and surface, then image layer, file
  read right and current visibility of the exact upload. Recheck before
  returning bytes. Never fall back to current or follow a redirect.
  Start tests with local PNG and JPEG. Document supported handler
  formats before expanding them. Never serve active SVG markup.
- Inspect direct slot, API, historical HTML, XML export, search, usage,
  optional fields, warmed browser and cached thumbnail paths. A stored
  title can be visible in the owner's raw revision independently of
  asset delivery. Test that boundary before promising redaction. If it
  cannot satisfy SEC-2, stop before shipping writes and bring the
  specific disclosure and alternatives to the lead. Do not weaken
  checks or introduce a second authority for page history.
- Before committing to a representation, prove an older writer rejects
  unknown references without discarding them. Rehearse rollback and
  restore from consistent SQL and uploads. Include the upgrade guide
  and a recorded decision on downgrade behaviour.

## Assignment A2 · native tracking and reader proof

1. Study `src/Content/LayersDocumentContentHandler.php` and
   `src/Revision/PageOwnedLinksUpdateHook.php`. Extend native parser
   tracking through the supported MediaWiki file-usage mechanism.
   Keep both normal and alternate parser paths. A normal page link or
   a new custom table cannot prove native file usage.
2. Add two references to A on the same owner. Verify one owning page
   in File usage and the API image-usage list. Remove one, remove the
   last, then Undo and Restore. A delayed older refresh may never put
   back a removed reference. An oldid view must leave current usage
   unchanged. Keep the independent ordinary-embed control throughout.
3. Replace A with B on the file page. Compare inline view, full size,
   editor, Print, Download, historical diff and Restore. Confirm
   distinctive A pixels at every destination. A new deliberate
   insertion after replacement uses B. Preserve drawing tools, links
   and fields on the remaining layers.
4. Exercise owner denial, revision hiding and archived-upload hiding
   independently. Verify actual response bodies on anonymous and
   privileged reads, including delayed delivery. Restore permission and
   confirm the exact original version returns. Confirm an unrelated
   slide remains usable and no partial Save removes the image.
5. Reopen a text-only edit, inspect both stored revisions and confirm
   neither contains image bytes. Repeat with linked images and a copy
   to another owner. Compare exact saved metadata and references.
   Run without Cargo and Page Forms first. Recheck ordinary fields and
   generated galleries separately with optional providers enabled.

**Evidence required.** Record versions and hashes, permission matrix,
both slot comparisons, native usage transitions, current and historical
pixel checks, payload sizes, restore proof and test cleanup. Extend
`SourceVersionResolverTest.php`, `PageAssetServiceTest.php`,
`SecondarySlotLinkTrackingTest.php` and `Toolbar.test.js` or adjacent
focused suites. Add a repeatable browser journey for charter S3. The
owner reviews the working screens separately from the design.
