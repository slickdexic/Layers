# Page-owned Cargo read contract

**2.0 trial · CARGO-1/3/4, SEC-2, OPS-1.** Check the [shared report hold](SHARED_REPORT_UPGRADE.md) before deploying files. Both report projections remain testable. The trial publishes neither to Cargo. Earlier writer results below apply only to the named builds.

Packets M3.1 and M3.2 advance **CARGO-0**, **CARGO-4** and **SEC-2**. This
describes the existing Cargo row arrays and the authorized exact-revision
path for consumers that need the complete identity of a stored layer.
Cargo table storage, query permissions and rebuild behavior have separate
acceptance checks in [Milestone 4](PROJECT_CHARTER.md#31-owner-prioritized-delivery-milestones--october-11-2026).

## Revision and identity

`PageOwnedCargoStore` begins with MediaWiki's parser title and revision
ID. The local December 14 checkpoint (`b23cf628`) reloads that exact revision from the
primary before each projection, even when the parser holds an earlier record. Each saved `layers` slot is a complete snapshot for that owner and
revision. The native owner identity is the page ID. A named set is scoped to
the owner and its canonical file title or standalone slide namespace. Within
that scope, name comparison folds case, whitespace and underscores. A named
PDF set groups its internal pages. Each stored member has a surface ID and
its own `source.page`. The pinned file version lives in the slot's source
timestamp and SHA-1. Layer IDs are unique within a surface. [Stored format](PAGE_OWNED_DOCUMENT_FORMAT.md) · [Set identity](../src/Revision/LayerSetIdentity.php)

The extractor checks for a saved revision belonging to the parser title, the
Layers slot, clear deleted-text flags and page-owned revision scope. A slot on
the exact revision satisfies that scope check even if the owner is outside
current enrollment. If Cargo sets a store origin and the parser has
neither a revision record nor a requested revision ID, it resolves the current
revision for that title. An unresolved explicit revision bypasses this
fallback. A revisionless preview without a Cargo store origin yields no rows.
The candidate reads a valid, publicly visible revision slot. Revisionless Save and table rebuild
contexts can set a Cargo store origin. The origin controls lookup and supplies
no reader authority. [Extractor](../src/Cargo/PageOwnedCargoStore.php)

## Authorized consumption

Use `PageHistoryAccess::read( $owner, $revisionId, $authority, $expectedPageId )`
with the caller's authority, an explicit revision ID, and the page ID when
one is already bound. The reader authorizes `read` on the title, matches the
owning page ID and revision, checks revision text visibility for that
authority, and returns the readable Layers content. Project the members with
`PageDrawingSearchText::surfaces()` and their text with `layerText()`. The
caller keeps the checked page and revision IDs alongside the surface ID,
file and internal page from that same slot. [History reader](../src/Revision/PageHistoryAccess.php) · [Text projection](../src/Revision/PageDrawingSearchText.php)

`PageReadService` uses this boundary and checks source access when delivering
media. Report extraction has a different purpose. It supplies one set of
values for a shared table. On a wiki with general guest read access the
candidate also requires native guest read permission for the owner.
Neither an administrator running a rebuild nor parser options establish
which people can read a report. A guest check cannot certify every
authenticated reader. On a members-only site, losing general guest read
alone does not empty the reports. The candidate still checks the exact
revision and the availability of each pinned upload. Shared report reader
eligibility and previously written or cached results remain open.

On December 1 the
owner approved the following Cargo rule for both row modes. When the result
audience can read the owning revision but cannot access its pinned image or
PDF, keep independently readable layer text and withhold source-identifying
metadata. This includes file and internal page, IDs or labels derived from the
source, and links that identify it. M4 must establish the audience for shared
results and verify stored rows, query responses and cached output through
loss and restoration of access. [Native read contract](PAGE_OWNED_READ_CONTRACT.md) · [Parser dispatch](../src/Cargo/PageOwnedCargoStore.php)

## Existing row fields

Every value in the PHP row arrays is a string. The default `rows()` emits one
row per stored surface, including a surface with no projected text. The
opt-in `layerRows()` emits one row per layer with projected text, a stored link
target, or both. Rows follow stored surface order and, for layer rows, stored
layer order. The extractor uses `''` for missing or ill-typed projected string
fields. Valid snapshots require the stored identifiers, kind and label.

**Local December 14 candidate · CARGO-1/3, SEC-2.** The table below describes
readable pins. When a pin is unavailable, the surface row explicitly blanks
`surface_id`, `surface_label`, `source_file` and `source_page`. The layer
row blanks `layer_set` and `layer`. It drops a link identifying the pin and
omits a row that consequently has neither text nor a target. Retain visible
text and independent links. The owner revision, sibling media and slides
remain intact. These transformations affect the report only.

| Mode | Field | Source and empty value |
| --- | --- | --- |
| Surface | `surface_id` | Stored surface ID. A PDF member and a standalone slide each have their own ID. |
| Surface | `surface_label` | Stored layer-set display name. |
| Surface | `surface_kind` | `image`, `pdf` or `slide`. |
| Surface | `source_file` | Canonical `File:` DB key from the slot, or `''` for a slide. |
| Surface | `source_page` | One-based `source.page` rendered as a decimal string, including `'1'` for an image. A slide uses `''`. |
| Surface | `drawing_text` | Existing Cargo column name for projected layer text. Empty when the surface has no projected text. |
| Layer | `page` | Parser title's unprefixed DB key. MediaWiki supplies the underlying page ID and namespace in the parse context. |
| Layer | `revision` | Exact revision ID as a decimal string. |
| Layer | `layer_set` | Stored surface label. |
| Layer | `kind` | `image`, `pdf` or `slide`. |
| Layer | `layer` | Stored layer ID, local to its surface. |
| Layer | `type` | Stored layer type, such as `text` or `textbox`. |
| Layer | `text` | Projected text for this layer, or `''` for a link-only row. |
| Layer | `link_target` | Stored `link` string, or `''` when absent. Existing link-only rows can include hidden layers. |

The surface row's owner and revision come from the parse context. The layer
row shape omits the source file, source page and surface ID. Two PDF pages or
two files can share a label and layer ID on one owner, producing
indistinguishable rows. For member identity, a consumer needs an authorized
projection of the exact owner revision with its surface IDs. Joining the two
row modes cannot recover that identity. All defined fields are passed explicitly,
including blanks, so Cargo cannot fill them from template parameters. Cargo
uses the declared table fields and `_table` can select the destination. The
parser hook is registered only when Cargo is available. The two extraction
methods also run without Cargo when given an explicit saved revision. [Parser hook](../src/Hooks/WikitextHooks.php) · [Store arguments](../src/Cargo/PageOwnedCargoStore.php)

`PageDrawingSearchText::layerText()` skips a layer's own `visible: false` text.
When a `richText` array is present, its run text is concatenated in order and
used in place of plain `text`, including when the result is empty. The
projection trims each layer's text, discards empty segments and joins the rest
with line breaks. It follows stored layer order and does not consult
`readingOrder` or ancestor visibility. The surface text field contains layer
text. Layer-set names and link targets have their own fields where the row
shape provides them. [Text projection](../src/Revision/PageDrawingSearchText.php)

## Native examples

In `testHistoricalPdfPageTwoKeepsItsTextAndRevision`, the first owner saves
revision A, then revision B. Both contain the two members of `Review` on the
manual PDF and a member also named `Review` on the appendix PDF. A second
owner saves its own `Review` for the same manual. The PDFs have distinct
uploaded file titles. Each member has a layer with ID `note`.

| Owner and revision | File and internal page | Surface ID | Projected text |
| --- | --- | --- | --- |
| First owner, A, read after B exists | Manual, `'2'` | `manual-2` | `Original page two` |
| First owner, B | Manual, `'2'` | `manual-2` | `Revised page two` |
| First owner, A and B | Manual, `'1'` | `manual-1` | `Page one control` |
| First owner, A and B | Appendix, `'2'` | `appendix-2` | `Other file control` |
| Second owner, independent revision | Manual, `'2'` | `manual-2` | `Other owner control` |

The test checks both full row shapes and requires A's ID in the historical
layer rows. The test for slide rows checks blank source fields and newline
preservation. The visible text and link test checks hidden text omission, a
hidden link-only layer and omission of an empty layer. The wrong-owner test
checks refusal in both modes. [Native fixture](../tests/phpunit/core/PageOwnedCargoStoreTest.php) · [Native test setup](NATIVE_REGRESSION_TESTING.md)

## Read-boundary examples

| Native case | Authorized slot read | Cargo parser projection |
| --- | --- | --- |
| Two `Review` members have layer ID `note` and text `Original page two` | `manual-2` and `manual-1` still identify pages 2 and 1 of the same file. The appendix has a separate file title. A second owner has its own page and revision IDs. | The manual's two layer rows are identical. |
| Explicit revision has no slot, is missing, or has suppressed text | An ordinary reader receives `layers-revision-unavailable`. | Both modes return `[]`. Revision B stays current and supplies no substitute rows. |
| Reader has no page-read permission | The exact slot read returns `layers-revision-unavailable`. | The parser user does not define the audience. Denial for the guest on a generally public wiki withholds both kinds of rows at extraction. |
| PDF upload pinned by a readable revision is suppressed | The saved slot remains readable. Exact media resolution omits the suppressed upload and still resolves the independent appendix. | Both modes retain the page-owned text. The candidate withholds the affected pin's identifying fields, including file and internal page. |
| Save or rebuild parse guards | An authorized consumer supplies an explicit revision ID. | With an origin and no parser revision ID, both modes use the current revision. With the same origin, an explicit historical ID yields its own rows and an unresolved explicit ID yields none. A preview with no origin yields none. |

The native tests compare the serialized slot before and after extraction and
visibility checks. The parser-origin test simulates Cargo's context. The
[stock storage check](OPTIONAL_CARGO_ACCEPTANCE.md#december-14--report-writes)
also runs a native Save and actual Cargo population jobs. Previously
stored rows and report delivery need separate evidence.
[Native tests](../tests/phpunit/core/PageOwnedCargoStoreTest.php)

## Qualification record

Verified against the runtime at public baseline `8eb90e6e`. MediaWiki 1.45.3
with Cargo 3.8.5 passed 32 tests and 125 assertions for the Cargo projection
and native history reader. On installed Layers v1.8, MediaWiki 1.44.6 without
Cargo passed eight projection cases and 71 assertions, with two Cargo-only
skips. The no-Cargo workflow suite independently passed 75 tests and 350
assertions for publication, exact reads, source delivery and restoration.

The no-Cargo browser evidence combines the earlier editor Save, search and
Restore actions with a read-only replay of their retained revisions. For an
image, a slide and PDF page 2, each Save or Restore advanced the owning page
once. The restored canvas matched the saved canvas and the removal canvas
differed. The full-size PDF viewer opened on page 2.
[Built-in search acceptance](https://github.com/slickdexic/Layers/blob/2643876239df1054618ff4084f3bd7f869f80e26/docs/BUILT_IN_SEARCH_ACCEPTANCE.md) · [Native Cargo tests](../tests/phpunit/core/PageOwnedCargoStoreTest.php)

The reviewed November 30 development benchmark completed five iterations on
MediaWiki 1.45.3. The warm median image-to-layer paint was 635.45 ms. The
browser took a warm median 28.08 s from Save click through response decoding
and 1.59 s from historical navigation to a visible canvas. Assessing the
one-second server target requires separate server timings. The benchmark
now verifies the full main text and decoded Layers slot before writes and
after restoring the fixture. It also checks the owner and seeded revision
before forwarding the browser Save. It uses the saved revision as a write
base only after a native read confirms its owner and parent. The offline
controls include an intervening edit that leaves the 100-layer set intact.
[Benchmark](../tests/perf/benchmark.spec.js) · [Offline controls](../scripts/tests/benchmark-fixture.test.js)
