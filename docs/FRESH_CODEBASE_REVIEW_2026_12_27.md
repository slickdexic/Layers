# Layers engineering review · December 27, 2026

**Baseline:** integration commit `004f4d0002b88ce50de680374a64916f4553488b`,
manifest 2.0.0-alpha.1, MediaWiki 1.45.3. This independent review advances
SEC-6/7, DATA-1–4, PERF-0–7, UI-1–10 and OPS-2–4. It covers the registered
server/API boundaries, browser rendering, editor state and transfers, reader
controls, accessibility, dependencies, release automation and local operating
environment. Targeted regressions and synthetic browser cases complement source
review. This is a working integration review; release certification still
requires the charter's exact-candidate and owner acceptance gates.

**Local engineering record:** do not publish the detailed unresolved security
findings until the affected paths have been fixed and verified.

The most serious problems are retained legacy file-version access and whole
JSON Import destination races. Large image/cache and PDF-viewer work can also
be repeated unnecessarily. The editor already supplies an extensive toolset,
but keyboard, assistive technology, touch and export controls have meaningful
gaps. Closing these reliability and usability gaps takes priority over adding
unrelated drawing tools.

**Continuation:** The [remaining review repairs](REMAINING_REVIEW_RESULTS_2026_12_27.md)
record the follow-up implementations, controlled measurements and release
gates. The original findings and baseline below retain their review-time dates.

## Findings and priorities

Severity reflects impact and the conditions required for a failure. A source
finding is identified as such until reproduced through its actual entry point.

| ID | Severity and criteria | Finding and evidence | Disposition |
| --- | --- | --- | --- |
| R27-01 | High · SEC-2/6, HIST-6/8, DATA-4 | `ApiLayersInfo`, `LayersDatabase::getLayerSetById`, legacy image parser and render helpers. Explicit global row IDs were matched to the current file title without establishing the stored upload's visibility and identity. Retained rows survive migration/deletion; replacing the file can expose historical layer text or pair old layer geometry with different pixels. The registered API path is source-confirmed after migration; parser paths need independent native verification. | Owner approved exact historical media and fail-closed admission, including ambiguous foreign sources. Native visibility, cache and archived geometry tests required. See the [behaviour brief](FRESH_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md#1-explicit-legacy-layer-set-ids-and-file-versions). Handle details privately until fixed. |
| R27-02 | High · DATA-1/2, HIST-6, FEAT-3a/4 | `ImportExportManager` whole JSON Import accepted arbitrary-sized files, waited for confirmation/`FileReader`, then replaced the editor's current layers. An isolated probe started Import on PDF page 1, switched to page 2, then completed the read. Page 2 was replaced. The parser also changed `A < B > C` to `A  C`, stripped angle-bracket names and silently mapped an unknown type to Rectangle. | Owner approved a destination-bound, size-bounded, atomic, lossless Import with existing valid formats and one Undo step. Use existing transfer admission where possible. [Behaviour brief](FRESH_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md#2-whole-layer-set-json-import-and-destination-changes). |
| R27-03 | High · PERF-4/6, UI-10 | `LayersLightbox.js` zoom path and `PageOwnedViewerAdapter`/`PdfRenderer` can schedule redundant high-resolution PDF rasterization. With a synthetic delayed page source, 16 rapid zoom increments admitted 16 page loads, including six repeat requests at 4,096 pixels. Only the newest paint survives. Actual PDF render time and peak memory were not measured. | Use immediate CSS transforms plus a bounded, supersession-aware raster job for the newest required size. Preserve page navigation and export independently. Qualify with real PDFs and rapid input. |
| R27-04 | High · UI-3/4/5/8/10 | `LayersLightbox.js` keyboard/page-control paths consumed Ctrl/Meta zoom and Ctrl+F, and disabling the active Next button at the final PDF page sent DOM focus to `BODY`. A real headless Chromium DOM probe reproduced the interceptions and focus loss. | Owner approved the [viewer repair](FRESH_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md#3-full-size-viewer-keyboard-and-status). Verify browser magnification, navigation endpoints and assistive-technology output. |
| R27-05 | Medium · SEC-2/3, DATA-1 | `ThumbnailRenderer` constructed typed temporary filenames beside a `tempnam` placeholder, used normal file permissions in shared temporary storage, and built converter arguments before the cleanup `finally`. A failure during preparation could strand image/SVG data. | Corrected using an owner-only per-render staging directory on POSIX, tracked inputs/outputs before writing, checked complete writes and cleanup across preparation and execution. Native converter and privacy replay required. |
| R27-06 | Medium · PERF-4, FEAT-2/3b, HIST-6 | `ImageLayerRenderer` hashed the whole source on every cached lookup using 32-bit djb2. Two distinct valid 1-pixel GIFs with the same hash painted the same pixel under one layer ID. Native headless Edge reproduced identical pixels on the old renderer and distinct intended pixels on the corrected renderer. | Corrected using exact source identity, shared decodes for duplicates, and identity-checked asynchronous callbacks. Cache lookup microbenchmark below. |
| R27-07 | Medium · PERF-3, DATA-3 | `PageOwnedIndexedDBDraftStore::list` opened an unrestricted cursor and read all draft values for the origin before filtering. Large drafts from other editors were unnecessarily traversed at startup. | Corrected using the requested owner-prefix key range. Native IndexedDB probe returned exactly two matching revisions and excluded another owner. No store/schema change. |
| R27-08 | Medium · UI-3/7/10 | `LayersLightbox` reset-zoom had a static accessible name even when the percentage changed. Generic loading/error content lacked status semantics and one image failure was hardcoded in English. Headless DOM probe observed the static name and absent live region. | Owner approved localized zoom, page and status announcements and specific error wording. Manual assistive-technology and RTL acceptance still required. |
| R27-09 | Medium · DATA-3, UI-7 | `ErrorHandler` can schedule an automatic reload after a canvas error even if saving a draft fails, and the helper addresses the legacy draft manager. Page-owned recovery is a different path. Before-unload handling reduces risk but cannot establish a fresh durable backup during pagehide. | Source-confirmed risk; actual data-loss sequence not yet reproduced. Reproduce with deliberately denied draft writes. Propose offering explicit retry/reload only after secure recovery or clear confirmation; preserve the owner's recovery safeguards. |
| R27-10 | Medium · PERF-4, FEAT-1/2, HIST-6 | `CustomShapeRenderer` cache identity omits explicit SVG content, despite persisted SVG being independent of `shapeId`. Synthetic rectangle and circle with the same shape ID, different layer IDs and equal colours shared one cached artwork. The asynchronous callback also paints directly into a captured context before ordered redraw. | Reuse exact sanitized source identity and central redraw; compare pixels, z-order, selection and linked regions across editor/viewer/export. Requires approved visible correction and regression tests. |
| R27-11 | Medium · PERF-4, FEAT-3b | The image cache has 50 entries. A synthetic 51-distinct-source active layer set caused 51, 102 and 153 cumulative image creations across three passes despite the supported 100-layer limit. The exact-source cache repair resolves duplicate work but active-set eviction remains. | Size active-set caching by source and decoded memory; ensure large or offscreen sets remain bounded and no repeated decode/placeholder flicker. Measure realistic images and memory before choosing a limit. |
| R27-12 | Medium · DATA-3, HIST-4 | `DraftManager` legacy startup removes other same-wiki/user expired (24-hour) or unreadable drafts. This is a potential silent loss of recoverable work during ordinary editor startup. | Determine actual legacy retention requirements with the owner and test expired, corrupt and quota-limited storage. Preserve explicit Discard and avoid deleting unrelated drafts as an incidental operation. |
| R27-13 | Medium · UI-3/4/6, FEAT-6 | `LayerText` supports explicit reading order and falls back to spatial ordering. No normal editor authoring control for `readingOrder` was found. Spatial order alone can misread columns, connected steps or branching diagrams. Folder drag/reorder exists but keyboard/click-only transfer between folders remains incomplete. | Add a reading-order inspector and accessible folder destination commands after brief approval. Preserve z-order, grouping, Undo, Save and recovery. |
| R27-14 | Medium · FEAT-3d, UI-6 | The editor `ExportController` supports JPEG, quality and scale internally, while its toolbar routes its image-export action directly to PNG. The approved reader viewer offers PNG/PDF (PDF only on PDF). | Propose an additive author JPEG export action with quality and size choices, retaining the existing one-click PNG and reader format order. Test fidelity and backgrounds. |
| R27-15 | Medium · OPS-3/4, SEC-6 | `scripts/git-stage.js` initially staged the supplied paths, but its per-file fallback enumerated every unstaged repository path after any bulk failure. A narrow command could unexpectedly stage unrelated work or private local artifacts. It could also report success for a persistent invalid pathspec. | Corrected to constrain enumeration, use literal root-relative retry paths, retain documented all-files mode, refuse unsupported option fallback and recheck the original invocation. Four controlled regression tests and a CI step cover it. No actual unrelated files were staged by these tests. |
| R27-16 | Medium · OPS-2/3/4, PERF-0 | The mounted 8080 checkout had stale, dirty test files, version script and budget configuration alongside a current runtime. Its own guards reported false overages (editor 2,278.8/2,199 KB) and one native selection inventory failure. Exact commit snapshot guards passed (2,278.8/2,279 KB), including the 23 release safety tests. | Preserve unrelated local work. Author and qualify against the designated integration worktree; the 8080 publisher manages runtime files. Never claim the mounted checkout's incomplete tests qualify the integration build. |
| R27-17 | Low · OPS-1, DATA-3 | The optional `compat.js` debug read could throw `SecurityError` while loading the editor when browser storage was denied. | Corrected with a narrow optional-read guard. The denied-storage regression passes. |
| R27-18 | Low · UI-2/10 | Viewer close unconditionally cleared the body's inline `overflow`, overriding the skin or another extension's existing scroll policy. A headless Chromium probe confirmed an original per-axis declaration and priority could be lost. | Corrected exact restoration of prior inline values/priorities, including close/reopen during fade. |
| R27-19 | Medium · UI-3/6, OPS-2/4 | Historical UX audit asserts full tool parity and WCAG compliance. The charter still has open UI-3/4/5/8/9/10; several `AccessibilityAudit.test.js` examples build simplified DOM rather than shipped components. | Treat those tests and ratings as historical. Require actual component/browser AX checks, manual keyboard and screen reader use, genuine touch hardware, and owner screenshots before conformance claims. |
| R27-20 | High · SEC-2/6 | The legacy non-ID named foreign-file read fallback in `ApiLayersInfo` can use `findSetSha1`, a title/name/page lookup without stored-hash or deterministic ordering guarantees. A same-title retained local row could be selected for a different current foreign source. Source-confirmed risk. A registered HTTP exploit has not been demonstrated. | Owner approved source-bound named reads and legitimate foreign identifier compatibility in [section 4 of the brief](FRESH_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md#4-named-reads-and-legacy-mutations--owner-approved-december-27). Native acceptance required. |
| R27-21 | Medium · DATA-1/4, SEC-1/2 | Pre-migration legacy Delete/Rename use a hash fallback that can select a named set on a different upload if the current hash has no match. Normal permissions still apply. Shared writes are read-only after migration. Source-confirmed risk. | Owner approved exact current and legitimate foreign source identity for named mutations. Verify current and old retained rows and that refusal leaves unrelated data intact. |
| R27-22 | High · HIST-6, SEC-2, UI-10, FEAT-3d | Legacy explicit numeric row selection was lost between inline render, large-payload fallback, refresh and the full-size viewer. Some paths fetched the unnamed latest set or sent `id:N` as a named set. PDF navigation/export also risked mixing another row's layers or a replacement PDF with the pinned saved page. | Owner approved exact numeric ID propagation and the original authorized PDF with its selected saved-page layers. Preserve existing controls and prove current/archived navigation, refusal, Print and Download independently. |
| R27-23 | High · SEC-2/6, DATA-1/3, FEAT-3d | Pre-migration shared Save and legacy server PDF export/delivery have filename-derived foreign identity paths. A newly written unverified row could become unreadable under the corrected admission policy, and cached legacy export requires its own source check. | Owner approved source-bound legacy Save and export in [section 5 of the brief](FRESH_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md#5-pre-migration-save-and-legacy-server-export--owner-approved-december-27). Preserve drafts, existing rows and all normal exact-source actions. |
| R27-24 | High · SEC-2/6, HIST-6, PERF-2 | Legacy inline cache revocation is a separate boundary from fresh source reads. The temporary explicit-ID guard does not establish retroactive removal of already cached layer HTML, and the registered media-link hook lacks a parser output parameter. Ordinary local named/default inline data also needs full repeated-hash and visibility cache acceptance. | Retain an open release gate. Test cache refresh/suppression and authorized reader results before Beta. Move historical content through a per-request authorized rendition path compatible with MediaWiki's parser cache. |
| R27-25 | Medium · DATA-1/3, HIST-6, SEC-2 | A legacy shared Save request carries no editor-opening upload pin. The new guard proves the server-selected current source at admission and rechecks it during the write, but cannot compare an already-open legacy editor to an upload replaced before its request. Retained cached exports for deleted sets on an unchanged upload also need an explicit retention policy review. | Preserve the current page-owned exact-revision path. Qualify the older shared editor and introduce an approved source token if legacy editing remains supported. Review cached retained-set visibility separately. |

## Code quality and measured performance

- The baseline contained 121,844 handwritten JavaScript lines against a
  reviewed ceiling of 122,017. The editor and several reader modules were
  within fractions of a kilobyte of raw-source limits. Preserve distinct module
  ownership, avoid adding alternate admission/storage paths, and review actual
  source changes and network/paint results instead of treating a line count as
  a performance score.
- The hardened JSON Import shares the existing selection-transfer, client
  validator and image-admission paths. Its extended historical shape and
  property admission still mirrors part of the server schema. A source-parity
  regression checks the admitted property inventory. Review a common schema
  contract for future changes and retain native publication as the authority
  for wiki-specific security and permission decisions.
- A synthetic Node cache microbenchmark made 1,200 warm image lookups using ten
  sources of 200,023 code units. Before/after timings in three runs were
  889/401, 1,260/406 and 1,254/407 ms. This measures lookup work, not frame rate
  or browser paint. The exact-source change also fixes demonstrated pixel identity.
- The December 26 measured K183 baseline met six performance targets and still
  repeated 200,034 inline image bytes on each Layers edit. The owner accepted
  this storage exception for Beta. PERF-7 remains a final-release requirement;
  exact historic access and optional wiki-image references must be preserved.
- Prioritize R27-03, R27-10 and R27-11 before increasing rendering capacity.
  Repeat first-visit and warm paint, interaction frame rate, 100-layer
  server Save/history, and 20-layer-set deferral using the charter benchmarks.
  Existing budgets control source growth and cannot establish those timings.
- Approved repairs measure 122,411 handwritten lines. The editor measures
  2,296.9 KB raw and viewer core 206.7 KB raw. Their reviewed limits become
  2,298 KB and 207 KB. The exact retained-row adapter is in the legacy reader
  module, which measures 132.3 KB under its existing 285 KB limit. A static
  gzip comparison of the same module source files increases the editor by
  5,609 bytes, viewer core by 1,245 bytes and the legacy module by 3,512 bytes.
  Shared rendering decreases by 295 bytes compressed. This is a source
  approximation. The actual ResourceLoader and reference timings remain
  release checks.

## What a professional editor still needs

The existing 17 drawing tools, shape and emoji libraries, rich text, layer
ordering, groups, alignment/distribution, snapping, gradients, undo and redo,
linked layers, page-value fields and native revision history are substantial.
The current 2.0 charter prioritizes completing this workflow on images, whole
PDFs and slides. A world-class experience must first provide predictable
editing, exact source fidelity, safe transfers, complete recovery and control
over keyboard/touch behavior.

| Priority | Proposed refinement within charter | Acceptance |
| --- | --- | --- |
| P1 | Accessible reader/viewer navigation, browser shortcuts, status and exact historical sources (UI-3/4/10, HIST-6). | Keyboard and screen-reader journeys, browser zoom, first/last PDF page, RTL, light/dark, physical phone/tablet and owner screen review. |
| P1 | Atomic Import and recoverable editor failures (DATA-1–3, FEAT-3a/4). | Delayed and invalid inputs preserve work and Redo. Valid replacements Undo once. Crash/denied storage tests preserve recoverable work. |
| P2 | Reading order and accessible folder transfers (UI-3/4/6, FEAT-6). | Independent reading sequence for columns and diagrams, keyboard/tap move to folder, Undo/Redo and Save/reopen. |
| P2 | Author export formats and precision controls (FEAT-3d, UI-6). | JPEG size/quality, existing PNG/PDF and export fidelity. Review unfinished independent text sizing and transform controls against actual author tasks. |
| P2 | Consistent Codex-aligned visual tokens and compact layouts (UI-1/2/5/8/9). | Inspect every real editor/viewer/dialog in Vector, Vector 2022, Minerva where supported, RTL and light/dark at keyboard, desktop and tablet sizes. Owner screen approval. |

Additional collaboration, slide decks, templates, calibrated measurement and
SVG export remain outside the current charter. Record scope separately if the
owner decides to extend 2.0. The approved repair details and exact wording are
in the [behaviour brief](FRESH_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md).

## Dependency and operational review

On December 27 the exact npm lockfile's advisory audit found zero production
vulnerabilities, and 16 moderate development-only entries, zero high or
critical. The three direct advisories concern `glob` and `minimatch` through
Jest and Wikimedia lint dependencies. [Glob advisory](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4),
[minimatch amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249),
[minimatch escaping](https://github.com/advisories/GHSA-c859-jr93-m5j4).
Prefer compatible parent-tool updates and rerun the complete development gates.
Do not force npm's suggested older lint configuration into the release.

The local Composer lock (dev-only) contained 66 packages. Packagist returned
advisory results for all 66. Composer Semver evaluated nine advisory ranges
and found no affected locked version. Direct Composer audit failed certificate
validation; the independent Packagist check retained TLS certificate validation.
The production npm check succeeded using the system trust store. Shipped asset
verification covered 265 ResourceLoader references, 106 fonts, 1,385 symbols,
2,817 emoji, and pinned PDF.js 4.10.38 assets/notices. Package licensing and
dependency advisories remain release-time checks.

Initial 8080 verification reported MediaWiki 1.45.3, manifest 2.0.0-alpha.1,
2,011 expected runtime hashes with zero differences, matching API, checkout
and Special:Version, a completed maintenance receipt, completed page-history
migration, editing enabled and an empty job queue. The exact baseline
3,146-file package had SHA-256
`8a199052f0e8ffe177dd410f64aa7432aeb59f55c0e390b99b529e112b8b9deb`.
The mounted checkout's unrelated test/documentation drift is retained.

The 8080 HTTP guard was independently checked with harmless temporary markers.
Requests for one marker in each of `tmp`, `acceptance` and `.git` returned 403.
A public JavaScript resource returned 200. Only the markers created for this
check were removed.

## Verification ledger

Baseline and corrected-source tests must be distinguished. A full standalone
suite, native source/history and browser acceptance remain separate from
individual code probes. The review uses only the existing 8080 wiki for native
checks and isolated test tables or synthetic offline fixtures. Existing data,
uploads and other MediaWiki versions are outside the review's mutation scope.

### First corrected snapshot

- Exact baseline snapshot with the temporary-file, image cache, initial
  draft discovery and viewer scroll repairs passed 369 JavaScript suites /
  20,139 tests with 93.90% statement, 87.35% branch, 94.92% function and
  95.07% line coverage. Standalone PHP passed 1,766 tests / 4,425 assertions.
  These early tests used the mounted dependency installation, whose 11
  transitive npm paths differed from the exact integration lockfile. The
  canonical integration worktree's installed nonoptional dependency versions
  matched that lockfile. Final combined qualification uses that worktree.
- Exact snapshot release safety checks passed all 23 cases. The new scoped Git
  staging tests passed all four cases. The compatible versions, PHP references,
  parallel lists, atomicity, rate limits, state keys, filename ownership, emoji
  shards, message wiring and asset verification passed at that checkpoint.
- The fresh viewer keyboard/accessibility repair subsequently passed 249
  focused tests, ESLint and Stylelint. Headless Chromium passed an English
  light desktop and a simulated Arabic dark touch profile with zero scoped axe
  violations. It verified endpoint focus, page/zoom names, sustained loading,
  error status, Escape focus return and existing export controls. Real emulated
  two-touch input magnified the visual viewport while viewer zoom stayed at
  125%. Browser chrome magnification and manual screen-reader speech remain
  separate checks. The four synthetic screen captures were shown to the owner.
  The new viewer and Import messages have English strings and translator
  documentation. Existing translations remain in place and other languages
  use MediaWiki's normal fallback until translations are supplied.
- Whole-file Import and related selection, draft, clipboard and image tests
  passed 706 cases in eight suites. Seven surfaces containing 50 layers from
  four canonical revision fixtures imported unchanged. Regressions cover
  malformed data, literal text, file size, delayed confirmation/read/image
  approval, preserved Undo/Redo, destination changes and rollback following
  history failure. The raw file allowance accounts for the app's pretty JSON
  export while the compact payload retains its existing maximum. Native wiki
  link policy, external image authorization, full publication and SVG resource
  admission still require the server's checks. A client Import passing local
  validation cannot establish that a later Save will be accepted.
- The explicit-row article fallback/refresh tests passed 321 cases in three
  suites using the exact locked dependencies. The viewer adapter and existing
  controls passed 354 focused viewer cases. Real headless PDF.js decoded the
  original two-page test PDF from verified bytes, rendered an 800 × 400 plain
  first page and 800 × 1,600 second page with the one saved layer, then refused
  replacement PDF bytes before decode. Explicit legacy PDF viewing fails
  closed if a browser lacks secure-context SHA-1 WebCrypto. The ordinary
  page-owned and named viewer routes remain available. Image decode rechecks
  source identity, but an immutable private rendition route is still needed
  to eliminate a concurrent mutable-title reupload race completely.

### Combined integration checks

- Final PHP regression suite passed 1,780 tests / 4,489 assertions with the
  approved legacy Save/export safeguards. Full PHP syntax/style checks passed.
  The PHP changes include exact-ID and named-source admission, the temporary
  article guard, exact-ID Edit admission, current-source-bound shared Save,
  Delete, Rename and server export/cache delivery, private render staging and
  page-owned safe literal name retention. Native isolated tests are separate.
- Full JavaScript and CSS lint and translation checks passed using the exact
  installed npm lock, with five pre-existing ESLint warnings in unchanged
  files and zero errors. Final raw budgets, i18n key parity and 266-reference
  shipped-asset guard passed. There are 1,267 documented English `layers-`
  messages in this candidate.
- The first full exact-lock JavaScript run had 371 passing suites and six
  assertions in one PDF rate-limit suite that still required ordinary errors
  to have no alert role. This contradicted the approved accessible status
  repair. The assertions now require the original generic error text and one
  alert, preserving the distinct rate-limit message. The targeted replay
  passed 31 tests across three suites. The complete exact-lock replay then
  passed all 372 suites and 20,227 tests. Coverage measured 93.92% statements,
  87.38% branches, 94.96% functions and 95.12% lines.
- Final release safety and developer staging controls passed 23 and 4 tests
  respectively. PHP references, compatibility, atomicity, rate limits, state
  keys, filename ownership, parallel property lists and emoji shards passed.

The approved source-bound legacy operations, safe whole JSON Import, viewer
keyboard/status and exact-row navigation/export changes have passed the local
engineering gates above. The explicit-ID archived article restriction is
temporary. Exact archived inline rendering, shared-cache revocation, mutable
image rendition races, legacy editor-opening source pins, broad client/server
schema parity, PDF zoom rasterization and remaining accessibility/device and
performance acceptance are still open. Do not treat the local checks as final
SEC-6 or 2.0 release certification. Main-wiki publisher and native-test receipts
will be recorded with the integration handoff.
