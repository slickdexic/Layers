# Layers project charter

**Adopted:** September 27, 2026. The project owner settled decisions D1–D5 the same day.
**Applies to:** all lead and junior work on `main`.
**Next release:** Page ownership and native revision history, working target **Layers 1.8**.
**Broader finish line:** Layers 2.0, after the remaining ordered milestones and
applicable charter criteria. Owner direction November 7: deliver a v1.8 testing
candidate. Owner direction November 7: commit/push and publish the first public
candidate **v1.8rc1**, manifest **1.8.0-rc.1**, using qualified internal rc.3 code.
This authorizes a prerelease; final production acceptance remains separate.
**Owner direction November 22:** publish the second public testing release as
**v1.8rc2**, manifest **1.8.0-rc.2**, after the documentation, exact-code CI and
package verification. Stable release acceptance remains open.
**Owner priority amendment:** October 11, 2026. The five milestones in section 3.1
set the current work order and commit/push targets. They supersede earlier work
orders and estimates; dated evidence remains a record of what was proved then.
**Owner release amendment:** October 25, 2026. Milestone 1 is an independently
shippable release, with 1.8 as its working version. Section 3.2 defines its exit
gate; completing the whole 2.0 roadmap is not a prerequisite.

## Read this first: the rules for everyone

**Owner direction · January 2, 2027 UTC · SEC-2/4/6, DATA-1/4, HIST-1/2/4/6/8, TYPES-1/2/4, UI-4/7/8/10, CARGO-0/4, OPS-2/3/4.** The owner approved the [confirmed-success Save→Close and Restore/Undo-first native return](CONFIRMED_SAVE_CLOSE_RESTORE_RETURN_BEHAVIOUR_BRIEF_2027_01_02.md), [archived PDF cache recovery](ARCHIVED_PDF_CACHE_RECOVERY_BEHAVIOUR_BRIEF_2027_01_02.md) and [strict native dependency qualification interpretation](NATIVE_DEPENDENCY_QUALIFICATION_2027_01_02.md). A successful completed Layers-owned native return uses a fresh current-article address after an actually acknowledged newer revision. A restored exact readable archived PDF recovers on the first ordinary reader navigation through the existing negative-cache marker and native media cache validation; hidden original bytes remain protected. The independent stock-native freshness status remains explicit. An exact Layers-specific compatibility result must prove native source/revision and stock agreement, the documented dependency boundary, later stock/Layer field recovery, and exact cleanup. Any different or incomplete outcome fails the applicable Layers gate. Preserve all tools, controls, draft protection, permissions, saved data and ordinary native caching. Final stable release and owner acceptance remain separate. Qualify the actual candidate and keep 8080 current.

**Owner direction · January 1, 2027 UTC · HIST-4/5/6/8, DATA-1, UI-10, OPS-3/4.** The owner explicitly approved the [confirmed-success Adoption and Copy native return navigation](HISTORY_SUCCESS_RETURN_BEHAVIOUR_BRIEF_2027_01_01.md). The successful same-wiki confirmation redirects to the exact native current article using its own fresh non-secret query marker. Preserve the existing controls, permissions, native publication, error/cancel routes, history and ordinary native caching. Qualify the exact installed and hosted candidate, and keep 8080 current. The separate generic core conditional revalidation concern remains recorded.

**Owner direction · January 1, 2027 UTC · SEC-1/2/6/7, UI-3/4/7/10, DATA-1/3, HIST-1/2/6, TYPES-1/2, FEAT-4/9, OPS-3/4.** The owner explicitly approved the [exact native scripted-thumbnail](NATIVE_SCRIPTED_THUMBNAIL_BEHAVIOUR_BRIEF.md) and [earlier IndexedDB preview read-selection](EARLIER_DRAFT_PREVIEW_READ_SELECTION_BEHAVIOUR_BRIEF_2027_01_01.md) repairs and requested continuing stable qualification. Admit only the authoritative core-scripted local rendition with the existing exact source and authorization proofs. Restore prior read selection after preview without application, preserve accepted sources and independent current writers, and retain all saved data. Continue actual installed and hosted evidence and keep 8080 current.

**Owner direction · January 1, 2027 UTC · UI-3/4/7/10, DATA-1/3, FEAT-4/6/9, SEC-2/6, HIST-6/8, OPS-3/4.** The owner approved synchronizing existing [folder disclosure indicators](FOLDER_DISCLOSURE_STATE_BEHAVIOUR_BRIEF_2027_01_01.md), settling the admitted [pending property history before Undo/Redo](PENDING_PROPERTY_UNDO_BEHAVIOUR_BRIEF_2027_01_01.md), and exact-source verification for [native configured query-form Parsoid article paths](NATIVE_QUERY_ARTICLE_PATH_BEHAVIOUR_BRIEF.md). Preserve all existing controls, native field editing, saved data, original native links/captions and exact source/revision/permission witnesses. Qualify these approved repairs through actual installed and hosted execution and keep 8080 current.

**Owner direction · January 1, 2027 UTC · UI-3/4/7/10, DATA-1/3, FEAT-4/6, OPS-3/4.** The owner approved the [graph-safe folder and layer Delete repair](FOLDER_DELETE_INTEGRITY_BEHAVIOUR_BRIEF_2027_01_01.md) after the hosted audit reproduced confirmation bypass and stale layer hierarchy in guarded installed browser working copies. Keep the existing controls, choices, cancellation, and exact data-preserving history. Qualify the actual corrected native editor on 8080 and hosted browser candidate.

**Owner direction · January 1, 2027 UTC · OPS-1–4, UI-3/4/6/7/8/10, DATA-1–3, HIST-1–8, CARGO-4.** The owner approved an expanded disposable synthetic browser fixture matrix on GitHub-hosted CI and an exact reviewed, sanitized integration candidate push to the existing public integration branch. Use native test fixtures and actual browser reports with exact source, site identity, data preservation, explicit prerequisites and clean test results. This authorizes hosted qualification, with the existing maintained local wiki policy and stable release acceptance preserved. See [hosted browser expansion qualification](V2_HOSTED_BROWSER_EXPANSION_2027_01_01.md).

**Owner direction · January 1, 2027 UTC · UI-3/4/7/8/10, DATA-1–3, HIST-1/2, TYPES-2/3/4, OPS-2/3/4.** The owner requested stable-release accessibility, migration and reliability qualification and explicitly approved the [Marker, rename focus, durable Save and Print behaviours](V2_STABLE_REPAIRS_BEHAVIOUR_BRIEF_2027_01_01.md). Use maintained test wikis, preserve data, prepare verified local integration and keep 8080 current. See [the qualification record](V2_STABLE_QUALIFICATION_2027_01_01.md). Stable S1–S7 and physical-device acceptance remain separate.

**Owner direction · December 31, 2026 local / January 1, 2027 UTC · OPS-1–4, SEC-1–7, DATA-1/3, HIST-6/8, UI-4/10, FEAT-9, CARGO-4, PERF-6.** The owner approved the first public beta, manifest `2.0.0-beta.1`, tag `v2.0.0-beta.1`, after the exact versioned candidate passes hosted and package verification. Publish as a prerelease for fresh private test wikis and backed-up, rehearsed staging upgrades. Preserve existing data, approved controls and exact-source safeguards. The [Beta1 release notes](RELEASE_NOTES_2_0_BETA1.md) describe qualification and remaining acceptance. Stable release acceptance and the post-2.0 control-layout review remain separate. Keep 8080 current through the verified publisher.

**Owner direction · December 31, 2026 · SEC-1–7, DATA-1/3, HIST-6/8, UI-4/10, FEAT-9, OPS-1–4.** The owner approved the [native context behaviour brief](V2_NATIVE_CONTEXT_BEHAVIOUR_BRIEF_2026_12_31.md) and prioritized unresolved native template/gallery-helper contexts, hosted CI and final security qualification. The [native expansion and beta readiness qualification](V2_BETA_READINESS_AND_SECURITY_2026_12_31.md) records the verified repairs, security gates and proposal for the first beta. Keep 8080 current through the verified publisher. Public beta tagging and release require separate owner authorization.

**Owner direction · December 31, 2026 · SEC-2/6, DATA-1/3, UI-4/10, HIST-6/8, FEAT-9, CARGO-4, OPS-1–4.** The owner prioritized complex dynamic native template expansion and full migration qualification from earlier released versions. Use reviewed native MediaWiki mechanisms and preserve exact source, authored controls, native serialization and all existing saved environments. The [dynamic template and full migration qualification](V2_DYNAMIC_TEMPLATE_AND_FULL_MIGRATION_2026_12_31.md) records the verified earlier-release scope and remaining acceptance. Keep 8080 current through the existing verified publisher.

**Owner direction · December 31, 2026 · SEC-2/6, DATA-1/3, UI-4/10,
HIST-6/8, FEAT-9, CARGO-4, OPS-1–4.** The owner requested the remaining
complex native template expansion and supported-version upgrade qualification.
The owner explicitly approved one maintained C:-backed MediaWiki 1.46.6
synthetic compatibility wiki on a separate unused local port. 8085 is that
lane. Preserve the existing 8080 integration, 8081/8082 compatibility and
8083/8084 reference environments and saved data. Use the reviewed native
MediaWiki mechanisms, protect existing controls and authored options, and
prove exact source before admitting additional native occurrences. The
broader controls and layout review remains deferred beyond 2.0. See
[the qualification record](V2_TEMPLATE_EXPANSION_AND_SUPPORTED_UPGRADE_2026_12_31.md).

**Owner direction · December 31, 2026 · SEC-2/6, DATA-1/3, HIST-6,
UI-4/10, FEAT-9, OPS-1–4.** The owner approved enabling native Parsoid on
8080, with the existing backups, maintenance and verification. Preserve
MediaWiki's native media shape, authored captions and links, Layers controls,
exact source admission, saved data and other maintained environments. Complete
the remaining 2.0 release qualification, prioritizing complex expansion
contexts. The wider controls and control-layout review is deferred beyond 2.0.
See [the activation and complex-context record](V2_PARSOID_COMPLEX_CONTEXTS_AND_NATIVE_ACTIVATION_2026_12_31.md).

**Owner direction · December 30, 2026 · SEC-2/6, DATA-1, HIST-6, FEAT-9,
CARGO-4, OPS-1–4.** The owner approved the stock Page Forms 6.2.1 upgrade
on 8080. Retain the existing forms, saved data and settings, the latest
Layers integration and all other local wiki environments. See the
[installed dependency qualification](V2_PAGEFORMS_621_8080_INSTALLATION_2026_12_30.md).

**Owner direction · December 30, 2026 · SEC-2/6, DATA-1/3, HIST-6/8,
UI-4/8/10, TYPES-2, PERF-6.** The owner approved the [archived PDF
behaviour brief](V2_PARSOID_REPEATS_AND_ARCHIVED_PDF_BEHAVIOUR_BRIEF_2026_12_30.md).
Keep MediaWiki's native error until the authorized archived page and its
layers paint. Preserve the occurrence, caption, link, controls and wording.
View begins on the authorized saved or requested empty page of that PDF.

**Owner direction · December 30, 2026 · SEC-2/6, DATA-1, HIST-6, OPS-1–4.**
The owner approved the temporary legacy article parser setting, restart
and reindex on 8080 only, and asked for native Parsoid support. Preserve
native gallery layout, captions, links, existing reader controls,
exact-source admission and authored options. Keep 8080 current through
the normal publisher. [Qualification and release gates](NATIVE_PARSOID_QUALIFICATION_2026_12_30.md).

**Owner direction · December 30, 2026 · SEC-3/4/6/7, DATA-1, OPS-1–4.**
The owner approved the existing information quota for direct history and
page editor initialization, bounded decoded work for embedded rasters,
and the existing main wiki's upgrade to 1.47 LTS and patched PHP.
Retain the existing unavailable-image presentation and saved snapshots.
Preserve the main wiki's saved data and the other local environments.
See [the approved behavior and installed evidence](V2_MEDIAWIKI_147_QUALIFICATION_2026_12_30.md).

**Owner direction · December 30, 2026 · PERF-0/2, OPS-2/4, SEC-2, DATA-1.**
Docker remains the local development/test environment. The owner selected
8083 as the representative Linux performance reference and explicitly
approved a Linux-native C:-backed 8080 runtime with automatic verified
integration updates. The existing F: editable repository and dedicated
integration worktree remain the authoring workflow. Publish changed code
through the verified main-wiki update procedure. Preserve the same main
wiki database, uploads, version, existing ports, 8081/8082 compatibility
lanes and 8083 owner test data. This supersedes the earlier Windows
direct-source-mount instruction for 8080. See
[the environment procedure](DEVELOPMENT_ENVIRONMENTS.md#main-wiki-update-check).

**Owner direction · December 29, 2026 · PERF-1/2/6, UI-3/4/8/10, SEC-2, DATA-1, OPS-3/4.**
The owner approved the [on-demand full-size reader viewer](PAGE_OWNED_VIEWER_ON_DEMAND_BEHAVIOUR_BRIEF_2026_12_29.md).
Keep inline paint and the existing Layer actions, Edit and View controls,
exact-source admission, keyboard focus and legacy viewer routes. Load the
full-size viewer's JavaScript for a page-owned reader only when View is
activated, using ResourceLoader, with accessible pending and retry states and
strict occurrence and intent cancellation. Keep the existing reader transfer
and timing targets and qualify the first View action on the installed build.

**Owner direction · December 29, 2026 · PERF-0/2/5, OPS-2/4.**
The owner approved a native C:-drive reference environment without Docker
to isolate the remaining reader and Save/history performance issues.
The maintained loopback reference is `localhost:8084`, with only freshly
generated synthetic data and an exact reviewed Layers package, native
MediaWiki/PHP/database and production-like supported caching. Preserve
8080 as the main integration, the existing 8081/8082 lanes and the
approved 8083 synthetic Docker reference for comparison. No production
data, credentials, full data clone or host-wide setting change is
authorized by this direction. Applying the same performance gates
requires recording actual native storage, runtime, fixture and cold/warm
conditions. The native environment is development infrastructure.

**Owner direction · December 29, 2026 · UI-3/8/10.**
The owner approved the [visible-viewport viewer repair](VISIBLE_VIEWPORT_VIEWER_BEHAVIOUR_BRIEF_2026_12_29.md).
At normal browser magnification, fit the existing full-size viewer and its
controls to the actual visible viewport when the article expands the layout.
Keep native pinch, the existing backdrop, controls, focus and source admission.

**Owner direction · December 28, 2026 · UI-3/7/8.**
The owner approved [truthful initial saved-layer count announcements](INITIAL_LAYER_COUNT_BEHAVIOUR_BRIEF_2026_12_28.md).
Initial saved hydration announces the existing localized total alone.
Genuine author additions and removals, later navigation and recovery feedback
retain their existing behavior, with PDF page status taking priority on a
changed page. Preserve empty and refused startup handling, layer data and history.

**Owner direction · December 28, 2026 · UI-3/4/8/10, DATA-1.**
The owner approved [complete ordered reader text and safe folder confirmation](LINKED_TEXT_AND_FOLDER_CANCEL_BEHAVIOUR_BRIEF_2026_12_28.md).
Retain every eligible painted and authorized instruction in the existing
reader text group, including linked text, with independent native link actions.
Escape safely cancels the existing nonempty-folder alert dialog, which exposes
its existing description. Restore invoking focus and preserve existing
confirmation choices, saved work and history on cancellation.

**Owner direction · December 28, 2026 · UI-3/6/7/8/9.**
The owner approved [Presets keyboard and focus access](PRESET_DROPDOWN_KEYBOARD_BEHAVIOUR_BRIEF_2026_12_28.md)
and [theme-transition contrast](PRESET_THEME_CONTRAST_BEHAVIOUR_BRIEF_2026_12_28.md).
Each existing preset and management command remains independently reachable,
keyboard navigation follows displayed preset order, Cancel restores its
invoking control and Escape dismisses the open disclosure first. Preserve
current names, swatches, confirmations, storage, application and toolbar
controls. Theme changes retain readable Presets contrast throughout.

**Owner direction · December 28, 2026 · UI-3/4, FEAT-6.**
The owner approved [filter-aware and virtual layer-list keyboard navigation](LAYER_LIST_FILTER_KEYBOARD_BEHAVIOUR_BRIEF_2026_12_28.md).
Navigation follows visible rows, skips collapsed or filtered rows and reveals
virtual rows before focusing them. Existing grab-area reorder, selection,
history, names and visible controls stay protected.

**Owner direction · December 28, 2026 · PERF-0/2, OPS-2/4.**
The owner approved one maintained MediaWiki 1.45.3 performance reference wiki
on a separate local port, with only synthetic data on C:-backed Linux-local
storage, production-like caching and a reviewed installed Layers package.
This is a development/test arrangement with no Windows source bind and no
production change. Preserve the direct-mounted main wiki at 8080 and the
existing 8081 and 8082 versions. No full database clone or user data is
needed. Verify the actual physical storage placement and exact fixture before
claiming a reference-performance result.

**Owner direction · December 28, 2026 · DATA-1, FEAT-4, UI-3/4/8/10.**
The owner approved [keyboard command ownership and reader focus repairs](STARTUP_ACCESSIBILITY_BEHAVIOUR_BRIEF_2026_12_28.md).
A focused layer row owns its local command and native editable fields retain
normal keys. Global Delete and Escape each run once, preserving unsaved-work
and drawing-operation behavior. Reader links retain their original action and
name; admitted overlay buttons are independent focusable controls. A focused
pan control that reaches its boundary transfers focus to an available control
inside the same viewer. Existing visible controls and wording stay protected.

**Owner direction · December 27, 2026 · PERF-6/2, UI-3/8/10, SEC-2, OPS-4.**
The owner approved [viewport loading of witnessed legacy article layer sets](LEGACY_READER_VIEWPORT_BEHAVIOUR_BRIEF.md).
Load intersecting thumbnails, focused media and deliberate viewer requests
through the existing exact-source admission. Native article printing
immediately after load may include original media where deferred layer
hydration has yet to finish. Full-size authorized Print and Download remain
available and prepare their exact content. Preserve controls and fallback.

**Owner direction · December 27, 2026 · CARGO-4, OPS-1/2/3/4.**
The owner approved installing the reviewed local compatibility candidate
in the maintained MediaWiki 1.44.6 lane at `localhost:8082`, after backup.
Preserve its database, uploads, accounts, settings and combined Compose
override. Qualify the exact installed package and native Cargo-free tests.
The 8080 integration and 8081 legacy installation remain distinct.

**Owner direction · December 27, 2026 · DATA-3, HIST-4, SEC-2, UI-7.**
The owner approved [source-bound legacy draft recovery](LEGACY_SOURCE_DRAFT_RECOVERY_BEHAVIOUR_BRIEF.md).
Pin new backups to the exact opening upload. Keep independent editor backups
and verify a replacement before retiring the editor's prior record. Keep
unverified older backups available through explicit review and import. A
different upload's backup stays available for its own source. Preserve the
dated recovery choices, existing actions and original draft bytes.

**Owner direction · December 27, 2026 · SEC-2/6, DATA-1/3, HIST-6, FEAT-3d.**
The owner approved [legacy export reauthorization and regeneration](LEGACY_EXPORT_REAUTHORIZATION_BEHAVIOUR_BRIEF.md).
Delivery rechecks the exact source and contributing retained layer rows.
Unverifiable existing generated export URLs require regeneration through the
existing action. Existing stored records and controls remain protected.

**Owner direction · December 27, 2026 · SEC-2/6, DATA-1/2, HIST-6/8, FEAT-3a/4, UI-3/4/5/7/8/10.**
The owner approved the [exact-source, whole JSON Import and accessible viewer
behaviour brief](FRESH_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md). Explicit historical
IDs show the exact authorized archived source and layers. Named reads and legacy Save, Delete, Rename and export bind the verified current upload. Explicit legacy PDF viewing retains the exact original document and the selected saved-page layers. Unverified sources
are refused. Whole-set Import is bound to its intended destination. Viewer
keyboard shortcuts, focus and accessible status follow the approved brief.
Existing controls, history, formats and undoable editing are protected. Review
the resulting screens before closing owner acceptance.

**Owner direction · December 27, 2026 · DATA-1/3, PERF-4/6, HIST-4/6, FEAT-3d/6, UI-3/4/5/6/7/8/10.**
The owner approved the [remaining review behaviour brief](REMAINING_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md).
Keep the editor open after a canvas error and retain unreviewed drafts. Render
the exact artwork in layer order, coalesce superseded PDF rendering and retain
active image decodes. Add click/keyboard folder transfers, native author
reading order where history and draft recovery are qualified, and JPEG export
settings alongside PNG. Review the resulting screens and remaining limits.

**Owner direction · December 15, 2026 · FEAT-9.** Include data-bound
text fields in v2.0. Authors can select, place and format actual page
values without typing tokens. Keep source values read-only in Layers.
Neither Cargo nor Page Forms is a dependency. The owner approved the
[field behaviour brief](DATA_BOUND_TEXT_FIELDS_BEHAVIOUR_BRIEF.md) under Rule 1.
Review working screens before M4.4 exit.

**Owner direction · December 12, 2026 · Cargo is always optional.** Layers
must install, upgrade and work on its own. Section 5.9 governs the optional
integration and supersedes earlier reporting priorities. All existing
features remain protected.

**Owner direction · December 12, 2026.** Use the local test wiki on
`localhost:8080` for wiki testing. Keep the production Linux wiki outside
the test plan. Do not request production logs, settings, accounts or
administrator runs for validation. Use synthetic fixtures locally.
Earlier results from other environments are historical evidence.

This section is for everyone who works on Layers, human or machine, and for the project owner when checking the work. If anything below conflicts with a task you were given, stop and ask the owner. Do not decide it yourself.

### Rule 1: Nothing users have is taken away without the owner's approval

- Everything that readers and editors can do or see today **stays**, unless the project owner has approved its removal, change or move **in a discussion before the work starts**. This covers tools, features, buttons, overlays, viewers, entry points, wording and the shapes of the embed syntax.
- **Silence is not permission.** This charter lists what 2.0 must contain; it does not list everything that exists. A feature missing from the charter, or from the register below, is still protected. If you are not sure a feature is wanted, it is. Ask.
- **A stop-gap is a change.** If something is replaced temporarily (a link instead of a button, a simpler viewer, a missing option), tell the owner the same day, in plain words, and put it in the register below as a gap to close. Never leave it for the owner to find.
- **Before building anything that changes what people see or click**, write a one-page behaviour brief (what a reader sees, what an editor sees and clicks, what goes away, the exact wording). Nothing is built until the owner has approved it. After building, show the owner the screens before calling the work done.
- A packet, plan or pull request that removes or changes anything in the register without a recorded owner approval is **invalid**, however good its tests are.

### Rule 2: The words

| Say | Meaning |
| --- | --- |
| **Layer** | One element on an image, slide or PDF page: a text field, a shape, an arrow, an imported image, a marker and so on. |
| **Layer set** (also written "layerset") | A named collection of layers that belongs to one file or slide **and** to one page. The author writes `layerset=ABC`. |
| **Slide** | A standalone canvas of its own size, owned by a page. |
| **Drawing tools** | The tools in the editor that put layers on the canvas (Pen, Rectangle, Arrow and the rest). This is the correct and normal use of "drawing". |

- Readers and editors never see "drawing", "sketch", "doodle", "annotation set" or any other word for a layer or a layer set. A marked-up image is an image with layers; it is not "a drawing".
- "Drawing" is fine where it is plainly right: "drawing tools", "freehand drawing" for the Pen, "draw a rectangle", "common drawing-app conventions". **Decide by meaning, case by case.** Never rename by search and replace, and never rename a feature because a word matches.
- Old code names (`PageDrawingCopy`, the `layers-page-drawing` change tag) may stay for now. Anything a person reads may not use the wrong word.
- Old wiki history entries keep the text they were saved with. New ones use the right words.
- A page ID never appears in wikitext that an author reads, types or copies.

### Rule 3: What exists today (the protected register)

This is a minimum, not a full list (see Rule 1). Updating it is part of every change that touches it. Removing a row needs the owner's approval, recorded in the table at the end of this section.

| Area | What users have |
| --- | --- |
| **Confirmed-success Save→Close and Restore/Undo-first return navigation** | [Owner-approved January 2 brief](CONFIRMED_SAVE_CLOSE_RESTORE_RETURN_BEHAVIOUR_BRIEF_2027_01_02.md). A fresh native current view is used only after actually acknowledged newer publication and completed existing action; preserve draft protection, ordinary no-write routes and every native permission. HIST-1/2/4/6/8, DATA-1, UI-7/10. |
| **Archived exact-source PDF recovery** | [Owner-approved January 2 brief](ARCHIVED_PDF_CACHE_RECOVERY_BEHAVIOUR_BRIEF_2027_01_02.md). Exact readable archived originals recover on the first ordinary reader navigation after native restoration; hidden originals remain unavailable. Preserve occurrence, caption, link, existing controls, sibling media and saved revision. SEC-2/6, DATA-4, HIST-6, TYPES-2, UI-4/8/10. |
| **Confirmed-success Adoption and Copy return navigation** | [Owner-approved January 1 brief](HISTORY_SUCCESS_RETURN_BEHAVIOUR_BRIEF_2027_01_01.md). Preserve existing native form actions and use an independent current-article request key only after confirmed native publication. HIST-4/5/6/8, DATA-1, UI-10. |
| **Native scripted thumbnails and earlier draft preview selection** | [Scripted-thumbnail source proof](NATIVE_SCRIPTED_THUMBNAIL_BEHAVIOUR_BRIEF.md), [earlier IndexedDB preview read selection](EARLIER_DRAFT_PREVIEW_READ_SELECTION_BEHAVIOUR_BRIEF_2027_01_01.md). Owner-approved January 1, 2027 UTC, SEC-1/2/6/7, UI-3/4/7/10, DATA-1/3, HIST-1/2/6, TYPES-1/2, FEAT-4/9, OPS-3/4. Exact native/source and durable recovery acceptance are required. |
| **Folder disclosure, pending property history and exact native link prefix** | [Folder disclosure](FOLDER_DISCLOSURE_STATE_BEHAVIOUR_BRIEF_2027_01_01.md), [pending property Undo/Redo](PENDING_PROPERTY_UNDO_BEHAVIOUR_BRIEF_2027_01_01.md), [query-form ArticlePath](NATIVE_QUERY_ARTICLE_PATH_BEHAVIOUR_BRIEF.md). Owner-approved repairs advance UI-3/4/7/10, DATA-1/3, SEC-2/6 and HIST-6/8. Existing controls and exact-source safeguards remain available. |
| **Folder and layer Delete integrity** | [January 1 approved repair](FOLDER_DELETE_INTEGRITY_BEHAVIOUR_BRIEF_2027_01_01.md). Route a selected nonempty folder through the existing three choices; collect a mixed selection's complete decisions before changing layers. Keep nested children in their enclosing folder, preserve exact reciprocal group membership, respect locks and retain one history action. Cancel preserves working content and focus. UI-3/4/7/10, DATA-1/3. |
| **Stable-release editing and Print repairs** | [January 1 approved brief](V2_STABLE_REPAIRS_BEHAVIOUR_BRIEF_2027_01_01.md). Marker M works through the existing command path. Keyboard-completed inline rename returns to the current visible named control or existing filter. A valid in-progress durable backup settles before a fresh Save backup. Full-size Print fits each authorized composed source proportionally onto one sheet. Preserve all controls, existing error and recovery behavior and saved data. UI-3/4/7/8/10, DATA-1–3. |
| **Full-size viewer visible viewport** | [December 29 approved repair](VISIBLE_VIEWPORT_VIEWER_BEHAVIOUR_BRIEF_2026_12_29.md). Place Close, toolbar, Pan and fit geometry within the actual normal-scale visible rectangle. Maintain native pinch, safe backdrop, existing controls, format choices and focus return. UI-3/8/10. |
| **Initial layer-count announcements** | [December 28 approved repair](INITIAL_LAYER_COUNT_BEHAVIOUR_BRIEF_2026_12_28.md). Existing admitted startup layers announce the localized total, genuine additions/removals retain their feedback, and changed-page PDF status takes priority. UI-3/7/8. |
| **Reader text and folder confirmation** | [December 28 approved repair](LINKED_TEXT_AND_FOLDER_CANCEL_BEHAVIOUR_BRIEF_2026_12_28.md). The complete eligible author-ordered or automatic reader text includes linked instructions, with existing independent native link actions. The nonempty-folder deletion alert retains its wording and three actions, announces its existing description and cancels safely on Escape, restoring focus. UI-3/4/8/10, DATA-1. |
| **Presets** | [December 28 keyboard and focus repair](PRESET_DROPDOWN_KEYBOARD_BEHAVIOUR_BRIEF_2026_12_28.md) and [theme contrast](PRESET_THEME_CONTRAST_BEHAVIOUR_BRIEF_2026_12_28.md). Preserve Presets trigger, names, swatches, default marker, Apply, custom Default/Delete and Save current style. Each existing action is independently keyboard-operable with focus restoration and existing confirmations. UI-3/6/7/8/9. |
| **Visible layer-list navigation** | [December 28 approved repair](LAYER_LIST_FILTER_KEYBOARD_BEHAVIOUR_BRIEF_2026_12_28.md). Arrow Up/Down, Home and End navigate visible rows, including virtualized rows. Grab-area reorder remains the existing stack action; navigation preserves selection and history. UI-3/4, FEAT-6. |
| **Keyboard command ownership** | [December 28 approved repair](STARTUP_ACCESSIBILITY_BEHAVIOUR_BRIEF_2026_12_28.md). Layer row commands act once on their focused target, native edit fields keep their keys, and global Delete and Escape act once in their context. DATA-1, FEAT-4, UI-3/4. |
| **Reader link and pan focus** | [December 28 approved repair](STARTUP_ACCESSIBILITY_BEHAVIOUR_BRIEF_2026_12_28.md). The ordinary media link and authorized overlay actions are independently reachable. At a pan boundary, a disabled focused direction transfers focus to a usable viewer control. Preserve link destinations, viewer actions and focus return. UI-3/8/10. |
| **Page Forms previews** | The [December 14 approved behaviour](PAGE_FORMS_PREVIEW_BRIEF.md) shows saved layers with draft fields on the verified base. Preview stays read-only. An unavailable base leaves plain media and empty slide backgrounds. The existing form, preview notice, Save and Cancel stay in place. Page Forms and Cargo remain optional. |
| **Canvas navigation** | The [November 20 approved repair](EDITOR_VIEWPORT_TOUCH_BEHAVIOUR_BRIEF.md) fits the padded workspace, centres toolbar zoom, preserves the viewport anchor on resize and supports two-finger pan/pinch over canvas/blank workspace. One-finger editing and desktop controls remain. Bounded native/browser checks pass; owner device recheck remains pending. |
| **Tools** | All 17: Pointer, Text, Text Box, Callout, Marker, Dimension, Pen (freehand), Rectangle, Circle, Ellipse, Polygon, Star, Custom Shape (Shape Library, 1,385 shapes), Emoji picker (2,817), Image, Arrow, Line, with their keyboard shortcuts. The existing toolbar groups reflow when needed to keep controls reachable, preserving every control, its wording and order (owner-approved October 17; acceptance recorded separately). |
| **Links on layers** | The optional Link property applies to one editable page-owned shape, text or image layer. Preserve the file action outside the link and the existing media controls. Links work on the wiki page only. The editor, full-size view and exports stay inactive. |
| **Insert wiki image** | Owner-approved December 20. Preserve Import Image. The [wiki image picker](WIKI_IMAGE_REFERENCE_BRIEF.md) pins a local upload without copying bytes. Native File usage may show its name. An unavailable upload must not be replaced by the current file. |
| **Editing** | Selecting, multi-select, move, resize, rotate, align and distribute, smart guides and snapping, grouping and folders, lock and hide, layer order, zoom and pan, style presets, undo and redo, copy, cut, paste, duplicate, importing images, rich text, gradient and blur fills, shadows, glow, blend modes, 32 self-hosted fonts. Unexpected synchronous and asynchronous Save failures and Save validation errors show the existing message above the editor and preserve the open work (owner-approved October 29–30). |
| **Gradient controls** | Radial Radius 0–200% of the full local-envelope diagonal, with slider/numeric Radius and Center X/Y percentages; 0% paints the outer stop. Shared editor/viewer/export rendering and plain Text linear projection follow the [owner-approved November 19 brief](TEXT_GRADIENT_SIZING_BEHAVIOUR_BRIEF.md). Presets and stored parameters remain available. |
| **Layer sets** | Several named layer sets per image, slide or PDF; revision history; the editor's set selector; saving, renaming and deleting a layer set. Page-history View links identify sets added or changed in that revision, with whole-PDF pages grouped as one set (owner-approved November 4). The existing Restore this version action restores the complete historical PDF layer set, including members removed by rollback, while preserving unrelated content ([owner-approved November 19](PDF_HISTORY_RESTORE_BEHAVIOUR_BRIEF.md)). |
| **Local draft recovery** | [Simplified recovery and visual comparison](SIMPLIFIED_DRAFT_RECOVERY_BEHAVIOUR_BRIEF.md) for existing page-owned layer sets. Recover changes restores unsaved work and checks the latest version. Only a confirmed discard removes the selected copy. Cancel preserves drafts. Earlier drafts retain Open saved version. Save can combine proven independent edits. For conflicts, compare My changes and Saved changes, choose each result and inspect before Save. Check saved page remains available. Preserve interrupted-Save safeguards, the accessible bottom bar, Undo and Redo, and [first-save recovery](KEEP_DRAFTS_EDITING_BEHAVIOUR_BRIEF.md). For the legacy editor, confirmed Restore is an Undo/Redo step for layers and background; Restore itself does not delete its backup (owner-approved October 29). The [December 27 source-bound recovery brief](LEGACY_SOURCE_DRAFT_RECOVERY_BEHAVIOUR_BRIEF.md) adds exact upload identity and independent backups with explicit old-draft review and recovery. Native/browser acceptance remains open (HIST-4, DATA-1/3, SEC-2, UI-7/10). |
| **Migrated PDF templates** | An unchanged template's bare name follows the same unique numbered PDF layer set as a direct reference on the same owning revision. Preserve the requested internal page, exact-name priority and existing View full size and Edit layers controls. |
| **On the page** | Layers shown over images, PDF pages and slides in the page; `layerset=name`, `layerset=none` and `off`, `layerset=on`, the older `layers=` spelling; galleries (`<gallery>` lines, Cargo `format=gallery`, `{{#layers_hint:}}`); `{{#Slide:}}` with its size options and `noedit`. Ordinary embeds add no owner/revision captions above their content (owner clarification October 21). Page-owned slides show no message while loading; actual failures retain the existing error (owner-approved October 27). Witnessed legacy layer sets load on viewport entry, focus or deliberate request, preserving media links and authorized controls. The [December 27 approved viewport brief](LEGACY_READER_VIEWPORT_BEHAVIOUR_BRIEF.md) records the native whole-article print limitation and exact full-size print behavior. |
| **Hover overlay** | One **Edit layers** button (shown only to those who may edit) and one **View full size** button, on hover, focus or tap, on every image, slide and PDF with layers. (J114L2 mobile first-tap correction accepted in bounded native scope October 6; approved temporary box removal qualified in bounded native scope October 13 (J117H); full mobile/owner acceptance remains open, UI-10.) |
| **Full-size viewer** | Zoom, pan, fit, page navigation for PDFs, **Print** and **Download**, Escape to close. Images and slides offer **Download PNG** first and **Download PDF**; PDFs offer **Download PDF** only (owner direction October 24). Exports include their layers. Server PDF export preserves imported-image colors over grayscale backgrounds (owner-approved October 29). Toolbar sizing follows the owner-approved [bounded layout](VIEWER_TOOLBAR_TEXT_LAYOUT_BEHAVIOUR_BRIEF.md), retaining its actions within the size cap. Owner-approved October 25: one-finger pan of enlarged media, a separate bottom Pan strip and keyboard panning, preserving existing controls and browser zoom; see the [approved brief](VIEWER_TOUCH_PANNING_BEHAVIOUR_BRIEF.md). (Page-owned viewer integration accepted for bounded client scope October 6; full live/owner acceptance remains open, UI-10.) |
| **Types** | Images, PDFs (each page separately) and standalone slides with their own size and background. |
| **Operating** | The `editlayers` and `layers-admin` rights, rate limits, interface translations, light and dark themes, keyboard use, the `{{#layers_fields:}}` and Cargo functions, search of layer text. |
| **Editor accessibility** | The [approved PC repairs](PC_EDITOR_ACCESSIBILITY_BEHAVIOUR_BRIEF.md) contain editor and dialog focus, expose named layer controls and selection state, make the Canvas name keyboard operable and give PDF counters theme-aware contrast. PDF page turns keep focus in the paging controls and announce the changed page number. The [November 23 repairs](RELEASE_1_8_ACCEPTANCE.md#approved-keyboard-disclosure-and-compact-layouts--november-23-2026) expose the Shape Library disclosure to the keyboard and keep editor and recovery controls reachable in compact layouts. The [Layer actions menu](RELEASE_1_8_ACCEPTANCE.md#layer-actions-and-dark-toolbar-labels--november-23-2026) offers a drag-free way to reorder siblings, and active toolbar labels use readable dark-theme colors. |
| **Maintenance** | Existing maintenance commands retain their options and behavior; help and progress text use “layer set” and “layer text” (owner-approved October 29). |

**Scope decision · December 12, 2026.** The owner prioritised displaying
page or Cargo values and supporting Cargo-generated images and galleries.
The lead deferred expanded reporting under that direction. No removal,
wording change, data migration or exception to SEC-2 was authorised.

Changes the owner has approved (the only removals allowed):

| Date | Change | Where decided |
| --- | --- | --- |
| December 29, 2026 | Load full-size viewer JavaScript for page-owned readers on explicit View, with localized loading and failure feedback and exact-occurrence cancellation. | Owner approved the [on-demand viewer brief](PAGE_OWNED_VIEWER_ON_DEMAND_BEHAVIOUR_BRIEF_2026_12_29.md), preserving all existing controls and legacy loading. PERF-1/2/6, UI-3/4/8/10, SEC-2, DATA-1. |
| December 29, 2026 | Keep the full-size viewer's existing chrome and Fit within the actual visible viewport on narrow overflowing layouts. | Owner approved the [visible-viewport viewer brief](VISIBLE_VIEWPORT_VIEWER_BEHAVIOUR_BRIEF_2026_12_29.md), preserving native pinch, backdrop and original actions. UI-3/8/10. |
| December 28, 2026 | Announce the actual saved count on initial hydration with the existing total message; preserve genuine changes and changed-page PDF feedback. | Owner approved the [initial layer-count brief](INITIAL_LAYER_COUNT_BEHAVIOUR_BRIEF_2026_12_28.md). UI-3/7/8. |
| December 28, 2026 | Preserve complete ordered painted reader text when an instruction is linked and retain independent native link actions. Escape safely cancels nonempty-folder deletion and the existing consequence text describes the alert. | Owner approved the [linked text and folder confirmation brief](LINKED_TEXT_AND_FOLDER_CANCEL_BEHAVIOUR_BRIEF_2026_12_28.md). UI-3/4/8/10, DATA-1. |
| December 27, 2026 | Defer offscreen witnessed legacy layer reads until viewport admission, focus or interaction. Native immediate whole-article print can include original media while deferred reads are pending. | Owner approved the [viewport and print behavior](LEGACY_READER_VIEWPORT_BEHAVIOUR_BRIEF.md). PERF-6/2, UI-3/8/10, SEC-2. |
| December 27, 2026 | Require exact-source explicit legacy IDs, named reads, legacy Save/Delete/Rename and export. Preserve original PDF navigation with selected saved-page layers. Bind whole JSON Import to the intended destination and repair viewer keyboard/status. Temporarily withhold mismatched legacy article layer sets until authorized archived inline delivery is ready. | Owner approved and delegated the interim safeguard in the [review behaviour brief](FRESH_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md). SEC-2/6, DATA-1/2, HIST-6/8, FEAT-3a/4, UI-3/4/5/7/8/10. |
| December 19, 2026 | Load every changed item in a visual comparison and show “Loading layers...” for pending reads. | Owner approved [complete comparisons](HISTORY_COMPARISON_LOADING_BRIEF.md). Keep refused and script-free fallback text. HIST-2/6, UI-7, SEC-2. |
| December 19, 2026 | Accept the 15 M5 screens at `2e7dc274` including stroke links, polygon controls and PDF draft recovery. | [M5 evidence](V2_RELEASE_EVIDENCE_MATRIX.md) covers this checkpoint. Final S1–S7 remain separate. |
| December 19, 2026 | Follow lines and Pen strokes with the clickable area and keyboard highlight. | Owner approved the [stroke repair](M5_OPEN_STROKE_LINK_BRIEF.md). Preserve open gaps and use at least 12 CSS pixels across, or 24 on touch-first screens. FEAT-8, UI-3/10, SEC-5. |
| December 19, 2026 | Disable Save and ignore Save shortcuts while restoring a draft on an existing PDF. | Owner approved the [PDF recovery Save brief](M5_PDF_RECOVERY_SAVE_BRIEF.md). Preserve Close, publication checks, conflict handling and retry. DATA-1–3, UI-3/7, SEC-2. |
| December 19, 2026 | Keep the active PDF page steady during draft recovery and version checking. | Owner approved the [PDF recovery navigation brief](M5_PDF_RECOVERY_NAVIGATION_BRIEF.md). Preserve Close, normal navigation, Save and access checks. DATA-1–3, UI-3/7, HIST-2, SEC-2. |
| December 19, 2026 | Hide only unchanged PDF copies in draft choices, preserving every stored backup. | Owner approved the [PDF draft choice filter](M5_PDF_DRAFT_CHOICES_BRIEF.md). DATA-1–3, UI-3/7, HIST-2. |
| December 19, 2026 | Accept the M5 interactions at `94cfa54f` and approve docking the polygon buttons clear of the picture. | [Control placement](M5_FREEFORM_CONTROL_PLACEMENT_BRIEF.md) needs a separate screen check. FEAT-6/8, UI-3/10. |
| December 19, 2026 | Add Hover text alongside Link, optional highlight on hover or focus, Freeform polygon with editable corners and links on selected textbox words. Retain the ordinary Polygon. | Owner approved [all three improvements](M5_SHAPE_AND_TEXT_LINKS_BRIEF.md) and required the destination with the note. FEAT-1/2/4/6/8/9, UI-3/10. |
| December 19, 2026 | Add Link to Properties and support click, tap and keyboard on image, slide and PDF page embeds. | After accepting M4 the owner separately approved the [M5 link brief](M5_LAYER_LINK_BEHAVIOUR_BRIEF.md). FEAT-8, UI-3/10, SEC-5. |
| December 19, 2026 | Simplify recovery, check automatically, combine independent edits on Save and review conflicting layers visually. Supersedes the separate earlier-draft step, mandatory manual check and conflict wording for existing page-owned sets. | Owner approved the [revised behaviour brief](SIMPLIFIED_DRAFT_RECOVERY_BEHAVIOUR_BRIEF.md) before implementation. DATA-1/2/3, HIST-2/4, UI-3/7, SEC-2. |
| December 19, 2026 | Review a local draft from an earlier revision of an existing image, slide or PDF layer set. Restore Undo and Redo with publication blocked until comparison. | Owner approved the [earlier draft brief](EXISTING_SET_DRAFT_REVIEW_BEHAVIOUR_BRIEF.md). DATA-1/2/3, HIST-2, SEC-2, UI-10. |
| December 15, 2026 | Access earlier shared versions from each inheriting page, compare two versions and restore one to that page. Keep existing history and Undo. | Owner approved the [revised history brief](PRE_MIGRATION_HISTORY_BEHAVIOUR_BRIEF.md), including one inherited entry for saves that predate the page (HIST-2/4/8, S7). |
| December 15, 2026 | Refresh affected Layers output when Cargo availability changes. Preserve native values and show the saved token for an unavailable Cargo query. | Owner approved the [saved-token fallback](OPTIONAL_FIELD_FALLBACK_BEHAVIOUR_BRIEF.md) (CARGO-2/3/4, FEAT-9, HIST-6). |
| December 15, 2026 | Add a verified parent to each View Layers and Undo action in page history. Keep existing comments, targets and permissions. | Owner approved the [history labels](HISTORY_PARENT_MEDIA_BEHAVIOUR_BRIEF.md) (HIST-2/4, SEC-2). |
| December 15, 2026 | Open linked sentences through Edit text in Properties. Keep the toolbar clear, distinguish distant taps and preserve double-tap zoom. | Owner approved the [touch repair](MIXED_FIELD_TOUCH_BEHAVIOUR_BRIEF.md) (FEAT-9, UI-3/8, TYPES-2/4). |
| December 15, 2026 | Show read-only draft values on existing layer sets during whole-page Edit source previews. Leave plain media and an empty slide if the saved base cannot be verified. | Owner approved the [native preview brief](NATIVE_SOURCE_PREVIEW_BEHAVIOUR_BRIEF.md) (FEAT-9, SEC-2, HIST-6, CARGO-4). |
| December 15, 2026 | Explain how to retry a rate-limited page turn before the first PDF Save. Keep the current page and unsaved work. | Owner approved the [editing notice](PDF_CREATION_PAGE_TURN_BEHAVIOUR_BRIEF.md) (UI-7, SEC-4, TYPES-4). |
| December 14, 2026 | Clear selection and Properties when the destination page of a saved PDF becomes active. Preserve selection on failure. | Owner approved the [selection brief](PDF_PAGE_SELECTION_BEHAVIOUR_BRIEF.md) (TYPES-2, FEAT-4, DATA-1). |
| December 14, 2026 | Keep the legacy PDF loading indicator and ignore early marker presses until both data and image are ready. | Owner approved the [loading brief](PDF_PAGE_LOADING_BEHAVIOUR_BRIEF.md) (TYPES-2, FEAT-4, DATA-1). |
| December 14, 2026 | Keep Auto-number incremental when turning pages in a PDF layer set. | Owner requested the [marker correction](PDF_MARKER_NUMBERING.md) directly (TYPES-2, FEAT-4). |
| December 16, 2026 | Restore controls on explicitly selected unlinked PDF thumbnails before first Save. | Owner approved the [PDF filename correction](UNLINKED_PDF_OVERLAY.md) for v1.8.5 and v2.0 (UI-10, HIST-4, TYPES-2). |
| December 16, 2026 | Keep plain gallery cards plain during migration. Preserve visibly activated cards and stop before a copy would unexpectedly expose a layer set. | Owner approved the [plain gallery migration brief](MIGRATION_PLAIN_GALLERY_BEHAVIOUR_BRIEF.md) before implementation (UI-10, TYPES-1/2, HIST-4/8, OPS-1/4, DATA-1, SRCH-1/2, CARGO-4). |
| December 16, 2026 | Preserve all shared layer sets on long template pages and the selected PDF page during migration. Stop an unsafe switch and keep completed work available for retry and Undo. | Owner approved the [template migration safeguards](MIGRATION_TEMPLATE_COPIES_BEHAVIOUR_BRIEF.md) before implementation (HIST-4/8, DATA-1, OPS-1/4, TYPES-1/2, CARGO-4). |
| December 16, 2026 | Group automatic PDF page history summaries by file and layer set. Preserve editor comments and access-checked parent labels on images, PDFs and slides. | Owner approved the [PDF history summaries](PDF_HISTORY_SUMMARY_BEHAVIOUR_BRIEF.md) before implementation (HIST-1/2/4, SEC-2). |
| December 16, 2026 | Protect recorded shared image and PDF copies when a required File page is outside the enabled namespaces. | Owner approved the [File namespace safeguard](MIGRATION_FILE_NAMESPACE_BEHAVIOUR_BRIEF.md) before implementation (HIST-4/8, DATA-1, OPS-1/4). |
| December 14, 2026 | Stop a wiki-wide migration when an excluded page has recorded shared displays. | Owner approved the [migration safeguard](MIGRATION_NAMESPACE_BEHAVIOUR_BRIEF.md) before implementation (HIST-4/8, DATA-1). |
| December 12, 2026 | Keep the selected saved PDF when a repeated template uses its original bare layer-set name. | Owner approved the [PDF template selection brief](PDF_TEMPLATE_SELECTION_BEHAVIOUR_BRIEF.md) before implementation (HIST-8, HIST-6, TYPES-4, UI-10). |
| December 11, 2026 | Give saved PDF requests a dedicated limit and show the approved retry message on a saved PDF HTTP 429. Keep other failures and PDF creation behavior unchanged. | The owner approved the dedicated limit, exact wording and screens for the [integration change](https://github.com/slickdexic/Layers/commit/dfb00b0fb9c36954d028cfcc068c303a919d2f17) (TYPES-2, HIST-4, UI-10, SEC-4). |
| December 11, 2026 | Activate explicit, readable saved layer sets on standalone legacy Cargo and native gallery cards, including matching helper selections. Preserve existing plain-media behavior. | The owner approved the revised gallery activation brief (TYPES-1/2, UI-10, CARGO-4). |
| December 10, 2026 | Use each Cargo gallery row's own layer set for its image or PDF, full-size view and permitted editor. Preserve fallback and opt-outs. | Owner approval of the [row-selection change](https://github.com/slickdexic/Layers/commit/6ddc4758f537e9cfd01a276f5965e0f25cdbbd4c) and screens (TYPES-1/2, CARGO-4). |
| December 8, 2026 | Add native history Undo on the first Save for images, PDFs and slides, with one link per changed whole PDF set. | Owner requested v1.83 and confirmed continuing with the [first-save Undo behaviour](FIRST_SAVE_HISTORY_UNDO.md) (HIST-2, HIST-4, DATA-1). |
| December 3, 2026 | Extend the template first Save and view-only controls to images, PDFs and slides. Empty and omitted options give no new overlay. | Owner approved the [form-template behavior](TEMPLATE_PDF_FIRST_SAVE_BEHAVIOUR_BRIEF.md) and requested an updated v1.81 testing release (UI-10, HIST-1, HIST-4). |
| December 2, 2026 | Extend first Save to template-rendered local images with an explicit named `layerset=`. The SOP page owns the saved set. | Owner approved the template-image proposal on condition that plain media gain no editor entry point (UI-10, HIST-1). |
| November 23, 2026 | Improve dark toolbar label contrast and add the Layers panel actions button for sibling reordering. | Owner replied “I approve” to the [toolbar contrast and layer actions brief](RELEASE_1_8_ACCEPTANCE.md#toolbar-contrast-and-layer-actions--behavior-brief). |
| November 23, 2026 | Make the Shape Library category keyboard-operable and keep the editor and recovery controls reachable in narrow or short viewports. | Owner approved the two recommended fixes in the [1.8 audit](RELEASE_1_8_ACCEPTANCE.md#proposed-behavior-for-owner-review): “I trust your recommendations. Please take these items.” |
| November 22, 2026 | Keep keyboard focus on the available PDF paging controls and announce the new page once. | Owner replied “I approve” to the [PDF navigation repair](PC_EDITOR_ACCESSIBILITY_BEHAVIOUR_BRIEF.md#manual-screen-reader-results--november-22-2026). |
| November 21, 2026 | Isolate the editor's keyboard focus from the underlying wiki while retaining body-mounted dialogs/menus, expose separate named layer controls and selection state, add keyboard activation to the existing Canvas name, and correct PDF counter contrast by theme. | Owner approved the [PC accessibility brief](PC_EDITOR_ACCESSIBILITY_BEHAVIOUR_BRIEF.md): “Approve the PC accessibility brief”. Manual screen-reader acceptance remains separate. |
| November 20, 2026 | Fit the editor canvas within its usable workspace, centre toolbar zoom, preserve the viewport centre on resize and add two-finger pan/pinch over the canvas/blank workspace. Retain one-finger editing and desktop controls; add the brief's touch Help sentence. | Owner approved the [viewport/touch brief](EDITOR_VIEWPORT_TOUCH_BEHAVIOUR_BRIEF.md): “Approve the follow-up brief”. Mobile usability remains a disclosed nonblocking 1.8 follow-up; owner device recheck is pending. |
| November 19, 2026 | Offer the existing historical Restore this version action for PDF members removed by rollback and restore the complete selected PDF layer set in one native revision, preserving unrelated content and existing admission checks. | Owner approved the [whole-PDF restore brief](PDF_HISTORY_RESTORE_BEHAVIOUR_BRIEF.md): “Approve the whole-PDF restore fix”. |
| November 19, 2026 | Radial radius is 0–200% of the full local-envelope diagonal, with Center X/Y controls and a solid outer colour at zero. Apply shared radial sizing and correct plain Text linear sizing across editor, viewer and exports. | Owner approved the [gradient sizing and centre brief](TEXT_GRADIENT_SIZING_BEHAVIOUR_BRIEF.md): “I agree with this proposal. Please implement it.” |
| November 18, 2026 | Replace Keep drafts unchanged with Continue draft, confirmed Discard draft and open saved version, and Cancel returning to the page. Only the selected reviewed local backup is discarded; other drafts and saved history remain. | Owner approved the [revised recovery choices brief](KEEP_DRAFTS_EDITING_BEHAVIOUR_BRIEF.md): “Approve revised recovery flow”. |
| November 7, 2026 | Require completed migration and search-index cleanup before an upgraded v1.8 wiki reopens to readers. Post-migration search uses current owning page revisions; retained legacy rows remain recovery data. Publicly served unmigrated legacy mode is outside this release qualification. | Owner approved the [migration/search boundary](RELEASE_1_8_MIGRATED_SEARCH_BOUNDARY.md): “Approve migration and cleanup before reopening (recommended)”. |
| November 7, 2026 | Import opens with visible guidance explaining independent copying, matching source names/files, source-page search, Append/Replace, Undo and Save. Existing actions and import eligibility remain. | Owner approved the [Import dialog guidance brief](IMPORT_DIALOG_GUIDANCE_BEHAVIOUR_BRIEF.md): “I approve this change.” |
| November 6, 2026 | Page-owned layer text remains searchable while its owning page/revision is readable, even when its referenced file is suppressed. Media delivery and legacy shared-set privacy retain their checks. This replaces the November 5 source-dependent discovery rule only for page-owned text. | Owner approved option A in the [search decision brief](RELEASE_1_8_SEARCH_DECISION.md); [active search policy](SEARCH_SOURCE_VISIBILITY_BEHAVIOUR_BRIEF.md). Verification remains open. |
| September 30, 2026 | The box of links above a page ("Drawings on this page") goes; hover overlays replace it. | UI-10 |
| September 30, 2026 | The **Edit Layers** tab on `File:` pages goes. Layers are edited on the page that owns them. | UI-10, behaviour brief |
| September 29–30, 2026 | After the migration, old shared layer sets are read-only; "Adopt" is retired. | D3, behaviour brief |
| November 4, 2026 | Page-history View links list only layer sets added or changed in that revision; unrelated sets no longer add links to the row. Existing Undo actions and permissions stay. | [History links brief](HISTORY_CHANGED_LAYER_SET_LINKS_BEHAVIOUR_BRIEF.md); project owner approved the proposed change. |
| October 13, 2026 | Recovery dialog presentation and exact wording refreshed; existing controls, recovery steps and safeguards stay intact. | Project owner approved the design and wording; see the public [recovery flow and presentation](EARLIER_CREATION_RECOVERY_FLOW.md). |
| October 17, 2026 | Existing editor toolbar groups may continue onto another row when they do not fit, keeping Save reachable and preserving controls, wording, shortcuts and order. Fitting layouts keep one row; existing narrow-screen handling remains. | [Approved toolbar reflow](EDITOR_TOOLBAR_REFLOW.md); project owner: “Approve the proposed reflow”. |
| October 21, 2026 | Remove generated owner/revision captions above embedded slides. Ordinary page content remains free of added technical headings; dedicated history/diff context stays. | Project owner identified the unwanted line and explicitly requested its removal. |
| October 23, 2026 | At widths up to 768 pixels, existing header controls wrap in their current order and the existing layer panel sits above the full-width canvas. All controls, wording, actions and wider layouts remain. | [Approved narrow layout repair](EDITOR_NARROW_LAYOUT.md); project owner: “Approve the bounded layout repair”. |
| October 24, 2026 | Images and slides offer PNG as the first Download choice, with an explicit PDF option. PDFs download only as PDF. | [Download format correction](LIGHTBOX_DOWNLOAD_FORMATS.md); project owner requested PNG for images/slides or two options, and PDF only for PDFs. |
| October 25, 2026 | Enlarged media may pan by one-finger drag, four bottom Pan buttons or Shift+Arrow. Existing toolbar, PDF shortcuts, browser zoom, Print and Download stay. | [Accessible viewer panning](VIEWER_TOUCH_PANNING_BEHAVIOUR_BRIEF.md); project owner: “Approve the revised design”. |
| October 25, 2026 | The viewer toolbar uses a normal 14px UI base, is capped at 96px or one quarter of viewer height, and scrolls its existing actions within that limit. PDF navigation stays together and Fit uses the remaining media area; controls, wording, shortcuts, Close and Pan remain. | [Bounded toolbar](VIEWER_TOOLBAR_TEXT_LAYOUT_BEHAVIOUR_BRIEF.md); project owner: “Approve bounded toolbar”. The earlier tall-stack proposal was not approved. |
| October 27, 2026 | Before migration, users without `editlayers` no longer receive the legacy File-page editor tab or debug action, even when debug mode is enabled. Authorized entries and owning-page overlays stay. | [Permission correction](LEGACY_DEBUG_NAVIGATION_PERMISSION_BEHAVIOUR_BRIEF.md); project owner: “Approve the bounded correction”. |
| October 27, 2026 | The existing Check saved page action is presented in a bounded, touch-sized bottom bar; its wording, action, status messages and recovery safeguards stay. | [Revision check bar](REVISION_CHECK_BAR.md); project owner: “Approve the proposed bar”. |
| October 27, 2026 | Page-owned slides show no message while loading; actual failures and disabled JavaScript retain the existing error. | [Slide loading brief](SLIDE_LOADING_MESSAGE_BEHAVIOUR_BRIEF.md); project owner: “Approve this behavior”. |
| October 28, 2026 | Preserve safe literal layer text such as `a<b>c` and `<button>` through editing and Save; display it as text, with unsafe input refused without losing work. Existing controls and authorization stay. | [Literal text brief](LITERAL_LAYER_TEXT_BEHAVIOUR_BRIEF.md); project owner: “Approve this behavior”. Implementation and screen review remain in progress. |
| October 28, 2026 | After a confirmed Save and successful replacement backup, retire the same editor session's superseded backup; preserve uncertain, recovery-source and other-tab copies. | [Draft retention brief](DRAFT_RETENTION_BEHAVIOUR_BRIEF.md); project owner: “Approve the proposed retention”. Implementation and acceptance remain in progress. |
| October 28, 2026 | Refuse server PDF export when a required page or its saved layers cannot be rendered; retain complete exports, source checks and existing failure messaging. | [PDF completeness brief](PDF_EXPORT_COMPLETENESS_BEHAVIOUR_BRIEF.md); project owner: “Approve the proposed correction”. Implementation and screen review remain in progress. |
| October 28, 2026 | Correct plain text selection bounds to follow the text as rendered, retaining text-box wrapping, controls and saved content. | [Text selection bounds brief](TEXT_SELECTION_BOUNDS_BEHAVIOUR_BRIEF.md); project owner approved the correction and confirmed the editor view looked good. |
| October 28, 2026 | Choosing a creation tool clears the current layer selection and makes presets apply to that tool's next layer; Pointer selection continues to support editing existing layers. | [Tool preset selection brief](TOOL_PRESET_SELECTION_BEHAVIOUR_BRIEF.md); project owner requested and approved the change. Owner screen review remains pending. |

Owner clarification, November 6: page ownership governs access to saved page
revisions and their Layers slots. Suppressing a file revision does not, by
itself, hide an otherwise readable page revision; restricting its layer text
requires restricting the page revision separately. The owner subsequently
approved option A: page-owned search follows this same page/revision boundary.
Legacy shared-set privacy and refusal of unavailable media remain separate
requirements. See the
[search visibility brief](SEARCH_SOURCE_VISIBILITY_BEHAVIOUR_BRIEF.md).

Not yet decided (owner questions, do not act on them): whether to delete the old shared-set editor and its APIs in 2.0.

### Rule 4: Report upstream defects to the maintainers

**Owner direction, December 10, 2026 · OPS-2 and the affected criterion.** When Layers work uncovers a reproducible defect in MediaWiki, Cargo, Page Forms or another dependency, report it to the maintainers of the affected project through their designated channel. This applies even if Layers can work around it.

- **The engineer** records the impact, versions, minimal steps, expected and actual results, and a small synthetic example. Isolate the dependency where practical. Distinguish tested behaviour from a suspected cause, a documented limitation or a request for a new interface.
- **The lead** checks for an existing report and adds new evidence there or opens one focused issue. Use the project's private reporting channel for sensitive findings. Keep private wiki data, account details and internal logs out of public reports.
- **Track the outcome.** Record the responsible person, destination, report link or private reference, status and next action in the handoff. If submission needs authorization or access, mark it pending and name the blocker. A local draft is not a submitted report.
- **Verify the resolution.** Retain the regression case, check the maintainer's response and retest the applicable release. Keep the affected Layers acceptance check open until its own requirements pass.

## 1. Why this charter exists

Layers has grown quickly, and each piece of work has been reasonable on its own. This charter fixes the destination: what 2.0 contains, what it leaves out, and how we prove we have arrived.

- Every lead deliverable and junior packet names the criterion it advances, for example "advances HIST-3". Work that advances none of them waits, or the charter changes first.
- Only the project owner changes scope, and only the project owner approves removing or changing anything users already have (see "Read this first"). New ideas go to section 8 until the owner accepts them.
- The **Baseline** columns record the state on September 27, 2026. Update them at each milestone and date the update. Current evidence lives in [current status](CURRENT_STATUS.md); the ordered work queue lives in the [handoff plan](IMPLEMENTATION_HANDOFF_PLAN.md).

## 2. Vision

The primary goal is page ownership of layer sets: saving a layer-set change
creates a native revision of its owning wiki page, with history, diffs and restore.
Images, PDFs and slides keep their existing editing and viewing capabilities.
This outcome is substantial enough to ship as its own release. The immediate
delivery target is the independent page-history release, working version 1.8.

Next, MediaWiki's built-in search makes text fields in layer sets discoverable.
Then the page-owned data contract makes Cargo integration possible, followed by
the optional Cargo integration itself. Finally, an optional `link` parameter on
layer objects provides clickable links on images, slides and PDF pages embedded
in wiki pages, not in the lightbox. Section 3.1 defines the qualification and
commit/push checkpoint for each milestone, in this order.

Nothing Layers adds weakens the wiki's security, data integrity or speed.

## 3. The finish line

Layers 2.0 ships when all of the following are true on a standard MediaWiki install, each backed by evidence:

The list below remains the complete **2.0** finish line. Section 3.1 sets the
delivery order; section 3.2 defines a separate **Milestone 1 / 1.8** release gate.
Later product milestones do not hold up that independent release.

1. **History:** every Layers edit, whether on an image, a PDF page or a slide, is a native revision of a wiki page. It shows in history, diffs, watchlists and recent changes, and it can be restored. This is on by default. (HIST)
2. **Search:** MediaWiki search finds pages and files by the words in their layers. (SRCH)
3. **Optional integration.** Page and template values work independently. With Cargo installed, query values can fill layer text and generated media can select layer sets. Preserve existing report compatibility and enforce visibility. (CARGO, SEC-2)
4. **Features:** the editor has the feature set in 5.5, including links from layer objects that readers can follow on wiki pages, outside the lightbox. (FEAT)
5. **Content types:** images, PDFs and slides each pass the whole journey in 5.6. (TYPES)
6. **Security:** a full security review of the release candidate leaves no open high or critical finding. (SEC)
7. **Speed:** the performance budgets in 5.3 are met on the reference install. (PERF)
8. **Interface:** the UI passes the design and accessibility criteria in 5.4. (UI)
9. **Data:** no known data-loss defect is open. (DATA)
10. **Upgrade:** an existing 1.5.x wiki upgrades with its layer sets intact. (OPS)
11. **Sign-off:** all automated gates are green, and the project owner has completed the acceptance scenarios in section 7 on the local test wiki.

**Victory is declared by the project owner after item 11, not by passing tests alone.**

### 3.1 Owner-prioritized delivery milestones — October 11, 2026

Work proceeds in this order. The lead completes and qualifies the earliest open
milestone before starting new functionality in the next. Existing later-stage
code and features are preserved; their presence or old test counts do not mean
the milestone has passed. Junior assignments name both the milestone and the
charter criterion they advance.

| Milestone | Goal and required outcome | Commit/push target |
| --- | --- | --- |
| **1. Page ownership and version history** | Each layer set belongs to its owning wiki page and file or slide. Saving its changes creates that page's native revision; history, diff, old-version viewing and restoration work. Images, slides and whole-PDF layer sets keep their approved identities, source versions and existing editor/viewer entry points. Migration, scoped rename/copy/Import, first-Save provenance and refusal/recovery must preserve content. Advances HIST-1 to HIST-9, relevant TYPES/UI-10, DATA and OPS-1. | Independent page-ownership/history release, working version 1.8: reviewed commit/push, native/browser and upgrade acceptance, exact-commit CI, owner sign-off, release notes and version/tag. Later milestone functionality is not required. |
| **2. Built-in text search** | Text fields in page-owned layer sets are discoverable through MediaWiki's built-in database search on the owning page. Indexes follow saves, deletes, restores and visibility changes; rebuilding works and hidden content stays hidden. No Cargo or external search backend is required. Advances SRCH-1/SRCH-2 and SEC-2. | Reviewed search commit and push after real save/search/restore and visibility/rebuild checks; verify exact-commit CI. |
| **3. Cargo integration readiness** | Document and qualify the page-owned data/read contract needed by Cargo: owner and revision, file/slide and layer-set identity, internal PDF page where applicable, and text fields. Extraction respects visibility and revision identity. History, search, editing and rendering remain independent of Cargo. This is readiness for integration, separate from implementing it. Advances CARGO-0/CARGO-4 and SEC-2. | Reviewed Cargo-readiness contract/code/tests commit and push after the optional-dependency boundary is verified; verify exact-commit CI. |
| **4. Page fields and optional integration** | Prove native field insertion, selection and formatting on images, PDFs and slides without Cargo or Page Forms first. Add optional Cargo field inputs, generated image and gallery selection, historical fidelity and compatibility checks for existing reports. Section 5.9 defines the boundary. Advances CARGO-1 to CARGO-4, FEAT-9 and SEC-2. | Review and push after field authoring acceptance, native and browser evidence for all four Cargo and Page Forms combinations and review of existing report risks. Verify exact-commit CI. |
| **5. Links from layer objects on the page** | Add the optional `link` parameter to layer objects and authoring support. Readers can follow safe links on images, slides and displayed PDF pages in the wiki page, by pointer or keyboard. Layer links are not interactive in the lightbox/full-size viewer. Changes stay in the owning page's history; native link tracking and search reflect them. Preserve existing optional Cargo link fields. Advances FEAT-8, SEC-3/SEC-5, SRCH-3 and the relevant CARGO-1 fields. | Reviewed page-link commit and push after on-page image/slide/PDF, keyboard, history and security acceptance, including a check that lightbox layer links stay inactive; verify exact-commit CI. |

Each milestone is a reviewable product checkpoint, with code, generic tests,
public documentation, validation results and a clear account of remaining work.
Publish only extension material: private wiki data, configuration, diagnostic
evidence and private Git ancestry stay local. The lead audits the outgoing files
and commits before pushing. Qualified code can also be committed and pushed
between milestones to preserve progress; an inactive candidate or such a backup
checkpoint does not establish a completed product milestone.

Security, data integrity, supported-version compatibility, performance and
preservation of existing tools/overlays/viewers apply throughout. Qualify the
behavior touched by each milestone and obtain the owner's required screen/flow
acceptance. Do not require new Cargo or link functionality to accept page history
or text search. Remaining agreed 2.0 criteria and the final security/owner review
still govern the final release; this amendment changes priority, not the
protected-feature register or the evidence needed to declare victory.

### 3.2 Independent page history release

**Owner decision, October 25, 2026:** Milestone 1 earns its own public release.
Its working version is **Layers 1.8**. The owner confirms the final version/tag
at acceptance; this amendment does not change the manifest or create a release.

The release scope is the Milestone 1 outcome in section 3.1: page-owned image,
slide and whole-PDF layer sets; native revisions/history/diffs/restore; exact
source identity; migration; scoped rename/copy/Import and attribution; and safe
Save, refusal and draft recovery. New built-in search qualification, Cargo
readiness, Cargo integration and layer-object links stay in milestones 2–5.
Broader 2.0 improvements not needed for Milestone 1 remain later roadmap work.
Their unfinished feature criteria do not block 1.8.

The independent release must still satisfy these gates:

1. Qualify the applicable HIST, TYPES, DATA and OPS behavior for this release,
   preserving the protected tools, overlays, viewers and existing capabilities.
2. Verify the declared MediaWiki versions and supported interface scope. Tablets
   can edit by touch and phones can view, as already specified by UI-8 and
   section 8. Phone editing is not added as a release requirement.
3. Leave no known data-loss defect open. Rehearse upgrade and recovery with the
   synthetic S7 fixture on the local test wiki, retaining complete layer
   sets, source versions and legacy recovery data.
4. Review the current candidate's relevant security/privacy boundaries and
   shipped dependencies/assets. No open high or critical finding may ship.
5. Qualify the existing performance targets for the shipped workflows. Numeric
   budgets are unchanged; missing measurements or limitations remain explicit
   and need an owner decision before being treated as accepted.
6. Prepare a clean extension-only package, final release notes and installation/
   upgrade directions, with green gates and CI on the exact release commit.
   Private data/evidence remain local; bulk private archival is separate from
   keeping the distributable clean.
7. Obtain the owner's acceptance of the Milestone 1 portions of section 7 on
   their wiki, then publish the independent version/tag and release.

**November 21, 2026 owner decision on PERF-2.** The USB-backed development
wiki timings are nonblocking for stable 1.8. The 300 ms image-load-to-layer-paint
target still applies on the section 5.3 reference install. Reference performance
remains unverified until measured there. This decision concerns PERF-2 only.

**Owner mobile-usability disposition, November 20, 2026:** after testing Chrome
on a Galaxy Tab S4 in landscape, the owner reports misplaced canvas/large empty
space, zoom-centre problems and impractical touch panning. PC usability remains
the priority; the owner explicitly accepts these tablet/phone usability limits
as nonblocking for 1.8 and asks that they be fixed. Record the failed/unfinished
mobile experience honestly and retain UI-6/UI-8 follow-up work; do not mark it
passed or remove existing capabilities. The owner also approved the
[editor viewport/touch repair](EDITOR_VIEWPORT_TOUCH_BEHAVIOUR_BRIEF.md) with
“Approve the follow-up brief”; bounded qualification and owner device recheck
are recorded separately. This disposition does not waive
PC accessibility, security, data integrity or performance requirements.

The [1.8 acceptance ledger](RELEASE_1_8_ACCEPTANCE.md) records retained passes,
unproved checks and owner decisions. Reuse valid evidence and close only missing
or affected rows. Missing evidence is not automatically a production defect.
New release requirements need the owner's approval; changing the version number
does not waive quality gates for the functionality being shipped.

After this release, continue milestones 2–5 in order. Their reviewed commits and
qualification contribute to the broader 2.0 finish line. Shipping 1.8 does not
declare 2.0 complete or remove any protected capability or later commitment.

## 4. Constraints

These hold for every piece of work and are not traded against features.

- **MediaWiki-native.** Only supported extension mechanisms. No Docker, containers, workers, host supervisors, PowerShell or .NET as runtime, dependency or optional backend ([AGENTS.md](../AGENTS.md)). Docker is only our test environment.
- **Platform.** The MediaWiki versions declared in `extension.json` (currently 1.44 and later, tested on 1.45), using the wiki's own database search. Cargo is optional. `REL1_43` receives security and data-integrity fixes only.
- **One write path per kind of data.** History reads the exact revision asked for and never substitutes the latest content.
- **Caching stays on.** Layer sets never disable the parser cache or page caching.
- **User content is never silently changed.** Validation refuses content rather than repairing it, and the refusal says what failed.
- **What readers and editors already have is not taken away.** See "Read this first", rule 1. The register there is a minimum, not a full list, and silence in this charter is never permission to remove something.
- **Vocabulary.** Readers and editors see "layers" and "layer set", never "drawing" as a name for them. "Drawing tools" stays, and so does any other use where "drawing" is plainly right. See "Read this first", rule 2. Page IDs never appear in wikitext that an author reads or types.
- **Everything the user sees is translatable.** No raw message keys, `$1` placeholders or English-only strings.

## 5. Pillars and exit criteria

Every criterion is required for 2.0. The independent 1.8 release uses the
Milestone 1 gate in section 3.2; later feature criteria retain their 2.0 status.
Baseline evidence is not promoted to a current release pass by this amendment.
Status values: **Met** (done and verified), **Partial** (some of it done or not yet verified), **Open** (not started).

### 5.1 Secure (SEC)

| ID | Criterion | Baseline |
| --- | --- | --- |
| SEC-1 | Every write needs a CSRF token, the `editlayers` right and ordinary edit permission on the page that owns the layer set. Protection, cascading protection and blocks apply. | Met |
| SEC-2 | Every read rechecks read permission. Hidden or suppressed revisions and deleted files never leak through Layers APIs, thumbnails, exports, search or Cargo. | Partial. [M4.4](IMPLEMENTATION_HANDOFF_PLAN.md#archived-pdf-and-owner-access) covers archived PDF and owner access changes. Native title matches remain observable. Revision suppression is separate. |
| SEC-3 | All user content (text, colours, URLs, SVG, images) is validated on the server against a whitelist. No stored script injection through any viewer, export or special page. | Server validation covers whole-layer and selected-word URLs. Retain invalid target and publication checks. |
| SEC-4 | Every write or expensive action has a rate limit that ships with defaults. | Met (`check:ratelimits`) |
| SEC-5 | Links from layers obey `$wgUrlProtocols` and `$wgNoFollowLinks`, and pass through spam blacklist and abuse filter checks. | Partial. New destinations pass core spam and merged-content checks. Local reader tests covered protocol and nofollow settings. Real SpamBlacklist and AbuseFilter each refused disallowed Saves on separate local 1.45.3 installations. See M5 handoff for coverage. |
| SEC-6 | A full review of the 2.0 candidate (OWASP Top 10 plus MediaWiki-specific risks) leaves no open high or critical finding, and every fix is retested. | Open: the last full audit (June 2025) predates page history |
| SEC-7 | Shipped assets, including vendored pdf.js, are checked for known vulnerabilities. | Partial |

### 5.2 Trustworthy data (DATA)

| ID | Criterion | Baseline |
| --- | --- | --- |
| DATA-1 | A save either succeeds completely or changes nothing, and no layer or property is lost silently. | Partial (updated October 8, J114V): bounded native desktop complete PDF Save/recovery/history preservation, genuine stale refusal and safe/unsafe explicit Check paths pass on 1.45.3. Full client 15,737/224 passes; broader content-type, 1.44 and owner acceptance remain open. |
| DATA-2 | When two people edit at once, the second is told, keeps their work, and can compare before choosing. | Partial. [Layer comparison](SIMPLIFIED_DRAFT_RECOVERY_BEHAVIOUR_BRIEF.md) covers existing page-owned sets. Ambiguous structural changes stay blocked. Owner review remains open. |
| DATA-3 | Unsaved work survives a crash, a closed tab or an expired session, and a lost response never creates a duplicate. | Met for page history |
| DATA-4 | Deleting, undeleting, moving, protecting and revision-deleting pages and files work as they do for text, and nothing reappears or is lost. | Partial: moves, undelete and rollback done; revision deletion untested end to end |
| DATA-5 | Layer sets are included in ordinary database backups and XML exports. XML import either works or refuses with a clear message. | Partial: XML export includes layer sets; import is refused |

### 5.3 Fast (PERF)

Measured on a **reference install**: production settings (object cache on, ResourceLoader minification), files on local disk (not the test environment's shared mount), a mid-range laptop and Chromium. The numbers are provisional until PERF-0 records a baseline; after that, only the owner changes them.

| ID | Criterion | Baseline |
| --- | --- | --- |
| PERF-0 | A scripted, repeatable benchmark in the repository measures PERF-1 to PERF-7 and runs before each milestone. | Met (September 29): `npm run bench` measures PERF-1 to PERF-7 from a known baseline, reports cold and warm separately and writes a results file per run (J83, corrected by J85, J86, J88 and the lead) |
| PERF-1 | A page with layer sets gets at most 150 KB (gzip) of Layers code and styles; a page without layer sets gets none. Nothing Layers adds blocks rendering. | Met on the test wiki (September 29): 83 KB gzip of Layers modules on a page with layer sets, none on a page without; the viewer also loads on every `File:` page |
| PERF-2 | A layer set appears within 300 ms after its image has loaded. | Not met on the test wiki (September 29): 0.6 s to 3.1 s warm, 8.1 s cold; the layer set's own fetch takes 0.55 s and starts only after the viewer module has loaded; what makes some warm runs slow is not known yet |
| PERF-3 | The editor is usable within 3 s of pressing Edit, with a warm cache. | Met on the test wiki (September 29): 1.6 s warm, 5.3 s cold |
| PERF-4 | With 100 layers, dragging, resizing and panning run at 50 frames per second or more, and each typed character appears within 50 ms. | Met on the test wiki (September 29): dragging, resizing and panning at 60 frames per second; a typed character is painted within 17 ms at worst (headless Chromium, before the screen refresh) |
| PERF-5 | Saving a layer set of 100 layers takes at most 1 s on the server, and so does viewing an old revision. | Not met on the test wiki (September 29): saving 1.6 s; opening an old revision 1.0 s warm, 3.2 s cold; both timed in the browser |
| PERF-6 | On a page with 20 layer sets, layer sets that are off screen are deferred, and no Layers task blocks the browser for more than 200 ms. | Met on the test wiki (September 29): viewers start lazily, and no long task after 20 layer sets were painted |
| PERF-7 | A small edit to a layer set that contains images does not copy the image data into the new revision (see FEAT-3c). | Not met (measured September 28 and 29): each edit stores the whole layer set again; the layers slot is 200 KB in both revisions |

### 5.4 Modern, consistent, accessible UI (UI)

| ID | Criterion | Baseline |
| --- | --- | --- |
| UI-1 | One visual language across editor, viewer, overlays, dialogs and special pages, built on MediaWiki's Codex design tokens (colour, spacing, type, corner radius) and icons. OOUI is used only where Codex has no equivalent. | Partial: OOUI with Layers' own styles |
| UI-2 | Light and dark themes in Vector 2022; works in legacy Vector; the viewer works in the mobile skin (Minerva). | Partial: Vector 2022 dark mode done; Minerva untested |
| UI-3 | Layers' own UI meets WCAG 2.2 AA: keyboard operable, visible focus, 4.5:1 text contrast, and names for screen readers. Checked by automated accessibility checks in browser tests and one manual screen-reader pass. | Partial. The [manual Windows Narrator walkthrough](PC_EDITOR_ACCESSIBILITY_BEHAVIOUR_BRIEF.md#manual-screen-reader-results--november-22-2026) passes in the recorded PC scope. The [November 23 repairs](RELEASE_1_8_ACCEPTANCE.md#approved-keyboard-disclosure-and-compact-layouts--november-23-2026) qualify the Shape Library disclosure and compact editor and recovery layouts. The [toolbar contrast and layer actions tests](RELEASE_1_8_ACCEPTANCE.md#layer-actions-and-dark-toolbar-labels--november-23-2026) qualify dark toolbar labels and drag-free sibling reordering. Click-only transfers between folders and independent text resizing remain open. |
| UI-4 | Readers who cannot see a layer set can get its text in reading order. | Open |
| UI-5 | Right-to-left interface languages lay out correctly. | Open |
| UI-6 | The editor follows common drawing-app conventions (tool placement, shortcuts, properties that fit the selection), checked against the [UX audit](UX_STANDARDS_AUDIT.md). | Partial (updated October 7): J114L2 mobile Save/tap/own-draft fixes and J114M2 zero-angle/pending-gradient corrections are accepted in bounded native image/slide scope. General touch editing, broader colour-picker and pointer-tool Escape findings remain open. |
| UI-7 | Every error says what failed and what to do next. | Partial: J79 found a raw key and unfilled limits, now fixed; no systematic review yet |
| UI-8 | Tablets can edit by touch (select, move, resize, draw, type), and phones can view. | Partial: basic touch works |
| UI-10 | **The hover buttons and the full-size viewer are back, as they were.** Hovering an image, slide or PDF shows one **Edit** button (only to those who may edit) and one **View full size** button. Full size opens the viewer with zoom, pan, save, download and print. There is no list or box of links on the page, and no "Edit Layers" tab on `File:` pages; a layer set named by an embed that does not exist yet, or one that clashes with another, is handled inside the editor. | Open (updated October 8, J114V): native desktop overlays/editor/viewer/recovery/Download, current and historical Print preparation and exact old-source viewing after reupload pass in bounded 1.45.3 scope. Creation/working-copy Import, approved box/File-tab removal, Page N grouping/copy/move, responsive/mobile, 1.44, physical Print and owner acceptance remain open.  Added October 10 (J115D5): bounded native desktop missing-set image/slide/Default first Saves, owning-page return and saved viewer/Download/Print pass; mobile remains unqualified and replacement removal/Import stay open. Added October 13 (J117H): approved page-box removal, saved image/slide/PDF overlay entry, missing image/slide empty entry, noedit and historical View pass in bounded 1.45.3 scope. File-tab removal, missing PDF creation, full mobile/1.44 and owner acceptance remain open. Added October 13 (J117I): approved post-migration File-page tab removal passes image/PDF owner, debug, pre-migration and preserved overlay/editor/Close checks in bounded 1.45.3 scope. Direct compatibility routes and file-page lists stay unchanged; full UI-10/milestone and owner acceptance remain open. Added October 13 (J117J): inactive missing-PDF preparation qualifies empty internal pages, exact source/geometry and no-write refusal; no UI/caller activation. Interactive performance, creation/Save, browser/mobile/1.44 and owner acceptance remain open. |
| UI-9 | The owner signs off a screenshot set of every screen, in light and dark. | Open |

### 5.5 Feature-complete editor (FEAT)

| ID | Criterion | Baseline |
| --- | --- | --- |
| FEAT-1 | Drawing tools: the 17 current tools, the Shape Library (1,385 shapes) and emoji (2,817). | Met |
| FEAT-2 | Styling: solid, gradient and blur fills, strokes, opacity, shadows, blend modes and rich text. | Partial (updated October 7): J114M2 corrects zero-angle display, deferred edit loss and transparent/none arrow gradient fill, with lead probes and native image/slide Save/reopen/view/Download evidence. Existing controls/defaults stay. Native PDF, broader styling and owner acceptance remain open. |
| FEAT-3a | Layers move between layer sets: export and import a whole layer set or a selection as JSON. | Partial: whole layer sets only |
| FEAT-3b | Images can be added from a file, by drag and drop, and by pasting. | Partial: file picker only |
| FEAT-3c | A file already on the wiki can be inserted as an image layer by reference. It is tracked in the file's usage and is not copied into every revision. | Open |
| FEAT-3d | Export PNG and JPEG, and print or save as PDF with annotations, for images, PDFs and slides. The output matches the viewer. | Partial: export exists; fidelity gaps are listed in [known issues](KNOWN_ISSUES.md) |
| FEAT-4 | Undo and redo of at least 50 steps, covering every editing action, including property changes, grouping and reordering. | Met (50 steps); coverage of every action is unverified |
| FEAT-5 | Copy, cut, paste and duplicate within a layer set, between layer sets and pages, and paste text and images from other applications. On a multi-page PDF, a layer or selection can be copied or moved to another page from its right-click menu. | Partial: within one editor session only |
| FEAT-6 | Selecting and arranging: multi-select, folders, align and distribute, smart guides, snapping, lock and hide, and layer order. | Met |
| FEAT-7 | Several named layer sets per page, including several for one file. | Met |
| FEAT-8 | **Links from layer objects, on the wiki page only** (owner amendment, October 11). An optional `link` parameter lets a shape, text or image layer link to a wiki page (optionally a section) or external URL. Readers follow it by click or keyboard on an image, slide or displayed PDF page; hovering shows the target. The lightbox/full-size viewer does not activate layer links. Internal links count in "What links here", missing targets show as missing, and external links appear in `Special:LinkSearch`. Link changes show in page history and diffs. Creating clickable layer-link annotations in PDF exports is outside this milestone and the current 2.0 scope. | M5 qualified at `2e7dc274`. Owner approved the revised screen set. See [three-media evidence](V2_RELEASE_EVIDENCE_MATRIX.md) and [stroke repair](M5_OPEN_STROKE_LINK_BRIEF.md). |
| FEAT-9 | Preserve `{{name}}` tokens and `{{#layers_fields:}}`. Discover eligible page values, insert and format one-way fields as standalone text layers or parts of text, textboxes and callouts. | Viewer substitution met. [M4.4 authoring](DATA_BOUND_TEXT_FIELDS_BEHAVIOUR_BRIEF.md) required for v2.0. |

### 5.6 Images, PDFs and slides (TYPES)

| ID | Criterion | Baseline |
| --- | --- | --- |
| TYPES-1 | Images: JPEG, PNG, GIF, WebP and SVG (TIFF as far as the wiki can render it). Annotations stay aligned at every size and stay tied to the file version they were drawn on after a re-upload. | Partial: JPEG and PNG tested; GIF, WebP and SVG untested; TIFF partial  Added October 10 (J115D5): native PNG missing-set creation, Save/reopen, source/payload preservation, viewer and decoded Download/Print pass in bounded desktop scope; other formats and mobile remain open. |
| TYPES-2 | PDFs: a PDF can have several layer sets like any file; each covers the whole document and keeps each page's layers separately, shown under "Page N"; old revisions show the PDF version the page was drawn on; the whole annotated document can be printed or exported. | Partial (updated October 8, J114V): supported whole-PDF editing/recovery/Undo/Save/reopen and exact historical viewing/export after real reupload pass in bounded native 1.45.3 desktop scope. Current/historical Print preparation passes; physical Print, 1.44/mobile, whole-PDF creation, Page N grouping/copy/move, Import and owner acceptance remain open. |
| TYPES-3 | Slides: standalone canvases with configurable size and background, several per page, with a full-size view, and copyable to other pages. | Partial: a page can copy another page's slide from an embed (September 29) or from the editor's list (September 30, native tests; browser acceptance J100 queued)  Added October 10 (J115D5): native slide missing-set creation, Save/reopen, owner return and decoded viewer/Download/Print pass; broader slide copy, mobile and owner acceptance remain open. |
| TYPES-4 | For each type, create, save, inspect history and diff, restore, search, export and copy in the browser without Cargo. Test optional integrations separately under §5.9. | Partial: the journey specs cover create, save, history, diff, restore, search (J98) and copy to another page; Cargo and export are not covered  Added October 10 (J115D5): bounded native image/slide/Default first Save, owner history/read-only diff, reopen and exports pass; no new complete restore/search/Cargo/copy or mobile acceptance is claimed. |

### 5.7 Page history (HIST)

| ID | Criterion | Baseline |
| --- | --- | --- |
| HIST-1 | Every save of any layer set creates exactly one native revision of the page that owns it, with user, summary and the `layers-page-drawing` tag. No Layers write bypasses page revisions. | Met once the migration is recorded (September 30): shared sets and slides are then read-only (`layers-shared-sets-migrated`), so every Layers write is a page revision with the editor's summary or an automatic one (J89). Before the migration shared sets still save outside history; the [upgrade guide](UPGRADING.md) ends that window  Added October 10 (J115D5): each of four native overlay first Saves creates exactly one owning-page revision with complete main/layers preservation. |
| HIST-2 | History, old revisions, visual diffs, restoring one layer set, rollback and undo all work. Watchlists, recent changes, notifications and contributions show layer set edits. | Partial (September 30): history, old revisions, visual diffs, restore and rollback are built; recent changes, contributions, the watchlist and history list every layer set edit with its summary and the `layers-page-drawing` tag (API probe on the test wiki). Core's undo restores only the page text and did nothing for a layer set edit, so on an edit that changed layer sets the history now offers "undo layer set: <name>", which opens the earlier version for an editor to restore. Browser acceptance passed (J101); notifications are not covered because Echo is not installed |
| HIST-3 | On by default: no pilot setting or owner list is needed (D2). | Met (September 29): `$wgLayersPageDrawingNamespaces` defaults to the content namespaces and `File:`; the pilot settings are retired (browser acceptance J92) |
| HIST-4 | Every layer set belongs to one wiki page and to one file or slide. Its identity is the owning wiki page, file (or slide), and name. A PDF page number identifies an internal part of that one layer set, never a separately named layer set; all PDF pages share its name (owner clarification, October 1). The name need only be unique for that file on that wiki page. A page shows only its own layer sets. A bare `layerset=name` means this page's layer set, so it starts empty on a page that has none. | Partial: J90 covered missing-set creation (September 29). October 3: J112A/B/C implement scoped lookup, exact PDF-page routing, publication/creation/copy/adoption and draft identities. One PDF name spans its pages. C2's bounded browser minimum is lead-accepted after corrections (2 tests/19 screens); owner screen approval and J113 migration/Default transition remain. See the integration review. |
| HIST-5 | Another page's layer set can be **copied** into a new layer set of this page, a new branch (D1). The copy's first revision records where it came from, and it never follows the original. Nothing is shared live between pages. Copying wikitext never gives edit rights over another page's layer set. | Partial: a layer set can be copied from an embed that names it (September 29; browser acceptance J91) and, since September 30, picked from the editor's list of other pages' layer sets, as a new layer set whose revision names the source page and revision (native tests; browser acceptance J100 queued). Not built: copying a selection of layers |
| HIST-6 | Old revisions of a page show every layer set as it was then. | Met for page-owned layer sets |
| HIST-7 | Renaming a layer set updates this page's embeds in the same revision. | Partial: J87 passed the earlier browser case (September 29). October 3: J112C extends atomic rename to file-scoped names and every retained PDF page, using the reviewed C1 rewriter. Refusals preserve both slots; reconciliation retains whole-set intent. C2's whole-PDF rename/save/copy browser minimum is lead-accepted after corrections; owner screen approval and the J113 transition remain. |
| HIST-9 | **Authors never see or type a page ID.** Embeds use the layer set's name (`layerset=name`, `{{#Slide:name}}`), and every tool, including the migration, rename and copy, writes names. A page ID is internal identity only (the `v1:<pageId>:<surfaceId>` binding and the optional `<pageId>:<name>` form, which stays readable as input). | Open (October 3): J113 replaces J106. J113A's bare-output component is accepted but inactive; migration, rename and copy still emit owner IDs. Coordinated migration/read/output changes and an owner-reviewed tidy dry run remain. |
| HIST-8 | Existing layer sets move into page history (D3). The migration has a dry run, can be resumed and undone, loses nothing, and pages look the same afterwards. | Partial under the clarified whole-PDF identity (October 4): J95/J98/J99 retain the earlier test-wiki migration/undo/browser evidence. J113B corrects direct-embed PDF page selection; C adds read-only retained-source evidence without changing split names; D corrects parser group counting; E implements exact legacy File-page selection with evidence-backed compatibility. Whole-set migration allocation/resume, broader editor compatibility, Default/show-intent and output/tidy remain; owner review of the local S7 rehearsal is still pending. |

### 5.8 Search (SRCH)

| ID | Criterion | Baseline |
| --- | --- | --- |
| SRCH-1 | MediaWiki's built-in database search finds an owning page by the text fields in its layer sets, including `File:` pages that own layer sets. Results show the layer text as the snippet. | Met (J80); after the migration a word in a page's own layer set is found about 2 seconds after the save and gone about 2 seconds after the restore (browser acceptance J98). `File:` results have no snippet, a core limit |
| SRCH-2 | The index follows every change (save, delete, rename, restore, revision deletion, page deletion) without manual steps, and a maintenance script rebuilds everything. | Partial: revision deletion and suppression untested |
| SRCH-3 | Link text and link targets from layers are searchable. | M5 on `2e7dc274` passed wiki titles, URL paths, replacement, removal and history Restore across all three media. Verify on the release databases. Legacy shared sets cannot store links. |

### 5.9 Cargo (CARGO)

The owning MediaWiki revision is authoritative. Native search finds the owner
by saved layer text, including text on slides. It does not promise a hit for
each cell or index the latest result of an external query. A template can use
`#layers_fields` to supply a value without creating any Layers reporting table.
Only wiki content that explicitly uses Cargo needs Cargo to produce that input.

Use the [acceptance packet](OPTIONAL_CARGO_ACCEPTANCE.md) for each candidate.
Preserve existing reports by holding affected upgrades before deployment. Defer expanded
per-layer reporting, automatic synchronisation and new infrastructure.
An open visibility failure in shipped behaviour still requires resolution.
Do not turn a failed check into a pass by deferring work. No private fork,
additional service or reporting schema may become a Layers prerequisite.

| ID | Criterion | Baseline |
| --- | --- | --- |
| CARGO-0 | **Integration readiness, before Cargo implementation.** A documented and tested read/extraction contract carries owning-page and revision identity, file/slide and layer-set identity, internal PDF-page selectors and text fields without losing retained data. It respects visibility and exact historical revisions. Cargo can consume it without becoming a dependency of history, search, editing or rendering. | M3 qualified December 1 at `65b6beee`. Preserve the native read contract. |
| CARGO-1 | December 14 owner-approved [trial](SHARED_REPORT_UPGRADE.md). Preserve both store syntaxes and projections. Hold shared publication where safe delivery is unproven. | No shared Layers writes on stock installations. Stop affected upgrades before deployment. Preserve ordinary SOP fields, input and gallery workflows. |
| CARGO-2 | Ordinary page and template inputs fill layer text. Optional Cargo values follow the same path. Each generated image or gallery card selects its own set, including repeated files and PDF page changes. | Verify both orders, inline and full-size views, permitted editor destinations and exports. Plain media keep their existing behaviour. |
| CARGO-3 | Historical views never substitute current query results. Preserve saved tokens. Apply the approved shared publication hold to rebuilds. | Check historical fields independently of reporting. Shared report freshness and automatic recovery remain open. Enforce SEC-2 for every shipped path. |
| CARGO-4 | Cargo must never be required by Layers. No required package, service, table, job or configuration. | Require a clean installation and an upgrade without Cargo, plus a restart after disabling it. Check editing, history, search, native fields, galleries, viewers and exports without any Cargo calls. |

### 5.10 Operable and maintainable (OPS)

| ID | Criterion | Baseline |
| --- | --- | --- |
| OPS-1 | Install and upgrade from 1.5.x with `update.php` and documented maintenance scripts. The migration has a dry run and a way back. | Partial. The [nine-save upgrade](UPGRADE_PATH_ACCEPTANCE.md#original-nine-save-rehearsal-after-the-catalogue-repair) and [five-page history checks](UPGRADE_PATH_ACCEPTANCE.md#five-pages-after-the-catalogue-repair) passed locally. S7 owner review and the exact release build remain open. |
| OPS-2 | Every setting and API is documented, examples are checked against real behaviour, and [known issues](KNOWN_ISSUES.md) is current. | Partial (October 1, 2026): J110's known-issues refresh is accepted; J108/J109 usage and limitations are documented. A complete settings/API/example acceptance pass remains outstanding |
| OPS-3 | All automated gates are green: `npm test`, PHP style, standalone and native PHPUnit, and the full browser suite, with statement coverage of at least 90%. | Partial (December 16). [Local candidate](IMPLEMENTATION_HANDOFF_PLAN.md#catalogue-and-upgrade-qualification) passed 19,387 Jest tests with 94.07% statement coverage, standalone PHPUnit, 2,037 native and 247 browser cases across configurations. Lint had existing warnings. Verify the exact commit in hosted CI. |
| OPS-4 | Every criterion in this charter has an automated test, and every user-facing one also has a browser acceptance spec. | Partial |

## 6. Decisions

### D1 — Every layer set belongs to a page (decided September 27, 2026)

**Owner clarification, October 1, 2026:** distinguish a layer set's identity from its internal PDF-page records. Wiki page 150's `001` on `Filename.pdf` is one layer set for the entire PDF, including all 99 pages. Each page's layers retain the name `001`. The PDF page number is an internal child selector, not another layer-set name or identity. The owning wiki page ID and internal IDs never enter author-facing syntax. This clarifies the PDF-page wording in the dated amendment below; see the [behaviour brief](LAYER_SET_BEHAVIOUR_BRIEF.md#owner-clarification--october-1-2026-one-name-for-the-whole-pdf-layer-set).

**Amended September 30 by the project owner (binding; where it disagrees with what follows, this wins).** A layer set belongs to a file, slide or PDF **and** to a page. Its identity is the page, the file (or slide), the PDF page where there is one, and the name. Two images on one page may therefore each have a layer set called "ABC": they are two layer sets. The same image used twice on a page with `layerset=ABC` is **one** layer set. An image may have many layer sets called "ABC", one per page, and each is controlled only by its page. The author writes `[[File:Name.jpg|layerset=ABC]]` and never a page ID; the system shows this page's layer set "ABC" of that file if it exists. The editor may show the page's name beside the layer set for understanding. If other pages have a layer set of that name on the file, the editor opens an empty one and says so, offering **Import** (a copy, as below). Refinement (a) below, writing the page ID into the embed, is withdrawn, and so is the rule that a name is unique across a whole page.

Proposed by the project owner; refinements (a)–(d) are the lead's.

- A layer set is created on a page and belongs to it, and its edits are revisions of that page. Its identity is the page, the file or slide, and the name (see the amendment above). A file's own `File:` page can own layer sets like any other page.
- A page shows only its own layer sets. `layerset=name` means this page's layer set called *name*. If the page has none, it starts empty, even when another page has a layer set with the same name.
- To reuse another page's layer set, the author picks it from the editor's list of layer sets, where layer sets from other pages are shown with their page. The editor offers to **copy it to this page**: the layers become a new layer set of this page, a new branch. Its first revision says where it was copied from, and it never follows the original again.
- **No read-only or live sharing between pages.** A page that showed another page's layer set would change when the other page is edited, with nothing in its own history. Page history must account for every change to what a page shows, so reuse is by copying only.
- **(a)** *Withdrawn September 30.* The editor writes the page ID into the embed (for example `layerset=228:anatomy`), so nobody needs to know or type page IDs. A bare name typed by hand still means this page's layer set. The exact syntax is settled in the design.
- **(b)** If wikitext is copied to another page, an embed that names the original page shows nothing there and never gives edit rights over the original layer set. Because the embed says where the layer set came from, the editor offers to copy it.
- **(c)** Internally each layer set also keeps a permanent ID, so history, search and Cargo do not depend on names.
- **(d)** Renaming a layer set updates this page's embeds in the same revision.

Why: every edit must be in the history of the page it changes, and one storage model means search, Cargo, links and security are built once. It matches the existing page-owned design, where identity is the page ID plus a layer set ID and never a title, so much of it is already built.

### D2 — Page history is on by default (decided September 27, 2026)

Layers changes must show in page history for revision tracking in production, so this is the default behaviour. Every content page and every `File:` page can own layer sets without configuration, and the pilot settings are retired. An administrator can limit which namespaces may have layer sets.

### D3 — Existing layer sets move into page history once (lead decision)

Unmigrated 1.5.x wikis store *shared sets* attached to files and standalone *slides*. Upgrading to the page-owned release (working target 1.8) moves them into page history with a maintenance script:

1. Each file's shared sets become layer sets of that file's `File:` page, under the same names, so every set keeps a home. Their current versions become one new revision of the `File:` page. Earlier versions stay viewable, read-only.
2. Each page that shows one of these sets gets its own copy in one edit, and its embed then names that copy, so the page looks exactly as before. The copy's revision says it came from the `File:` page's layer set. An embed that asked for "the latest set" (`layerset=on`) gets the set that was latest at the time of migration.
3. Each standalone slide becomes a layer set of the page that shows it. If several pages show it, each gets its own copy. If none does, the script creates a page for it.
4. The script lists every change in a dry run first, can be resumed after an interruption, marks its edits as bot edits with a clear summary, and leaves the old tables untouched, so the migration can be undone.

Afterwards the copies change independently: an image annotated once and shown on five pages becomes five layer sets, each edited on its own page and recorded in that page's history. This is the intended result of D1.

### D4 — A modern, native look (lead decision)

Codex is MediaWiki's current design system: the buttons, dialogs, colours and icons of today's Wikipedia. Layers mostly uses the older toolkit (OOUI) with styles of its own, so parts of it look like older MediaWiki. Layers moves to Codex's colours, spacing, type and icons screen by screen, starting with dialogs and panels. There is no rewrite, and the layer set canvas is not affected. Dark mode and every skin follow automatically.

### D5 — Order of work (owner amendment, October 11, 2026)

The binding order is **page ownership/history, built-in text search, Cargo
readiness, Cargo integration, then page-only layer links**, as specified in
section 3.1. Each milestone targets a reviewed commit/push and exact-commit CI.
The lead coordinates implementation; juniors qualify the same milestone's
behavior, regressions and relevant accessibility/performance checks. New
later-stage feature work waits for the earlier milestone to qualify. The final
release candidate still receives the full security review and owner's acceptance.

**Earlier lead order, September 27 (superseded; retained as history):**

- **Lead:** D1, D2 and D3 (history for everything), then links from layers, then images by reference and clipboard, then the design pass and performance fixes, then documentation and the security review.
- **Juniors, alongside:** browser acceptance of each lead step, the performance benchmark (PERF-0) early so that later fixes have a baseline, and automated accessibility checks in browser tests (UI-3).
- The security review is last, on the release candidate, followed by the owner's acceptance.

### Standing decisions

- **D6:** search uses MediaWiki's database search. Cargo 3.x is an optional integration. CirrusSearch is best-effort.
- **D7 (owner amendment, October 11):** page ownership/history comes first, then built-in text search, Cargo readiness, Cargo integration and page-only layer links. A milestone is complete only after its required qualification and commit/push checkpoint; dated baseline claims do not close it. The former wording, "page history came first, then search, then Cargo. Done.", is historical and is not the current delivery status.

## 7. Acceptance scenarios for the project owner

After the automated gates pass, the owner runs these scenarios with a
normal login on the local test wiki at `localhost:8080` using synthetic
fixtures only. A test administrator performs privileged setup and recovery.
The owner reviews the results and records acceptance against the candidate
commit. No production access, data or wiki copy is required.

Run the relevant parts at each milestone: history/ownership, isolation,
recovery/permissions and upgrade at milestone 1; text search at milestone 2;
Cargo independence/read-contract checks at milestone 3; optional fields, generated media
and existing report compatibility at milestone 4; on-page links at milestone 5. A scenario spanning several
milestones is completed in stages, not used to require later features early.
Milestone 1 sign-off authorizes its independent release, working version 1.8.
Search, Cargo and new link portions of a combined scenario wait for their own
milestones; privacy and preservation of existing shipped behavior still apply.
Final 2.0 sign-off requires the complete applicable scenarios. Milestone 5
also checks clickable image, slide and PDF-page layers on the wiki page and
inactive layer links in the lightbox/full-size viewer.

| ID | Scenario |
| --- | --- |
| S1 | **Annotated photo.** Upload a photo and annotate it with arrows and a callout that links to another page. Save, look at history and the diff, restore the earlier version, and find the callout text with native search. Separately, with Cargo enabled, verify a supplied field and the selected gallery image. |
| S2 | **PDF.** Annotate page 2 of a multi-page PDF. Upload a new version of the PDF and check that the old revision still shows the old page. Export the annotated PDF and compare it with the viewer. |
| S3 | **Slides.** Create three slides with text, a wiki image and shapes. Open the full-size view, copy one slide to another page and change the copy, and find the owning page by each slide’s saved text without Cargo. |
| S4 | **Reusing a layer set.** On page A, draw on a file and save. On page B, write the same name: B's layer set is empty. From B's layer set list, copy A's layer set, change the copy and save. Check that A is unchanged, that B's history records the copy and where it came from, and that editing A later does not change B. |
| S5 | **Interruptions.** Close the tab mid-edit and recover the work. Edit the same layer set in two browsers, and check that neither person's work is lost. |
| S6 | **Permissions.** A reader cannot edit. A protected page's layer set cannot be edited without the right. A blocked user is refused. A revision-deleted layer set is hidden everywhere, search included. |
| S7 | **Upgrade.** Upgrade the [synthetic v1.5.95 fixture](UPGRADE_PATH_ACCEPTANCE.md#owner-upgrade-rehearsal-s7--december-12-2026) to the candidate on local MySQL with Cargo absent. Account for every layer set and source version. Verify earlier versions remain viewable, edits stay independent and recovery works. |

## 8. Not in 2.0

Worth doing later, but none of these holds up the finish line:

- Expansion of Layers-to-Cargo reporting beyond the compatibility and safety obligations in §5.9.
- Live co-editing, comments anchored to layers, and review or approval workflows.
- Slide decks with thumbnails, reordering and presentation playback.
- Structured annotation roles and authoring checks ([roadmap](../improvement_plan.md) section 5).
- Templates, stamps and calibrated measurement tools beyond today's tools.
- Editing on phones (phones can view).
- SVG export and portable packages that include assets.
- Clickable layer-link annotations in exported PDFs; interactive layer links are scoped to wiki pages, outside the lightbox/full-size viewer.
- CirrusSearch verification, unless the owner's wiki adopts it.
- XML import of pages with layer sets (2.0 refuses it clearly).
- Feature parity on `REL1_43`.

## 9. How we would lose our way

- Building something that no criterion here asks for.
- Removing, replacing or moving something users have without the owner's approval, or treating silence in this charter as permission. (September 30: the hover buttons and the full-size viewer were lost on page-owned layer sets this way.)
- Calling layers or layer sets anything else, or renaming a feature by search and replace.
- Leaving a stop-gap in place without telling the owner.
- Adding a second write path, or a "temporary" fallback to the latest data.
- Declaring work done because tests pass. In J79, every gate was green while users saw a raw message key; browser and owner checks are part of done.
- Counting lines, tests or large files instead of meeting criteria.
- Rewriting dated records to make them look current.

## 10. Remaining work, in the owner's milestone order (October 25, 2026)

1. **Release page ownership and history independently.** Use the
   [1.8 acceptance ledger](RELEASE_1_8_ACCEPTANCE.md) to reconcile retained
   evidence and close only unproved release checks. Preserve the integrated
   Import, first-Save, whole-PDF, recovery and history behavior. Complete the
   release package and intended-wiki upgrade/recovery check, obtain the owner's
   acceptance, then commit/push and tag the independent release.
2. **Qualify built-in text search against the accepted ownership model.** Audit
   existing indexing rather than assume dated "Met" rows cover the current
   model. Prove text discovery, updates, visibility and rebuilds. Commit/push
   milestone 2; new layer-link authoring waits for milestone 5.
3. **Qualify Cargo readiness.** Review/document the stable native read/extraction
   contract and prove optional-dependency boundaries. Reuse accepted mechanisms;
   do not add a second storage model or speculative backend. Commit/push
   milestone 3 before new Cargo integration work.
4. **Qualify optional integration.** Verify the independent workflow,
   supplied values, historical behaviour, generated media and existing
   report compatibility and safety under §5.9. Commit/push milestone 4.
5. **Complete on-page layer links.** Author/store the `link` parameter and qualify
   clickable/focusable layers on page-embedded images, slides and PDF pages,
   with validation, history, native link tables, search and compatibility
   with existing optional report fields. The lightbox
   does not activate layer links. Commit/push milestone 5.

Support work belongs to the earliest milestone it is needed to deliver. Broader
agreed 2.0 improvements that are not needed for that milestone wait behind these
five priorities. The independent 1.8 release uses section 3.2; the final 2.0
finish line remains section 3. Re-estimate
from the remaining accepted work at each milestone. No new calendar deadline is
established here; the September estimate below is historical.

### Historical September 27 plan and estimate — superseded

**Estimate.** About 48 lead deliverables remain, each the size of one reviewed commit such as those of September 26, plus 12–15 junior packets alongside. The count per item is in brackets. Over September 25–27 the lead landed about ten such deliverables per full working day; the remaining items are larger (migration, links, the design pass) and the browser suite is slow, so plan on five to ten a day. That is roughly one to two weeks of full-time work before the owner's acceptance, most likely nearer two. Re-estimate at each milestone.

1. [6] **Layer sets belong to pages:** names that are unique per file on a page, no page IDs in embeds, copying from another page, and renames that update embeds (HIST-4 to HIST-7, D1).
2. [3] **On by default** (HIST-3, D2).
3. [5] **Migration** of shared sets and slides (HIST-8, D3), with the upgrade guide (OPS-1).
4. [2] **History checks:** watchlist, recent changes and undo; diffs and restore in the browser (J81) (HIST-2).
5. [5] **Links from layers**, with their security, search and Cargo parts (FEAT-8, SEC-5, SRCH-3, CARGO-1).
6. [5] **Images and clipboard:** wiki files by reference, drag and drop, pasting, and copying between layer sets (FEAT-3a, FEAT-3b, FEAT-3c, FEAT-5, PERF-7).
7. [7] **Design pass:** Codex, right-to-left languages, the mobile viewer and the reader text view (UI-1, UI-2, UI-4 to UI-9, D4).
8. [4] **Performance fixes** against the PERF-0 baseline (PERF-1 to PERF-7).
9. [5] **Conflict comparison, exports and revision deletion** (DATA-2, DATA-4, DATA-5, FEAT-3d, TYPES-2).
10. [4] **Documentation refresh** (OPS-2), then the **security review and asset audit** (SEC-6, SEC-7).
11. [2] **Owner acceptance** (section 7), then release 2.0.

Alongside, juniors: the performance benchmark (PERF-0), automated accessibility checks (UI-3) and browser acceptance of each step (OPS-4, TYPES-4).

## 11. Progress review — September 30, 2026

**Historical record.** The December 12 local-only directive and §7
supersede the references below to a real wiki copy for S7.

*Dated record, written before the vocabulary rule. "Drawing" here means layer set; it is not rewritten.*

Reviewed by the lead against section 10, with fresh evidence: 204 Jest suites (15,072 tests, 94.95% statements), 437 native tests, 1,314 standalone tests, and browser acceptance specs J87 to J99 on the test wiki.

| Item | State |
| --- | --- |
| 1. Drawings belong to pages | Built, including the editor's list of other pages' drawings and its copy action (September 30, after this review). Its browser acceptance (J100) passed. Item 1 is done on the test wiki |
| 2. On by default | Done (HIST-3) |
| 3. Migration and upgrade guide | Done on the test wiki (HIST-8, OPS-1). Left: the owner's wiki (S7) |
| 4. History checks | Done and browser-accepted (J101). Not covered: notifications (Echo is not installed) and the account with `edit` but without `editlayers` (none exists): recent changes, contributions and watchlist verified, and undo of a drawing edit fixed (September 30, after this review) |
| 5. Links from layers | Designed in one piece (September 30, [LINKS_FROM_LAYERS_DESIGN.md](LINKS_FROM_LAYERS_DESIGN.md)); partially implemented October 1 (J108: native link tracking and searchable targets). Viewer/editor link behavior, export clickability and Cargo link rows remain open (FEAT-8, CARGO-1); SEC-5 is partial and SRCH-3 is partial. |
| 6. Images and clipboard | In progress. [Wiki image trials](WIKI_IMAGE_REFERENCE_PLAN.md) cover FEAT-3c and part of PERF-7. Check FEAT-3a/b and FEAT-5 separately. |
| 7. Design pass | Not started (D4, UI-1, UI-2, UI-4 to UI-9) |
| 8. Performance fixes | Not started. PERF-2, PERF-5 and PERF-7 are not met |
| 9. Conflict comparison, exports, revision deletion | Not started (DATA-2, DATA-4, DATA-5, FEAT-3d, TYPES-2) |
| 10. Documentation and security review | Not started. [Known issues](KNOWN_ISSUES.md) still dates from September 11 and contradicts the code on search and Cargo |
| 11. Owner acceptance | Not started |

**Are we on track?** Yes on scope, behind on pace.

- **Scope.** Every piece of work since September 27 advanced a criterion: the migration and its guide (HIST-8, OPS-1), the change of bare names and galleries (HIST-4, HIST-8), the legacy entry points (HIST-8, UI-7) and the browser specs J93 to J99 (OPS-4, TYPES-4, FEAT-1, FEAT-4, FEAT-6). Nothing was built that the charter does not ask for.
- **Pace.** Items 1 to 3 (14 of the 48 deliverables) took about four days, roughly four a day against the five to ten planned, because the migration needed four rounds of review and a rehearsal on the test wiki. At that rate the remaining 34 take about nine working days. The estimate of one to two weeks still holds, nearer two.
- **Stale rows fixed today:** HIST-1, HIST-8, TYPES-2, TYPES-4, SRCH-1, UI-6 and OPS-3 (above). The coverage figure was from September 2.

**Risks, in order of size**

1. **Scenario S4 cannot be run** until the editor's drawing list and copy action exist. It is the next deliverable.
2. **Links (FEAT-8)** touch validation, link tables, search, Cargo, diffs and PDF export in one feature. Design it in one piece before building.
3. **Images by reference (FEAT-3c, PERF-7)** need a storage decision first: the drawing slot repeats 200 KB of image data on every save, which no amount of tuning fixes.
4. **The escaped-defect pattern from J79 and J97**: a green gate that tested nothing. Two J97 tests and one J98 check passed while asserting nothing. Review of every new spec for discriminating assertions stays part of done.
5. **New attack surface since the last audit** (Adopt and Copy special pages, the migration script, the File page drawing entry points). Each has tests; SEC-6 still covers them last, on the release candidate.

**For the owner**

- **Legacy code.** The shared-set editor, the slide special pages and the old save APIs stay in the tree for the upgrade window, and refuse writes once the migration is recorded. Delete them in 2.0, or keep them for one more release? The charter does not say.
- **S7 was open in September.** The earlier plan called for a real wiki copy. §7 now specifies the local synthetic rehearsal.
