# Embedded image storage review

## Decoded raster limits · December 30

**SEC-3/4/6, DATA-1, PERF-7.** The approved admission checks limit
embedded PNG, JPEG, GIF and WebP to 4,096 pixels on either edge and
16,777,216 pixels of work per raster, including animation frames at
the logical canvas size. A layer set can contain 67,108,864 pixels of
embedded raster work, including resources in custom shape SVG. The
browser and server check metadata before decode. Historical layer
bytes remain in their revisions and refused images use the existing
unavailable placeholder. See the [qualification record](V2_MEDIAWIKI_147_QUALIFICATION_2026_12_30.md).

## December 17 · joint compatibility tests and downgrade decision

**PERF-7, DATA-1–5, HIST-2/4/6, SEC-2, OPS-1–4.** Retain inline
storage for v2.0. Separate image storage is a private experiment.
The tests below used synthetic sites on the 8080 test environment
without Cargo or Page Forms. Base `a43f29f8`. The later `5c7b28bf`
refactor touched five JavaScript files. These results do not certify
a deployable combined implementation.

### MySQL and native history

Use MySQL 8.4.6, MediaWiki 1.44.6 and 1.45.3 with separate databases
and test users. Run search policy and rollback tests before adapting
Layers. Both controls passed 10 tests and 94 assertions each. Register
a private content model for both experimental roles, combine the
writer, admission, read, rollback, search and diff adapters, then
repeat with the expanded fixtures. Both passed 13 tests and 207
assertions each. These counts include earlier cases.

- Hide and restore archived pins. Check public search text, suppressed
  revisions and denied reads. Refuse partial rollbacks and unauthorized
  changes. Verify the revision count after each refusal.
- Replace a PNG. Compare the two graphs. The change was visible in
  under 4 KiB without a digest or image data. Direct map differences
  were empty for removal, insertion and replacement. Correct pairs
  reproduced the image. Missing and mismatched halves were refused.
- Save five versions in one second with a label edit, replacement,
  removal and re-addition. Restore a consistent SQL dump into a
  distinct schema. Compare revision IDs, parents, timestamps, slot
  hashes, origins and content IDs to the original. Both versions
  retained all five. A sixth text edit on the restored copy reused
  the image content, changed the graph and preserved all earlier
  versions. These embedded PNG tests cover database restore.
  A real recovery still needs matching code, uploads and configuration.

### XML import must stay blocked

Both native full XML exports reproduced all five paired revisions
and their slot hashes. With the original importer guard, each empty
test wiki accepted only version one and kept that version current.
The shipped guard recognizes the inline role and content model.
It has no knowledge of the experimental roles. This finding is
specific to the new adapter. XML is unsuitable for backup recovery.

In a disposable copy of the importer, reject either experimental
role or the experimental content model alongside the existing
checks. Run importDump with a new title per test. Both versions
refused the complete pair, graph alone, image map alone and graph
under a different role with `layers-admission-unauthorized`. None
created the target page. A plain wikitext control imported on each
version. Do not install that prototype guard on the shared wiki.

### Direct reads and older software

On isolated 1.45.3 SQLite fixtures, 154 fresh anonymous requests
covered Compare, raw slots and API access across revision hiding,
owner denial, wiki read denial and restoration. Readable Compare
bodies measured 2,004 bytes for text, 1,831 for replacement and
3,539 for both. No image bytes or digests appeared. Fresh denied
requests disclosed no fixture content. Verify bodies even on HTTP
200 because a permission notice can have that status.

Two warm Chromium runs showed an important limit. Previously
authorized raw main, graph and image responses could be reused with
zero network transfer after access changed. The image map was
1,604,122 bytes. The API revalidated and denied access. A permission
change cannot retrieve bytes already delivered. Do not use raw URLs
for asset delivery. Require fresh authorization for reuse and check
every raw route separately before considering the design.

On four owners with 25 revisions, the mixed reader restored inline
and paired versions with the sibling intact. A stock article text edit
preserved the pair in one trial. The older Layers editor could not
display a paired revision but accepted exact-base Saves that added a
second inline version alongside the pair on two owners. Registering
the roles alone did not help. The returning reader refused ambiguous
tips. Maintenance read-only mode and a test-only write check each
prevented the attempted writes. Neither makes a code-only downgrade
safe. Restore a consistent pre-conversion backup if reverting a trial.

### Next isolated gates

1. Prove a mixed-version write block across web requests, queued jobs,
   API edits, undelete, merge and maintenance. Include an already
   running older writer. Rehearse rollback and compare every tip.
2. Exercise alternate import paths and existing owners. Keep the
   shipped inline import protection and the ordinary article control.
3. Test permission-checked delivery with a warm browser, a changed
   revision and a denied owner. Include anonymous and signed-in reads,
   export, history and direct slot URLs. If safe coexistence requires
   site-specific infrastructure, keep inline storage and defer the
   experiment. Any shipping format requires a separate owner decision.

Local evidence in the integration worktree lives under
`tmp/dec17-combined-a43f`, `tmp/dec17-mixed-format`,
`tmp/dec17-api-diff` and `tmp/dec17-recovery-newbase`.
The public commit contains no test databases or storage adapters.

## December 17 · editing, rollback and native comparisons

**PERF-7, HIST-2/4/6, DATA-1–5, SEC-2, UI-10.** Isolated trials on
MediaWiki 1.45.3, SQLite and PdfHandler at localhost:8080, based on
`feb8b22e` without Cargo or Page Forms. These tests used separate
adapters. No single deployable implementation has passed all of them.
Keep the live writer inline. The earlier MySQL measurements still
apply only to their specific trials.

### Browser editing and history

1. Put one slide, one image and both members of a PDF on one owner.
   Insert distinct synthetic PNGs. In Chromium, move the text on the
   slide, then on the image, then on both PDF pages. Save each set.
   Compare the native slots and the anonymous reader after each edit.
   Confirm one PDF revision and unchanged siblings.
2. Use the page history links for Undo and Restore on the PDF, image
   and slide. Verify the parent and main text. All ten revisions from
   seed through these six actions shared the same 1,678-byte image
   content and origin. The expected per-member states returned exactly.
3. On another owner use first-save Undo on the PDF, image, then slide.
   Membership went 4 → 2 → 1 → 0. The image slot disappeared at zero.
   Restore recovered both PDF pages and just their two images. This
   does not establish re-creation of an absent slide. An earlier pilot
   lost an HTTP read after a commit. The measured run used fresh owners
   and never retried writes automatically.
4. Upload a newer PDF, hide the pinned archived upload, then restore
   visibility. The anonymous reader lost the PDF canvas, View action
   and history filename even after purge. The image and slide remained
   visible. The original PDF display and exact snapshot returned on
   restoration. The latest file did not change.

### Native search, access and rollback

- Extend the normal owner search policy test with an embedded PNG,
  both experimental roles and a second case using two PDF pages.
  Adapt both the revision change listener and search reader. Read the
  exact revision and check its visibility before joining the two parts.
  Keep independently readable owner text indexed when its pinned file
  is suppressed. Confirm both search API modes find page text, slide
  text and the image or PDF notes, including the second page, while
  media resolution follows source access. Suppress an earlier owner
  revision and check both roles through the revisions API. Anonymous
  readers received neither part, the authorized reader retained access,
  and the readable child still used the inherited PNG. Denying public
  wiki read also denied both search routes. Four native tests including
  harness checks passed with 141 assertions.
- For native rollback, locate candidate revisions by the proposed graph
  digest and the same page ID on the primary database. Exclude deleted
  text, check edit rights, compare the actual graph and require identical
  image-slot presence and serialized contents from that very revision.
  The test supplied no target revision. Rollback recovered the prior
  pair after replacement and after last-image removal. A main-text-only
  rollback succeeded. The hook refused slot removal, lack of editlayers,
  foreign or hidden pairs and either half alone. Nine native tests
  including harness checks passed with 51 assertions. This is a private
  eligibility check. It does not qualify arbitrary writers, races after
  the last permission check or migration from historical inline revisions.

### Cost of the history page

Measure the HTML navigation response before and after HTTP gzip on
ten placements of eight distinct 250 × 200 PNGs. Exclude subresources
such as the visual viewer's requests. Values are bytes.

| Change | Inline HTML / gzip | Plain JSON pair | Pair with private renderer |
| --- | ---: | ---: | ---: |
| Label | 39,127 / 7,315 | 38,785 / 7,314 | 39,083 / 7,322 |
| Image | 39,410 / 7,345 | 3,249,806 / 2,439,068 | 39,227 / 7,339 |
| Image and label | 40,852 / 7,431 | 3,250,852 / 2,439,145 | 40,538 / 7,411 |

On replacement the plain JSON diff displayed 16 PNG data URIs, including
both copies of seven unchanged images. Hiding the slot in article output
does not hide its diff. The private content model used the Layers diff
renderer, relative image labels, an empty byte-map diff and its own
cache discriminator. No data URI or digest appeared in that HTML.
The two comparison canvases retained matching image pixels on a label
edit and distinct pixels that reversed correctly on replacement and
reversal. Revision hiding removed both panels. Restoring visibility
recovered their fingerprints. The experimental graph heading remained.

### Next isolation checks

1. Combine these adapters on a single private build. Repeat native
   rollback and search on 1.44 and 1.45 with MySQL. Switch permissions
   during reads and writes. Check stale jobs and same-owner edits.
2. Compare HTML with API compare, revision slot requests and raw content
   for authorized and denied users. Test malformed or missing halves
   and bound memory before decoding. Keep the visual comparison and
   meaningful changes accessible without exposing internal identifiers.
   Seek a brief decision before changing any live history presentation.
3. Require mixed old/new history, downgrade refusal, backup recovery
   and an explicit owner storage decision. Do not require the experiment
   for ordinary editor recovery. Preserve the XML import safeguard.

## December 17 · larger pages and direct media delivery

**PERF-7, DATA-1–5, HIST-2/4, SEC-2, UI-10, OPS-3/4.** Continue
experiments only. Keep inline storage and its existing import policy
on the main test wiki. No additional role or deployment is approved.

### Ten-slide MySQL trial

Use synthetic MediaWiki 1.44.6 and 1.45.3 databases on MySQL 8.4.6.
Enable neither optional extension. Compare the ordinary format and a
private adapter storing the layer descriptions and PNGs separately.
Each test starts with ten placements of eight distinct deterministic
250 × 200 RGB PNGs. Reuse images 0 and 1 on the final two slides.
Add a third-party JSON slot and edit the page text before the first
label change. Count logical content bytes from the slot records.
Exclude main text and the unrelated slot.

| Operation | Inline | Separate test roles |
| --- | ---: | ---: |
| Change the first label | 2,008,103 | 6,342 |
| Replace one unique PNG and change its label | 2,008,102 | 1,610,463 |

Both core versions inherited all 1,604,122 bytes of image content on
the label change, including its content ID and origin. A replacement
rewrote the whole image collection. The savings depend on the edit mix.
These figures measure logical content, not database footprint or latency.

1. Refuse 11 distinct placements and 11 copies of one PNG exceeding
   the 2 MiB document ceiling. Separately feed the reader an oversized
   stored pair and an expansion beyond that ceiling. Both were rejected.
   The experimental preflight counts the graph and image map together
   and budgets each expanded reference before substitution. It assumes
   canonical PNG data URIs. A production parser must bound work before
   decoding or copying untrusted input and validate the final document.
2. Roll back the second editor with MediaWiki rollback. The private
   admission hook compared both parts against an explicitly nominated
   earlier public revision of that owner. Automatic target discovery
   and unrestricted rollback admission remain unproved. Restore the
   original label using the parent, then restore only slide 5. Reject a
   stale Restore. Check all siblings, main text and unrelated JSON.
3. Delete and undelete the synthetic page. During deletion require zero
   live revisions, seven archive rows and refusal of a public read.
   Reread all seven restored revisions in each format and core version
   (28 total). Verify every surface digest, actor, parent, main text,
   role, content ID, size and origin. Independently check the chains
   and slots with SQL. A later competing main and third-party slot edit
   also survived a paused layer Save without an extra revision.
4. Query the actual MySQL full-text index for the new label. Stock
   Layers missed the experimental roles. Manually supplying reconstructed
   text repaired that one index entry. A subsequent page edit lost it.
   Adding a private public-reader projection alone still left the old
   term after a label Save. A second test change taught the revision
   event listener to watch both test roles. Label Save, main edit and
   replacement then indexed the right terms automatically. Replaying
   an older task used the latest label. No base64 marker or experimental
   role name appeared in those checks. A manual reindex with public
   read denied removed the label, and another after restoration recovered
   it. Automatic invalidation on permission changes and source-pinned
   search still need separate proof.

### Direct browser trial

A disposable 1.45.3 SQLite fixture on localhost:8080 used test-only
adapters for reading, scope, publication, the parser, history and
visual differences. Chromium opened paired revisions directly.
The image and PDF shared the name Manual. After both changed, selecting
PDF page 2 for Restore recovered both PDF pages and retained the changed
image. A later image Restore recovered the original image. Slide checks
included the initial state, replacement and restoration.

- Four file states each passed five export actions. Three slide states
  each passed three. All 29 passed with the expected embedded image.
  Restored outputs matched their references byte for byte. Each PDF
  turned 1 → 2 → 1. Print checks examined the frame before system printing.
- All 16 visual comparison sides painted the expected images. History
  links named the parent and grouped the PDF. These checks inspected
  the links. The paired writer and Restore ran through CLI adapters.
- Hiding the source revision blocked all five retained-tab exports
  and removed fresh controls. A readable child with the same image
  bytes stayed readable. Authorized native diffs exposed experimental
  headings and raw PNG data in visible text. The hidden revision
  exposed neither to the public reader. Compare against inline native
  diffs and measure response size before proposing presentation changes.

### Next engineering decision

Keep the XML and backup safeguards. Test the real editor and browser
history actions directly against isolated pairs, including rollback
without a supplied target and read changes during publication. Measure
large native diff sizes. Check source access and search on a pinned
image and whole PDF, including edits, visibility loss and restoration.
Require a specific storage decision before any live reader or writer
uses the proposed roles. The separate [Save response](LATE_SAVE_CONFLICT_BEHAVIOUR_BRIEF.md)
does not depend on this decision.

## December 17 · concurrent Saves, history and exports

**PERF-7, DATA-1/2/3/4/5, HIST-2/4, SEC-2, UI-10.** Tested in private
fixtures only. The shipped format, acceptance sites and public branches
remain unchanged. Keep the proposal isolated. There is no live slot.

### What ran

- Core 1.44.6 and 1.45.3, each with MySQL 8.4.6, on the localhost:8080
  test installation. The staged `cbf5c389` runtime matched 1,979 files.
  Separate CLI test classes adapted slot access, publication, writing
  and the history service to the test roles. The reader reconstructed
  a canonical Layers document using only slots of the selected revision.
  The fixtures used native PageUpdater, revision lookups and visibility
  actions. The test-role hook checked the proposed pair. Ordinary inline
  controls used the shipped writer and history service.
- Each database had 49 synthetic revisions on 11 owners with 132 slot
  references. Independent SQL checks matched every parent and current
  revision. There were no orphan content or text records. The 11-step
  inline and paired sequences matched in main text, layer set hashes
  and actors. Tests used slides with embedded PNGs. Source-pinned files,
  whole PDFs and actual editor conflict screens remain separate checks.
- A separate disposable SQLite wiki on 1.45.3 served the unchanged
  viewer. It republished the five reconstructed single-slide snapshots
  using the current format and verified the API data before Chromium
  opened them. This checks compatibility at the snapshot boundary.
  Direct browser delivery from the experimental slots remains untested.
  All test sites ran without Cargo or Page Forms.

### Repeatable checks and observations

1. **Concurrent edits.** Start two editors on the same base. Pause
   the second inside preparation, commit the first, then resume the
   second. Repeat with different sets and then the same set. In all
   cases one revision won, the loser wrote nothing and a stale base
   was rejected. In the different-set case an explicit retry from the
   new base changed its target alone. No automatic merge or retry.
   A separate pre-commit exit inside MultiContentSave left the complete
   prior pair current. An explicit retry after restart succeeded once.
2. **Late conflict.** The installed inline writer and initial adapter
   returned `layers-revision-save-failed` when the competing edit landed
   after preparation. The isolated mapping recognized core's specific
   `edit-conflict` and returned `layers-edit-conflict` in both orders
   on both versions. An admission veto retained its distinct error.
   See the [approved response brief](LATE_SAVE_CONFLICT_BEHAVIOUR_BRIEF.md).
3. **Independent sets.** Give two owners the same slide IDs and names.
   Reject a foreign revision for read and Restore. Edit and restore the
   first slide after a later edit to the second and a normal wikitext
   edit. Check the restored image and label, sibling hash, main text and
   second owner. A page-text-only change inherited both slot identities.
   When two slides shared a PNG, adding a placement, editing a label
   and undoing that placement all kept the same bytes, origin and
   content ID. Detaching one placement left the other unchanged.
4. **Undo and Restore.** Undo an edit using the edited revision's
   actual parent. Undo a new third slide after an intervening page-text
   edit. The unique image disappeared from the current payload only.
   Refuse first-save Undo after a newer change to that slide, and
   reject a stale Restore base. In both formats the current slide
   Restore service refuses an absent target after first-save Undo.
   The old version stays readable. The next test explicitly created
   the slide again. It was not a successful Restore of a removed slide.
5. **Access.** A temporary MediaWiki permission hook denied page read,
   edit or editlayers separately. Losing read blocked snapshot export.
   Losing either write right left the readable export available. All
   three stopped Save and Restore. Native revision deletion hid old
   text after preparation. A fresh history submission was denied, as
   were reads by an ordinary editor and public reader. The independently
   readable child still used its own inherited image. Siblings and the
   current tip were unchanged. Restoring visibility restored the original
   export. The fixture operator had ordinary revision deletion rights
   only during the CLI visibility calls.
6. **Restore in progress.** A test-only final check rebuilt the history
   plan during publication. Hiding its source in another process after
   preparation stopped publication. The parent remained current and
   retrying after unhide reproduced the requested state. This tests a
   specific ordering. Changes after the final check and broader
   transaction guarantees remain unproved.

### Viewer evidence

For A, B, a sibling, restored A and a text-edited child, check PNG, the
rasterized PDF and the JPEG submitted to the full-size Print frame.
All 15 images measured 800 × 600 with the expected colour and label
region. A and restored A matched. The child retained its colour but
had different text. No physical printer was involved.

An actual revision visibility change removed fresh controls and blocked
all three already-open actions. In three more runs the browser held the
first allowed response while visibility changed. The final read refused
delivery every time. There was no file, print call or surviving print
frame. Visibility restoration re-enabled all three actions. Previously
delivered bytes cannot be withdrawn.

A separate rapid pilot reached the anonymous information limit on
request 61 in approximately 20 seconds, counting nine direct test
reads. The measured run paused before the final repeats. No limits
changed. This concerned information reads, separate from PDF delivery.

## December 17 · MySQL compatibility follow-up

**PERF-7, DATA-1/4/5, SEC-2, OPS-2/3, FEAT-3c.** Continue the isolated
design. Keep the live format unchanged. A single inherited image slot
per page revision is worth pursuing for embedded images. It saves most
of the repeated content when an author edits a label. It still copies
other images when the set of unique images changes. There is no need
to register a role per image or provide a public lookup by hash.

### Scope and measurement

The CLI fixtures on the local 8080 test installation used MediaWiki
1.44.6 and 1.45.3 with MySQL 8.4.6. The staged runtime matched all 1,979
files in `cbf5c389`. Cargo and Page Forms were absent. The real control
used the installed Layers publication and read services with schema-v1
inline images. The prototype used native PageUpdater, two separate
test-only JSON roles and reconstruction through LayersDocumentContent.
It did not exercise a new live Layers writer.

Both versions gave the following results. Count `content_size` once per
new non-main content ID in the nine-revision sequence. Confirm the origin,
content address and stored text digest. These are logical content bytes.
They exclude database indexes, compression, transfer and the main slot.

| Edit | Existing inline bytes added | Prototype bytes added |
| --- | ---: | ---: |
| Place X, Y and another copy of X | 601,870 | 402,103 |
| Edit a label | 601,869 | 1,070 |
| Replace Y with Z | 601,869 | 402,102 |
| Edit another label | 601,874 | 1,075 |
| Remove one placement of X | 401,350 | 863 |
| Remove the last X | 200,817 | 201,159 |
| Remove Z | 288 | 425 |
| Edit text with no images | 289 | 426 |
| Copy the original state from history | 601,870 | 402,103 |
| **Total** | **3,612,096** | **1,411,326** |

The **60.93%** reduction applies to this synthetic sequence only. The
repeated X contributes to the saving. The one-image control independently
proved reuse after two label edits separated by an image replacement.
The last removal dropped the image slot. A later restoration wrote a
new copy. This design has overhead for small edits without any images.

### Defects caught and boundaries

- **Compare values after parsing.** MediaWiki formatted the JSON before
  storing it. Comparing compact JSON with that stored string allocated
  two 200,517-byte contents with identical digests on a text edit. The
  failed comparison used 2,614,422 bytes over the nine steps. The
  corrected prototype compares the entire decoded map in stable key
  order and omits the slot update when unchanged. Never sort layer order.
  The test also confirmed that differently ordered JSON keys can give
  identical visible content different revision hashes. Define a single
  canonical representation. Do not vary it to influence imports.
- **Check both parts on every write.** Current admission can accept
  unchanged Layers content before examining changes to other slots.
  That is safe for today's inline images. Adding a referenced slot
  would require checking the pair before that return. A temporary
  MultiContentSave callback on the fixture vetoed image-slot removal,
  substitution, surplus bytes, missing description and mismatched
  description. All five left the parent unchanged. An ordinary main
  edit then inherited both exact content IDs and origins. Seven
  malformed pairs and a wrong-owner read also failed. This proves
  consistency checks only. It does not authorize otherwise valid
  replacements or implement complete image validation.
- **Read the requested revision.** Native user-aware reads denied all
  five tested raw slots of two hidden versions. Both whole reads
  failed and both independently readable children succeeded, including
  an inherited image. Repeated after database restore. Direct fixture
  flags tested read semantics only. Test real visibility actions, user
  rights, caches, previews and exports before considering enablement.
- **Recover the complete database.** The first independent restores
  matched all 57 synthetic revisions per version. After adding the
  exact restoration and permission controls, full SQL restores matched
  70 synthetic revisions across 11 owners and all 179 slot references
  per version, including parent links, current revision, visibility,
  hashes, content IDs and origins. With prototype roles disabled, the
  shipped reader still reproduced eight readable inline versions and
  refused the hidden ninth. No downgrade of a converted wiki was tested.
- **XML is a separate boundary.** The real nine-revision inline export
  included nine Layers records. Import refused with
  `layers-admission-unauthorized` and created no owner or Layers slot.
  Preserve this guard. Synthetic roles alone imported all spaced
  histories. An identical same-second restoration came back as five
  revisions of six with the image still removed. With Layers disabled,
  A → B → A became A → B on both versions. A second import left B
  current. See the [standalone upstream draft](MEDIAWIKI_XML_RESTORE_UPSTREAM.md).
  Retain full database, upload and configuration backups.

### Next engineering gate

1. The slide controls above cover two owners and shared image bytes.
   Next, measure single-image replacement on larger pages. Apply
   aggregate limits to stored and expanded content before publication.
2. Test direct reads, rendering and exports on the experimental roles,
   including images and whole PDFs. Recheck native rollback, search,
   delete and undelete, restricted access and unrelated slots.
3. Prepare an owner behaviour brief covering existing inline reads,
   future edits, old-version compatibility, backups, import refusal,
   operator rollback and exposure through raw revision tools. Require
   owner approval **before** registering a real role, modifying Save or
   converting any page. No live migration or global asset cache.
   Wiki-file insertion and usage tracking remain separate under FEAT-3c.

## December 17 · prototype only

**PERF-7, DATA-1, SEC-2, FEAT-3c.** The owner authorized an isolated
compatibility test. The reader optimization does not change how the
extension saves images. Keep existing saves and their history intact.
No upgrade, background conversion or third slot is enabled.

A typical edit changes a label next to an image. Today's Layers snapshot
stores the image again. MediaWiki can instead inherit a separate slot
containing the image while writing a small new layer description. Each
page revision would still identify the complete state needed for history.

## What was established

The CLI-only fixture used MediaWiki 1.45.3, SQLite, two synthetic JSON
slot roles and a synthetic PNG on the local 8080 test installation.
Cargo and Page Forms were absent. This isolated native PageUpdater
experiment did not exercise Layers publication or change the shared wiki.

| Action on one synthetic page | Readback from the primary |
| --- | --- |
| Save X, then change text only | Revisions 2 and 3 shared content 4, origin 2 and address `tt:4`. |
| Replace X with Y, then change text only | Revisions 4 and 5 shared content 6, origin 4 and address `tt:6`. |
| Remove Y | The asset slot disappeared. Older versions still resolved. |
| Restore the original pair | The PNG returned as new content 11. No global deduplication claim. |

The asset occupied 200,517 bytes. The small descriptions containing a
digest and text occupied 108–110 bytes. The full benchmark uses a
different image and the real schema. It still found 200,034 repeated
bytes per edit. Database reuse says nothing about browser upload size.

A stale base failed. Six malformed pairs failed in memory. An ordinary
reader could no longer read either part after the test marked revision
2's text hidden. The separately readable child still resolved its own
slots. That was a direct fixture flag change. Real visibility hooks,
admission and every delivery path still require testing.

## Recovery finding

A cold database copy preserved all six revisions and slot identities.
Both native XML exports contained six versions and repeated image data.
Import into an independently named fresh wiki preserved all six and
slot inheritance when timestamps were separated. A trial that reused
a wiki identity across directories had unreliable role mappings and
was discarded.

When the first Save and final identical Restore shared a second, import
kept only five. Both XML revision records had the same page, timestamp
and revision SHA-1. Those are the duplicate keys checked by the installed
1.45.3 `includes/import/ImportableOldRevisionImporter.php` before it
skips an existing revision. The final state can therefore be wrong even
when XML contains every revision. Retain a complete consistent backup
and check the restored tip and all historical states. Never use XML
alone to qualify recovery. Do not change user timestamps to avoid this.

## Next isolated checks and stop conditions

The original MySQL, standard XML and multiple-image checks are recorded
[above](#december-17--mysql-compatibility-follow-up). Remaining conditions
apply alongside the next engineering gate.

1. Before requesting a live format decision, specify atomic pair validation
   for every writer, including import, Undo, Restore, rollback and migration.
   Check the base and the owner. Reject dangling or surplus data, bad
   hashes, invalid media and size-limit bypasses before publication.
   Read only slots of the requested, authorized revision. Never fetch
   arbitrary content by hash, follow an earlier revision for missing
   bytes or expose restricted data in previews, caches or exports.
2. Include search, history comparison, edit recovery, older software
   compatibility, operator rollback and backup instructions in the
   behaviour brief. Stop before adding any live slot, writer or conversion
   until the owner approves that brief.

**Separate feature.** A file already on the wiki needs file usage tracking,
version pinning and access checks under FEAT-3c. The embedded PNG experiment
does not implement wiki-file insertion. Neither path requires Cargo.
