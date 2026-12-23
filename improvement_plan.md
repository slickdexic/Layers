# Layers Extension — Improvement Plan

## Layers is a MediaWiki extension — Docker is only the test environment

**Layers is a MediaWiki extension. It is not Docker-based. Docker is used only to host our development/test MediaWiki installation.** Docker, containers, PowerShell, .NET, host supervisors and container orchestration are not Layers runtime architecture, deployment requirements or feature backends. Do not add them as required or optional Layers capabilities.

The container-supervisor direction was an engineering mistake and is **abandoned, not paused**. J35 and the associated container dispatch/recovery milestones are cancelled, not blockers for page history. Earlier prototype code and test records are retained solely as records of abandoned work, not as approved implementation or an optional-backend proposal. Their test counts are not progress toward a deployable MediaWiki feature.

All active work must use MediaWiki extension mechanisms and respect the supported MediaWiki/PHP/database environment and normal media-handler requirements. Revision history, search, Cargo integration and image/PDF/slide support must not depend on this project's test-host setup. This rule overrides every earlier supervisor/container instruction in this document.

> **Current guidance — September 6, 2026:** Layers supports image annotations, PDF annotations and standalone slides as equal content types. Slides are a general-purpose canvas for presentations, diagrams, educational material, infographics, visual documents, dashboards and more. SOPs are one application, not the definition of the product. The agreed foundation priorities remain **page revision history, MediaWiki search, then Cargo query/filter support**. See [the architecture proposal](docs/proposals/CARGO_SEARCH_PAGE_HISTORY.md) for technical context; its SOP examples illustrate one use case rather than restricting scope. Post-1.5.95 fixes are not yet verified/backported to REL1_43; this plan does not announce a release.

**Version:** 2.0.0-alpha.1
**Last updated:** September 10, 2026 — ordered implementation handoff plan

## Current execution plan — September 13, 2026

The [active MediaWiki-native recovery plan](docs/IMPLEMENTATION_HANDOFF_PLAN.md#active-recovery-plan--mediawiki-native-revision-history) is the current task authority. Start lead R01 (native registration/read/lifecycle boundary) and junior J42 (unregistered publish client), then lead R02 (complete slide history/editor/viewer). Gated UI/browser acceptance, image/PDF integration and adoption/release follow. Search and Cargo remain next priorities after history. The plan specifies reusable code, ownership, exact J42 scope and the first user-testing gate. Older task directions below are superseded.

## Implementation assignments

Use the [implementation handoff plan](docs/IMPLEMENTATION_HANDOFF_PLAN.md) for assignments. The supervisor journal now preserves unfinished capacity across process death and blocks competing supervisors. **J34 is lead-reviewed with corrections. An internal recovery coordinator now has scripted-runtime acceptance. Read-only Docker inventory now has live diagnostic evidence. Version 2 durable create/start intent and pending-command recovery guards are implemented. J36 is lead-reviewed with corrections. J37 is lead-reviewed with corrections. The bounded host command runner is implemented with finite acceptance; J38 is accepted with lead test corrections; J39 is accepted with lead assertion corrections; no new junior packet is ready until bounded stream framing and the host dispatcher exist. The internal journaled launch coordinator now has scripted-runtime tests. Local Windows journal/runner invocation now has disposable process-death evidence. Lead next: implement a bounded structured host bridge retaining one PHP journal owner, connect it to a verified runtime adapter and prove actual launch/crash recovery and quiescence handling across crash windows, then private source staging and real rendering. J35 is blocked until the reviewed runtime interface and harness exist.** See the [delivery contract](docs/PAGE_OWNED_ASSET_DELIVERY_DESIGN.md). Production history remains gated.

## Product improvement roadmap

Status: recommendations, not implemented-feature claims or delivery commitments. This roadmap supersedes the ordering in the historical backlog below. Existing capabilities should be improved or completed where appropriate, rather than reintroduced under new names. Current defects and evidence remain in [known issues](docs/KNOWN_ISSUES.md) and [the codebase review](codebase_review.md).

The direction is a dependable, searchable and reusable visual-content system for MediaWiki. Preserve quick annotation and freeform creativity while offering stronger document publishing where needed. Templates, structured fields and approval workflows should be optional; a user creating an illustration or presentation should not have to adopt an SOP workflow.

### Active implementation: page-owned history (H1/H2 complete internally; H3 in progress)

The core persistence proof is implemented and tested against MediaWiki 1.45.3: genuine Layers-slot revisions, exact historical reads/restoration, stale-base and commit-time race rejection, no-op behavior and combined main/Layers saves. See [the implementation contract](docs/PAGE_OWNED_HISTORY_IMPLEMENTATION.md) for milestone gates and evidence. This is an internal primitive, not a user-facing history feature: H2 now supplies an internal versioned document model, strict validation and canonical snapshots, with direct core-save rejection tests. See the [format contract](docs/PAGE_OWNED_DOCUMENT_FORMAT.md). H3a now adds tested owner edit/create authorization and exact historical snapshot access with visibility checks. H3b now validates exact accessible local source versions, with a real archived-image regression test. H3c connects these gates in an internal publication service with final permission rechecks and genuine revision tests. The H3d request boundary now has core-dispatcher tests for POST/CSRF, limits and safe errors; it remains unregistered. Remaining H3d work is alternate-path admission and controlled enablement. Production registration, HTTP/browser acceptance, revision-aware viewers and adoption remain pending. General-purpose slides, images and PDFs remain equal participants.

### Active implementation: R6.08 — strict save payload containers

Selected as the first bounded stabilization task before the larger history architecture. Implemented the shared decoder guard and production-path regression tests for image, PDF and standalone-slide saves. See [save payload contract and implementation record](docs/SAVE_PAYLOAD_CONTRACT.md) for accepted formats, errors, evidence, compatibility and remaining scope. The full standalone PHP suite passed (802 tests, 1,878 assertions, one skipped); live-wiki integration and LTS backports remain unverified. This does not complete the revision-history milestone.

### 1. Trustworthy saving and page revision history

- Bind published Layers documents to an owning wiki page and write their content through real page revisions. Make adoption of existing shared sets explicit and provide migration/rollback tooling.
- Save all edited surfaces belonging to one owner-page editing session together. Publish nothing if that revision write fails; derived indexes and caches must be rebuildable.
- Detect stale edits before overwriting another contributor's work, preserve both versions, and offer a useful conflict comparison.
- Make historical viewing, undo and restoration resolve the corresponding annotations, canvas settings and background asset versions. Never silently substitute current content for a missing historical asset.
- Add readable change summaries, text/property differences and visual comparison through side-by-side or overlaid views.
- Support copied reusable content and references pinned to a published revision. Clearly identify live references: they cannot guarantee that every change appears in the consuming page's own history.

MediaWiki multi-content revisions are the proposed storage foundation, not a substitute for testing permissions, old revisions, suppression, deletion, restoration and export. [MediaWiki MCR documentation](https://www.mediawiki.org/wiki/Multi-Content_Revisions)

Acceptance: a published visual change has a corresponding owner-page revision; restoring a revision restores its content across images, PDFs and standalone slides.

### 2. Searchable text and an accessible text view

- Build one ordered text extractor for textboxes, callouts and other textual annotations, reusable by search, accessibility, export and Cargo.
- Search should find words present only in the visual content, show useful excerpts and link to the matching slide/image/document page and annotation.
- Provide a text view with author-defined reading order, headings and descriptions. Drawing stack order is not necessarily reading order.
- Preserve Unicode and rich-text word order; test identifiers, multilingual content and backend-specific search limitations.
- Index the current published content, excluding private drafts and suppressed content. Verify full reindexing and deletion, not just incremental updates.

Acceptance examples: find a presentation by text in one slide, a diagram by an equipment label, or an annotated PDF by a callout. Search must work on the supported MediaWiki backend without requiring Cargo.

### 3. A simpler editor with advanced capability available

| Area | Proposed improvement |
| --- | --- |
| Toolbar | Compact everyday tools with advanced tools grouped by purpose |
| Properties | Contextual controls for the selected object; common settings immediately available |
| Navigation | Thumbnails for slide collections and document pages, with dirty/error indicators |
| Save feedback | Distinguish unsaved work, recovered/saved drafts and published content |
| Text editing | Predictable wrapping, direct editing and visible overflow warnings |
| Layer panel | Improve text/name/type filtering, object isolation and discovery of hidden/locked objects |
| Commands | Searchable action menu for alignment, export and other less visible operations |
| Starting content | Offer blank canvas, text, image or template without forcing a document type |

Preserve zoom, working position and selection where appropriate during navigation. Test keyboard and touch interactions, focus handling and assistive-technology behavior rather than claiming accessibility from ARIA attributes alone.

### 4. General-purpose slides and reusable design

Slides should support individual freeform canvases and coherent collections. Their design must accommodate presentations, explanatory diagrams, lesson material, posters, infographics, planning boards and visual procedures equally.

- Ordered collections with duplicate, drag-to-reorder, thumbnails, contents and direct links.
- Presentation playback and reader navigation, alongside ordinary inline wiki embedding.
- Shared layouts, typography, backgrounds, headers/footers and optional numbering across a collection.
- Templates for varied uses: title/content slides, comparisons, diagrams, posters, timelines and instructions. Blank-canvas creation remains first-class.
- Reusable visual components, with an explicit choice between copying and referencing a specific published version.
- Consistent printing/export of a collection and application of layout changes across selected slides.
- Keep geometry and text editable; make cross-canvas JSON transfer easier and explain how different dimensions are handled.

Corporate branding and instruction templates are useful optional applications, not mandatory slide structure. Shared components must not silently alter revision-pinned publications.

### 5. Optional structured content and validation

Allow authors to attach meaning to annotations without replacing ordinary freeform text. Possible roles include title, caption, label, reference, equipment identifier, measurement, warning and instruction. A measurement could hold a value, unit and tolerance instead of only a formatted string.

Use this structure for useful authoring checks: missing units, duplicate numbering, overflowing text, broken references and missing descriptions. Provide optional document-type checks rather than enforcing procedure rules on every canvas. Keep visual stack order, reading order and any step sequence distinct.

### 6. Cargo queries and reviewed field bindings

First expose published annotation records: owning page, revision, surface identifier, layer ID, text, type and optional tags or structured fields. Support query/filter use cases such as finding diagrams mentioning an asset, presentations about a topic, or visual instructions containing a particular criterion. Derived tables need a rebuild and retry process.

Second allow textboxes/callouts to display selected Cargo fields. In revision-controlled publishing, snapshot the resolved value at publication; subsequent source changes should offer an update for review. Explicit live-data mode can serve dashboards, but must be visibly distinguished from a pinned historical document. Historical viewing must never execute today's query and present its result as yesterday's content.

Cargo supplies storage/query facilities; Layers still needs a deliberate adapter and permission-safe indexing policy. [Cargo storage](https://www.mediawiki.org/wiki/Extension:Cargo/Storing_data), [Cargo queries](https://www.mediawiki.org/wiki/Extension:Cargo/Querying_data)

### 7. Safe drafts, comments and collaboration

- Recoverable drafts with clear author, target document and timestamps; reliable cleanup after save/discard.
- Advisory notices when another contributor is editing, followed by conflict protection at save time.
- Comments anchored to an annotation and revision so their context survives later edits.
- Optional draft/publish separation and review/approval of an exact revision.
- Evaluate live co-editing after reliable asynchronous collaboration; do not let it delay safe saving and useful review.

An illustration, classroom diagram or informal presentation should remain easy to publish without an approval process. Controlled documents can opt into stricter workflows once the revision foundation exists.

### 8. Reliable exports and portable content

- Fix omitted-page/overlay failures first. An export must faithfully represent its selected revision or clearly report failure/limitations.
- Establish a shared rendering contract and visual fixtures for text, fonts, backgrounds, transparency, rotation and effects across editor, viewer and export.
- Add collection titles, optional revision metadata and page numbering for document exports.
- Offer a portable package of structured Layers content and required assets, building on existing JSON transfer.
- Consider archival renditions with versioned assets/fonts where long-term appearance matters. Retaining structured data alone does not guarantee identical future pixels.

### 9. Performance guided by representative measurements

| Workload | Measure |
| --- | --- |
| Small annotated image | Viewer startup and resource transfer |
| Text-heavy standalone slide | Typing latency and redraw time |
| Complex diagram | Selection, dragging, hit testing and memory |
| Long presentation or annotated document | Navigation latency and memory accumulation |
| Article with many canvases | Initial load and off-screen work |

Investigate optional-library loading, lazy initialization of off-screen canvases, caches keyed by immutable revision, selective redraws and suitable background-worker tasks. Establish budgets from measured baselines and compare before/after on representative devices. Do not promise speedups from code size or refactoring alone; preserve correctness when removing reloads or changing asynchronous work.

### 10. Engineering, security and documentation quality

- Version the document format and provide explicit migrations and rollback paths.
- Consolidate inconsistent name, dimension, permission and save rules across entry points.
- Prioritize real-workflow browser tests for all three content types, alongside focused unit/integration checks.
- Exercise interrupted saves, stale responses, concurrent edits, failed exports and asset permission changes.
- Audit shipped assets, including vendored dependencies, rather than only production package declarations.
- Add administrator diagnostics for failed jobs, indexing, cache/export status and actionable errors without exposing private content.
- Verify documentation examples against real parser/API/UI behavior. Link/version checks do not establish prose accuracy; preserve dated historical reports and maintain an evidence log for current claims.
- Improve subsystems incrementally with migration and rollback support instead of undertaking a wholesale rewrite.

### Delivery sequence and acceptance milestones

Stabilization precedes architectural expansion. The agreed major-feature order remains **history → search → Cargo**; bounded UI and accessibility improvements can accompany these stages without delaying them.

| Stage | Outcome |
| --- | --- |
| Stabilize | Resolve remaining save, validation, authorization, draft and export defects |
| Trust | Page-owned revisions, historical rendering and conflict protection |
| Discover | Search, text view, reading order and direct annotation links |
| Integrate | Queryable Cargo records, then reviewed bindings and explicit live-data semantics |
| Author | Broader slide collections, templates, reusable components and editor refinements |
| Collaborate | Revision-bound comments and optional review/approval workflows |

The first end-to-end foundation milestone should prove editing, a genuine page revision, text search, comparison, restoration and accurate export. Exercise it with a standalone presentation/diagram, an annotated image and a multi-page PDF; include a slide-based SOP as an additional controlled-document scenario. No single example should become the only acceptance fixture or dictate the universal canvas model.

## Historical backlog and review snapshots

The dated material below is retained for evidence and continuity. Its ranking, counts and statements such as “current” apply to their original dates, not to the roadmap above. Revalidate an older finding before implementation; do not treat an old completed label as proof of present behavior.

> ## 🎯 What is actually worth doing next (September 2, 2026)
>
> Ordered by value, not by how long the item has been sitting in this file.
> Everything here has been re-verified against the current tree; two entries
> that had been carried as open for weeks turned out to be already fixed or
> simply wrong, so treat the older sections below with the same suspicion.
>
> | Rank | Item | Effort | Why it earns the slot |
> |------|------|--------|----------------------|
> | 1 | **R4.12 / R2.20 — replace 21 native dialogs** | M | Now the largest remaining UX and WCAG gap. Native dialogs block the main thread, cannot be themed, and are announced inconsistently. Verifying R4.60 stage 2 walked straight into one: draft recovery is a `window.confirm()`, which stopped a scripted browser session dead. `DialogManager.showConfirmDialog()` already exists and is used in the same files. |
> | 2 | **R3.06 — `REL1_43` unit suite has 110 failures** | M | A maintained LTS branch that real wikis run has a red suite, so nothing on it is verified. Either repair the harness stubs (the failures look like stale stubs, not product defects) or stop describing the branch as supported. Leaving it red while claiming support is the dishonest option. |
> | 3 | **R4.62 — editor lazy-loading, stage 2** | M | `ext.layers.editor` sits at 93% of its ResourceLoader budget. Separately, `ext.layers` reached **96%** (274.1 KB of 285.0 KB) after R5.01, so the viewer module now has little headroom either — the next feature there will need the budget raised or the module split. |
> | 4 | **R4.63 — `getPagesWithLayers()` counts empty sets** | S | It selects any page with a row in `layer_sets`, so a page whose layers are all deleted and saved is flagged as annotated forever, and the navigator tooltip lies about where the annotations are. Pre-existing; surfaced while verifying R4.60 stage 2. The cheap correct fix is probably a layer-count column, since decoding one JSON blob per annotated page on every editor load is not cheap for a long PDF. |
> | 5 | **Metric drift gating** | S | v1.5.92 made release *dates* build-breaking (`update-version.js --check`, run in CI). Test counts and coverage in the four current-state docs are still ungated, and they had drifted by 24 PHPUnit tests and two coverage figures before September 2. A cross-document consistency check would catch the exact shape that drift took. |
>
> **Done since this list was written.** R5.01 (file-name extraction consolidated
> into `UrlParser`, with `check:filenames` gating a fourth copy), R5.02 (the
> viewer shows the server raster immediately instead of waiting up to 30 seconds
> for a pdf.js render that may never arrive — 32s to 0.8s on the PDF that
> reproduced it), and **R4.60 stage 1** (page turns happen in place; see below).
>
> **R4.60 stage 1 also produced the sharpest lesson of the week, and the suite
> did not produce it.** Removing the reload immediately exposed a bug that had
> been in the Next/Previous buttons since they were written: both handlers
> closed over the page number captured when the toolbar was built, so Next
> always meant "page 1 + 1". Nobody could see it while every page turn rebuilt
> the toolbar with a fresh value. The owner found it in the first minutes of
> using the faster build; 14,270 tests did not, because none of them touched
> the page navigation group.
>
> Two things generalise. Making something faster can delete an accidental
> state reset that a latent bug was relying on, so the risk of a
> reload-removal is not only in the new code path. And the diagnosis came from
> measurement, not reading: the API returned `pageCount=11` on every page and
> driving `navigateToPage()` directly walked the pages correctly, which
> isolated the fault to the click path in one step.
>
> **Stage 2 then did it again, and this time the suite was written first.**
> 14,283 tests passed, including twelve new ones written specifically for the
> buffer, and driving the editor against a live wiki still found that returning
> to an edited page left a copy in the buffer *and* put it on the canvas, so
> Save wrote that page twice — two revisions, the older one stale. Every unit
> test had exercised "edit page A, leave, save"; none had exercised "edit page
> A, leave, come back, save", because the round trip is the thing a person does
> and not the thing an invariant suggests. That is now the third defect in a row
> found by driving rather than reading, and the second found *after* a green
> suite. Budget the browser time; it is not optional.
>
> **R5.02 is also a caution about this file.** As first written it claimed the
> per-page render had no timeout. It has one, and the guard works; the probe had
> simply stopped one second short of the recovery. That is the third entry in
> two days to survive only until it was measured, after R4.11 and R2.24. All
> three were written from reading the code.
>
> **Not recommended.** R2.23 (SVG validation is a blacklist rather than a
> well-formedness parse) stays open deliberately: `validateSvgString()` requires
> the value to begin with `<svg`, which makes `<!DOCTYPE>` and `<!ENTITY>`
> unreachable, so there is no XXE surface. Replacing it with `DOMDocument`
> trades a known, narrow limitation for that parser's own XXE footguns.
>
> **Method note, because it earned its place.** Every defect found on
> September 2 — R2.12, the gallery prefix bug, the lightbox PDF failure, the
> toolbar contrast failure — came from *exercising* the product against a live
> wiki, not from reading it, and three of them were invisible to a suite of
> 14,233 passing tests. Two of the four were found only because a change was
> A/B'd before and after rather than merely verified after. Budget review time
> for driving the thing.

---

## 🔴 R4 — Findings from the August 31, 2026 full critical review

> **Remediated in v1.5.86.** All of Priority 1, both design items carrying
> user-visible defects, and both proposed gates are done; see
> `codebase_review.md` §"Remediation status — v1.5.86" for the evidence,
> including a correction to R4.10 (the finding was right that the limits were
> a mess and wrong about why) and four further defects found by running the
> editor rather than reading it. Remaining work is R4.11 and R4.60 below.
>
> | # | Item | Effort | Status |
> |---|------|--------|--------|
> | **R4.60** | **In-place page switching.** **Done.** Stage 1 (v1.5.94) stopped reloading the document on a page turn; the raster URL was already in the `layersinfo` response and the editor was discarding it. Stage 2 (v1.5.95) removed the Save/Discard/Cancel prompt from navigation entirely: unsaved work for pages the reader has left is held in `PageBuffer`, one Save writes every changed page sequentially, and the exit and tab-close guards became document-level so pages edited earlier cannot be discarded in silence. Between them the two stages exposed three defects invisible to the suite — the Next-button stale closure, the double save on a revisited page, and the page-level exit guard. | L | ✅ Done (v1.5.95) |
> | **R4.63** | **`getPagesWithLayers()` counts pages with empty layer sets.** The query selects any page with a row in `layer_sets`, so a page whose layers are all deleted and saved stays marked as annotated, and the navigator tooltip points at pages with nothing on them. Pre-existing; found while verifying R4.60 stage 2. Decoding the latest blob per annotated page on every editor load is too expensive for a long PDF, so this probably wants a stored layer count. | S | 🔲 Open |
> | **R4.61** | **`customShape` server-side rendering.** Closed in v1.5.88, completing R2.1.5 — all 17 layer types now draw server-side. Two routes: raw `path`/`paths` data via ImageMagick `-draw path` (preferred; the data is character-whitelisted, a provable safety property), and whole `svg` documents via the wiki's own `$wgSVGConverter` (no new exposure class — every wiki accepting SVG uploads already runs it over untrusted input; `<!DOCTYPE>`/`<!ENTITY>` refused). Path *extraction* was designed and then rejected on measurement: only 8% of the 1,385 shapes are plain paths, so it would have misplaced 92% of them. | M | ✅ Done (v1.5.88) |
> | **R4.62** | **Editor lazy-loading, second stage.** v1.5.87 stopped shipping `ext.layers.editor` on File: pages entirely. Within the editor document itself the bundle is still ~1 MB parsed; the shape library and emoji picker are already separate modules, but the preset system, slide controller and PDF viewer could also be deferred until first use. | M | 🔲 Open |
>
> Reviewed `main` @ `6d34f8c9` (v1.5.85, clean tree). **All fast gates were
> green** (`check:i18n`, `check:parallel`, `check:mw-compat`,
> `check:bundlesize`) and every item below was still present. Hygiene metrics
> were also clean (0 TODO/FIXME/HACK, 0 empty `catch` blocks, phpcs clean).
>
> Triggered by an owner report about multi-page PDF editing. The report was
> accurate and turned out to sit on top of a structural gap: `ls_page` was
> added to the schema and threaded through the API, but the **editor** was
> never given a document concept. Items R4.01–R4.08 are that one story.
>
> ### Priority 1 — Correctness / data loss (do these first, in this order)
>
> | # | Item | Effort | Status |
> |---|------|--------|--------|
> | **R4.01** | **`LayersEditor.hasUnsavedChanges()` reads `stateManager.get('hasUnsavedChanges')`, a key `StateManager` never declares and `markDirty()` never writes — so it has always returned `false` during normal editing.** Four guards are dead: PDF page navigation, both named-set switch paths, and the Save button's `has-changes` indicator. Fix by collapsing onto the single live `isDirty` flag (`cancel()` and `beforeunload` already use it) and deleting the phantom key everywhere. Add a test that *drives* an edit and then asserts the guard, rather than stubbing the getter. | S | ✅ Done |
> | **R4.02** | **`DraftManager.getStorageKey()` is scoped by user + filename + set name but not by `page`**, so PDF pages share one autosave slot. Editing page 2 destroys page 1's draft; navigating to page 2 restores page 1's layers onto it. This is the owner-reported bug. `APIManager` already does this correctly (`:p${page}` suffix) — mirror it. Also make `navigateToPage()` call `clearDraft()` when the user chooses to discard. | S | ✅ Done |
> | **R4.03** | **`FreshnessChecker.getStorageKey()` omits `page` as well**, and unlike the in-memory cache its `sessionStorage` entries survive the reload that page navigation performs. Additionally, `APIManager.clearFreshnessCache()` re-implements the key format by hand (`'layers-fresh-'` hardcoded) instead of calling `getStorageKey()`. Add `page`, and delete the duplicate by exporting the key builder. | S | ✅ Done |
> | **R4.05** | **`layersdelete` / `layersrename` silently operate on the current page only.** Deleting set `notes` from page 1 of a 40-page PDF leaves 39 copies; renaming leaves the document with two different names for the same set depending on which page you are viewing. Add an explicit `allpages` parameter (default off, so the wire contract does not change) and make the editor UI ask "this page / whole document" for both operations. | M | ✅ Done |
> | **R4.06** | **`ApiLayersExport` omits the `$page` argument to `SetNameResolver::resolve()`**, which defaults to 1, so an unnamed export of a PDF whose page 1 has no layers produces an unannotated PDF with `success: 1`. Resolve the name from the first page that *has* a set, or across all pages. | S | ✅ Done |
> | **R4.10** | **Three of six rate-limit buckets ship no defaults.** `editlayers-delete`, `editlayers-rename` and `editlayers-info` are enforced in code but absent from `extension.json`, so `pingLimiter` reports "not limited" on every default install. `editlayers-info` is the exposed one: `read`-only, enumerates every layer set on a file, and does a user-name join. R2.1.1 fixed this for three buckets and left three behind. | S | ✅ Done |
>
> ### Priority 2 — Design: give the editor a document model
>
> | # | Item | Effort | Status |
> |---|------|--------|--------|
> | **R4.04** | **Page navigation is a full document reload (`window.location.href`), and "Save" silently means "save this page".** Consequences: no document-level save, the undo stack is destroyed at every page boundary, the page navigator shows no per-page dirty or has-layers state, and each page turn re-downloads ~2 MB of editor source. Target state: navigate in-place (fetch the page raster + that page's set, swap the canvas), keep a per-page dirty map, offer "Save page" and "Save all", and mark annotated/dirty pages in the navigator. Prerequisite: R4.01 and R4.02. | L | 🟡 Partial |
> | **R4.07** | `navigateToPage()` carries `setname` to the target page, where that page-scoped set usually does not exist. Result is a blank canvas with the selector still naming a missing set — which is the blank that R4.02 then fills with the previous page's layers. Decide the intended semantics (a document-level set name that materialises per page vs. strictly page-local sets) and make the selector reflect reality. | M | 🟡 Partial |
> | **R4.12** | Replace `window.confirm`/`alert`/`prompt` in the destructive paths (22 sites across 10 modules). This is now blocking rather than cosmetic: R4.04 needs a three-action **Save / Discard / Cancel** dialog on page navigation, and a native `confirm()` cannot express it. `DialogManager.showConfirmDialog()` already exists and is used elsewhere in the same files. Carried over from R2.2.10. | M | 🟡 Partial |
>
> ### Priority 3 — Smaller correctness and hygiene
>
> | # | Item | Effort | Status |
> |---|------|--------|--------|
> | **R4.08** | `WikitextHooks::onImageBeforeProduceHTML()` declares `$page` and discards it; `LayerInjector::injectIntoAttributes()` has no `$page` parameter, so the full-size/linked-image path always renders page 1's layers. The **thumbnail** path is correct (`ThumbnailProcessor` passes `$page`), which makes this an inconsistency rather than a uniform failure — and therefore harder to diagnose. Same blindness at `LayerInjector.php:262-264` and four sites in `ImageLinkProcessor.php`. | M | ✅ Done |
> | **R4.11** | `APIManager._setCache()` was reported as evicting FIFO while the code and docs call it LRU. **Re-checked September 2, 2026: not a defect.** Both `_getCached()` and `APICacheManager.getCached()` delete and re-insert on read, so evicting `keys().next().value` removes the least *recently used* entry, exactly as documented. The original finding was wrong; no change made. | S | ❌ Retracted |
> | **R4.13** | `DraftManager.recoverDraft()` stores `draft.setName` but never checks it against the currently-loaded set before applying the draft. The field was clearly written as a safety check; wire it up. | S | ✅ Done |
>
> ### Priority 4 — New gates (this review's findings are all "missing dimension" defects)
>
> | # | Item | Rationale | Status |
> |---|------|-----------|--------|
> | **R4.50** | Extend `check-parallel-lists.js` with a **"must be page-scoped"** group: `DraftManager.getStorageKey()`, `FreshnessChecker.getStorageKey()`, `APIManager.buildCacheKey()`, `LayerInjector::injectIntoAttributes()`, and every `SetNameResolver::resolve()`/`latestName()` call site. Four of this review's findings are one missing parameter each; nothing can catch that today because there is no declared list to compare against. | Would have caught R4.02, R4.03, R4.06, R4.08 | ✅ Done |
> | **R4.51** | Gate `RateLimiter::checkRateLimit( $user, '<action>' )` call sites in `src/` against the `RateLimits` keys in `extension.json`, failing on any bucket enforced in code but not shipped with a default. | Would have caught R4.10, and R2.1.1 before it | ✅ Done |
> | **R4.52** | Gate against reads of `stateManager.get('<key>')` for keys absent from `StateManager`'s initial state. R4.01 is a typo-class defect that survived 14,199 tests and 95% coverage because the tests stub the getter. | Would have caught R4.01 | ✅ Done |
>
> **Gate blind spot, recorded for the next reviewer.** Every existing gate
> compares a declared list to a declared list, and is very good at catching
> drift between two things that both exist. Every R4.A finding is instead a
> *missing dimension* — `page` absent from a key, a signature, or a UI
> concept — for which there is no second list to compare against. R4.50 is the
> direct remedy.

> ## ✅ R3.01 — P0 resolved: LTS security backport (August 6, 2026)
>
> **`REL1_43` → `1.5.68-REL1_43`.** Security-only backport of the six defects
> below, all fixed on `main` between v1.5.68 and v1.5.83 and never carried over,
> so the branch `README.md` recommends for MediaWiki 1.43 was still shipping
> them. Verified against `origin/REL1_43` before the work started.
>
> | Defect | Backported |
> |---|---|
> | Layer writes bypassed page/namespace/cascading protection and blocks | ✅ `requireTitleEditPermission()` on save, rename, delete |
> | Exported PDFs world-readable at a permanent `$wgUploadPath` URL, bypassing `read` | ✅ `RenderCache` + unlisted `Special:LayersExport` |
> | `layerspdfexport` a token-less GET driving ImageMagick | ✅ POST + CSRF |
> | All rate limits inert (no shipped defaults) | ✅ `RateLimits` in `extension.json` |
> | Deleted files' renders stayed retrievable | ✅ purge on `FileDeleteComplete` |
> | `endAtomic()` in catch committing partial writes (4 sites) | ✅ `ATOMIC_CANCELABLE` + `cancelAtomic()` |
>
> One extra defect was found and fixed during the backport:
> `TextSanitizer::sanitizeText()` used `strip_tags()`, which removes `<script>`
> tags but leaves the script *body* as literal text. `main` had gained
> `removeScriptBlocks()`; `REL1_43` had not.
>
> **Verification:** 11,893 Jest tests pass; eslint/stylelint/banana clean; phpcs
> 0 errors. The branch's unit suite has **110 pre-existing failures** which this
> work did not change — the failure set was captured before and after and is
> identical, minus one that the `TextSanitizer` fix repaired. Those 110 are a
> separate problem (R3.06) caused by CI never having run on this branch.
>
> **`REL1_39`: deliberately not backported.** MediaWiki 1.39 reached end-of-life
> on December 31, 2025 and the maintainer's call is that it no longer warrants
> engineering effort. Rather than leave a recommendation we cannot stand behind,
> `README.md` and `wiki/Installation.md` now state plainly that the branch is
> **unmaintained and receives no fixes, including security fixes**.
>
> ### R3.02–R3.07
>
> | # | Item | Status |
> |---|------|--------|
> | R3.02 | `lint.yml` ran `phpcs … \|\| true`, so the style gate could never fail the build. Now fails on errors, still tolerates the 2 known stub warnings. Applied to `main` and `REL1_43`. | ✅ Done |
> | R3.03 | `npm audit`/`composer audit` results were discarded with `\|\| true` — scanned for and then thrown away. Shipped (non-dev) dependencies now fail on high/critical; dev advisories go to the job summary. | ✅ Done |
> | R3.04 | `WikitextHooksTest` asserted against a **local copy** of the production regex, so it kept passing while production drifted. It now calls `onParserBeforeInternalParse()` directly, with two cases that would have passed vacuously before. | ✅ Done |
> | R3.05 | CI ran only against `main`. Now also runs on PRs targeting `REL1_43`/`REL1_39`, on both branches' workflow files. This is why R3.06 was invisible. | ✅ Done |
> | R3.06 | **`REL1_43`'s PHPUnit suite has 110 pre-existing failures** (75 errors, 35 failures), untouched by the security backport. Largely stale test-harness stubs rather than product defects, but they need triage now that CI will surface them. | 🔲 Open |
> | R3.07 | Added to `docs/DOCUMENTATION_UPDATE_GUIDE.md`: a security fix on `main` is not done until it is backported to the supported LTS branch or the decision not to is written down. R3.01 existed because nothing enforced this. | ✅ Done |

> ## 🔴 R2 — Findings from the August 6, 2026 full critical review
>
> Reviewed `main` @ `9eb08223` (v1.5.82, clean tree). Every item was reproduced
> against source with a file path and line number; see `codebase_review.md` §R2
> for the evidence. **All five gates were green** (177 Jest suites / 14,178
> tests, `check:i18n`, `check:mw-compat`, `check:phprefs`, `check:bundlesize`)
> and every item below was still present.
>
> **Status as of v1.5.84: all of Priority 1, all of Priority 2 except
> R2.20, three of Priority 3, and both gates (R2.50/R2.51) are done.**
>
> **Read R2.50 first.** Three of the five HIGH findings are *the same failure
> mode*: a v1.5.80 fix that was written correctly once and never applied to the
> other structurally identical call sites, with no gate added to catch that.
> Fixing R2.01–R2.05 without adding R2.50/R2.51 guarantees a third review that
> opens with this same paragraph. Both gates are now in `npm test`, and
> `check:atomicity` immediately found a **fourth** `endAtomic()`-in-catch that
> this review had missed (`LayersSchemaManager.php:639`) — which is the whole
> argument for gates over documentation in one data point.
>
> ### Priority 1 — HIGH (security / data integrity / silent data loss)
>
> | # | Item | Where | Status |
> |---|------|-------|--------|
> | R2.01 | Ship `$wgRateLimits` defaults in `extension.json` (`"RateLimits"` + `"merge_strategy": "array_plus_2d"`) for `editlayers-save`, `-render`, `-list`. Without them **all three** `RateLimiter::checkRateLimit()` call sites are no-ops on a default install. | `extension.json` | ✅ Done (v1.5.83) |
> | R2.02 | Make `layerspdfexport` `mustBePosted()` + `needsToken() === 'csrf'`. It is currently a token-less GET that runs up to 200 ImageMagick invocations and writes a PDF to disk — CSRF-triggerable from any external page via `<img src=…>`. | `Api/ApiLayersExport.php:417-429` | ✅ Done (v1.5.83) |
> | R2.03 | Apply the R1.09 atomicity fix to the two call sites it missed: `startAtomic( …, ATOMIC_CANCELABLE )` + `cancelAtomic()` in the catch. Both currently commit partial writes while reporting failure to the user. | `LayersDatabase.php:879,908-911` (`deleteNamedSet`), `:998,1036-1039` (`renameNamedSet`) | ✅ Done (v1.5.83) — **three** sites, not two; `LayersSchemaManager.php:639` was found by R2.51 |
> | R2.04 | Normalise the render-artefact key so foreign (`foreign_<sha1>`) files pass every guard. Today `purgeBySha1()`, `ARTEFACT_PATTERN` and `SpecialLayersExport` all reject that shape, so R1.04/R1.05 **do not apply to Commons files at all** and PDF export of any Commons image 404s after doing the work. | `Utility/RenderCache.php:45,129`, `SpecialPages/SpecialLayersExport.php:98`, `Utility/ForeignFileHelper.php:74` | ✅ Done (v1.5.83) — `RenderCache::artefactKey()` |
> | R2.05 | Collapse the four different `getFileSha1()` call conventions onto one. | `Utility/ForeignFileHelper.php` | ✅ Done (v1.5.83) — normalised inside `getFileSha1()`. Note: the three inputs happened to agree already, because `File::getName()` returns the DB key; the fix makes that guaranteed rather than incidental. |
> | R2.06 | Purge pages that **embed** the file, not just the File page. `CacheInvalidationTrait`'s docblock claims backlink invalidation; the body does none. Enqueue `HTMLCacheUpdateJob` over `imagelinks`. Then fix the docblock. | `Api/Traits/CacheInvalidationTrait.php:14-21,40-57` | ✅ Done (v1.5.83) |
> | R2.07 | Stop silently dropping 7 of 17 layer types in server-side compositing. | `ThumbnailRenderer.php:230-253` | ⚠️ Partially done (v1.5.83) — the gap is now **declared** (`UNSUPPORTED_SERVER_SIDE`), gated and reported, but the seven types are still not drawn server-side. See R2.60. |
> | R2.08 | Until R2.07 lands, return a `layers-export-incomplete` warning listing the dropped layer types so the UI stops presenting a lossy PDF as a complete one. | `ThumbnailRenderer.php`, `ApiLayersExport.php` | ✅ Done (v1.5.83) |
>
> ### Priority 2 — MEDIUM (correctness / reliability / privacy)
>
> | # | Item | Where | Status |
> |---|------|-------|--------|
> | R2.09 | Add `arrowsInside` and `reflexAngle` to `preserveLayerBooleans()`. | `Api/ApiLayersInfo.php:489-492` | ✅ Done (v1.5.83) |
> | R2.10 | Make all four wikitext-scan regexes agree on the namespace set. | `WikitextHooks.php:862,885,955,1036` | ✅ Done (v1.5.83) — one `fileNsPattern()` built from the wiki's real File-namespace name and aliases |
> | R2.11 | Stop the unconditional `layerslink=` strip from running over `<nowiki>`/`<pre>`/comment content. | `WikitextHooks.php:992` | ✅ Done (v1.5.83) |
> | R2.12 | Template-emitted images could receive another occurrence's layer set. **The original diagnosis was wrong**: templates *are* handled, via a parse-order source (`fileParamLayerset`) that the render side falls back to. The real defect was narrower — the document-order scan queue (`fileSetNames`) is consulted *first*, and once a template emits the same file its indices no longer line up with render order, so occurrence A’s set name is handed to occurrence B. Fixed by detecting the mismatch (`fileParseCount` counts every occurrence; the scan only sees inline ones) and ignoring the scan queue when it is provably misaligned. Three regression tests, one of which fails against the pre-fix behaviour. | `WikitextHooks.php` `getFileParamsForRender()` | ✅ Done (v1.5.84) |
> | R2.13 | Handle `QuotaExceededError`; sweep stale drafts. | `DraftManager.js` | ✅ Done (v1.5.83) |
> | R2.14 | Scope draft storage keys to `wgUserId`. | `DraftManager.js:60-64` | ✅ Done (v1.5.83) |
> | R2.15 | Fix `isComplexityAllowed()`. | `Security/RateLimiter.php:186-230` | ✅ Done (v1.5.83) — the comment was wrong, not the code: group children live in the same flat array and are already costed. Comment corrected, `angleDimension` added, dead `blur` case removed. |
> | R2.16 | Reject payloads with malformed gradient stops / `richText` runs / `points` instead of silently dropping them. | `ServerSideLayerValidator.php` | ✅ Done (v1.5.83) — root cause was `isStrictProperty()`, which dropped-with-a-warning everything except `richText`; now a declared `STRICT_PROPERTIES` list |
> | R2.17 | Range-check `points` coordinates. | `ServerSideLayerValidator.php:806-822` | ✅ Done (v1.5.83) |
> | R2.18 | Register the `message` listener once in `open()`, not from the iframe `load` handler. | `ext.layers.modal/LayersEditorModal.js` | ✅ Done (v1.5.83) |
> | R2.19 | Warn when `MAX_SLIDE_QUERIES_PER_PARSE` is hit. | `Hooks/SlideHooks.php` | ✅ Done (v1.5.83) |
> | R2.20 | Replace the 8 `window.alert()`/`window.confirm()` fallbacks with one non-blocking DOM dialog. | 8 files | 🔲 Open — UI work, no correctness risk |
>
> ### Priority 3 — LOW
>
> | # | Item | Where | Status |
> |---|------|-------|--------|
> | R2.21 | Validate slide `backgroundColor` through `ColorValidator`. | `LayersDatabase.php:151-158` | ✅ Done (v1.5.83) |
> | R2.22 | Give `originalWidth`/`originalHeight` a positive range. | `ServerSideLayerValidator.php` | ✅ Done (v1.5.83) |
> | R2.23 | Replace substring-based SVG checks with a well-formedness parse. | `ServerSideLayerValidator.php:1481-1499` | 🔲 Open |
> | R2.24 | Decide what a space in a set name means: `SetNameSanitizer` allows spaces, but `layerset=` in wikitext is pipe/space-delimited, so `my labels` is unaddressable from wikitext. | `Validation/SetNameSanitizer.php` | 🔲 Open |
> | R2.25 | Find and fix whatever creates `nul` in the repo root on Windows. | `scripts/`, `Gruntfile.js` | 🔲 Open |
> | R2.26 | `ext.layers.editor` is ~1,965 KB of unminified JS loaded from article pages. Split the editor out of the article-page critical path. | `extension.json` | 🔲 Open |
>
> ### Priority 4 — Gates
>
> | # | Item | Where | Status |
> |---|------|-------|--------|
> | R2.50 | **`scripts/check-parallel-lists.js`** — set-equality of the hand-maintained lists that must agree across languages: (a) boolean props across `ServerSideLayerValidator` ↔ `ApiLayersInfo` ↔ `LayerDataNormalizer`; (b) layer types across the validator ↔ `ThumbnailRenderer` (handled + `UNSUPPORTED_SERVER_SIDE`) ↔ `RateLimiter`. | `scripts/`, `package.json` | ✅ Done (v1.5.83) |
> | R2.51 | **`scripts/check-atomicity.js`** — fail on `endAtomic(` inside a `catch`, and on `cancelAtomic()` without a cancelable section. | `scripts/`, `package.json` | ✅ Done (v1.5.83) — found a 4th occurrence on its first run |
> | R2.52 | Integration test that a save changes an *embedding* page's rendered HTML, and a boolean round-trip test through `layerssave` → `layersinfo` → `LayerDataNormalizer`. | `tests/` | 🔲 Open — needs a real MediaWiki test env; R2.50 covers the boolean half structurally |
>
> ### R2.60 — Remaining work carried forward
>
> | # | Item | Why it is not done |
> |---|------|--------------------|
> | R2.60 | Make the server-side export lossless for `callout`, `image`, `group`, `customShape`, `marker`, `dimension`, `angleDimension` and `blur` fills. | **Downgraded to LOW after tracing the architecture (v1.5.85).** The server compositor is *not* used in normal page rendering — pages inject layer data as HTML attributes and the browser draws it. Its only remaining caller is the PDF export, which itself only reaches the server after the **client** compositor has failed (canvas tainting from a cross-origin image, an image that would not load, or a browser missing the APIs). So this affects a fallback of a fallback, and since v1.5.83 it tells the user exactly what it omitted. Implementing seven ImageMagick renderers for that is poor value; the cheaper win is reducing how often the client path fails. |
> | R2.61 | Reduce how often the client compositor fails and hands off to the lossy server fallback — principally canvas tainting on cross-origin (InstantCommons) images. Investigate `crossOrigin` handling in the viewer. | 🔲 Open — this is the useful half of R2.60. |
>
> ### R2 — checked and *not* a defect
>
> Recorded so they are not re-investigated. Full reasoning in
> `codebase_review.md` §R2.7.
>
> No DOM XSS via `richText` (`RichTextConverter` escapes text **and** CSS
> values); `postMessage` origin validation correct; no ImageMagick command
> injection (`Shell::command( ...$args )` + `->limits()`); no IDOR on
> `layersetid` (`ApiLayersInfo.php:179-193` re-checks file ownership of the
> set); anonymous users can never be treated as set owners; CSRF + POST +
> per-title `edit` permission complete and correct on `layerssave`,
> `layersdelete`, `layersrename`; `Special:LayersExport` returns one
> indistinguishable error for every failure mode; `FramingHeaders` emits both
> `X-Frame-Options` and a separate appended `frame-ancestors 'self'` CSP header
> with correct `method_exists` guards; `ApiLayersList` checks `read` and
> rate-limits; the remaining 25 `x !== false` comparisons are all safe (the one
> real gap is R2.09, upstream of them); **zero** TODO/FIXME/HACK and **zero**
> empty catch blocks across all 48 PHP files.

> ## 🔴 R1 — Findings from the August 3, 2026 full critical review
>
> Every item below was reproduced against source with a file path and line
> number. All existing gates were green when these were found — see item
> **R1.20**, which is the root cause of why.
>
> **Status as of v1.5.80:** all of Priority 1 and all of Priority 2 are done,
> and R1.20 is done and wired into `npm test`.
>
> ### Priority 1 — HIGH (security / data integrity)
>
> | # | Item | Where | Status |
> |---|------|-------|--------|
> | R1.01 | Add per-title `edit` permission check to `layerssave` | `ApiLayersSave.php` | ✅ Done (v1.5.80) |
> | R1.02 | Same for `layersdelete` | `ApiLayersDelete.php` | ✅ Done (v1.5.80) |
> | R1.03 | Same for `layersrename` | `ApiLayersRename.php` | ✅ Done (v1.5.80) |
> | R1.04 | Purge `thumb/layers/` and `thumb/layers/export/` on file deletion | `Hooks::onFileDeleteComplete()` | ✅ Done (v1.5.80) |
> | R1.05 | Stop serving exported PDFs from a public, permanent, guessable upload URL | `ApiLayersExport.php`, `SpecialPages/SpecialLayersExport.php` | ✅ Done (v1.5.80) |
> | R1.06 | Add TTL + reaper maintenance script for orphaned exports | `maintenance/purgeLayersRenderCache.php` | ✅ Done (v1.5.80) |
> | R1.07 | Register `LayersWikitextHooks` on `ParserClearState`; move the 8-array reset there | `extension.json`, `WikitextHooks.php` | ✅ Done (v1.5.80) |
> | R1.08 | Delete the unsound `REQUEST_TIME_FLOAT` reset heuristic | `WikitextHooks.php` | ✅ Done (v1.5.80) |
> | R1.09 | `startAtomic( …, ATOMIC_CANCELABLE )` + `cancelAtomic()` in catch | `LayersDatabase.php` | ✅ Done (v1.5.80) |
> | R1.10 | Return a typed error for the size-limit branch so users see `layers-data-too-large` | `LayersDatabase.php`, `ApiLayersSave.php` | ✅ Done (v1.5.80) |
>
> **R1.01–R1.03** were one change repeated three times: the write endpoints
> checked only the global `editlayers` right, while `ApiLayersInfo.php:141` and
> `ApiLayersExport.php:105` correctly called `userCan()`. Consequence: read
> restrictions and **page protection** were bypassed on write. Fixed by
> `LayersApiHelperTrait::requireTitleEditPermission()`, which uses
> `Authority::definitelyCan()` — not `authorizeWrite()`, which would consume the
> core `edit` rate-limit bucket that Layers does not use.
>
> **R1.04** was the compliance-relevant one — deleting a file for copyright or
> privacy left a full-content annotated PDF permanently retrievable. Fixed via
> the new `Utility\RenderCache`, which also owns the paths that were previously
> duplicated across three classes.
>
> **R1.05** was the same class of bug as R1.04 but with no window at all:
> exports were written under `$wgUploadPath` and handed to the client as a
> public URL, readable by anyone who guessed or was given it, indefinitely,
> regardless of page permissions or `$wgGroupPermissions['*']['read']`. Fixed
> by moving the cache out of the document root (`$wgLayersExportDirectory`,
> defaulting to `$wgTmpDirectory/layers-export`) and delivering through the new
> unlisted `Special:LayersExport`, which re-resolves the `File:` title and
> re-checks `read` on every request. The on-disk name is `<sha1>_<key>.pdf` and
> the SHA1 half is derived from the file the caller has just proven they may
> read, so a borrowed `key` cannot reach another file's export. Every failure
> mode returns the same generic error, so the endpoint cannot be used to probe
> for files. The client contract is unchanged — `LayersLightbox.js` still just
> opens `result.url`.
>
> **R1.07/R1.08**: in CLI and job-queue parses `$_SERVER['REQUEST_TIME_FLOAT']`
> is unset (`0.0`), which equalled the initial `$lastResetRequestTime`, so the
> reset **never fired** and wrong layer sets got written into the parser cache.
> `SlideHooks::onParserClearState()` already demonstrated the correct pattern.
> Covered by two new tests in `WikitextHooksTest`.
>
> **R1.09**: `endAtomic()` in a catch block marks the section *successful*, so
> partial writes committed. The `continue` retry also only works on MySQL — on
> PostgreSQL the transaction is already aborted; `ATOMIC_CANCELABLE` gives the
> savepoint that makes `cancelAtomic()` correct on both.
>
> ### Priority 2 — i18n / ResourceLoader wiring (152 defects) — ✅ Done (v1.5.80)
>
> | # | Item | Count | Status |
> |---|------|-------|--------|
> | R1.11 | Add the live keys declared in RL but missing from `en.json` | 11 | ✅ Done |
> | R1.12 | Fix `layers-slide-size-custom` — rendered as `⧼layers-slide-size-custom⧽` in `Special:Slides` | 1 | ✅ Done |
> | R1.13 | Remove the dead RL message declarations (stale Shape Library / slide keys) | 72 | ✅ Done |
> | R1.14 | Add the keys used in JS but absent from `en.json` | 23 | ✅ Done |
> | R1.15 | Ship the `en.json` keys missing from `messages[]` — includes **all skip-links and ARIA landmarks** | 45 | ✅ Done |
> | R1.16 | Remove `echo-badge-count` and `templatedata-doc-subpage` from `en.json` (cross-extension override) | 2 | ✅ Done |
>
> The original review counted 137; the checker built for **R1.20** found 152
> once its reference detection covered `window.layersMessages.get()` and
> module-level `t()`/`msg()` wrappers. All are now fixed and the checker is a
> blocking gate, so the class cannot recur.
>
> One warning-level category remains and is deliberately not enforced: 71 keys
> are declared in `messages[]` and translated but referenced by neither JS nor
> PHP. They are almost certainly dead, but removing a shipped message is a
> user-visible change and each needs individual confirmation. Run
> `npm run check:i18n -- --strict` to fail on them once triaged.
>
> ### Priority 3 — MEDIUM
>
> | # | Item | Where | Status |
> |---|------|-------|--------|
> | R1.17 | Enforce `bundlesize.config.json` in CI, or delete it — all 3 budgets already blown (viewer 2.2×, shared 6.3×, editor 1.3×) | `bundlesize.config.json` | ✅ Done (v1.5.80) — `scripts/check-bundle-size.js` runs in `npm test`; budgets rebased on raw source bytes |
> | R1.18 | Shard the 30.28 MB `emoji-bundle.json`; add cache-busting; stop hardcoding `/Layers/` in the path | `EmojiLibraryIndex.js:2924` | ✅ Done (v1.5.80) — 19 per-category shards, 9.3 MB of unreferenced entries dropped, `?version=` cache-busting, loader split into `EmojiLibraryLoader.js`. The `/Layers/` prefix is retained deliberately: `remoteExtPath` in `extension.json` already requires the directory to be named `Layers`. |
> | R1.19 | Untrack `coverage.json` (9.53 MB) and delete `ShapeLibraryData.original.js` (4.07 MB, referenced by nothing) | repo root, `shapeLibrary/` | ✅ Done (v1.5.80) |
> | R1.20 | **Add `scripts/verify-i18n-wiring.js`** validating `extension.json messages[] ↔ en.json ↔ JS usage`; wire into `npm test` | `scripts/verify-i18n-wiring.js` | ✅ Done (v1.5.80) |
> | R1.21 | Replace the 24 deprecated global class aliases with MW 1.44 namespaces on `main` | `src/` (14 distinct classes) | ✅ Done (v1.5.80) — 12 classes, 32 imports + 6 inline refs + docblocks |
> | R1.22 | Teach `check-mw-compatibility.js` to detect deprecated-alias drift (it reports 0/0 today) | `scripts/` | ✅ Done (v1.5.80) — 24 new rules; also scans `maintenance/` and runs in `npm test` |
> | R1.23 | Implement or remove `LayersThumbnailCache` — documented as a working toggle, never read | `extension.json` | ✅ Done (v1.5.80) — removed |
> | R1.24 | Remove `LayersUseBinaryOverlays` (never read) | `extension.json` | ✅ Done (v1.5.80) |
> | R1.25 | Drop the dead `layer_assets` table, as was done for `layer_set_usage` | `LayersSchemaManager.php`, `sql/` | ✅ Done (v1.5.80) |
> | R1.26 | Remove or implement the `managelayerlibrary` right (declared, granted, never checked) | `extension.json` | ✅ Done (v1.5.80) — removed |
> | R1.27 | Add PHPUnit coverage for `ApiLayersDelete`, `LayerSaveGuardsTrait`, `EditLayersAction` | `tests/phpunit/` | 🔲 Open |
> | R1.28 | Save/restore `document.activeElement` around dialog open/close (focus trap itself is correct) | `editor/DialogManager.js` | ✅ Done (v1.5.80) — all 5 dialogs now share `registerDialog()`/`makeDialogCleanup()` |
>
> `CHANGELOG.md` and `wiki/Changelog.md` were checked for divergence during the
> v1.5.80 pass: both cover exactly the same set of release headings. The ~39
> lines that differ are editorial — the wiki copy is a deliberately condensed
> rewrite of the same entries. No action needed, but keep adding new releases to
> **both**.
>
> **R1.20 was the highest-leverage item in this entire plan** and is now done.
> `grunt banana` and `verify-metrics.js` both validate only `en.json ↔
> qqq.json`. The three-way relationship that determines whether a message
> actually reaches a user was unvalidated, and every defect in Priority 2 lived
> in that gap. `npm test` and `npm run check:i18n` now close it.
>
> ### Priority 4 — LOW
>
> | # | Item | Where | Status |
> |---|------|-------|--------|
> | R1.29 | Upgrade pdf.js to ≥ 4.2.67 (the `isEvalSupported:false` mitigation is correct but the dep is >2 yrs stale) | `resources/lib/pdfjs/` | ✅ Done (v1.5.80) — 4.10.38, re-wrapped as UMD by `npm run vendor:pdfjs` |
> | R1.30 | Cap/LRU the unbounded `_docCache`; add `cMapUrl`/`standardFontDataUrl` and `maxImageSize` | `viewer/PdfRenderer.js:69` | ✅ Done (v1.5.80) — LRU cap + `maxImageSize`; `cMapUrl`/`standardFontDataUrl` deliberately **not** set, see note |
> | R1.31 | Emit CSP `frame-ancestors 'self'` alongside `X-Frame-Options` in modal mode | `EditLayersAction.php:106-119` | ✅ Done (v1.5.80) |
> | R1.32 | Verify image data-URL **magic bytes**, not just the declared MIME | `ServerSideLayerValidator.php:600` | ✅ Done (v1.5.80) |
> | R1.33 | Replace the one unescaped `innerHTML` interpolation with `style.backgroundColor` | `canvas/RichTextToolbar.js:494` | ✅ Done (v1.5.80) |
> | R1.34 | Surface user-visible errors for import/layer-set parse failure and `localStorage` preset loss | `ImportExportManager.js:47`, `LayerSetManager.js:75,100`, `presets/PresetStorage.js` | 🔲 Open |
> | R1.35 | Add `$wgLayersDebug`-gated logging to the silent wikitext early-returns | `WikitextHooks.php:277,286` | 🔲 Open |
> | R1.36 | Extract the `!== false && !== 0` boolean idiom into one shared helper (copy-pasted 3×, regressed 3×) | `LayersLightbox.js`, `LayerDataNormalizer.js` | 🔲 Open |
> | R1.37 | Use `layers-editor-modal-title` instead of the hardcoded English iframe title | `LayersEditorModal.js:107` | 🔲 Open |
> | R1.38 | Delete `nul`, untrack `codebase_review.md.bak2/.bak3` and `coverage_output.txt`, remove `Mediawiki-layer_set_usage-table.mediawiki` | repo root | ✅ Done (v1.5.80) — the `layer_set_usage` and `layer_assets` doc pages were removed alongside R1.25 |
> | R1.39 | Fix `.github/copilot-instructions.md` drift (claims v1.5.77; claims "~21 phpcs doc errors" vs actual 0 errors/2 warnings; file counts stale) | `.github/` | ✅ Done (v1.5.80) |
> | R1.40 | Fix the two `PATTERN NOT FOUND` targets in `update-version.js --check` (`wiki/Installation.md`, `improvement_plan.md`) | `scripts/` | ✅ Done (v1.5.80) |
>
> **R1.30 note on `cMapUrl` / `standardFontDataUrl`.** These were deliberately
> not added. `resources/lib/pdfjs/` vendors only `pdf.min.js` and
> `pdf.worker.min.js` — no `cmaps/` and no `standard_fonts/` directory ships
> with the extension. Pointing pdf.js at paths that do not exist would replace
> its current silent fallback with a stream of 404s on every CJK or
> non-embedded-font PDF. If those assets are ever vendored (a ~2 MB addition),
> set both options at the same time.
>
> ### Not a defect — recorded so it is not "re-found"
>
> The following were checked and are **correct**: no SQL injection (query
> builder throughout); no command injection (both shell sites use
> `Shell::command( ...$args )` with `->limits()`); no SSRF surface; no `eval` /
> `new Function`; `postMessage` origin validated (`LayersEditorModal.js:150`);
> `RichTextConverter` escaping and CSS sanitisation; `validateSvgPath()`
> whitelist; the boolean `0`-vs-`false` fix from the postmortem is present and
> working; CSRF/POST/write-mode on all write endpoints; all 13
> `eslint-disable` comments legitimate; all RL file references resolve;
> `DialogManager` **does** have a working focus trap; toolbar controls **are**
> real `<button>` elements; 0 empty catch blocks; 0 TODO/FIXME/HACK; 0 real
> `console.*` in shipping JS; documented counts (17 tools, 1,385 shapes, 2,817
> emoji, 106 WOFF2 files in `resources/ext.layers.shared/fonts/`) all accurate;
> Slide Mode complete and reachable; `LayersDatabaseTest.php` exists.
>
> ### Structural recommendation
>
> 14,090 tests run in ~10.7 s (≈0.75 ms/test) at 95.87% statement coverage, and
> caught none of the above — not a literal `⧼…⧽` in shipped UI, not 83
> undefined message keys, not a missing hook registration, not `endAtomic()` in
> a catch block. The recommendation is **not** "write more tests". It is to stop
> treating test count and coverage as quality signals, and to add a small number
> of integration assertions on the paths where defects actually occur: message
> resolution, parser state across multiple parses in one process, and DB
> rollback behaviour. `ServerSideLayerValidatorTest.php` and
> `WikitextHooksTest.php` already show the team can write tests of that calibre.

> ## ✅ v76 — Character formatting moved to the floating toolbar (text box / callout)
>
> Owner-approved design change: for rich-text layers the left properties panel
> was duplicating the floating toolbar's per-character controls and applying
> them to the whole layer, which was both confusing and the root of the
> panel/inline conflict class fixed in v74/v75. Character formatting now lives
> **only** on the floating toolbar; the panel keeps whole-object properties.
> Full suite green (172 suites / 14,054 Jest tests); `npm test` gate exit 0.
>
> | # | Item | Status |
> |---|------|--------|
> | 76.01 | Remove per-character controls from text box/callout panel | ✅ Done |
> | 76.02 | New `addTextEffects` panel section (text outline/stroke) | ✅ Done + tests |
> | 76.03 | Confirm floating toolbar fully covers character formatting | ✅ Verified |
> | 76.04 | Update obsolete panel tests | ✅ Done |
> | 76.05 | Remove now-unused `addTextProperties`/`addRichTextFormatting` builders + tests | 🔲 Open (deferred) |
>
> **What moved:** font family, size, bold, italic, underline, strikethrough,
> highlight, text colour, alignment — all already on the floating toolbar, so
> the panel change was a *removal*. The panel now assembles: dimensions +
> **Text Effects** (`addTextEffects`: text stroke width/colour) + text shadow +
> canvas alignment (+ callout tail). Simple single-line `text` layers are
> unchanged. New i18n key `layers-section-text-effects`.
>
> **Why this is the right model:** it matches the object-vs-character split in
> mainstream editors and **structurally eliminates** the panel/inline
> reconciliation bugs (data loss, double-render) rather than defending against
> them. Tradeoff (accepted by owner): character formatting now requires entering
> edit mode (double-click), which is standard behaviour.
>
> **76.05 (deferred, tracked):** `addTextProperties` and `addRichTextFormatting`
> are no longer wired into the panel (annotated "slated for removal"). They were
> **not** deleted in this pass: removing them means deleting ~1,000 lines of
> tests across ~6 describe blocks, which is high-risk to do blind in the same
> pass as a behaviour change, and they still usefully exercise the shared
> `_applyTextStyle` helper used by simple text. Remove in a focused follow-up
> once that coverage is relocated. The `_commitInlineAndGetLive` / `_applyTextStyle`
> / `_textStyleChange` helpers and the `finishEditing` live-layer re-fetch are
> **retained** — the simple-text path and defensive anti-data-loss still use them.

> ## ✅ v75 — Text / text box / callout deep fix pass
>
> Owner retested v74 and reported several issues were unresolved or masked
> deeper bugs. Root-caused and fixed the whole inline-text ⇄ properties-panel
> interaction. Full suite green (172 suites / 14,057 Jest tests); `npm test`
> gate exit 0.
>
> | # | Issue | Priority | Status |
> |---|-------|----------|--------|
> | 75.01 | Panel controls during inline edit could wipe all text | **High** | ✅ Fixed + tests |
> | 75.02 | Toolbar resize lost / duplicate text when using panel Bold | **High** | ✅ Fixed |
> | 75.03 | Panel font/size/bold/italic/colour ineffective on rich-text | Medium | ✅ Fixed + tests |
> | 75.04 | Text size not remembered; default 16 too small | Medium | ✅ Fixed (remember + default 24) |
> | 75.05 | Font-size spinner up-arrow clipped | Medium | ✅ Fixed (custom −/+ stepper) |
> | 75.06 | Preset arrow icons messy (diagonal, wrong colour) | Low | ✅ Fixed (horizontal, fill-first) |
> | 75.07 | Revision selector highlighted wrong revision (id type) | Low | ✅ Fixed (numeric compare) |
>
> **Root cause (75.01/75.02/75.03):** the inline editor holds the
> authoritative content in the DOM and *clears* the layer's `text`/`richText`
> on the live object while editing. A left-panel control did an immutable
> `updateLayer`, replacing the layer object, so `finishEditing` then committed
> the DOM content to a **stale, detached** object (data loss). Panel base
> props (`fontWeight` etc.) were also overridden by each rich-text run's own
> style, so they appeared to do nothing.
>
> **Fixes:**
>
> - `PropertyBuilders._commitInlineAndGetLive()` + `_applyTextStyle()` +
>   `_textStyleChange()` — panel text controls (font family, size, bold,
>   italic, colour) now commit any active inline edit first, re-read the live
>   layer, and apply the change to **every** rich-text run (preserving other
>   per-run styling).
> - `InlineTextEditor.finishEditing()` re-points to the live layer before
>   committing, so DOM content can never be written to a detached object.
> - **Remember last text size:** `_applyTextStyle` and `finishEditing` push the
>   effective size to `canvasManager.updateStyleOptions`, so new text layers
>   adopt it. Default raised 16 → 24 (`StyleController`, `LayerDefaults`,
>   `ShapeFactory`, `TextToolHandler`).
> - **Font-size stepper:** `RichTextToolbar` now renders custom −/+ buttons and
>   the native number spinner is hidden in CSS (it clipped the up arrow). New
>   i18n keys `layers-text-toolbar-size-decrease` / `-increase`.
> - **Preset arrow swatch:** drawn horizontally with the arrow's actual colour.
> - **Revision selector:** id comparison coerced to `Number` in both
>   `LayerSetManager` and `RevisionManager` so a string/number mismatch no
>   longer leaves the loaded revision unmarked.
>
> **75.08 (open, needs repro):** the owner still reports intermittent revision
> *loading* inconsistency. Two concrete history bugs were fixed in v74 and the
> selector-highlight bug here; any remaining case needs specific reproduction
> steps (which set/revision, single vs multi-page) to pin down.

> ## ✅ v74 — Editor UX fix pass (owner-reported issues)
>
> All reported issues investigated to root cause; fixes shipped with tests.
> Full suite green (172 suites / 14,054 Jest tests); eslint + stylelint clean
> on touched files; `php -l` + `phpcs` clean; PHPUnit (ApiLayersInfo/Export)
> pass.
>
> | # | Issue | Priority | Status |
> |---|-------|----------|--------|
> | 74.01 | Load old revision → Save writes to wrong named set | **High** | ✅ Fixed (client + server) + test |
> | 74.02 | Font size reverts on textbox/callout (base vs richText runs) | Medium | ✅ Fixed + test |
> | 74.03 | Presets drop gradient fill (whitelist drift) | Medium | ✅ Fixed |
> | 74.04 | "Set as default" preset never applied on tool switch | Medium | ✅ Fixed |
> | 74.05 | Arrow renders as "weird outline" when scaled down | Medium | ✅ Fixed |
> | 74.06 | Preselected inline font size ignored when typing | Low | ✅ Fixed |
> | 74.07 | Inline toolbar font-size spinner arrows cramped | Low | ✅ Fixed (CSS) |
> | 74.08 | Preset icon didn't depict style (stroke/fill/gradient) | Low | ✅ Improved (SVG swatch) |
> | 74.09 | Leftover raw `console.log` debug in font-size path | Low | ✅ Removed |
> | 74.10 | Preset style-property whitelist duplicated 3× (drift risk) | Low | 🔲 Open (structural) |
> | 74.11 | Left properties panel redesign (grouping/consistency/aesthetic) | Medium | 🔲 Deferred (see plan) |
>
> **Key fixes:**
>
> - **74.01** — `APIManager._processRevisionData()` now syncs `currentSetName`
>   from `layerset.name`; `ApiLayersInfo`'s `layersetid` branch now returns
>   `all_layersets` (via `getSetRevisions` on the loaded set's name/page) so
>   the history selector shows the right set. Prevented a real data-integrity
>   bug (edits saved to the wrong set).
> - **74.02** — `PropertyBuilders._fontSizeChange(layer, fs)` also updates every
>   `richText` run's `style.fontSize` (preserving other run styling), so the
>   panel control is effective for rich-text layers.
> - **74.03** — added `gradient` to `PresetStyleManager.PRESET_STYLE_PROPERTIES`.
> - **74.04** — `PresetManager.getExplicitDefaultPreset()` (no built-in
>   fallback) + `PresetStyleManager._applyDefaultPresetForTool()` seed the
>   tool's style from the user's explicit default on tool activation.
> - **74.05** — `ArrowRenderer` shaft-width floor `4` → `1` in both `draw()`
>   and `drawCurved()` (the absolute floor didn't scale).
> - **74.06** — `InlineTextEditor._applyFormat` no longer early-returns for
>   `fontSize`/`fontFamily` with no selection; applies as the layer base.
> - **74.08** — `PresetDropdown._buildSwatch()` renders an SVG preview.
>
> **Still open:**
>
> - **74.10 (Low, structural):** collapse the three preset style-property
>   whitelists to one source of truth (the drift caused 74.03).
> - **74.11 (Medium, deferred): left properties panel redesign.** Broad,
>   subjective, visual work across `LayerPanel` (~2,166 lines),
>   `PropertiesForm`, and `PropertyBuilders` (~1,800 lines). Not safe to do
>   "blind" without a visual feedback loop given regression risk across a 14k
>   test suite. **Staged plan:**
>   1. Audit current per-tool property order; define a canonical section
>      order shared by all tools (Position/Size → Fill → Stroke → Text →
>      Effects/Shadow → Arrow/År shape-specific → Advanced).
>   2. Introduce consistent collapsible section headers + grouping in
>      `PropertiesForm` without changing the underlying builders' logic.
>   3. Apply a single modern control style pass in CSS (spacing, labels,
>      input sizing) reusing the tokens already in `editor-fixed.css`.
>   4. Validate visually per tool type (rect/ellipse/arrow/text/textbox/
>      callout/marker/dimension) and re-run the full suite before shipping.

> ## 🔴 v73 Audit — PDF export hardening (commit `abaf1030`, v1.5.77)
>
> The unreviewed multi-page PDF feature (+3,604 lines / 52 files) was
> audited. Build was **green** (172 suites / 14,054 tests). Three real
> issues found in `ApiLayersExport`; the security-sensitive surface
> (shell escaping, print-window XSS, schema migration) verified clean.
>
> | # | Issue | Ref | Priority | Status |
> |---|-------|-----|----------|--------|
> | 73.01 | Export cache-bustable via attacker-controlled `width` param | P1-261 | **High** | ✅ Fixed (200px buckets) |
> | 73.02 | Export endpoint has no effective default rate limit | P1-262 | **High** | 🔲 Open (needs default/doc) |
> | 73.03 | Export cache dir grows unbounded (no GC/TTL/purge) | P1-263 | **High** | 🔲 Open |
> | 73.04 | Server export ignored `on`/`off`/`none` → un-annotated PDF | P2-264 | Medium | ✅ Fixed |
> | 73.05 | Dead `$renderedPages` counter in `executeInternal()` | P3-265 | Low | ✅ Fixed |
> | 73.06 | No `$wgLayersPdfExportEnable` toggle; export gated only by `read` | P3-266 | Low | 🔲 Open |
> | 73.07 | No API module checks `$wgLayersEnable` (pre-existing) | P3-267 | Low | 🔲 Open |
>
> **Fixes applied this pass (not yet version-bumped):**
>
> - **P1-261** — `width` is now snapped to 200px buckets
>   (`round($width/200)*200`) *before* it enters the md5 cache key,
>   collapsing the cache-bust surface from ~3,900 distinct values to ~20.
>   This is a partial mitigation of the DoS vector; it does **not** by
>   itself close P1-262/P1-263.
> - **P2-264** — `ApiLayersExport` now normalises the generic viewer
>   intents `on`/`off`/`none` to the default set name, matching the client
>   (`composePageDataUrl`) and the viewer normalisation used everywhere
>   else, so the server fallback path composites the saved annotations
>   instead of silently exporting a bare document.
> - **P3-265** — removed the unused `$renderedPages` counter.
> - `php -l` and `phpcs` clean on `ApiLayersExport.php`; JS suite still
>   green (no JS changed).
>
> **Still open (recommended, not yet done — deliberately scoped out of a
> review pass):**
>
> - **P1-262 (High):** ship a sane *default* rate limit for
>   `editlayers-render`, or make export install docs state it is
>   **required**. Today `pingLimiter` returns "not limited" when the key
>   is unset, so a fresh install exposes an unthrottled 100-page
>   rasterise+`convert` endpoint to every reader.
> - **P1-263 (High):** add a GC/TTL sweep (or a purge hook on file
>   re-upload / layer save) for `<upload>/thumb/layers/export/`. Right now
>   every distinct layer revision leaves an orphaned PDF forever.
> - **P3-266 (Low):** consider a `$wgLayersPdfExportEnable` master toggle
>   and a dedicated right instead of bare `read`, so admins can disable the
>   expensive path independently.
> - **P3-267 (Low):** consistency pass so API modules honour
>   `$wgLayersEnable` (currently only hooks/UI are gated).
>
> **Verified clean in v73:** `Shell::command(...$args)` escapes all argv
> (no shell injection / traversal); the print window only injects canvas
> `toDataURL` data URLs + an escaped title (no XSS); the `ls_page`
> unique-key migration is idempotent and SQLite-safe. The
> `renderFlattenedAsync` 150ms settle window is a theoretical edge only —
> async layer images are blob/data URLs that resolve in ~ms — so it was
> intentionally left unchanged to avoid regressing export latency.

> ## 🔴 v72 Audit — Active Item (P0): `main` shipped with a RED build
>
> Commit `3523c2e8` (unpushed local work, 1 commit ahead of
> `origin/main`) added image-layer aspect-ratio linking in
> `PropertyBuilders.addDimensions` but did **not** update the two
> `PropertiesForm.test.js` tests that asserted isolated width/height
> update payloads. `npm run test:js` failed **2 tests** on `main`.
> The prior review record claimed the repo was "fully green"; that claim
> was false.
>
> | # | Issue | Ref | Priority | Status |
> |---|-------|-----|----------|--------|
> | 72.01 | Red build: 2 stale image-dimension tests | P0-258 | **P0** | ✅ Fixed |
> | 72.02 | `preserveAspectRatio: false` path had zero test coverage | P1-259 | High | ✅ Fixed (regression test added) |
> | 72.03 | Import config vars read client-side but never registered/exported | P1-260 | High | ✅ Fixed |
> | 72.04 | Review docs asserted "fully green" while build was red | D-072-01 | Doc | ✅ Fixed |
>
> **Fixes applied this pass (shipped as v1.5.76):**
>
> - **P0-258 / P1-259** — updated both stale assertions to the linked
>   payloads and added a new test for the unlocked (`preserveAspectRatio:
>   false`) branch. `tests/jest/PropertiesForm.test.js` now passes 285/285.
> - **P1-260** — `Toolbar.js` read `wgLayersMaxImportSide`,
>   `wgLayersImportJpegQuality`, and `wgLayersMaxImageBytes` from
>   `mw.config`, but these were never registered in `extension.json` nor
>   exported via `MakeGlobalVariablesScript`, so admin overrides were
>   silently ignored (client always used hardcoded defaults). Registered
>   the two new settings and exported all three (with safe fallbacks) in
>   `Hooks.php::onMakeGlobalVariablesScript`.
> - Bumped version 1.5.75 → 1.5.76; CHANGELOG, README, wiki, and the
>   MediaWiki.org page updated; `update-version.js --check` consistent.
>   Full suite green: 172 suites / 14,007 tests; `npm test` (eslint /
>   stylelint / banana) clean.
>
> **Process lesson (do not repeat):** never commit a behavior change to
> `main` without updating its own tests, and never assert "green" in the
> review record without re-running the suite. Run `npm run test:js`
> **before** committing to `main`.
>
> **Everything else in v72 was verified clean** — ~30 security/
> correctness candidates from deep sweeps were all confirmed FALSE
> POSITIVES against actual source (see `codebase_review.md` v72 section).
> Zero TODO/FIXME/HACK markers exist in JS or PHP. Note: the PHP suite
> could **not** be executed in this environment (`php` emits
> `stdout is not a tty` under MINGW64); PHP was verified by source
> inspection only and should be re-validated by CI.

This plan now distinguishes between the **verified current backlog** and the
historical phase log retained below. All v49 issues were resolved in v1.5.60.
All v50 issues were resolved in v1.5.61. All v51 issues were resolved in
v1.5.62. All v52 items were fixed during the v52 audit session.
All v53 documentation items were fixed during the v53 audit session.
P3-145 (SpecialSlides.js zero test coverage) resolved — tests now exist.
v54 audit found 26 new items; **8 code fixes applied** (commit 0cba25e2),
1 reclassified as false positive, 1 deferred. **14 documentation drift items
fixed.** v55 audit found **13 new items** (1 HIGH, 5 MEDIUM, 7 LOW).
2 carried forward from v54 (P3-146, P3-147). v55 fix pass: 6 fixed, 3
reclassified as false positives. **5 remained open.**
v56 audit found **13 new code issues** (2 HIGH, 5 MEDIUM, 6 LOW) plus
**8 documentation drift items**. 9 false positives eliminated. P3-146,
P3-147, P3-148 carried forward. v56 fix pass (March 17): **all 11 code
items fixed**, P3-159/P3-160 verified resolved (coverage >98%),
7 doc drift items fixed, D-056-08 fixed. **0 open code items from v56.**
v57 audit found **5 new code issues** (3 MEDIUM, 2 LOW) plus **5
documentation drift items**. 12 false positives eliminated during
verification. P3-146, P3-147, P3-148 carried forward.
v58 audit found **3 new LOW code issues** (P3-163 to P3-165) plus **7
documentation drift items** (D-058-01 to D-058-07). All 3 code items
and all 7 doc drift items fixed. 11 false positives eliminated during
verification. P3-146, P3-147, P3-148 carried forward.

**v1.5.63 improvement sprint** completed structural improvements:
P3-146 dead table removal, 63 new tests (11,847→11,910), and
APICacheManager extraction from APIManager.js. Note: the sprint
claimed coverage improved to 94.54%/84.53%, but v59 audit confirmed
actual coverage remains 92.88%/82.58% (see D-059-01).

v59 audit found **20 new code issues** (5 MEDIUM, 15 LOW) plus **13
documentation drift items**. 9 false positives eliminated during
verification. P3-147, P3-148 carried forward.

v60 audit found **2 new LOW code issues** (P3-186, P3-187) plus **3
documentation drift items** (D-060-01 to D-060-03). 3 false positives
eliminated during verification. P3-174, P3-175 (open from v59), P3-147
(accepted), P3-148 (deferred) carried forward. Post-v59 commits shifted
metrics: 11,894 tests (168 suites), 94.28%/84.18% coverage, 841 i18n
keys, 44 PHP files.

v61 audit found **2 MEDIUM + 2 LOW code issues** (P2-188, P2-189,
P3-190, P3-191) plus **5 documentation drift items** (D-061-01 to
D-061-05). 14 false positives eliminated during verification. All v60
code and doc fixes verified intact. Metrics: 13,981 tests (172 suites),
95.87%/87.20% coverage, 842 i18n keys. P3-147 (accepted), P3-148
(deferred) carried forward.

v61 fix pass (March 26): Fixed P2-188, P2-189, P3-190. Reclassified
P3-191 as false positive (depth counting correct). Fixed D-061-01
through D-061-05. **0 open code items. 0 open doc items.**

v62 audit found **2 MEDIUM + 1 LOW code issues** (P2-192, P2-193,
P3-194). PHP security audit completely clean. 4 false positives
eliminated. i18n keys: 842 (added `layers-draft-save-failed`).

v62 fix pass (March 26): Fixed P2-192 (exception-safe destroy),
P2-193 (DraftManager save failure notification), P3-194 (rich text
color validation). **0 open code items. 0 open doc items.**

v63 audit found **3 MEDIUM + 1 LOW code issues** (P2-195, P2-196,
P2-197, P3-198). Audit scope: 10 files (5 shared renderers + 5 canvas
controllers, ~8,300 lines). 7 non-issues eliminated.

v63 fix pass (March 26): Fixed P2-195 (SmartGuides snap tautology),
P2-196 (reflex angle arc hit test), P2-197 (rotation rAF layer
check), P3-198 (untracked dimension text rAF IDs). Cherry-picked to
REL1_43 and REL1_39. **0 open code items. 0 open doc items.**

v64 audit found **5 MEDIUM + 1 LOW code issues** (P2-199, P2-200,
P2-201, P2-202, P2-203, P3-204). Audit scope: 10 files (5 UI god
classes + 5 core editor files, ~16,435 lines). 9 non-issues
eliminated.

v64 fix pass (March 26): Fixed P2-199 (touch double-tap duration),
P2-200 (marquee selection method), P2-201 (locked text editing),
P2-202 (selectAll locked filter), P2-203 (Space key accessibility),
P3-204 (ArrowStyleControl null guard). Cherry-picked to REL1_43
and REL1_39. **0 open code items. 0 open doc items.**

v65 audit found **1 MEDIUM + 4 LOW code issues** (P2-205, P3-206,
P3-207, P3-208, P3-209). Audit scope: 10 files (4 viewer files +
ImageLayerRenderer + 5 shared renderers, ~6,245 lines). 7 non-issues
eliminated.

v65 fix pass (March 26): Fixed P2-205 (ImageLayerRenderer broken
image retry storm), P3-206 (LayersLightbox race condition), P3-207
(DimensionRenderer auto-reversed normalization), P3-208 (ViewerManager
layersPending flag), P3-209 (CalloutRenderer richText gate).
Cherry-picked to REL1_43 and REL1_39. **0 open code items.**

v66 audit found **3 MEDIUM + 3 LOW code issues** (P2-210, P2-211,
P2-212, P3-213, P3-214, P3-215). Audit scope: 10 files (5 data-flow
modules + 5 canvas controllers/tools, ~6,497 lines). 7 non-issues
eliminated.

v66 fix pass (March 26): Fixed P2-210 (APIManager isRetryableError
shape mismatch), P2-211 (SlideController lightbox background hardcoded),
P2-212 (ZoomPanController zoomToFitLayers coordinate mismatch), P3-213
(smoothZoomTo duration overwrite), P3-214 (ShapeFactory createText
missing shadow), P3-215 (APIManager spinner stuck on abort).
Cherry-picked to REL1_43 and REL1_39.

v67 audit (March 28) found **2 new MEDIUM code/test issues**
(P2-216, P2-217) plus **4 documentation drift items** (D-067-01 to
D-067-04). No new exploitable production security issues were
confirmed.

v67 fix pass (March 29): Fixed P2-216, P2-217, and D-067-01 through
D-067-04. Validation is green on `npm test`, `npm run test:php`, and
standalone PHPUnit (`php vendor/bin/phpunit --configuration phpunit.xml`).

v68 audit (March 31) found **1 MEDIUM + 5 LOW code issues**
(P2-218, P3-219 to P3-223) plus **4 documentation drift items**
(D-068-01 to D-068-04). 40+ false positives eliminated during
manual source verification. Audit scope: full codebase (PHP + JS).
No new exploitable security vulnerabilities confirmed.

v68 fix pass (March 31): Fixed P2-218, P3-219 through P3-223, and
D-068-01 through D-068-04. **0 open code items from v68.**

v69 audit (April 7) found **1 HIGH + 4 MEDIUM + 16 LOW code issues**
(P1-224, P2-225 to P2-228, P3-229 to P3-244) plus **18 documentation
drift items** (D-069-01 to D-069-18). False positives eliminated
through manual source verification. Audit scope: full codebase
(PHP + JS). No new exploitable security vulnerabilities confirmed.
Coverage: 95.87% stmt, 87.20% branch, 94.00% fn, 95.98% lines.

**Resolution:** 15 of 21 code items fixed (P1-224, P2-225–228,
P3-229–232, P3-235, P3-237–238, P3-240, P3-242–243). P3-239
reclassified as false positive. P3-244 acceptable (mitigated).
4 structural items deferred (P3-233, P3-234, P3-236, P3-241).

Remaining backlog: **4 deferred structural items** and
**18 documentation drift items**.

v70 audit (April 8) found **0 HIGH + 1 MEDIUM + 6 LOW code issues**
(P2-245, P3-246 to P3-251) plus **1 documentation drift item**
(D-070-01). 10 false positives eliminated through manual source
verification. Audit scope: full codebase (PHP + JS), ~70 files
reviewed across parallel subagent sweeps. No new exploitable
security vulnerabilities confirmed. PHP backend fully clean.
Coverage: 95.87% stmt, 87.20% branch, 94.00% fn, 95.98% lines.

v71 audit (April 13) found **2 MEDIUM + 4 LOW code issues**
(P2-252, P2-253, P3-254 to P3-257) plus **2 documentation drift
items** (D-071-01, D-071-02). 16 false positives eliminated through
manual source verification. Audit scope: full codebase (PHP + JS),
~70 files reviewed across 5 parallel subagent sweeps with 3 rounds
of manual verification. No new exploitable security vulnerabilities
confirmed. Coverage: 95.87% stmt, 87.20% branch. Tests: 13,994
in 172 suites.

Use the section below as the authoritative current backlog.

---

## v71 Current Priorities

| # | Priority | ID | Status | Description |
|---|----------|-----|--------|-------------|
| 1 | **MED** | P2-252 | ✅ Fixed | InlineTextEditor stale layer ref |
| 2 | **MED** | P2-253 | ✅ Fixed | TextBoxRenderer zero-dimension |
| 3 | Low | P3-254 | ✅ Fixed | TextSanitizer Unicode hardening |
| 4 | Low | P3-255 | ✅ Fixed | ViewerManager concurrent refresh |
| 5 | Low | P3-256 | ✅ Fixed | SmartGuides redundant conditional |
| 6 | Low | P3-257 | ✅ Fixed | ContextMenu missing Home/End |
| 7 | Doc | D-071-01 | ✅ Fixed | LTS_BRANCH_STRATEGY.md versions |
| 8 | Doc | D-071-02 | ✅ Fixed | Test count 13,981→13,994 |

**Carried forward from v69:**
- P3-233 (triple getLayerBounds) — deferred structural
- P3-234 (LayerListRenderer duplication) — deferred structural
- P3-236 (keyboard drag) — deferred structural
- P3-241 (duplicate whitelists) — deferred structural

**Total open backlog:** 4 deferred structural items.

---

## v70 Audit Results (April 8, 2026)

| # | Priority | ID | Status | Description |
|---|----------|-----|--------|-------------|
| 1 | **MED** | P2-245 | ✅ Fixed | i18n duplicate key |
| 2 | Low | P3-246 | ✅ Fixed | Missing message registrations |
| 3 | Low | P3-247 | ✅ Fixed | PresetStorage import sanitization |
| 4 | Low | P3-248 | ❌ FP | EffectsRenderer canvas cached |
| 5 | Low | P3-249 | ✅ Fixed | Path tool silent point cap |
| 6 | Low | P3-250 | ✅ Fixed | Text bounds rough estimate |
| 7 | Low | P3-251 | ✅ Fixed | PHP file count doc drift |
| 8 | Doc | D-070-01 | ✅ Fixed | PHP metrics stale in docs |

**Carried forward from v69:**
- P3-233 (triple getLayerBounds) — deferred structural
- P3-234 (LayerListRenderer duplication) — deferred structural
- P3-236 (keyboard drag) — deferred structural
- P3-241 (duplicate whitelists) — deferred structural
- D-069-01–18 (documentation drift) — 18 items

**Deferred structural items:** P3-233 (triple getLayerBounds),
P3-234 (LayerListRenderer duplication), P3-236 (keyboard drag),
P3-241 (duplicate whitelists). These require careful design work.

---

## v1.5.63 Improvement Sprint

**Goal:** Structural quality improvements — remove dead schema, push branch
coverage, and extract cache logic from the largest god class.

**Result:** All 3 priorities completed. 63 new tests (11,847 → 11,910).
APICacheManager extracted as standalone module from APIManager.
Coverage at v59: 94.43% stmts, 84.32% branches (verified v59 fix pass).
Post-v59 commits shifted to 94.28% stmts, 84.18% branches (verified v60).

### Sprint Priorities

| # | Priority | Description | Effort | Target |
|---|----------|-------------|--------|--------|
| 1 | **P3-146** | Remove dead `layer_set_usage` table | 1h | ✅ 0 dead schema references |
| 2 | **Branch Coverage** | Push branch coverage from 82.58% to 84.53% | 4-6h | ✅ 84.53% branches (+1.95%) |
| 3 | **God Class** | Extract APICacheManager from APIManager.js | 3-4h | ✅ APICacheManager (152 lines) extracted |
| 4 | Lazy-load | Lazy-load ShapeLibrary + EmojiPicker data files | 2h | ✅ Already implemented (verified) |
| 5 | E2E | Expand Playwright E2E test coverage | 2h | ✅ 37 new tests (properties + transforms) |

### P3-146: Dead Table Removal (9 steps)

Remove the `layer_set_usage` table — dead code since creation. Zero reads
or writes in LayersDatabase.php. ~52 references across 12+ files.

Files to modify:
- `sql/patches/patch-drop-layer_set_usage.sql` — CREATE (drop migration)
- `src/Database/LayersSchemaManager.php` — Remove 6 reference areas + add drop
- `src/LayersConstants.php` — Remove `TABLE_LAYER_SET_USAGE` constant
- `sql/tables/layer_set_usage.sql` — DELETE (standalone create script)
- `sql/layers_tables.sql` — Remove CREATE TABLE block
- `sql/patches/patch-add-lsu_usage_count.sql` — DELETE (dead patch)
- `Mediawiki-layer_set_usage-table.mediawiki` — DELETE (dead docs)
- `Mediawiki-Extension-Layers.mediawiki` — Remove table2 infobox reference
- `Mediawiki-layer_assets-table.mediawiki` — Remove related table ref
- `Mediawiki-layer_sets-table.mediawiki` — Remove related table ref
- `tests/LayersTest.php` — Remove table existence test
- `docs/REL1_39_BACKPORT_ANALYSIS.md` — Remove table listing

### Branch Coverage Push (Target: 88%+)

Top files by stmt-to-branch gap (focus areas for new tests):

| File | Stmts | Branches | Gap |
|------|-------|----------|-----|
| IdGenerator.js | 100.0% | 75.0% | 25.0% |
| TimeoutTracker.js | 100.0% | 78.6% | 21.4% |
| LayerDragDrop.js | 94.4% | 78.9% | 15.5% |
| LayerRenderer.js | 95.2% | 80.8% | 14.4% |
| ExportController.js | 92.8% | 80.6% | 12.2% |
| LayerPanel.js | 90.6% | 80.2% | 10.4% |

All previously sub-75% files now above 87%: SpecialSlides (93.2%), CanvasEvents (92.8%),
LayerDefaults (87.5%), PropertyBuilders (87.7%), SelectionRenderer (95.5%).

### God Class Extraction: APICacheManager (Completed)

Extracted 1 focused module from APIManager.js (1,640 lines):
1. **APICacheManager** (152 lines): `getCached`, `setCache`, `invalidateCache`, `buildCacheKey`, `clearFreshnessCache` — ✅ Done
2. **RequestManager** (~250 lines): `_trackRequest`, `_clearRequest`, `_abortAllRequests`, `performSaveWithRetry` — Deferred (high coupling risk)
3. **DataProcessor** (~300 lines): `processLayersData`, `extractLayerSetData`, `_processRevisionData`, `_processSetNameData` — Deferred (high coupling risk)

APIManager.js delegates to APICacheManager with inline fallback for backward compatibility.
16 unit tests cover the extracted module. RequestManager/DataProcessor deferred due to
tight coupling to editor state and save flow — extraction would require extensive callback
wiring with marginal benefit.

---

## Verified Current Backlog (Authoritative as of March 31, 2026 — v68 fix pass)

| Area | Verified Open Items | Est. Effort |
|------|---------------------|-------------|
| PHP (Input Sanitization) | 0 | — |
| PHP (Dead Code / Style) | 0 | — |
| JS (Accessibility) | 0 | — |
| Documentation Drift | 0 | — |
| **Total** | **0 open code** + 0 doc | — |

### Current Priorities (v68)

| # | Issue | Ref | Priority | Status |
|---|-------|-----|----------|--------|
| 40.01 | ApiLayersRename missing sanitize() | P2-218 | MED | ✅ Fixed |
| 40.02 | ApiLayersInfo unused $hasMore | P3-219 | Low | ✅ Fixed |
| 40.03 | UIHooks mixed static/instance methods | P3-220 | Low | ✅ Fixed |
| 40.04 | SpecialSlides buttons missing aria-label | P3-221 | Low | ✅ Fixed |
| 40.05 | SpecialSlides search input missing label | P3-222 | Low | ✅ Fixed |
| 40.06 | SpecialSlides pagination a11y gaps | P3-223 | Low | ✅ Fixed |
| 40.07 | ARCHITECTURE.md test count 13,880→13,882 | D-068-01 | Doc | ✅ Fixed |
| 40.08 | wiki/Home.md line 35 test count inconsistency | D-068-02 | Doc | ✅ Fixed |
| 40.09 | ARCHITECTURE.md vs wiki/Home i18n ambiguity | D-068-03 | Doc | ✅ Fixed |
| 40.10 | DEVELOPER_ONBOARDING.md stale line counts | D-068-04 | Doc | ✅ Fixed |

### v68 Notes

- `npm test` passes on `main`: 172 Jest suites, 13,981 tests,
  95.87% statement coverage, 87.20% branch coverage.
- `npm run test:php` passes cleanly.
- No new exploitable SQL injection, CSRF, XSS, or permission-bypass
  issues were confirmed in the v68 audit.
- 40+ candidate issues were verified against source code and
  eliminated as false positives during this audit.
- All 6 code items and 4 doc drift items fixed in single pass.

### Current Priorities (v67)

| # | Issue | Ref | Priority | Status |
|---|-------|-----|----------|--------|
| 39.01 | AuditTrailTraitTest breaks PHP QA command | P2-216 | MED | ✅ Fixed |
| 39.02 | Standalone PHPUnit trait autoload broken | P2-217 | MED | ✅ Fixed |
| 39.03 | LTS branch strategy stale metrics | D-067-01 | Low | ✅ Fixed |
| 39.04 | Architecture doc stale i18n/version data | D-067-02 | Low | ✅ Fixed |
| 39.05 | Slide mode doc stale release banner | D-067-03 | Low | ✅ Fixed |
| 39.06 | Slide mode issues doc stale test count | D-067-04 | Low | ✅ Fixed |
| 39.07 | Redundant SQL variants | P3-147 | Low | ✅ Fixed |
| 39.08 | LayerValidatorInterface unused | P3-148 | Low | ✅ Removed |

### v67 Notes

- `npm test` passes on `main`: 172 Jest suites, 13,981 tests,
  95.87% statement coverage, 87.20% branch coverage.
- `scripts/verify-metrics.js` publishes **785** `layers-` i18n keys;
  the current-state docs are now aligned to that published metric.
- `npm run test:php` passes cleanly.
- `php vendor/bin/phpunit --configuration phpunit.xml` passes with 539
  tests and 7 skipped.
- P3-147 is now closed by normalizing legacy `ls_img_name` rows during
  schema updates and simplifying runtime database lookups to one
  canonical DB key.
- P3-148 is now closed by removing the unused validator interface and
  its dead `extension.json` autoload entry.
- No new exploitable SQL injection, CSRF, XSS, or permission-bypass
  issues were confirmed in the v67 audit.

### Current Priorities (v59)

| # | Issue | Ref | Priority | Status |
|---|-------|-----|----------|--------|
| 31.01 | AlignmentController.moveLayer missing types | P2-166 | MED | ✅ Fixed |
| 31.02 | AlignmentController.getLayerBounds missing types | P2-167 | MED | ✅ Fixed |
| 31.03 | HitTestController skips locked layers | P2-168 | MED | ✅ Fixed |
| 31.04 | Foreign file SHA1 mismatch on deletion | P2-169 | MED | ✅ Fixed |
| 31.05 | ApiLayersList enrichWithUserNames divergent | P2-170 | MED | ✅ Fixed |
| 31.06 | CanvasManager.emitTransforming JSON clone | P3-171 | Low | ✅ Fixed |
| 31.07 | Dimension text drag not rAF-throttled | P3-172 | Low | ✅ Fixed |
| 31.08 | PresetStorage.importFromJson no sanitize | P3-173 | Low | ✅ Fixed |
| 31.09 | updateLayer floods undo history | P3-174 | Low | 🔲 Deferred |
| 31.10 | duplicateSelected fallback partial offset | P3-175 | Low | 🔲 Deferred |
| 31.11 | Duplicate JSDoc in CanvasManager | P3-176 | Low | ✅ Fixed |
| 31.12 | SelectionManager visibility check | P3-177 | Low | ✅ Fixed |
| 31.13 | BackgroundLayerController cssText | P3-178 | Low | ✅ Fixed |
| 31.14 | deleteNamedSet missing FOR UPDATE | P3-179 | Low | ✅ Fixed |
| 31.15 | EditLayersAction returnTo allowlist | P3-180 | Low | ✅ Fixed |
| 31.16 | ApiLayersRename inconsistent defaults | P3-181 | Low | ✅ Fixed |
| 31.17 | SlideHooks static cache persistence | P3-182 | Low | ✅ False Positive |
| 31.18 | StaticLoggerAwareTrait stale logger | P3-183 | Low | ✅ False Positive |
| 31.19 | RichTextToolbar incomplete destroy | P3-184 | Low | ✅ Fixed |
| 31.20 | HelpDialog keydown listener leak | P3-185 | Low | ✅ False Positive |
| 31.21 | Coverage numbers wrong (8+ files) | D-059-01 | Doc | ✅ Fixed |
| 31.22 | i18n count wrong (5+ files) | D-059-02 | Doc | ✅ Fixed |
| 31.23 | MW.org page stale test metrics | D-059-03 | Doc | ✅ Fixed |
| 31.24 | SLIDES_REQUIREMENTS says Planning Phase | D-059-04 | Doc | ✅ Fixed |
| 31.25 | FUTURE_IMPROVEMENTS Angle Dim. proposed | D-059-05 | Doc | ✅ Fixed |
| 31.26 | layer_set_usage mediawiki doc (table removed) | D-059-06 | Doc | ✅ Fixed |
| 31.27 | CONTRIBUTING.md stale test count | D-059-07 | Doc | ✅ Fixed |
| 31.28 | KNOWN_ISSUES.md header version | D-059-08 | Doc | ✅ Fixed |
| 31.29 | ARCHITECTURE.md 8+ stale metrics | D-059-09 | Doc | ✅ Fixed |
| 31.30 | GOD_CLASS_REFACTORING_PLAN stale | D-059-10 | Doc | ✅ Not stale (dated) |
| 31.31 | PROJECT_GOD_CLASS_REDUCTION stale | D-059-11 | Doc | ✅ Not stale (cross-ref) |
| 31.32 | ACCESSIBILITY.md missing M/D shortcuts | D-059-12 | Doc | ✅ Fixed |
| 31.33 | wiki/Home.md i18n count 780→835 | D-059-13 | Doc | ✅ Fixed |
| 31.34 | buildImageNameLookup redundant SQL | P3-147 | Low | ✅ Accepted |
| 31.35 | LayerValidatorInterface unused | P3-148 | Low | 🔲 Deferred |

### v59 Notes

- v58 verification pass: all 3 v58 code fixes (P3-163 to P3-165)
  confirmed intact. All 7 v58 doc drift fixes confirmed.
- v1.5.63 sprint: P3-146 dead table removal confirmed. APICacheManager
  extraction confirmed. 63 new tests confirmed (11,847→11,910).
  However, the claimed coverage improvement (92.88%→94.54%) was NOT
  confirmed — fresh `npx jest --coverage` produces 94.43%/84.32%
  (minor discrepancy from claimed 94.54%/84.53%). D-059-01 fixed.
- i18n count correction: 786 (from D-058-05 fix) was also wrong.
  Actual count is 835 (verified via direct JSON key count minus
  @metadata).
- 9 false positives eliminated: SlideHooks CSS injection (ColorValidator
  strict), LayerRenderer.js line count (999 not 1000), scaleLayer
  shallow copy (.map creates new array), SpecialSlides URL (mw.util
  handles encoding), ImportExportManager prototype pollution (low
  impact), DialogManager Promise (small closure), pruneOldRevisions
  SQL (int list), StaticLoggerAwareTrait isolation (PHP trait semantics),
  JS file count (159 includes dist/).
- Recommended fix order: P2-166/P2-167 (pair), P2-168, P2-169, then
  LOW items. Doc drift D-059-01 is high priority (wrong metrics across
  8+ files). D-059-04/D-059-05/D-059-06 are embarrassing (shipped
  features documented as planned/removed).

### Current Priorities (v58 — All Fixed)

| # | Issue | Ref | Priority | Status |
|---|-------|-----|----------|--------|
| 30.01 | _cloneLayer() duplicated across 3 controllers | P3-163 | Low | ✅ Fixed |
| 30.02 | PropertyBuilders.js 7x untracked setTimeout(0) | P3-164 | Low | ✅ Fixed |
| 30.03 | CanvasManager.continueDrawing() untracked RAF | P3-165 | Low | ✅ Fixed |
| 30.04 | CHANGELOG.md v1.5.62 wrong coverage | D-058-01 | Low | ✅ Fixed |
| 30.05 | wiki/Changelog.md same wrong coverage | D-058-02 | Low | ✅ Fixed |
| 30.06 | MW.org page date stale (03-14→03-17) | D-058-03 | Low | ✅ Fixed |
| 30.07 | CHANGELOG vs wiki/Changelog divergence | D-058-04 | Low | ✅ Fixed |
| 30.08 | codebase_review i18n count 780→786 | D-058-05 | Low | ✅ Fixed |
| 30.09 | codebase_review PHP lines ~15,216→~15,174 | D-058-06 | Low | ✅ Fixed |
| 30.10 | copilot-instructions PHP lines stale | D-058-07 | Low | ✅ Fixed |
| 30.11 | layer_set_usage table dead | P3-146 | Low | ✅ Fixed |
| 30.12 | buildImageNameLookup redundant SQL | P3-147 | Low | ✅ Accepted |
| 30.13 | LayerValidatorInterface unused | P3-148 | Low | 🔲 Deferred |

### v58 Notes

- v57 verification pass: all 5 v57 code fixes confirmed intact. All 5
  doc drift fixes confirmed. P3-146/P3-147/P3-148 carried forward
  (unchanged).
- Full codebase audit (all 41 PHP files, all 158 JS modules, all docs):
  **0 CRITICAL, 0 HIGH, 0 MEDIUM, 3 LOW** code items found. Plus
  7 documentation drift items (2 fixed in-place during review).
- 11 false positives eliminated during verification (RenderCoordinator
  timeout, DrawingController geometry, CanvasEvents cleanup, ColorValidator
  method, DraftManager subscription, ImageLayerRenderer cycle, ApiLayersInfo
  null, PresetDropdown state, SVG metadata, InlineTextEditor innerHTML,
  RichTextToolbar innerHTML).
- Metrics verified: 11,847 tests (stable), 92.88% stmt coverage (stable),
  82.58% branch (stable), ~113,552 JS lines, ~15,174 PHP lines, 158 JS
  files, 786 i18n keys (was 780).

### Current Priorities (v57 — All Fixed)

| # | Issue | Ref | Priority | Status |
|---|-------|-----|----------|--------|
| 29.01 | deleteNamedSet() missing transaction | P2-138 | MED | ✅ Fixed |
| 29.02 | ApiLayersRename wrong error constant | P2-139 | MED | ✅ Fixed |
| 29.03 | ApiLayersSave duplicated validation | P2-140 | MED | ✅ Fixed |
| 29.04 | ShadowRenderer DOMMatrix no feature check | P3-161 | Low | ✅ Fixed |
| 29.05 | CanvasEvents require() fallback | P3-162 | Low | ✅ Fixed |
| 29.06 | Test count stale (11,606→11,847) | D-057-01 | Low | ✅ Fixed |
| 29.07 | Coverage stale (91.32%→92.88%) | D-057-02 | Low | ✅ Fixed |
| 29.08 | ARCHITECTURE.md god class heading | D-057-03 | Low | ✅ Fixed |
| 29.09 | SLIDE_MODE.md references v1.5.59 | D-057-04 | Low | ✅ Fixed |
| 29.10 | NAMED_LAYER_SETS.md version metadata | D-057-05 | Low | ✅ Fixed |
| 29.11 | layer_set_usage table dead | P3-146 | Low | ✅ Fixed |
| 29.12 | buildImageNameLookup redundant SQL | P3-147 | Low | ✅ Accepted |
| 29.13 | LayerValidatorInterface unused | P3-148 | Low | 🔲 Deferred |

### v57 Notes

- v56 verification pass: all 11 v56 code fixes confirmed intact. All 8
  doc drift fixes confirmed. P3-159/P3-160 verified resolved (>98%).
  P3-146/P3-147/P3-148 carried forward (unchanged).
- Full codebase audit (all 41 PHP files, all 158 JS modules, all docs):
  **3 MEDIUM (transaction gap, error constant, validation duplication),
  2 LOW (DOMMatrix feature detection, require() fallback).** Plus
  5 documentation drift items.
- 12 false positives eliminated during verification.
- Metrics verified: 11,847 tests (was 11,606), 92.88% stmt coverage
  (was 91.32%), 82.58% branch (was 81.69%), ~113,550 JS lines, ~15,216
  PHP lines, 158 JS files.

### Current Priorities (v56 — All Fixed)

| # | Issue | Ref | Priority | Status |
|---|-------|-----|----------|--------|
| 28.01 | RichTextConverter.escapeCSSValue() insufficient | P1-059 | **HIGH** | ✅ Fixed |
| 28.02 | ErrorHandler missing recursion guard | P1-060 | **HIGH** | ✅ Fixed |
| 28.03 | PresetDropdown innerHTML with getMessage() | P2-133 | MED | ✅ Fixed |
| 28.04 | PresetStorage.load() no schema validation | P2-134 | MED | ✅ Fixed |
| 28.05 | LayerPanel.updateSwatchColor CSS injection | P2-135 | MED | ✅ Fixed |
| 28.06 | init.js wikipage.content hook without guard | P2-136 | MED | ✅ Fixed |
| 28.07 | RenderCoordinator JSON.stringify per dirty check | P2-137 | MED | ✅ Fixed |
| 28.08 | GradientEditor._applyPreset() no validation | P3-157 | Low | ✅ Fixed |
| 28.09 | LayerItemFactory role="button" without keyboard | P3-158 | Low | ✅ Fixed |
| 28.10 | HelpDialog.js zero test coverage | P3-159 | Low | ✅ Resolved (99.42% stmts) |
| 28.11 | TransformController.js 65% branch coverage | P3-160 | Low | ✅ Resolved (98.16% stmts) |
| 28.12 | Test count stale (11,494→11,606) | D-056-01 | Low | ✅ Fixed |
| 28.13 | README badge shows 11,474 | D-056-02 | Low | ✅ Fixed |
| 28.14 | i18n key count was correct (780) | D-056-03 | Low | ✅ Fixed |
| 28.15 | PHPUnit file count stale (31→34) | D-056-04 | Low | ✅ Fixed |
| 28.16 | MW.org page test count 11,474 | D-056-05 | Low | ✅ Fixed |
| 28.17 | THIRD_PARTY_LICENSES emoji count wrong | D-056-06 | Low | ✅ Fixed |
| 28.18 | README version date mismatch | D-056-07 | Low | ✅ Fixed |
| 28.19 | docs/README.md severely stale | D-056-08 | Low | ✅ Fixed |
| 28.20 | layer_set_usage table dead | P3-146 | Low | ✅ Removed |
| 28.21 | buildImageNameLookup redundant SQL | P3-147 | Low | ✅ Accepted |
| 28.22 | LayerValidatorInterface unused in DI | P3-148 | Low | 🔲 Deferred |

- v55 verification pass: all 9 v55 code fixes confirmed intact. All 3
  reclassified false positives confirmed (P2-132, P3-155, P3-156).
  P3-146/P3-147/P3-148 carried forward (unchanged).
- Full codebase audit (all 41 PHP files, all 156 JS modules, all docs):
  **2 HIGH (CSS escaping gap, recursion guard), 5 MEDIUM (innerHTML,
  schema validation, cssText injection, hook guard, JSON.stringify perf),
  6 LOW (gradient validation, ARIA keyboard, 2 coverage gaps).** Plus
  8 documentation drift items.
- 9 false positives eliminated during verification.
- Metrics verified: 11,606 tests (was 11,494), 786 i18n keys (was 780),
  33 PHPUnit files (was 31), ~113,444 JS lines, ~15,216 PHP lines.

### P3-146 Removal Plan: `layer_set_usage` Table

**Decision:** Remove. The table has been dead code since creation — zero
reads/writes in `LayersDatabase.php`. If usage tracking is ever needed,
it should be designed against actual requirements, not speculative schema.

**When:** Bundle with the next schema-touching change or minor version bump.
Not urgent — the empty table costs negligible disk/runtime overhead.

**Steps:**
1. Create `sql/patches/patch-drop-layer_set_usage.sql`:
   `DROP TABLE IF EXISTS /*_*/layer_set_usage;`
2. `LayersSchemaManager.php`: Remove all `layer_set_usage` references:
   - `addExtensionTable` call (~L46)
   - `addExtensionField` for `lsu_usage_count` (~L58)
   - CHECK constraints in `ensureCheckConstraints()` (~L194)
   - FK references in `ensureForeignKeys()` (~L461)
   - Schema validation in `SCHEMA_CONFIG` (~L565)
   - Add `addExtensionUpdate` to run the drop patch
3. `LayersConstants.php`: Remove `TABLE_LAYER_SET_USAGE` (~L239)
4. `sql/tables/layer_set_usage.sql`: Delete file
5. `sql/layers_tables.sql`: Remove the `layer_set_usage` CREATE TABLE block
6. `sql/patches/patch-add-lsu_usage_count.sql`: Delete file (dead patch)
7. `Mediawiki-layer_set_usage-table.mediawiki`: Delete file
8. Test: Run `php maintenance/update.php` on MySQL and SQLite
9. Update `extension.json` if table is referenced there

### v55 Notes

- v54 verification pass: all 8 code fixes confirmed intact; all 14 doc
  drift fixes confirmed. P3-146/P3-147 carried forward.
- Full codebase audit (all 41 PHP files, all 156 JS modules, all docs):
  **1 HIGH (missing import), 5 MEDIUM (duplication, error handling, UX),
  7 LOW (cache, accessibility, documentation).**
- 13 false positives eliminated during verification (CustomShapeRenderer
  opacity, SVG metadata, RenderCoordinator hash, CanvasManager destroy,
  PolygonStarRenderer gradient, ResizeCalculator ellipse, DrawingController
  phase, WikitextHooks reset, OverflowException, GroupRights, ViewerManager
  cancel, TextSanitizer regex, FIFO security).

### Current Priorities (v54 — All Fixed/Carried)

| # | Issue | Ref | Priority | Status |
|---|-------|-----|----------|--------|
| 26.01 | IDOR: `id:` prefix fetches any layer set without file check | P1-057 | **HIGH** | ✅ Fixed |
| 26.02 | enrichRowsWithUserNames queries user table directly | P2-124 | MED | ✅ Fixed |
| 26.03 | EditLayersAction set name regex rejects Unicode/spaces | P2-125 | MED | ✅ Fixed |
| 26.04 | Arrow key conflict: simultaneous nudge + pan | P2-126 | MED | ✅ Fixed |
| 26.05 | TextRenderer double shadow on stroke+fill (non-spread) | P2-127 | MED | ✅ Fixed |
| 26.06 | layer_set_usage table dead/unimplemented | P3-146 | Low | 🔲 Deferred |
| 26.07 | buildImageNameLookup redundant SQL variants | P3-147 | Low | 🔲 Deferred |
| 26.08 | LayerValidatorInterface unused in DI | P3-148 | Low | 🔲 Deferred |
| 26.09 | ThumbnailRenderer no own color validation | P3-149 | Low | ❌ False positive |
| 26.10 | ShadowRenderer._tempCanvas grows unboundedly | P3-150 | Low | ✅ Fixed |
| 26.11 | ImageLayerRenderer closures hold ref after destroy | P3-151 | Low | ✅ Fixed |
| 26.12 | EffectsRenderer division by zero in blur fill | P3-152 | Low | ✅ Fixed |
| 26.13 | JS file/line count stale across docs | D-054-01 | Low | ✅ Fixed |
| 26.14 | Test count stale (11,474 → 11,494) | D-054-02 | Low | ✅ Fixed |
| 26.15 | PHP line count stale | D-054-03 | Low | ✅ Fixed |
| 26.16 | God class count stale (23 → 26) | D-054-04 | Low | ✅ Fixed |
| 26.17 | CONTRIBUTING.md grossly stale metrics | D-054-05 | Low | ✅ Fixed |
| 26.18 | ARCHITECTURE.md stale version and metrics | D-054-06 | Low | ✅ Fixed |
| 26.19 | Mediawiki-Extension-Layers.mediawiki multiple issues | D-054-07 | Low | ✅ Fixed |
| 26.20 | LTS_BRANCH_STRATEGY.md stale throughout | D-054-08 | Low | ✅ Fixed |
| 26.21 | SLIDE_MODE_ISSUES.md extremely stale test count | D-054-09 | Low | ✅ Fixed |
| 26.22 | Testing-Guide.md wrong coverage | D-054-10 | Low | ✅ Fixed |
| 26.23 | Architecture-Overview.md stale metrics | D-054-11 | Low | ✅ Fixed |
| 26.24 | Frontend-Architecture.md stale metrics | D-054-12 | Low | ✅ Fixed |
| 26.25 | Home.md stale "What's New" section | D-054-13 | Low | ✅ Fixed |
| 26.26 | Installation.md stale branch versions | D-054-14 | Low | ✅ Fixed |

### v54 Notes

- v53 verification pass: all 4 v53 doc fixes confirmed. P3-145 **resolved**
  (tests now exist at `tests/jest/SpecialSlides.test.js`).
- Full codebase audit (all 41 PHP files, all 156 JS modules, all .md/.mediawiki):
  **1 security HIGH (IDOR), 4 medium bugs, 7 low code issues, 14 doc items.**
- 7 false positives eliminated during verification (boolean normalization,
  XSS in HelpDialog, SVG injection, ClipboardController, EffectsRenderer,
  WikitextHooks, ThumbnailRenderer cache key).
- **8 code fixes applied** (commit 0cba25e2): P1-057, P2-124–P2-127,
  P3-150–P3-152. P3-149 reclassified as false positive.
  P3-146/P3-147/P3-148 deferred (schema/data migration needed or low value).
- Remaining 2 items: 2 low code deferrals (P3-146, P3-147).

### Current Priorities (v53 — All Fixed/Resolved)

| # | Issue | Ref | Priority | Status |
|---|-------|-----|----------|--------|
| 25.01 | Coverage 92.35% overstated → correct to 91.32% | D-053-01 | Low | ✅ Fixed |
| 25.02 | CHANGELOG.md + wiki/Changelog.md test count 11,450 → 11,474 | D-053-02 | Low | ✅ Fixed |
| 25.03 | codebase_review.md grade section test count 11,450 → 11,474 | D-053-03 | Low | ✅ Fixed |
| 25.04 | i18n count inconsistency (784/778/780) → corrected to 780 | D-053-04 | Low | ✅ Fixed |
| 25.05 | SpecialSlides.js has zero test coverage | P3-145 | Low | ✅ Resolved |

### v53 Notes

- v52 verification pass: all 4 v52 issues confirmed fixed. No regressions.
- Full codebase audit (all 41 PHP files + all major JS modules + docs): **no
  new security vulnerabilities, functional bugs, or logic errors found.**
- 4 documentation inaccuracies found and fixed (coverage overstated, stale
  test counts, i18n count triple inconsistency).
- 1 testing gap found: SpecialSlides.js 0% coverage (open).
- Coverage corrected from claimed 92.35% to actual measured 91.32%.

| # | Issue | Ref | Priority | Status |
|---|-------|-----|----------|--------|
| 24.01 | APIManager.js missing blank line between methods | CODE-052-01 | Low | ✅ Fixed |
| 24.02 | README.md test count 11,445 → 11,450 | D-052-01 | Low | ✅ Fixed |
| 24.03 | codebase_review.md test count 11,445 → 11,450 | D-052-02 | Low | ✅ Fixed |
| 24.04 | codebase_review.md i18n key count 832 → 784 | D-052-03 | Low | ✅ Fixed |

### v52 Notes

- v51 verification pass: both v51 issues confirmed fixed in v1.5.62.
- Full codebase audit (all 41 PHP files + major JS modules): **no new
  security vulnerabilities, functional bugs, or logic errors found.**
- 4 new items found: 1 code style, 3 documentation inaccuracies.
- All 4 fixed same session.

### Current Priorities (v51 — All Fixed in v1.5.62)

| # | Issue | Ref | Priority | Status |
|---|-------|-----|----------|--------|
| 23.01 | ClipboardController paste offset skips angle dim anchors | P3-143 | Low | ✅ Fixed v1.5.62 |
| 23.02 | DrawingController._angleDimensionPhase uninitialized | P3-144 | Low | ✅ Fixed v1.5.62 |

### v51 Notes

- v50 verification pass: all 7 v50 issues confirmed fixed in v1.5.61.
- **2 new items found**: both LOW (canvas clip offset, constructor init).
- **Both fixed in v1.5.62.**
|---|-------|-----|----------|--------|
| 22.01 | SpecialSlides canDelete checks 'delete' not 'layers-admin' | P1-056 | HIGH | ✅ Fixed v1.5.61 |
| 22.02 | Smart guides broken for path layers (incomplete P1-053 fix) | P2-122 | MED | ✅ Fixed v1.5.61 |
| 22.03 | ApiLayersInfo uses deprecated getDBLoadBalancer() API | P2-123 | MED | ✅ Fixed v1.5.61 |
| 22.04 | ARCHITECTURE.md stale coverage 92.19% / 11,421 tests | D-050-01 | Low | ✅ Fixed v1.5.61 |
| 22.05 | CHANGELOG.md v1.5.60 claims wrong coverage 92.19% | D-050-02 | Low | ✅ Fixed v1.5.61 |
| 22.06 | wiki/Changelog.md same stale coverage as D-050-02 | D-050-03 | Low | ✅ Fixed v1.5.61 |
| 22.07 | README.md god-class count contradiction (22 vs 23) | D-050-04 | Low | ✅ Fixed v1.5.61 |

### v50 Notes

- v49 verification pass: all 54 v49 issues confirmed fixed in v1.5.59/v1.5.60.
- **P1-053 partially fixed**: path type still returns `{x:0,y:0}` in
  `_getRefPoint()`. Re-tracked as P2-122.
- **7 new items found**: 1 HIGH, 2 MEDIUM, 4 documentation LOW.
- **All 7 fixed in v1.5.61.**

### v49 Items (All Fixed in v1.5.59/v1.5.60)

| # | Issue | Ref | Status |
|---|-------|-----|--------|
| 21.01 | LayersApiHelperTrait admin check uses page-delete right | P1-045 | ✅ Fixed |
| 21.02 | SpecialSlides.php DB before permission check | P1-046 | ✅ Fixed |
| 21.03 | SpecialEditSlide.php DB before permission check | P1-047 | ✅ Fixed |
| 21.04 | APIManager cache exception hangs Promise forever | P1-048 | ✅ Fixed |
| 21.05 | APIManager .catch() drops jQuery `result` (4 sites) | P1-049 | ✅ Fixed |
| 21.06 | HistoryManager lastSaveHistoryIndex not decremented | P1-050 | ✅ Fixed |
| 21.07 | EditorBootstrap duplicate editors in production | P1-051 | ✅ Fixed |
| 21.08 | ValidationManager wrong bounds vs. server | P1-052 | ✅ Fixed |
| 21.09 | Smart guides non-functional for line/arrow/path/dim | P1-053 | ✅ Fixed (path type → P2-122, v1.5.61) |
| 21.10 | ZoomPanController fitToWindow null parentNode | P1-054 | ✅ Fixed |
| 21.11 | ZoomPanController zoomToFitLayers null parentNode | P1-055 | ✅ Fixed |
| 21.12 | TextSanitizer zero-width space corrupts user text | P2-104 | ✅ Fixed |
| 21.13 | blend property bypasses enum validation | P2-105 | ✅ Fixed |
| 21.14 | usleep() blocking in DB retry loop | P2-106 | ✅ Fixed |
| 21.15 | N+1 user lookup in ApiLayersInfo | P2-107 | ✅ Fixed |
| 21.16 | Cache invalidation errors silently suppressed | P2-108 | ✅ Fixed |
| 21.17 | wfLogWarning() deprecated in RateLimiter | P2-109 | ✅ Fixed |
| 21.18 | ApiLayersRename wrong error code for invalid format | P2-110 | ✅ Fixed |
| 21.19 | parseMWTimestamp fallback uses local timezone | P2-111 | ✅ Fixed |
| 21.20 | RevisionManager mutates currentSetName before load | P2-112 | ✅ Fixed |
| 21.21 | DraftManager auto-save bypasses isRecoveryMode | P2-113 | ✅ Fixed |
| 21.22 | APIManager hardcodes layer limit 100 | P2-114 | ✅ Fixed |
| 21.23 | EventManager nudge bypasses StateManager | P2-115 | ✅ Fixed |
| 21.24 | DraftManager storage key collision | P2-116 | ✅ Fixed |
| 21.25 | CanvasManager emitTransforming RAF post-destroy | P2-117 | ✅ Fixed |
| 21.26 | ZoomPanController animationFrameId stale on complete | P2-118 | ✅ Fixed |
| 21.27 | SelectionRenderer AngleDimensionRenderer per-frame alloc | P2-119 | ✅ Fixed |
| 21.28 | TransformController _arrowTipRafId missing from ctor | P2-120 | ✅ Fixed |
| 21.29 | TransformController text-drag state vars uninitialized | P2-121 | ✅ Fixed |
| 21.30 | Documentation: README/CHANGELOG wrong coverage % | D-049 | ✅ Fixed |
| 21.31 | Documentation: ARCHITECTURE.md god class table gaps | D-049 | ✅ Fixed |
| 19.7 | Missing tests for ViewerIcons module | P3-127 | ✅ Fixed |
| 19.8 | Stale secondary docs cleanup | P2-098 | ✅ Fixed |

### v48 Notes

- Full re-audit of `main` branch; all findings individually verified.
- **3 new bugs found:** 1 HIGH (P1-044, CanvasManager division by zero),
  2 MEDIUM (P2-102 angle dimension, P2-103 arrow tip RAF guards).
- **16 false positives eliminated** during v48 verification rounds.
- God class count corrected from 21 → 23 (3 files newly tracked:
  AngleDimensionRenderer 1,067, CanvasEvents 1,033, CalloutRenderer 1,000).
- PHP lines updated from ~15,161 → ~15,187.
- `npm test` passed with **167 suites / 11,421 tests**.
- i18n key count confirmed at **832** (KNOWN_ISSUES P3-126 fix note, CHANGELOG [Unreleased], and all other sources agree; prior v48 note of 831 was in error).
- All v47 open items carried forward and re-verified as still present.

---

## Phase 22: v50 Findings — Security, Logic & Documentation (7 Items) — ALL FIXED

*All 7 items found in the March 10, 2026 v50 audit were resolved in v1.5.61.*

### PHP HIGH (1 item)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 22.01 | SpecialSlides canDelete checks 'delete' not 'layers-admin' | P1-056 | Fixed v1.5.61 | – |

**22.01 (`SpecialSlides.php` L80):** `$canDelete` is set via
`$permissionManager->userHasRight( $user, 'delete' )`. It should use
`'layers-admin'` (consistent with `LayersApiHelperTrait.php` and the
`ApiLayersDelete` server-side check). Impact: regular editors who only
have `editlayers` cannot see the delete button even when they own the
set; wiki admins with `delete` but not `layers-admin` can see it when
they shouldn't. Fix: change L80 to
`$permissionManager->userHasRight( $user, 'layers-admin' )`.

### Canvas MEDIUM (1 item)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 22.02 | Smart guides broken for path layers | P2-122 | Fixed v1.5.61 | – |

**22.02 (`TransformController.js` `_getRefPoint()`):** The incomplete
P1-053 fix handles `line`, `arrow`, `dimension`, and `angleDimension`
types but not `path`. Path layers store geometry as
`state.points: [{x,y}...]` with no top-level `x`/`y`, so the fallback
`{ x: state.x || 0, y: state.y || 0 }` always returns `{x:0, y:0}`.
Smart guides / snap alignment are therefore non-functional for any path
layer. Fix: add a `path` branch in `_getRefPoint()` that derives `x`/`y`
from `Math.min(...state.points.map(p => p.x))` and
`Math.min(...state.points.map(p => p.y))`, mirroring how other
point-array types are handled.

### PHP MEDIUM (1 item)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 22.03 | ApiLayersInfo uses deprecated getDBLoadBalancer() | P2-123 | Fixed v1.5.61 | – |

**22.03 (`ApiLayersInfo.php` `enrichRowsWithUserNames()` L524–526):**
The P2-107 fix introduced a new `enrichRowsWithUserNames()` method that
calls `MediaWikiServices::getInstance()->getDBLoadBalancer()->getConnection(DB_REPLICA)`.
Both `getDBLoadBalancer()` and `getConnection()` are deprecated in MW
1.44+ (replaced by `getConnectionProvider()->getReplicaDatabase()`). The
class already has a correct `getDb()` helper at L642 that uses the new
API. Fix: replace the inline `MediaWikiServices` call with
`$dbr = $this->getDb();`.

### Documentation LOW (4 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 22.04 | ARCHITECTURE.md stale metrics | D-050-01 | Fixed v1.5.61 | – |
| 22.05 | CHANGELOG.md v1.5.60 wrong coverage% | D-050-02 | Fixed v1.5.61 | – |
| 22.06 | wiki/Changelog.md same wrong coverage% | D-050-03 | Fixed v1.5.61 | – |
| 22.07 | README.md god class count contradiction | D-050-04 | Fixed v1.5.61 | – |

**22.04:** `docs/ARCHITECTURE.md` L34–35 says "92.19% statement coverage"
and "11,421 tests in 167 suites"; actual is 91.32%, 11,445 tests, 168
suites. L148 shows stale "95.19%" in a separate table.

**22.05:** `CHANGELOG.md` under `[1.5.60]` states "92.19% statement
coverage". Actual: 91.32%.

**22.06:** `wiki/Changelog.md` under `[1.5.60]` contains the same stale
92.19% figure.

**22.07:** `README.md` L317 says "22 files exceed 1,000 lines"; L384 in
the same file correctly says 23. The section at L317 was not updated when
`CalloutRenderer.js` was added to the god class list.

---

## Phase 21: v49 Findings — Security, Logic & Quality (54 Items) — ALL FIXED

*All 54 items found in the March 10, 2026 v49 audit were resolved in
v1.5.59/v1.5.60. P1-053 was partially fixed (path type remains broken,
re-tracked as P2-122 above).*

### PHP HIGH (3 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 21.01 | LayersApiHelperTrait admin check uses page-delete right | P1-045 | Fixed v1.5.60 | – |
| 21.02 | SpecialSlides.php DB query before permission check | P1-046 | Fixed v1.5.60 | – |
| 21.03 | SpecialEditSlide.php DB query before permission check | P1-047 | Fixed v1.5.60 | – |

**21.01:** Introduce `layers-admin` right in `extension.json`. Replace
`$user->isAllowed('delete')` with `$user->isAllowed('layers-admin')` in
`LayersApiHelperTrait.php` L106.

**21.02:** Move `$user->authorizeAction('read')` / `userHasRight()` check
above the `getLayerSetByName()` DB call in `SpecialSlides.php`.

**21.03:** Same reordering fix in `SpecialEditSlide.php`.

### JavaScript HIGH (5 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 21.04 | APIManager cache exception hangs Promise | P1-048 | Fixed v1.5.60 | – |
| 21.05 | APIManager .catch() drops jQuery result (4 sites) | P1-049 | Fixed v1.5.60 | – |
| 21.06 | HistoryManager lastSaveHistoryIndex not decremented | P1-050 | Fixed v1.5.60 | – |
| 21.07 | EditorBootstrap duplicate editors in production | P1-051 | Fixed v1.5.60 | – |
| 21.08 | ValidationManager wrong bounds vs. server | P1-052 | Fixed v1.5.60 | – |

**21.04:** Move `return;` inside the `try` block in `APIManager.js`
`loadRevisionById` cache-hit path so the catch falls through to the
network fetch.

**21.05:** Change `.then(s).catch(f)` to `.then(s, f)` at all four
call sites (L315, L640, L815, L975) to preserve jQuery deferred rejection
args.

**21.06:** After `history.shift()` in `HistoryManager.saveState()`, add:
`if (this.lastSaveHistoryIndex > 0) { this.lastSaveHistoryIndex--; }
else { this.lastSaveHistoryIndex = -1; }`

**21.07:** Move `window.layersEditorInstance = editor` in
`EditorBootstrap.js` outside the `if (debug)` guard so all code paths
register the instance.

**21.08:** In `ValidationManager.js` L240: `fontSize < 1`.
L246: `strokeWidth > 100`.

### Canvas HIGH (3 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 21.09 | Smart guides non-functional for line/arrow/path/dim | P1-053 | Partial v1.5.59 (path → P2-122) | – |
| 21.10 | ZoomPanController fitToWindow null parentNode | P1-054 | Fixed v1.5.60 | – |
| 21.11 | ZoomPanController zoomToFitLayers null parentNode | P1-055 | Fixed v1.5.60 | – |

**21.09:** In `TransformController.js` `_applySmartGuideDrag()`, derive
reference position from `getLayerBounds()` for layer types that lack
`.x`/`.y` (line, arrow, path, dimension, angleDimension, marker).

**21.10/11:** Add `if (!container) { return; }` null guards at L232 and
L295 in `ZoomPanController.js`.

### PHP MEDIUM (7 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 21.12 | TextSanitizer zero-width space injection | P2-104 | Fixed v1.5.60 | – |
| 21.13 | blend property bypasses enum validation | P2-105 | Fixed v1.5.60 | – |
| 21.14 | usleep() blocking in DB retry loop | P2-106 | Fixed v1.5.60 | – |
| 21.15 | N+1 user lookup in ApiLayersInfo | P2-107 | Fixed v1.5.60 | – |
| 21.16 | Cache invalidation errors silently suppressed | P2-108 | Fixed v1.5.60 | – |
| 21.17 | wfLogWarning() deprecated in RateLimiter | P2-109 | Fixed v1.5.60 | – |
| 21.18 | ApiLayersRename wrong error code for format failure | P2-110 | Fixed v1.5.60 | – |

### JavaScript MEDIUM (6 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 21.19 | parseMWTimestamp fallback uses local timezone | P2-111 | Fixed v1.5.60 | – |
| 21.20 | RevisionManager mutates currentSetName before load | P2-112 | Fixed v1.5.60 | – |
| 21.21 | DraftManager auto-save bypasses isRecoveryMode | P2-113 | Fixed v1.5.60 | – |
| 21.22 | APIManager hardcodes layer limit to 100 | P2-114 | Fixed v1.5.60 | – |
| 21.23 | EventManager nudge bypasses StateManager | P2-115 | Fixed v1.5.60 | – |
| 21.24 | DraftManager storage key collision | P2-116 | Fixed v1.5.60 | – |

### Canvas MEDIUM (5 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 21.25 | CanvasManager emitTransforming RAF post-destroy | P2-117 | Fixed v1.5.60 | – |
| 21.26 | ZoomPanController animationFrameId stale on complete | P2-118 | Fixed v1.5.60 | – |
| 21.27 | SelectionRenderer AngleDimensionRenderer per-frame | P2-119 | Fixed v1.5.60 | – |
| 21.28 | TransformController _arrowTipRafId missing from ctor | P2-120 | Fixed v1.5.60 | – |
| 21.29 | TransformController text-drag state vars uninitialized | P2-121 | Fixed v1.5.60 | – |

### Documentation (10 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 21.30 | README.md coverage badge 95.19% → 92.19% | D-049-01/02 | Fixed v1.5.60 | – |
| 21.31 | CHANGELOG.md [1.5.59] wrong coverage/test/god counts | D-049-03 | Fixed v1.5.60 | – |
| 21.32 | ARCHITECTURE.md god class table missing 6 entries | D-049-04/05 | Fixed v1.5.60 | – |
| 21.33 | ARCHITECTURE.md still shows 95.19% coverage | D-049-06 | Fixed v1.5.60 | – |
| 21.34 | LayersGuide.mediawiki incorrectly deprecates layerslink= | D-049-07 | Fixed v1.5.60 | – |
| 21.35 | DEVELOPER_ONBOARDING.md TransformController size wrong | D-049-08 | Fixed v1.5.60 | – |
| 21.36 | RELEASE_GUIDE.md contradicts CHANGELOG tense | D-049-09 | Fixed v1.5.60 | – |
| 21.37 | DOCUMENTATION_UPDATE_GUIDE.md 11 vs 12 files | D-049-10 | Fixed v1.5.60 | – |
| 21.38 | copilot-instructions.md god class count 22→23 | — | Fixed v1.5.60 | – |
| 21.39 | copilot-instructions.md JS god class count 18→19 | — | Fixed v1.5.60 | – |

### LOW items (15 items)

P3-128 through P3-141 (see KNOWN_ISSUES.md for details). Estimated
5-8h total.

---

## Phase 20: v48 Findings — New Bugs (3 Items)

*Target: fix 1 HIGH coordinate conversion bug, 2 MEDIUM tool/RAF
consistency bugs identified in the March 9, 2026 v48 audit.*

### HIGH (1 item — ~~fixed~~)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 20.1 | ~~CanvasManager.getMousePointFromClient() divides by zero~~ | P1-044 | ~~Fixed~~ | — |

**20.1:** ✅ Fixed. Added ternary zero guards in `CanvasManager.js`
L1721-1722. Regression test added.

### MEDIUM (2 items — ~~fixed~~)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 20.2 | ~~DrawingController angle dimension phase on tool switch~~ | P2-102 | ~~Fixed~~ | — |
| 20.3 | ~~TransformController arrow tip RAF destruction guards~~ | P2-103 | ~~Fixed~~ | — |

**20.2:** ✅ Fixed. Added cleanup in `CanvasManager.setTool()` that
calls `drawingController.cancelAngleDimension()` when switching away
from `angleDimension`. Regression tests added.

**20.3:** ✅ Fixed. Added destruction guard matching the pattern used
by all other RAF callbacks in the same file. Regression tests added.

---

## Phase 19: v47 Findings — Bugs, Backend & Documentation (9 Items)

*Target: fix 2 HIGH-priority silent failures, 3 MEDIUM backend/viewer
bugs, and address documentation accuracy and test coverage gaps.*

### HIGH (2 items — ~~fixed~~)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 19.1 | ~~EventManager nudge `snapshot()` → `saveState()`~~ | P1-041 | ~~Fixed~~ | — |
| 19.2 | ~~DraftManager draft recovery loses image layers~~ | P1-042b | ~~Fixed~~ | — |

**19.1:** ✅ Fixed. Changed `snapshot('nudge')` to `saveState('nudge')`
in `EventManager.js` L210-211. Regression test updated.

**19.2:** ✅ Fixed. Added `_srcStripped` detection in `recoverDraft()`,
cleanup of internal flags, and `mw.notify` warning with `autoHide: false`.
New i18n key `layers-draft-images-lost` with PLURAL support. Regression
tests added.

### MEDIUM (3 items — ~~fixed~~)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 19.3 | ~~LayersViewer blend mode + hidden background~~ | P2-099 | ~~Fixed~~ | — |
| 19.4 | ~~ApiLayersDelete 0-row concurrent delete race~~ | P2-100 | ~~Fixed~~ | — |
| 19.5 | ~~pruneOldRevisions called outside transaction~~ | P2-101 | ~~Fixed~~ | — |

**19.3:** ✅ Fixed. Changed from `fillRect('#ffffff')` to `clearRect()`
when background is hidden in LayersViewer. Tests updated.

**19.4:** ✅ Fixed. Added `$rowsDeleted === 0` check with warning log
in ApiLayersDelete.php. Returns success since end state is correct.

**19.5:** ✅ Fixed. Moved `pruneOldRevisions()` inside the atomic
transaction (before `endAtomic`) in LayersDatabase.php.

### LOW (4 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 19.6 | ~~i18n count now 832~~ | P3-126 | ~~Fixed~~ | — |
| 19.7 | Missing test files for 3 modules | P3-127 | Open | 2-3h |
| 19.8 | Clean remaining stale docs | P2-098 | Open | 1-2h |
| 19.9 | Normalize PHP line endings | P3-125 | Open | 1-2h |

**19.7 Fix:** Create test files:
- `tests/jest/LogSanitizer.test.js`
- `tests/jest/GroupHierarchyHelper.test.js`
- `tests/jest/ViewerIcons.test.js` (low priority — static data)

### Reclassified Items (from Phase 15)

| # | Issue | Old Status | New Status | Reason |
|---|-------|------------|------------|--------|
| 15.17 | StyleController triple-apply (P3-081) | Open | ✅ False Positive | Properties applied once; preceding checks are guards |
| 15.19 | SelectionManager boolean handling (P3-083) | Open | ✅ False Positive | Both paths handle integer 0 correctly |
| 15.23 | RenderCoordinator hash gaps (P3-087) | Open | ✅ Already Fixed | Fixed v45.8 per P3-109 |
| 15.25 | Duplicated SVG icon code (P3-089) | Open | ✅ Already Fixed | Fixed v45.9 per P3-107 |

---

## Historical Phase Log

## Phase 13: v40 Findings — Verification Addendum (5 Items)

*Target: fix process and documentation correctness defects discovered
during a false-positive-resistant verification pass on `main`.*

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 13.1 | verify-docs early exit under `set -e` | P2-064 | ✅ Fixed v40 | 20m |
| 13.2 | 11-file vs 12-file docs policy mismatch | P2-065 | ✅ Fixed v40 | 30m |
| 13.3 | `codebase_review.md` stale claim | P3-064 | ✅ Corrected v40 | 10m |
| 13.4 | Plan stale open-docs items | P3-065 | ✅ Corrected v40 | 20m |
| 13.5 | Import fallback render path | P3-066 | ✅ Fixed v40 | 30m |

---

## Phase 14: v41 Findings — Security, Rendering & Quality (23 Items)

*Target: address rate limiting gaps, cache invalidation, rendering
bugs, schema inconsistencies, missing validation bounds, and
code quality issues found in the v41 comprehensive review.*

### HIGH (3 items — fix first)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 14.1 | Rate limiter `$defaultLimits` dead code | P1-032 | ✅ Fixed v41 | 1h |
| 14.2 | Missing cache invalidation after delete/rename | P1-033 | ✅ Fixed v41 | 1h |
| 14.3 | Rich text per-run `fontSize` not scaled in viewer | P1-034 | ✅ Fixed v41 | 30m |

**14.1 Fix:** Either (a) merge `$defaultLimits` into `$wgRateLimits`
at extension registration time via `extension.json` `RateLimits`
config, or (b) remove the dead `$defaultLimits` array and document
that admins must configure `$wgRateLimits` in `LocalSettings.php`.
Option (a) is preferred for defense-in-depth.

**14.2 Fix:** Add `invalidateCachesForFile()` calls to the success
paths of `ApiLayersDelete::execute()` and `ApiLayersRename::execute()`,
mirroring the pattern in `ApiLayersSave.php` L336.

**14.3 Fix:** In `LayersViewer.js` `scaleLayerCoordinates()`, after
cloning `richText`, iterate over each run and scale
`run.style.fontSize` by the same ratio used for top-level `fontSize`.
Add regression test with multi-size richText layer.

### MEDIUM (7 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 14.4 | SQL schema inconsistencies (la_user_id NULL, lsu_usage_count default) | P2-067 | ✅ Fixed v41 | 30m |
| 14.5 | ApiLayersList missing permission check for slide requests | P2-068 | ✅ Fixed v41 | 30m |
| 14.6 | ApiLayersList missing top-level exception handler | P2-069 | ✅ Fixed v41 | 15m |
| 14.7 | Missing numeric constraints for text effect properties | P2-070 | ✅ Fixed v41 | 45m |
| 14.8 | SVG validation missing embed/object/iframe/applet elements | P2-071 | ✅ Fixed v41 | 30m |
| 14.9 | SlideHooks static state not reset between pages | P2-072 | ✅ Fixed v41 | 30m |
| 14.10 | Debug URL parameter cannot disable debug mode | P2-073 | ✅ Fixed v41 | 15m |

**14.4 Fix:** Reconciled `sql/tables/layer_assets.sql` to use `DEFAULT NULL`
for `la_user_id` (matching main schema), and updated patch file to use `DEFAULT 1`
for `lsu_usage_count` (matching base definitions).

**14.5 Fix:** Already had `checkUserRightsAny('read')` call at line 64.
Verified existing implementation.

**14.6 Fix:** DB query already wrapped in try/catch at `doListSlides()` level.
Verified existing implementation (low priority).

**14.7 Fix:** Added numeric constraints: `textStrokeWidth` (0-50),
`shadowBlur` (0-100), `shadowOffsetX/Y` (-500 to 500), `shadowSpread` (0-100)
to `NUMERIC_CONSTRAINTS` in `ServerSideLayerValidator.php`.

**14.8 Fix:** Added `embed`, `object`, `iframe`, `applet` to the
SVG element blocklist in `ServerSideLayerValidator.php` `validateSvgString()`.

**14.9 Fix:** Added `onParserClearState()` hook handler to reset
`$slideDimensionCache` and `$slideQueryCount`. Registered in extension.json.

**14.10 Fix:** Refactored `src/Hooks/UIHooks.php` to properly handle
`?layersdebug=0` to disable debug mode even when config has it enabled.

### LOW (13 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 14.11 | ~200 lines duplicated validation in ApiLayersSave | P3-067 | Open | 1-2h |
| 14.12 | ToolbarStyleControls.js god class (1,006 lines) | P3-068 | Open | 2h |
| 14.13 | drawRoundedRectPath duplicated in 3 files | P3-069 | Open | 30m |
| 14.14 | duplicateSelected duplicated in 2 files | P3-070 | Open | 20m |
| 14.15 | GradientRenderer namespace inconsistency | P3-071 | Open | 15m |
| 14.16 | RenderCoordinator hash misses deep changes | P3-072 | Open | 30m |
| 14.17 | Inconsistent service resolution pattern | P3-073 | Open | 30m |
| 14.18 | Response format inconsistency across APIs | P3-074 | Open | 30m |
| 14.19 | Missing CommonJS export in LayerDefaults.js | P3-075 | Open | 10m |
| 14.20 | Hard-coded English strings in UI | P3-076 | Open | 1h |
| 14.21 | Font size validation type check gap | P3-077 | Open | 15m |
| 14.22 | getNamedSetOwner reads replica DB | P3-078 | Open | 15m |
| 14.23 | ValidationResult mixed error structure | P3-079 | Open | 30m |

---

## Phase 15: v42 Findings — Infrastructure, Rendering, UX & Quality (32 Items)

*Target: resolve rendering inconsistencies, implement missing UX features, and address code quality issues found in the v42 comprehensive fresh audit.*

### CRITICAL (0 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 15.1 | ~~CacheInvalidationTrait.php missing~~ | P0-005 | ✅ False Positive | 0h |

**15.1 Fix:** Verified that `src/Api/Traits/CacheInvalidationTrait.php` exists and is intact. No action needed.

### HIGH (4 items — fix first after P0)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 15.2 | ApiLayersInfo null dereference on L280 | P1-035 | ✅ Done | 30m |
| 15.3 | Arrow keys always pan, never nudge | P1-036 | ✅ Done | 2h |
| 15.4 | Color preview mutates layers directly | P1-037 | ✅ Fixed v45.4 | 1.5h |
| 15.5 | ThumbnailRenderer font not in whitelist | P1-038 | ✅ Done | 45m |

**15.2 Fix:** ✅ RESOLVED — Restructured `ApiLayersInfo.php` so
that when `$layerSet` is null, it fetches general revisions,
and when it exists, it safely accesses `$layerSet['name']`
inside the else block.

**15.3 Fix:** ✅ RESOLVED — Implemented `handleArrowKeyNudge()`
and `nudgeSelectedLayers()` in `EventManager.js`. Arrow keys
nudge selected layers by 1px (10px with Shift). Includes
locked layer protection, history recording for undo/redo,
and 17 new tests.

**15.4 Fix (✅ Done v45.4):** `applyColorPreview()` now saves per-layer
original colors in `_previewOriginalColors` Map on first call. New
`cancelColorPreview()` method restores each layer individually.
`onColorCancel` callback wired to all 4 color control creation sites
(factory stroke/fill, fallback stroke/fill). Map cleared on commit.

**15.5 Fix:** ✅ RESOLVED — In `ThumbnailRenderer`, before passing fontFamily
to ImageMagick, validate against `$wgLayersDefaultFonts`. If not
in list, fall back to 'DejaVu-Sans'. Added a `validateFontName()`
helper method to centralize the check.

### MEDIUM (10 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 15.6 | ~~Double render on undo/redo~~ | P2-074 | ✅ False Positive | 0m |
| 15.7 | CustomShape shadow ignores rotation | P2-075 | ✅ Fixed v45.6 | 1h |
| 15.8 | TextBox stroke bleeds into text (thumb) | P2-076 | ✅ Fixed v44 | 15m |
| 15.9 | Ellipse missing shadow (thumb) | P2-077 | ✅ Fixed v44 | 30m |
| 15.10 | AlignmentController missing dim/marker | P2-078 | ✅ Fixed v44 | 1h |
| 15.11 | ~~Clipboard paste offset on local coords~~ | P2-079 | ✅ False Positive | 0m |
| 15.12 | parseMWTimestamp uses local time | P2-080 | ✅ Done | 10m |
| 15.13 | Callout blur bounds ignore dragged tail | P2-081 | ✅ Fixed v45.6 | 30m |
| 15.14 | ~~Font shorthand order in InlineTextEditor~~ | P2-082 | ✅ False Positive | 0m |
| 15.15 | Hardcoded English in ToolbarKeyboard | P2-083 | ✅ Done | 45m |

**15.6 Note (v43):** ✅ FALSE POSITIVE — Verified that handleUndo/handleRedo were already fixed. They delegate to editor.undo()/redo() only. Comments in code explicitly state rendering is handled by HistoryManager.restoreState(). The v42 reviewer described behavior that did not exist in the source.

**15.7 Fix:** Port `ShadowRenderer.drawSpreadShadow()` rotation
decomposition logic to `CustomShapeRenderer.drawSpreadShadowForImage()`.
Or delegate shadow drawing to ShadowRenderer directly.

**15.8 Fix:** In `ThumbnailRenderer::buildTextBoxArguments()`,
insert `'-stroke', 'none', '-strokewidth', '0'` before the
text `-annotate` arguments.

**15.9 Fix:** Copy the shadow pattern from `buildCircleArguments()`
into `buildEllipseArguments()`.

**15.10 Fix:** Add cases for `dimension` type (move x1/y1 and
x2/y2 by delta) and `marker` type (also move arrowX/arrowY) in
both `moveLayer()` and `getLayerBounds()` methods.

**15.11 Note (v43):** ✅ FALSE POSITIVE — Verified the code at L254-256 explicitly does NOT apply PASTE_OFFSET to tailTipX/tailTipY. A comment explains: "tailTipX/tailTipY are LOCAL coordinates relative to callout center." The v42 reviewer described code behavior that does not exist.

**15.12 Fix:** Change `new Date(year, month, day, hour, minute, second)`
to `new Date(Date.UTC(year, month, day, hour, minute, second))`
in `parseMWTimestamp()`.

**15.13 Fix:** When `layer.tailTipX` and `layer.tailTipY` are
defined, compute blur capture bounds from actual tip coordinates
instead of using `tailDirection` estimates.

**15.14 Note (v43):** ✅ FALSE POSITIVE — Verified the font string at L809-813 IS in correct CSS order (fontStyle before fontWeight). The v42 reviewer described the order backwards; no fix was needed or applied.

**15.15 Fix:** Replace hardcoded strings with `mw.message()` calls.
Add 4 new i18n keys: `layers-group-done`, `layers-ungroup-done`,
`layers-smartguides-on`, `layers-smartguides-off`.

### LOW (17 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 15.16 | Dead layer cache code (~140 lines) | P3-080 | ✅ Fixed v45.4 | 15m |
| 15.17 | StyleController triple-apply | P3-081 | ✅ False Positive (v47) | 0m |
| 15.18 | Duplicate sanitizeLogMessage x3 | P3-082 | Open | 30m |
| 15.19 | SelectionManager boolean handling | P3-083 | ✅ False Positive (v47) | 0m |
| 15.20 | DimensionRenderer falsy-sensitive defaults | P3-084 | ✅ Fixed v45.4 | 10m |
| 15.21 | CustomShapeRenderer opacity not clamped | P3-085 | ✅ Fixed v45.4 | 10m |
| 15.22 | ExportController Blob URL leak | P3-086 | ✅ Fixed v45.4 | 10m |
| 15.23 | RenderCoordinator hash gaps | P3-087 | ✅ Already Fixed (v45.8) | 0m |
| 15.24 | Modal Escape no unsaved check | P3-088 | Open | 30m |
| 15.25 | Duplicated SVG icon code | P3-089 | ✅ Already Fixed (v45.9) | 0m |
| 15.26 | Dead renderCodeSnippet + XSS | P3-090 | ✅ Fixed v45.2 | 10m |
| 15.27 | RichTextToolbar drag listener leak | P3-091 | Open | 15m |
| 15.28 | Touch events missing key modifiers | P3-092 | Open | 20m |
| 15.29 | SlideController no concurrency limit | P3-093 | Open | 20m |
| 15.30 | CustomShape oversized temp canvas | P3-094 | Open | 20m |
| 15.31 | Unguarded mw.log.warn in CanvasRenderer | P3-095 | Open | 10m |
| 15.32 | ~~ToolManager IIFE load-time references~~ | P3-096 | ✅ False Positive | 0m |

**15.16 Fix (✅ Done v45.4):** Removed ~150 lines of dead code from
CanvasRenderer: 3 constructor properties, 5 methods
(`_computeLayerHash`, `_hashString`, `_getCachedLayer`,
`_setCachedLayer`, `invalidateLayerCache`), destroy() cleanup.
Also removed 7 dead tests from CanvasRenderer.test.js.

**15.20 Fix (✅ Done v45.4):** Changed 7 numeric properties in
`_createFromOptions()` from `||` to `!== undefined ? ... : DEFAULTS`:
strokeWidth, extensionLength, extensionGap, arrowSize, tickSize, scale.

**15.21 Fix (✅ Done v45.4):** Added `Math.max( 0, Math.min( 1, ... ) )`
clamping to `getOpacity()` return value, matching all other renderers.

**15.22 Fix (✅ Done v45.4):** Wrapped blob download link
creation/click/removal in `try/finally` to ensure
`URL.revokeObjectURL(url)` always executes.

---

## Phase 16: v43 Verification — UX Gaps, Docs & False Positive Cleanup (3 Items)

*Target: address the nudge UX failure discovered in v43 and correct
documentation inconsistencies. The 4 false positives corrected in
this cycle are noted in Phase 15.*

### MEDIUM (1 item)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 16.1 | Nudge broken for dimension/line/arrow layers | P2-084 | ✅ Fixed v44 | 45m |

**16.1 Fix:** In `EventManager.nudgeSelectedLayers()`, add a branch
for endpoint-based layers:

```javascript
if ( [ 'dimension', 'line', 'arrow' ].includes( layer.type ) ) {
    layer.x1 = ( layer.x1 || 0 ) + deltaX;
    layer.y1 = ( layer.y1 || 0 ) + deltaY;
    layer.x2 = ( layer.x2 || 0 ) + deltaX;
    layer.y2 = ( layer.y2 || 0 ) + deltaY;
} else {
    layer.x = ( layer.x || 0 ) + deltaX;
    layer.y = ( layer.y || 0 ) + deltaY;
}
```

Add tests: nudging a dimension layer updates x1/y1/x2/y2; nudging
an arrow layer updates x1/y1/x2/y2; nudging a rect layer updates x/y.

### LOW (2 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 16.2 | Stale test count across all docs | P3-097 | ✅ Fixed v44 | 15m |
| 16.3 | CHANGELOG missing versions + date anomaly | P3-098 | Open | 30m |

**16.2 Fix (✅ Done v44):** Updated all documentation files to "11,258 tests in 163 suites":
- README.md, wiki/Home.md, wiki/Frontend-Architecture.md, .github/copilot-instructions.md, codebase_review.md

**16.3 Fix:**
- Add missing CHANGELOG entries for v1.5.37, v1.5.53, v1.5.54
  (check git log for notable changes in those releases)
- Fix v1.5.55 date from `2025-07-23` to the correct 2026 date
  (check git commit timestamp for v1.5.55 tag)
- Mirror any changes to wiki/Changelog.md

---

## Phase 14: v41 Findings — Security, Rendering & Quality (23 Items)

*Note: Phase 14 item 14.2 (P1-033 CacheInvalidationTrait) was falsely
marked as "✅ Fixed v41" but the fix was never committed. It has been
reopened as P0-005 and escalated to Phase 15 item 15.1.*

*All 14 items fixed across v27–v34.*

| # | Issue | Ref | Status |
|---|-------|-----|--------|
| 1.1 | ON DELETE CASCADE destroys user content | P1-011 | ✅ Fixed v34 |
| 1.2 | ls_name allows NULL in schema | P1-012 | ✅ Fixed v34 |
| 1.3 | Triple source of truth for selection | P1-013 | ✅ Fixed v34 |
| 1.4 | Rich text word wrap wrong font metrics | P1-014 | ✅ Fixed v34 |
| 1.5 | ThumbnailRenderer shadow blur corrupts canvas | P1-015 | ✅ Done |
| 1.6 | SQLite-incompatible schema migrations | P1-016 | ✅ Fixed v34 |
| 1.7 | ShadowRenderer discards scale on rotation | P1-017 | ✅ Fixed v34 |
| 1.8 | DimensionRenderer hitTest ignores offset | P1-018 | ✅ Fixed v34 |
| 1.9 | APIManager saveInProgress stuck on throw | P1-019 | ✅ Fixed v34 |
| 1.10 | PresetStorage strips gradient data | P1-020 | ✅ Fixed v34 |
| 1.11 | groupSelected() passes object not ID | P0-001 | ✅ Fixed v28 |
| 1.12 | HitTest fails on rotated shapes | P1-005 | ✅ Fixed v29 |
| 1.13 | normalizeLayers mutates input | P1-008 | ✅ Fixed v29 |
| 1.14 | isSchemaReady 23 uncached queries | P1-009 | ✅ Fixed v27 |

---

## Phase 2: Security Hardening — ✅ ALL COMPLETE

*All 8 items fixed across v28–v34.*

| # | Issue | Ref | Status |
|---|-------|-----|--------|
| 2.1 | Toolbar innerHTML with .text() | P2-014 | ✅ Fixed v34 |
| 2.2 | Client SVG sanitization regex bypassable | P2-007 | ✅ Done |
| 2.3 | sanitizeString strips `<>` destroying math | P2-008 | ✅ Fixed v34 |
| 2.4 | window.open without noopener | P2-017 | ✅ Fixed v34 |
| 2.5 | init.js event listener accumulation | P2-015 | ✅ Fixed v34 |
| 2.6 | Hardcoded 'Anonymous' not i18n | P3-005 | ✅ Fixed v34 |
| 2.7 | ThumbnailRenderer Exception not Throwable | P3-004 | ✅ Fixed v34 |
| 2.8 | checkSizeLimit .length vs bytes | P3-007 | ✅ Fixed v34 |

---

## Phase 3: Reliability & Correctness — ✅ ALL COMPLETE

*All 12 items fixed across v27–v34.*

| # | Issue | Ref | Status |
|---|-------|-----|--------|
| 3.1 | SmartGuides cache stale on mutations | P2-009 | ✅ Fixed v34 |
| 3.2 | ImageLoader timeout orphaned on success | P2-016 | ✅ Fixed v34 |
| 3.3 | TextBoxRenderer wrapText no long word break | P2-019 | ✅ Fixed v34 |
| 3.4 | ApiLayersSave redundant token parameter | P2-020 | ✅ Fixed v34 |
| 3.5 | LayersSchemaManager bypasses DI | P2-021 | ✅ Fixed v34 |
| 3.6 | enrichWithUserNames duplicated | P2-013 | ✅ Fixed v34 |
| 3.7 | StateManager malformed JSDoc | P3-003 | ✅ Fixed v34 |
| 3.8 | ApiLayersList missing unset() | P3-001 | ✅ Fixed v34 |
| 3.9 | CalloutRenderer blur clips L/R tails | — | ✅ Fixed v31 |
| 3.10 | closeAllDialogs leaks handlers | — | ✅ Fixed v30 |
| 3.11 | LayerInjector logger arg | — | ✅ Fixed v30 |
| 3.12 | SlideHooks isValidColor too weak | — | ✅ Fixed v30 |

---

## Phase 4: Code Quality & Dead Code

*All 10 items resolved for this plan scope. God class reduction
continues as a maintenance KPI in dedicated architecture/refactoring docs.*

| # | Issue | Ref | Status |
|---|-------|-----|--------|
| 4.1 | SlideManager.js dead code (~439 lines) | P2-006 | ✅ Fixed |
| 4.2 | ToolManager 400+ lines dead fallbacks | P2-010 | ✅ Fixed |
| 4.3 | HistoryManager duck-type constructor | P2-011 | ✅ Fixed v34 |
| 4.4 | Duplicate prompt dialog implementations | P2-012 | ✅ Done |
| 4.5 | UIHooks unused variables | P3-002 | ✅ Fixed v34 |
| 4.6 | ImageLayerRenderer djb2 collision risk | P3-006 | ✅ By Design |
| 4.7 | God class reduction (13 JS files >1K) | — | ✅ Tracked (maintenance) |
| 4.8 | Remove ext.layers.slides dead module | P2-024 | ✅ Fixed |
| 4.9 | Duplicate message keys in extension.json | P2-025 | ✅ Done |
| 4.10 | phpunit.xml deprecated attributes | P2-026 | ✅ Fixed v34 |

---

## Phase 5: Performance — ✅ ALL COMPLETE

| # | Issue | Ref | Status |
|---|-------|-----|--------|
| 5.1 | ShadowRenderer/EffectsRenderer temp canvas | P2-018 | ✅ Fixed v34 |
| 5.2 | ext.layers loaded every page | P2-005 | ✅ Fixed v34 |
| 5.3 | Canvas reuse pool for renderers | — | ✅ Fixed v34 |
| 5.4 | SmartGuides spatial index | — | ✅ Closed |
| 5.5 | Lazy-load viewer overlay | — | ✅ Closed |

---

## Phase 6: Infrastructure — ✅ ALL COMPLETE

| # | Issue | Ref | Status |
|---|-------|-----|--------|
| 6.1 | Foreign key constraints violate MW conventions | P2-022 | ✅ Fixed v34 |
| 6.2 | SpecialEditSlide references missing module | P2-023 | ✅ Done |
| 6.3 | ext.layers.slides incomplete module | P2-024 | ✅ Fixed |
| 6.4 | SQLite migration compatibility | P1-016 | ✅ Fixed v34 |
| 6.5 | Schema NULL constraint for ls_name | P1-012 | ✅ Fixed v34 |

---

## Phase 7: Documentation Debt (42 Items)

*Target: Bring all documentation into sync with actual codebase state.
42 items resolved; 0 open.*

### 7A: Version & Metrics Sync (20 items, ~2 hours)

Update stale version numbers, line counts, test counts, and i18n
counts across all documentation files. See the full breakdown in
codebase_review.md § Documentation Debt Summary.

Key files requiring updates:
- README.md (badge, PHPUnit count, line counts)
- docs/ARCHITECTURE.md (version, i18n count 820, line counts)
- .github/copilot-instructions.md (version, god class counts)
- wiki/Home.md (i18n count, PHPUnit count)
- Mediawiki-Extension-Layers.mediawiki (version, line counts)
- docs/LTS_BRANCH_STRATEGY.md (version)
- docs/SLIDE_MODE.md (version)
- wiki/Installation.md (✅ currently 1.5.58)
- God class count: synchronized to 17 in core docs (P3-028 resolved)
- i18n count: synchronized to 820 in core docs (P3-013 resolved)

### 7B: Stale Documents (10 items, ~2 hours)

| Document | Action | Status |
|----------|--------|--------|
| docs/UX_STANDARDS_AUDIT.md | Major rewrite or archive | ✅ Resolved v35 |
| docs/SHAPE_LIBRARY_PROPOSAL.md | Rename; update status | ✅ Resolved v35 |
| docs/SLIDE_MODE.md | Update implementation status | ✅ Resolved v35 |
| docs/INSTANTCOMMONS_SUPPORT.md | Fix layers param syntax | ✅ Resolved v35 |
| docs/NAMED_LAYER_SETS.md | Schema/API sync (P2-038) | ✅ Resolved v40 |
| docs/ARCHITECTURE.md | Fix VERSION code sample | ✅ Resolved v35 |
| docs/FUTURE_IMPROVEMENTS.md | Fix numbering; move completed | ✅ Resolved v40 |
| CHANGELOG.md | Add v1.5.53, v1.5.54 entries | ✅ Closed (invalid versions) |
| wiki/Changelog.md | Mirror CHANGELOG.md | ✅ Resolved v40 |
| README.md | Fix `bgcolor=` → `background=` | ✅ Resolved v35 |

### 7C: Cross-Reference Consistency (12 items, ~1 hour)

Systematic pass to align all metric references. Use
docs/DOCUMENTATION_UPDATE_GUIDE.md as the checklist. See
P3-011 through P3-032 in KNOWN_ISSUES.md for the full list.

### 7D: MediaWiki Table Documentation (3 items) — ✅ RESOLVED v40

Three table documentation files were corrected:
- Mediawiki-layer_sets-table.mediawiki — fixed ls_name nullability/default,
    ls_layer_count type, unique index columns/name, and FK section.
- Mediawiki-layer_assets-table.mediawiki — fixed la_user_id
    nullability/default and FK section.
- Mediawiki-layer_set_usage-table.mediawiki — fixed column descriptions
    and FK section.

### 7E: Wiki Configuration Documentation (1 item) — ✅ RESOLVED

- wiki/Configuration-Reference.md now shows `LayersDebug` default as
    `false`, matching extension.json.

---

## Phase 8: v35 Findings — ✅ ALL COMPLETE

*All 19 items fixed in v35. See KNOWN_ISSUES.md P1-021→P1-025,
P2-027→P2-031, P3-033→P3-041 for details.*

| # | Issue | Ref | Status |
|---|-------|-----|--------|
| 8.1 | OverflowException double endAtomic | P1-021 | ✅ Fixed v35 |
| 8.2 | TextSanitizer html_entity_decode after strip_tags | P1-022 | ✅ Fixed v35 |
| 8.3 | EditLayersAction clickjacking via ?modal=true | P1-023 | ✅ Not a bug |
| 8.4 | ApiLayersList database error info disclosure | P1-024 | ✅ Fixed v35 |
| 8.5 | ThumbnailRenderer visible === false ignores 0 | P2-027 | ✅ Fixed v35 |
| 8.6 | $set param ignored in layerEditParserFunction | P2-028 | ✅ Fixed v35 |
| 8.7 | RevisionManager UTC timestamps as local | P2-029 | ✅ Fixed v35 |
| 8.8 | EditorBootstrap conditional global | P2-030 | ✅ Not a bug |
| 8.9 | CanvasRenderer _blurTempCanvas not cleaned | P2-031 | ✅ Fixed v35 |
| 8.10 | SHA1 fallback outside trait | P3-033 | ✅ Fixed v35 |
| 8.11 | SchemaManager CURRENT_VERSION stale | P3-034 | ✅ Fixed v35 |
| 8.12 | ImageLayerRenderer stale cache on src | P3-035 | ✅ Fixed v35 |
| 8.13 | DimensionRenderer hitTest fallback mismatch | P3-036 | ✅ Fixed v35 |
| 8.14 | ColorValidator alpha regex gap | P3-037 | ✅ Fixed v35 |
| 8.15 | WikitextHooks info→debug log level | P3-038 | ✅ Fixed v35 |
| 8.16 | EditLayersAction dead MW < 1.44 code | P3-039 | ✅ Fixed v35 |
| 8.17 | ErrorHandler retryOperation no-op | P3-040 | ✅ Fixed v35 |
| 8.18 | LayersLightbox hardcoded English alt | P3-041 | ✅ Fixed v35 |
| 8.19 | RichText fontSize overwritten on deselect | P1-025 | ✅ Fixed v35 |

---

## Phase 9: v36 Findings — Code, Testing & Infrastructure (25 Items)

*Target: Fix new HIGH-priority correctness bugs, testing gaps,
and medium/low issues discovered in the v36 comprehensive review.
25 of 25 items fixed/closed; 0 remaining.*

### 9A: HIGH Priority (6 items) — ✅ ALL COMPLETE

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 9.1 | ClipboardController paste() bypasses StateManager | P1-026 | ✅ Fixed v36 | 30m |
| 9.2 | RenderCoordinator hash omits rendering properties | P1-027 | ✅ Fixed v36 | 45m |
| 9.3 | SecurityAndRobustness.test.js tests mocks not code | P1-028 | ✅ Fixed v36 | 2h |
| 9.4 | PHPUnit version mismatch (^9.5 vs 10.5 schema) | P1-029 | ✅ Fixed v36 | 30m |
| 9.5 | npm test --force bypasses lint failures | P1-030 | ✅ Fixed v36 | 15m |
| 9.6 | ErrorHandler auto-reload loses unsaved work | P1-031 | ✅ Fixed v36 | 30m |

#### 9.1 Fix: ClipboardController paste() (P1-026)

**File:** ClipboardController.js L96-113

Replace direct array mutation with StateManager call:
```javascript
// ❌ Current (bypasses StateManager)
editor.layers.unshift(clone);
editor.selectionManager.deselectAll();
editor.selectionManager.selectLayer(clone);

// ✅ Fix (uses StateManager)
editor.stateManager.addLayer(clone, 0);
editor.selectionManager.deselectAll();
editor.selectionManager.selectLayer(clone);
```

Note: cutSelected() at L138-142 already correctly uses
`editor.stateManager.removeLayer(layer)`, proving the
inconsistency.

#### 9.2 Fix: RenderCoordinator Hash (P1-027)

**File:** RenderCoordinator.js L199-213

Current hash only includes: id, x, y, width, height, rotation,
visible, opacity. Add all rendering-affecting properties:

```javascript
// Add to hash computation:
hash += (l.fill || '') + '|' + (l.stroke || '') + '|'
    + (l.text || '') + '|' + (l.fontSize || '') + '|'
    + (l.fontFamily || '') + '|' + (l.strokeWidth || '') + '|'
    + (l.shadow ? '1' : '0') + '|' + (l.src ? l.src.length : 0);
```

Alternative: Use a version counter on layer mutations
(StateManager already increments on changes) so any mutation
triggers redraw without listing all properties.

#### 9.3 Fix: SecurityAndRobustness Tests (P1-028)

**File:** tests/jest/SecurityAndRobustness.test.js

This is the most significant testing gap. The file has zero
`require()` calls — every test creates inline mock objects and
asserts against those mocks. Two recommended approaches:

1. **Preferred:** Delete the file entirely. The existing focused
   test suites (LayersValidator.test.js, ErrorHandler.test.js,
   ValidationManager.test.js) already test the actual code with
   real require() imports and provide genuine coverage.

2. **Alternative:** Rewrite to require actual source modules:
```javascript
const LayersValidator = require('../../resources/ext.layers.editor/LayersValidator');
// Then test actual validator behavior
```

#### 9.4 Fix: PHPUnit Version Mismatch (P1-029)

**Files:** composer.json L8, phpunit.xml L3

The composer.json requires `"phpunit/phpunit": "^9.5"` but
phpunit.xml uses `xsi:noNamespaceSchemaLocation` pointing to
PHPUnit 10.5 schema, plus PHPUnit 10 features like
`cacheDirectory` and `requireCoverageMetadata`.

Additionally, HooksTest.php uses `withConsecutive()` which was
removed in PHPUnit 10.

**Fix:** Upgrade composer.json to `"^10.5"` and replace
`withConsecutive()` in HooksTest.php with sequential
`willReturn()`/`expects($this->exactly(N))`.

#### 9.5 Fix: npm test --force (P1-030)

**File:** package.json L6

```json
// ❌ Current — lint failures don't block CI
"test": "grunt test --force",

// ✅ Fix — lint failures are blocking
"test": "grunt test",
```

Before removing `--force`, run `npm test` to identify all
existing warnings and fix them first.

#### 9.6 Fix: ErrorHandler Auto-Reload (P1-031)

**File:** ErrorHandler.js L462-489

Canvas errors trigger `window.location.reload()` after 2s. But
DraftManager auto-saves every 30s. If error occurs between
auto-saves, unsaved work is lost without user consent.

```javascript
// ❌ Current
setTimeout(() => {
    window.location.reload();
}, 2000);

// ✅ Fix — save draft before reload
if (this.editor && this.editor.draftManager) {
    this.editor.draftManager.saveDraft();
}
setTimeout(() => {
    window.location.reload();
}, 2000);
```

### 9B: MEDIUM Priority (7 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 9.7 | ErrorHandler singleton lifecycle mismatch | P2-032 | ✅ False Positive | — |
| 9.8 | InlineTextEditor blur setTimeout not tracked | P2-033 | ✅ Fixed v36 | 10m |
| 9.9 | No default rate limits in extension.json | P2-034 | ✅ Not a Bug | — |
| 9.10 | CanvasManager JSON.parse/stringify per frame | P2-035 | ✅ Overstated | — |
| 9.11 | HistoryManager JSON.stringify for richText | P2-036 | ✅ Low Impact | — |
| 9.12 | ext.layers.slides excluded from Jest coverage | P2-037 | ✅ Fixed v36 | 5m |
| 9.13 | NAMED_LAYER_SETS.md stale throughout | P2-038 | ✅ Fixed v40 | 1h |

#### Quick Wins (9B)

**P2-032 (singleton):** In EditorBootstrap constructor, add:
```javascript
if (!window.layersErrorHandler) {
    window.layersErrorHandler = new ErrorHandler(this);
}
```

**P2-033 (blur timer):** Assign return value and clear in cleanup:
```javascript
// In _handleBlur:
this._blurTimeout = setTimeout(() => { ... }, 250);
// In _removeEventHandlers:
clearTimeout(this._blurTimeout);
```

**P2-035 (JSON per frame):** Replace with structuredClone() or the
project's DeepClone utility at CanvasManager.js L799.

**P2-037 (slides coverage):** Add to jest.config.js
collectCoverageFrom array:
```javascript
'resources/ext.layers.slides/**/*.js'
```

### 9C: LOW Priority (12 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 9.14 | console.log in Toolbar.js unguarded | P3-042 | ✅ Fixed v36 | 5m |
| 9.15 | ValidationManager not wrapped in IIFE | P3-043 | ✅ Fixed v39 | 10m |
| 9.16 | AlignmentController getCombinedBounds wrong | P3-044 | ✅ Fixed v36 | 10m |
| 9.17 | HistoryManager cancelBatch double redraws | P3-045 | ✅ Fixed v36 | 10m |
| 9.18 | InlineTextEditor optional chaining (ES2020) | P3-046 | ✅ Fixed v36 | 10m |
| 9.19 | ViewerManager custom properties on DOM | P3-047 | ✅ False Positive | — |
| 9.20 | ts-jest version incompatible / unused | P3-048 | ✅ Fixed v36 | 5m |
| 9.21 | Gruntfile ESLint cache disabled | P3-049 | ✅ Fixed v36 | 5m |
| 9.22 | Test files not linted by Grunt | P3-050 | ✅ Fixed v39 | — |
| 9.23 | PHP tests use only existence assertions | P3-051 | ✅ Fixed v40 | 30m |
| 9.24 | SchemaManager CURRENT_VERSION stale (1.5.56) | P3-052 | ✅ Fixed v36 | 5m |
| 9.25 | RichTextConverter HTML parsing risk | P3-053 | ✅ Fixed v39 | — |

#### Quick Wins (9C)

**P3-042 (console.log):** Wrap in debug guard or use `mw.log`.

**P3-048 (ts-jest):** `npm uninstall ts-jest` — not used anywhere.

**P3-049 (ESLint cache):** Change `cache: false` to `cache: true`
in Gruntfile.js L14.

**P3-052 (CURRENT_VERSION):** Update constant string to `'1.5.57'`
in LayersSchemaManager.php.

---

## Phase 10: v37 Findings — Validation & Code Quality (3 Items)

*Target: Fix missing validation consistency and code quality issues
discovered in the v37 comprehensive review.*

### 10A: MEDIUM Priority (1 item) — ✅ COMPLETE

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 10.1 | Missing SlideNameValidator in API modules | P2-039 | ✅ Fixed v39 | 15m |

#### 10.1 Fix: Add SlideNameValidator (P2-039)

**Files:** ApiLayersInfo.php, ApiLayersRename.php

Add SlideNameValidator to executeSlideRequest() and
executeSlideRename() for consistency with ApiLayersSave and
ApiLayersDelete:

```php
// Add to ApiLayersInfo.php executeSlideRequest():
use MediaWiki\Extension\Layers\Validation\SlideNameValidator;

// At start of executeSlideRequest():
$validator = new SlideNameValidator();
if ( !$validator->isValid( $slidename ) ) {
    $this->dieWithError( LayersConstants::ERROR_INVALID_SLIDENAME, 'invalidslidename' );
}
```

Same pattern for ApiLayersRename::executeSlideRename().

### 10B: LOW Priority (2 items) — ✅ COMPLETE

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 10.2 | Untracked setTimeout in PropertiesForm | P3-054 | ✅ Fixed v39 | 20m |
| 10.3 | Same pattern in PropertyBuilders | P3-055 | ✅ Fixed v39 | 20m |

#### 10.2-10.3 Fix: Track setTimeout Handlers

**Files:** PropertiesForm.js L316, PropertyBuilders.js L273

Add timeout tracking to both files:

```javascript
// In constructor:
this._pendingTimeouts = [];

// When setting timeout:
this._pendingTimeouts.push( setTimeout( function() { ... }, 100 ) );

// In destroy/cleanup method:
if ( this._pendingTimeouts ) {
    this._pendingTimeouts.forEach( clearTimeout );
    this._pendingTimeouts = [];
}
```

---

## Phase 11: v38 Findings — API Validation, Cleanup & Docs (8 Items)

*Target: Fix API validation inconsistencies, memory cleanup issues,
and documentation errors discovered in the v38 comprehensive review.*

### 11A: MEDIUM Priority (3 items) — ✅ COMPLETE

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 11.1 | ApiLayersRename missing oldName validation | P2-040 | ✅ Fixed v39 | 15m |
| 11.2 | TransformController missing RAF cleanup | P2-041 | ✅ Fixed v39 | 10m |
| 11.3 | wiki/Configuration-Reference debug default | P2-042 | ✅ Fixed v39 | 5m |

#### 11.1 Fix: ApiLayersRename oldName Validation (P2-040)

**File:** ApiLayersRename.php executeSlideRename()

Add oldName validation to match the file rename path:

```php
// Add at start of executeSlideRename(), before newName validation:
if ( !SetNameSanitizer::isValid( $oldName ) ) {
    $this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
}
```

#### 11.2 Fix: TransformController RAF Cleanup (P2-041)

**File:** TransformController.js destroy() method

Add missing `_arrowTipRafId` cleanup after `_dragRafId`:

```javascript
if ( this._arrowTipRafId !== null ) {
    window.cancelAnimationFrame( this._arrowTipRafId );
    this._arrowTipRafId = null;
}
```

#### 11.3 Fix: Configuration-Reference Debug Default (P2-042)

**File:** wiki/Configuration-Reference.md L54

Change the Default row from `true` to `false`:
```markdown
| Default | `false` |
```

### 11B: LOW Priority (5 items) — ✅ COMPLETE

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 11.4 | wiki/Installation.md debug default wrong | P2-043 | ✅ Fixed v39 | 5m |
| 11.5 | DraftManager missing editor ref cleanup | P3-056 | ✅ Fixed v39 | 5m |
| 11.6 | LayersValidator listener accumulation | P3-057 | ✅ Fixed v39 | 15m |
| 11.7 | ErrorHandler DOM initialization timing | P3-058 | ✅ Fixed v39 | 10m |
| 11.8 | README.md test count badge wrong | P3-059 | ✅ Fixed v39 | 5m |

#### 11.4 Fix: Installation.md Debug Default (P2-043)

**File:** wiki/Installation.md L121

Change comment from `(default: true)` to `(default: false)`.

#### 11.5 Fix: DraftManager Cleanup (P3-056)

**File:** DraftManager.js destroy() method

Add reference cleanup:
```javascript
destroy() {
    this.stopAutoSaveTimer();
    if ( this.stateSubscription && typeof this.stateSubscription === 'function' ) {
        this.stateSubscription();
        this.stateSubscription = null;
    }
    // Add these lines:
    this.editor = null;
    this.filename = null;
}
```

#### 11.6 Fix: LayersValidator Listeners (P3-057)

**File:** LayersValidator.js createInputValidator()

Option 1 (Document): Add JSDoc comment explaining single-validator
requirement.

Option 2 (Enforce): Store validator reference on input element and
auto-destroy previous:
```javascript
if ( input._layersValidator ) {
    input._layersValidator.destroy();
}
input._layersValidator = { validate, destroy };
return input._layersValidator;
```

#### 11.7 Fix: ErrorHandler DOM Timing (P3-058)

**File:** ErrorHandler.js initErrorContainer()

Add body existence check:
```javascript
initErrorContainer() {
    if ( !document.body ) {
        // Defer until body exists
        document.addEventListener( 'DOMContentLoaded', () => {
            this.initErrorContainer();
        } );
        return;
    }
    // ... existing code
}
```

#### 11.8 Fix: README Badge (P3-059)

**File:** README.md L7

Change `11%2C152` to `11%2C139` in the badge URL.

---

## Phase 12: v39 Findings — Security, Quality & Infrastructure (13 Items)

*Target: Fix richText CSS injection, code duplication, parser DoS,
and infrastructure gaps discovered in the v39 comprehensive review.*

### 12A: HIGH Priority — Security & Bugs (5 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 12.1 | RichText fontFamily CSS injection | P2-044 | ✅ Fixed | 45m |
| 12.2 | ForeignFileHelper code duplication | P2-045 | ✅ Fixed v39 | 2h |
| 12.3 | ThumbnailRenderer named color opacity | P2-046 | ✅ Fixed | 30m |
| 12.4 | {{#Slide:}} parser function no rate limit | P2-047 | ✅ Fixed | 30m |
| 12.5 | wiki/Drawing-Tools.md missing 2 tools | P2-048 | ✅ Fixed v39 | 1h |

#### 12.1 Fix: RichText fontFamily Sanitization (P2-044)

**Server (primary):** Apply `sanitizeIdentifier()` to richText
fontFamily in `validateRichText()`:

```php
// ServerSideLayerValidator.php ~L942, inside richText run validation
if ( isset( $run->style->fontFamily ) ) {
    $run->style->fontFamily = $this->sanitizeIdentifier(
        $run->style->fontFamily );
}
```

**Client (defense-in-depth):** Escape CSS values in richTextToHtml():

```javascript
// RichTextConverter.js L89 — escape quotes in CSS values
function escapeCSSValue( val ) {
    return String( val ).replace( /["'<>&;]/g, '' );
}
if ( style.fontFamily ) {
    styleProps.push( 'font-family: ' + escapeCSSValue( style.fontFamily ) );
}
```

#### 12.2 Fix: ForeignFileHelper Consolidation (P2-045)

Create static utility class from existing trait:

```php
// src/Utility/ForeignFileHelper.php
class ForeignFileHelper {
    public static function isForeignFile( $file ): bool { ... }
    public static function getFileSha1( $file ): string { ... }
}
```

Replace all 6 duplicates with `ForeignFileHelper::isForeignFile()`.

#### 12.3 Fix: Named Color Opacity (P2-046)

Add CSS named color lookup table in ThumbnailRenderer.php:

```php
private const NAMED_COLORS = [
    'red' => [255,0,0], 'blue' => [0,0,255],
    'green' => [0,128,0], 'white' => [255,255,255],
    // ... all 17 standard CSS colors
];

// In withOpacity():
$lower = strtolower( $color );
if ( isset( self::NAMED_COLORS[$lower] ) ) {
    [$r, $g, $b] = self::NAMED_COLORS[$lower];
    return "rgba($r,$g,$b,$opacity)";
}
```

#### 12.4 Fix: Slide Parser Rate Limit (P2-047)

Add static counter and cache to SlideHooks.php:

```php
private static $slideQueryCount = 0;
private static $slideCache = [];
const MAX_SLIDE_QUERIES_PER_PARSE = 50;

private static function getSavedSlideDimensions( ... ): ?array {
    $cacheKey = $imgName . '|' . $setName;
    if ( isset( self::$slideCache[$cacheKey] ) ) {
        return self::$slideCache[$cacheKey];
    }
    if ( self::$slideQueryCount >= self::MAX_SLIDE_QUERIES_PER_PARSE ) {
        return null;
    }
    self::$slideQueryCount++;
    // ... existing DB query ...
    self::$slideCache[$cacheKey] = $result;
    return $result;
}
```

#### 12.5 Fix: Drawing-Tools.md (P2-048)

Add Marker tool and Dimension tool sections to wiki/Drawing-Tools.md
with feature descriptions, keyboard shortcuts, and property docs.

### 12B: MEDIUM Priority (4 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 12.6 | Double HTML-escaping in LayeredFileRenderer | P2-049 | ✅ Fixed | 5m |
| 12.7 | Hooks.php fallback logger incomplete PSR-3 | P2-050 | ✅ Fixed | 10m |
| 12.8 | ToolbarStyleControls validator leak | P2-051 | ✅ Fixed | 10m |
| 12.9 | npm test skips Jest | P2-052 | ✅ Fixed | 5m |

#### Quick Wins (12B)

**P2-049:** Remove `htmlspecialchars()` from L78 of
LayeredFileRenderer.php (errorSpan already escapes).

**P2-050:** Replace anonymous logger with `new \Psr\Log\NullLogger()`
in Hooks.php L139.

**P2-051:** Add `this.inputValidators.forEach(v => v.destroy())` before
`this.inputValidators = []` in ToolbarStyleControls.js L973.

**P2-052:** Change package.json test script to:
`"test": "grunt test && npx jest --passWithNoTests"`

### 12C: LOW Priority (4 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 12.10 | console.log/warn globally mocked | P3-060 | ✅ Fixed v39 | 15m |
| 12.11 | BasicLayersTest.test.js tautological | P3-061 | ✅ Fixed v39 | 15m |
| 12.12 | jest.config.js coverage comment stale | P3-062 | ✅ Fixed | 2m |
| 12.13 | NS_FILE guard unnecessary | P3-063 | ✅ Fixed | 5m |

#### Quick Wins (12C)

**P3-060:** Use `jest.spyOn(console, 'log')` instead of
`jest.fn()` in setup.js.

**P3-061:** Delete BasicLayersTest.test.js or rewrite to
`require()` production modules.

**P3-062:** Update coverage comment in jest.config.js L36 to
95.19% statements.

**P3-063:** Remove `if (!defined('NS_FILE'))` blocks from
Hooks.php and UIHooks.php.

---

## Phase 17: v45 Findings — Security, State Management & Quality (27 Items)

*Target: fix the clickjacking critical, close the 4 HIGH state-management
and security issues, then address the remaining MEDIUM and LOW items
found in the v45 fresh audit.*

### CRITICAL (1 item)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 17.1 | Clickjacking: `?modal=1` disables frame protection | P0-006 | ✅ Fixed v45 | 1h |

**17.1 Fix (✅ Done v45):** In `EditLayersAction.php` and `SpecialEditSlide.php`,
suppressed MediaWiki's default DENY via `setPreventClickjacking(false)`, then
set `X-Frame-Options: SAMEORIGIN` header. Same-wiki iframes allowed; cross-origin
embedding blocked.

### HIGH (4 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 17.2 | Manual HTML in LayeredThumbnail bypasses escaping | P1-039 | ✅ Fixed v45 | 2h |
| 17.3 | ~~InlineTextEditor innerHTML trusts richTextToHtml~~ | P1-040 | ✅ False Positive | 0h |
| 17.4 | ~~EventManager nudge mutates state bypassing StateManager~~ | P1-041 | ✅ False Positive | 0h |
| 17.5 | LayerPanel stale originalName after rename | P1-042 | ✅ Fixed v45 | 30m |

**17.2 Fix (✅ Done v45):** Replaced raw string concatenation in
`LayeredThumbnail.php` with `Html::element('img', ...)` and
`Html::rawElement('div', ...)`. Added `use MediaWiki\Html\Html`.
(Reclassified from HIGH to MEDIUM — original escaping was correct.)

**17.3 Note (✅ FALSE POSITIVE):** `richTextToHtml()` uses DOM-based
`div.textContent=...; return div.innerHTML` escaping and `escapeCSSValue()`
strips dangerous chars. Both methods are correctly implemented.

**17.4 Note (✅ FALSE POSITIVE):** Direct layer mutation + history snapshot
is the established pattern throughout the codebase. Verified:
`TransformController.updateLayerPosition()` at L556-562 uses the same pattern.

**17.5 Fix (✅ Done v45):** Added `nameElement.dataset.originalName = nameElement.textContent`
inside the `_hasEditListeners` early-return branch so Escape reverts to
the current name, not the first-ever name. Regression test added.

### MEDIUM (8 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 17.6 | SVG data URI in image layers bypasses validation | P2-085 | ✅ Fixed v45.2 | 2h |
| 17.7 | Failed images stored in cache as broken | P2-086 | ✅ Fixed v45 | 30m |
| 17.8 | Blur texture canvas reallocated every frame | P2-087 | ✅ Fixed v45.2 | 1h |
| 17.9 | N+1 query in UIHooks user name enrichment | P2-088 | ✅ Fixed v45.5 | 1h |
| 17.10 | TextSanitizer keyword defense-in-depth gap | P2-089 | ✅ Fixed v45.3 | 1h |
| 17.11 | WikitextHooks static state bleed in PHP-FPM | P2-090 | ✅ Fixed v45.5 | 1h |
| 17.12 | Duplicate getLayerBounds implementations | P2-091 | ✅ Fixed v45.5 | 45m |
| 17.13 | DrawingController ellipse validation OR vs AND | P2-092 | ✅ Fixed v45 | 15m |

**17.6 Fix (✅ Done v45.2):** Updated `DANGEROUS_URL_RE` to use negative
lookahead allowing only safe image types (png/jpeg/gif/webp). Blocks
`data:image/svg+xml` and all other dangerous `data:` URIs. 2 regression tests added.

**17.7 Fix (✅ Done v45):** Added `this._imageCache.delete(cacheKey)` in
`onerror` handler so failed images are evicted and retried. Regression test added.

**17.8 Fix (✅ Done v45.2):** Added size guard (`if width !== reqW || height !== reqH`)
before setting `_blurFillCanvas` dimensions, matching sibling `_blurCanvas` pattern.

**17.9 Fix:** Batch the per-layer DB queries in `LayersDatabase`;
use a single SELECT with `WHERE id IN (...)`.

**17.10 Fix (✅ Done v45.3):** Expanded `$jsKeywords` from 6 to 12 entries,
adding `Function`, `constructor`, `fetch`, `XMLHttpRequest`, `importScripts`,
`document.write`. Zero-width space injection now covers modern attack vectors.

**17.11 Fix:** Move static state in `SlideHooks.php` and
`SlideController.js` to instance properties or request-scoped
containers.

**17.12 Fix:** Consolidate duplicate `getSelectionBounds()` and
`calculateBounds()` into a single shared utility.

**17.13 Fix (✅ Done v45):** Changed `||` to `&&` so both radii must
meet `MIN_SHAPE_SIZE`, consistent with rectangle validation. Test updated.

### LOW (14 items)

| # | Issue | Ref | Status | Effort |
|---|-------|-----|--------|--------|
| 17.14 | call_user_func indirection in PHP modules | P3-099 | ✅ Fixed v45.3 | 30m |
| 17.15 | Image src validation missing protocol check | P3-100 | Open | 15m |
| 17.16 | Duplicated icon SVG strings across modules | P3-101 | Open | 1h |
| 17.17 | ThumbnailRenderer serialize() for cache key | P3-102 | ✅ Fixed v45.3 | 30m |
| 17.18 | RenderCoordinator hash collision on layers | P3-103 | Open | 30m |
| 17.19 | SmartGuides sort mutates input array | P3-104 | ✅ Fixed v45.2 | 10m |
| 17.20 | HitTestController allocations in hot loop | P3-105 | ✅ Fixed v45.2 | 30m |
| 17.21 | backgroundVisible normalization scattered | P3-106 | ✅ Fixed v45.3 | 15m |
| 17.22 | LightboxController lazy-init race window | P3-107 | Open | 30m |
| 17.23 | JSON clone used in hot render paths | P3-108 | Open | 1h |
| 17.24 | Dead saveToHistory call in SelectionManager | P3-109 | Open | 10m |
| 17.25 | renderCodeSnippet HTML injection surface | P3-110 | ✅ Fixed v45.2 | 30m |
| 17.26 | Lightbox close/open animation race | P3-111 | ✅ Fixed v45.3 | 30m |
| 17.27 | PropertyBuilders line count off by 333 | P3-112 | Open | 10m |

**17.14 Fix (✅ Done v45.3):** Replaced 10 `call_user_func`/`class_exists`
indirection patterns in 4 PHP files (Hooks, LayeredThumbnail,
ThumbnailRenderer, LayersFileTransform) with direct calls to
`LoggerFactory::getInstance()`, `Shell::command()`, and
`MediaWikiServices::getInstance()`.

**17.17 Fix (✅ Done v45.3):** Changed `serialize($params)` to
`json_encode($params)` in ThumbnailRenderer cache key generation.
Deterministic output, no PHP object injection risk.

**17.21 Fix (✅ Done v45.3):** Extracted
`LayerDataNormalizer.normalizeBackgroundVisible()` and replaced 7
inline normalization blocks across ViewerManager (3), FreshnessChecker (1),
ApiFallback (1), SlideController (2). Single source of truth for
`false/0/'0'/'false'` sentinel handling.

**17.26 Fix (✅ Done v45.3):** `open()` in LayersLightbox now cancels
any pending `closeTimeoutId` before creating a new overlay, and checks
for stale overlay DOM nodes regardless of `isOpen` state.

---

## Recommended Execution Order

Phase 17 items should be addressed in this order:

1. **CRITICAL first:** 17.1 (clickjacking) — security release blocker
2. **HIGH security:** 17.2 (manual HTML), 17.3 (innerHTML trust)
3. **HIGH state bugs:** 17.4 (nudge mutation), 17.5 (stale rename)
4. **MEDIUM security:** 17.6 (SVG data URI)
5. **MEDIUM perf/quality:** 17.7-17.13 in any order
6. **LOW items:** 17.14-17.27 as time permits

Ongoing maintenance tracks:
- **Track A:** God class reduction — follow docs/GOD_CLASS_REFACTORING_PLAN.md
- **Track B:** Metrics/doc drift prevention — run scripts/verify-docs.sh
- **Track C:** Targeted coverage hardening for new/refactored code

---

## Progress Tracking

When an issue is fixed:
1. Mark it ✅ in this plan with the version number
2. Update docs/KNOWN_ISSUES.md status
3. Add a CHANGELOG.md entry
4. Add regression test(s) where applicable
5. Run `npm test` and `npm run test:js` to verify no regressions

---

## Change Log

| Date | Changes |
|------|---------|
| 2026-04-08 | v70 audit: 1 MEDIUM (P2-245) + 6 LOW (P3-246 to P3-251) + 1 doc drift (D-070-01). 10 FPs eliminated. PHP backend fully clean. No security vulnerabilities. |
| 2026-03-31 | v68 audit + fix pass: 1 MEDIUM (P2-218) + 5 LOW (P3-219 to P3-223) + 4 doc drift (D-068-01 to D-068-04). All fixed. 40+ FPs eliminated. |
| 2026-03-04 | v45.6 batch 6: 3 P2 fixes (P2-081 callout blur bounds, P2-083 i18n shortcut descriptions, P2-075 shadow rotation decomposition). All P2 items now resolved. Totals: 262/228/34. |
| 2026-03-04 | v45.5 batch 5: 3 P2 fixes (P2-088 N+1 batch query, P2-090 request-boundary state reset, P2-091 getLayerBounds delegation). Totals: 254/208/46. |
| 2026-03-04 | v45.4 batch 4: 5 fixes (P1-037 color preview cancel, P3-080 dead cache code, P3-084 DimensionRenderer defaults, P3-085 opacity clamp, P3-086 blob URL leak). Totals: 254/205/49. |
| 2026-03-04 | v45.3 batch 3: 5 fixes (P2-089 keywords, P3-099 call_user_func, P3-102 serialize, P3-106 bgVisible, P3-111 lightbox race). Totals: 254/200/54. |
| 2026-03-04 | v45.2 batch 2: 6 fixes (P2-085, P2-087, P3-103, P3-104, P3-105, P3-108, P3-110, P3-112). |
| 2026-03-04 | v45 fixes: 5 items fixed (P0-006, P1-039, P1-042, P2-086, P2-092), 2 FPs (P1-040, P1-041). Totals: 254/195/59. |
| 2026-03-04 | v45 fresh audit: 27 new findings added as Phase 17. Fixed v44 items: 15.8/15.9/15.10 and 16.1. |
| 2026-02-17 | v43 verification audit: corrected 4 Phase 15 false positives (P2-074, P2-079, P2-082, P3-096); added Phase 16 with 3 new items (P2-084 nudge, P3-097 stale docs, P3-098 CHANGELOG); updated Phase Summary totals to 227/183/44. |
| 2026-02-15 | v41 fixes: Fixed all HIGH (3) and all MEDIUM (7) Phase 14 items. Cache invalidation trait, rate limiter cleanup, richText viewer scaling, SQL schema consistency, SVG blocklist, SlideHooks ParserClearState reset, debug URL param logic. 13 LOW items remain. |
| 2026-02-15 | v41: Fresh comprehensive review. Added Phase 14 with 23 items (3 HIGH, 7 MED, 13 LOW). Rate limiter dead code, cache invalidation gaps, richText viewer scaling, schema inconsistencies, SVG validation, god class #17. 4 FPs excluded. |
| 2026-02-14 | v40 closure pass: re-scoped Phase 4.7 to maintenance tracking, marked Phase 4 complete, and rebalanced plan totals to 169 fixed / 0 open. |
| 2026-02-14 | v40 tracker sync: closed stale-open P3-043; rebalanced totals. |
| 2026-02-14 | v40 tracker sync: closed stale-open rows; rebalanced totals. |
| 2026-02-14 | v40: Synced ARCH/Home metrics; closed MED-v36-6 and MED-v36-7. |
| 2026-02-14 | v40 docs follow-up: synchronized `wiki/Changelog.md` with `CHANGELOG.md` (line-count parity verified), closed stale mirror item, and rebalanced Phase 7/overall counters. |
| 2026-02-14 | v40 docs pass: fixed the 3 MediaWiki table docs to match SQL schema and MediaWiki no-FK convention; marked MED-v36-9 resolved. |
| 2026-02-14 | v40 consistency pass: synced Phase 11 statuses to fixed for P2-042, P2-043, P3-057, P3-058, and P3-059 after code/doc verification. |
| 2026-02-14 | v40 follow-up: Re-verified P2-045 status as already fixed in code (shared ForeignFileHelper utility in use across call sites). Synced stale plan status. |
| 2026-02-14 | v39: Fresh audit. Added Phase 12 with 13 items (5 HIGH, 4 MED, 4 LOW). RichText CSS injection, ForeignFileHelper duplication, parser DoS, npm test gap. 4 prev issues fixed (P2-039/040/041, P3-056). 4 FPs excluded. |
| 2026-02-14 | v38: Fresh audit. Added Phase 11 with 8 items. 2 FPs excluded. |
| 2026-02-13 | v37: Fresh audit. Added Phase 10 with 3 items. 3 FPs excluded. |
| 2026-02-13 | v36 fixes: Fixed 16 of 25 Phase 9 items (all 6 HIGH, 2 MED, 8 LOW). |
| 2026-02-13 | v36: Fresh comprehensive review. Added Phase 9 with 25 new items. |
| 2026-02-11 | v35: Fresh comprehensive review. Added Phase 8 with 19 new items. |
| 2026-02-10 | v34 (batch 3): Fixed 6 more issues. Phase 2 100% complete. |
| 2026-02-10 | v34: Fixed 23+ issues. DB schema patches, SmartGuides. |
| 2026-02-09 | v33: Fresh comprehensive review. Added 4 P1, 8 P2, 7 P3. |
| 2026-02-08 | v29: Added Phases 5-6, infrastructure items, 42 doc issues. |
| 2026-02-08 | v28: Restructured from v27 findings. |
| 2026-02-07 | v27: Initial improvement plan. |


### September 13 lead transport checkpoint

The first bounded bidirectional host transport is implemented, with 35 real-process framing/deadline/failure scenarios passing on Windows/PowerShell 7. This does not enable page-owned saves or establish PHP journal/Docker integration. The next lead deliverable is persistent journal-owner composition and interrupted-exchange acceptance, followed by the junior transport adversity packet and fixed host dispatch. J35 remains blocked. See the [implementation and evidence limits](docs/PAGE_OWNED_ASSET_DELIVERY_DESIGN.md#bounded-session-transport-checkpoint--september-13-2026).


### September 13 persistent-owner checkpoint

The real PHP journal/launcher/codec now run through bounded framed IO under one persistent owner. Sixteen local composition scenarios and 310 core tests / 2,437 assertions / one existing skip pass. J40 has since been accepted with lead corrections; see the current checkpoint below. Lead retains fixed host dispatch, verified runtime reconciliation and abrupt host/daemon death acceptance. This remains internal; J35 and public page-history testing are blocked. See the [handoff packet](docs/IMPLEMENTATION_HANDOFF_PLAN.md#j40--php-stream-framing-and-owner-startup-rejection-acceptance-accepted-with-lead-corrections).


### September 13 J40 lead review checkpoint

J40 is accepted with corrected fixture ownership/resource lifetime, exact failure-path IO assertions and raw-byte startup preservation. Fresh verification: 334 core tests / 2,506 assertions / one existing skip and 20 local journal session scenarios. No new junior packet is ready. Lead next implements host request validation and fixed Docker dispatch, then verified runtime reconciliation and real failure-window acceptance; J35 and browser testing remain blocked. See the [implementation order](docs/IMPLEMENTATION_HANDOFF_PLAN.md#next-lead-implementation-order-after-j40).


### September 13 host protocol checkpoint

Implemented host request/state validation before future Docker dispatch. Fresh Windows/PowerShell 7 evidence: 51 focused protocol scenarios and 20 integrated PHP journal sessions, all with simulated host outcomes. J41 has since been accepted with lead corrections; lead retains fixed Docker operations, verified outcomes and recovery. No public save/history behavior changed. See the [handoff](docs/IMPLEMENTATION_HANDOFF_PLAN.md#j41--host-launch-protocol-validation-acceptance-accepted-with-lead-corrections).


### September 13 J41 lead acceptance

J41 is accepted with corrected completion-abort assertions, targeted mutation detection and expanded null/version coverage. Fresh evidence: 368 protocol and 20 integrated journal-session scenarios. No production behavior changed. The next work is lead-owned fixed host dispatch and verified runtime outcomes; no new junior packet is ready. J35 and browser testing remain blocked. See the [lead deliverable](docs/IMPLEMENTATION_HANDOFF_PLAN.md#immediate-lead-deliverable-after-j41).
