# Exact PDF editor backgrounds and complex native template expansion

The [December 31 expansion and default-parser qualification](V2_PARSOID_EXPANSION_AND_DEFAULT_QUALIFICATION_2026_12_31.md) records the subsequent evidence and current remaining gates. The earlier measurements below remain dated.

December 31, 2026 · SEC-2/6, DATA-1/3, HIST-1/4/6/8, UI-3/6/10,
TYPES-1/2/4, PERF-5/6, OPS-2/3/4.

The owner prioritized the remaining PDF editor background-delivery and complex
native template-expansion gates. The previous [repeated/template creation
qualification](V2_PARSOID_REPEATED_TEMPLATE_CREATION_AND_POLYGON_2026_12_31.md)
verified private reader paint and first-Save source reauthorization. It also
recorded a window in which the native PDF thumbnail URL could return pixels
from a newer upload after authorized editor preparation. This follow-up keeps
existing editing and viewer actions, the coordinate system, caption/link
semantics, named-set ownership and first-Save/recovery rules.

## Baseline reproduction

The exact installed integration tree `50b2a3e1f4f75a95726523dfba168862b8d75f55`
was retested with a new synthetic native complex-caption regression. The
isolated MediaWiki 1.47.2 run recorded three tests and 24 assertions, with one
expected failure. A direct media link whose real caption was produced by a
nested template showed the literal `layerset=Direct review` option as its
caption and lacked the admitted creation host. Four other native generated
occurrences retained their markers, including the noedit occurrence. The
refused nested-file caption remained outside the verified creation path.
The complete saved row witness, 88 table names, nine historical test tables
and all 7,515 original/archive media hashes matched before and after the run.

## Verified PDF editor pixels

Current native direct and supported template-created missing PDFs receive an
exact creation source key after the owner revision, saved occurrence, current
upload and missing-set admission. The private original URL binds that key to
its admitted source. Page preparation propagates the same key across internal
pages and rechecks it before and after native source/geometry preparation. A
replacement upload invalidates the original key. The existing first-Save
source check refuses stale publication and permits sparse publication of the
admitted whole-document set. A completed creation URL stops admitting the old
missing set.

Saved whole-PDF editors, including sparse page entry, obtain the original
through the saved private PDF REST route scoped to the exact owner revision
and stored anchor binding. The version resolver and capture retain authorization
and full-byte pin verification, including readable archived originals. The
native editor uses `exactsource=1` for page reads and `snapshotonly=1` for its
full owner snapshot. The latter resolves source permissions and geometry for
every member and bypasses unused thumbnail generation. Existing API callers
can continue requesting ordinary renditions. Initial exact PDF preparation and
subsequent exact page preparation bypass the native thumbnail transform. The
compatibility path for existing mixed-source or duplicate-page sets retains
its individually admitted members.

`PageOwnedPdfBackground` shares the existing cancellable PDF.js renderer with
the editor's atomic background staging interface. It validates the same-origin
private route, owner/revision/binding or current-source key, page count, native
handler geometry and bounded raster target before image admission. The target
is based on native media aspect ratio and the existing surface width, with
2,048- and 4,096-pixel bounds. Authored coordinates and saved canvas proportions
are independent from rounded raster dimensions. Native handler and PDF.js
rounding are compared with bounded tolerance. The initial canvas loader is
suppressed for exact PDF sessions until the verified PNG raster is ready.

The same staging path serves initial load, page navigation, draft review and
recovery, and the confirmed first-Save handoff to the saved private route.
Failed, superseded or cancelled work retains the committed background, page,
layer state and history. The browser rechecks native page context on each turn
and reuses an admitted renderer document while its exact source URL persists.
A previous-revision draft alias is admitted only through the existing review
that verifies matching current and historical source pins. The private renderer
and pending work are disposed on handoff or editor disposal. The editor's
image URL and canvas background are committed to the verified raster together.
Existing Undo/Redo, Save, Import, draft and page controls retain their actions.

Native focused cases verified the exact direct and nested-template original,
wrong-key refusal, source replacement between preparation and delivery, a
real sparse first Save and subsequent saved page preparation. The readable
archived original still delivered its full verified bytes after replacement.
An initial fixture's CSRF token failed on the actual native dispatcher; its
setup now obtains the token through MediaWiki's existing native test API.
The production authorization boundary was maintained.

## Complex template expansion

Native Parsoid can discard the expanded DOM of a genuine caption when a later
Layers option is interpreted as a caption. The `MediaCaptionExpansion`
repair admits supported safe inline captions only when the exact current saved
owner and full option selection can be witnessed. An affected native render
performs one bounded compatibility preprocessing pass of the exact saved
owner, and matches the canonical file and all ordered noncaption options.
Conflicting expanded captions are refused. For a direct literal occurrence,
the precise native DSR and full saved source establish a unique authored
caption byte range. The actual native same-frame expansion is compared with
the independently expanded safe inline structure before repair. Generated
captions can be matched when native metadata already contains the verified
expanded inline content.

The synthetic direct reproduction exposed a neutral `span` belonging to the
same native transclusion group as its surrounding bold text and internal link.
The comparison normalizes that provably neutral group member. The actual
native DOM, transclusion metadata, source span, link and caption are retained.
Native creation control admission also verifies the exact owner/source and
selection, using separately authorized private media where required. This
restores the genuine caption and existing conditional View/Edit actions for
supported complex cases without exposing the Layers option as caption text.

Core regression coverage includes the displaced root caption with a nested
template, nested generated media with local argument substitution and rich
inline span/bold/link markup, repeated named/noedit occurrences, conflicting
captions with equivalent options and unsupported embedded-media captions.
The existing full and selective native serializer round-trip preserves the
authored direct file link and original template parameters after editing
adjacent prose. Native parser-cache metadata advances to v9. Compatibility
preprocessing uses the existing MediaWiki-version-specific legacy parser
selection.

The [native Parsoid DOM specification](https://www.mediawiki.org/wiki/Parsoid/MediaWiki_DOM_spec)
and [Rich Attributes documentation](https://www.mediawiki.org/wiki/Parsoid/MediaWiki_DOM_spec/Rich_Attributes)
explain the structured attribution and hidden caption representations. The
installed synthetic reproduction establishes the Layers option/caption
collision. The related [T415581 rich-attribute issue](https://phabricator.wikimedia.org/T415581)
describes a different native attribute consistency concern. The verified
Layers regression remains the local qualification contract.

## Qualification

The native MediaWiki 1.47.2 test evidence includes the broad backend candidate, an exact previous-version reproduction and the final staged package.

| Configuration | Tests | Assertions | Failures | Expected skips |
| --- | ---: | ---: | ---: | ---: |
| Broad, both optional extensions | 598 | 10,015 | 1 | 0 |
| Previous integration baseline | 3 | 28 | 1 | 0 |
| Exact final focused, both optional extensions | 10 | 308 | 0 | 0 |
| Exact final, without Cargo or Page Forms | 136 | 2,159 | 0 | 1 |

The broad suite passed 597 cases. The archived sparse-viewer assertion
expected the page and saved surface. The response already included the
owner page's text direction. The exact previous integration reproduced the
identical discrepancy. The test now fixes its content language to English
and checks the existing `contentDirection: ltr` alongside the exact surface
and page assertions. The exact final focused run includes that corrected
test. All native reports recorded zero errors and warnings.

- Exact final, without Cargo or Page Forms skipped `testNativePageFormsUsesExactSavedRevisionForSubmittedPreview`.

The broad tree was `d449513b3939fba416c6cdbfb330be3cea05511b` and final tree `f5d48b70fbff905084ae7008ced293b18d0a0d27`. The final exact-package Git comparison verified unchanged production PHP, native manifest and service/configuration files. The later source changes were confined to the client retained-stage proof, related JavaScript tests, reviewed budgets and the sparse-viewer expectation. The final exact native and optional-free tests used the same tree. Native archive digests are `b46e78e5320cd7ec731b01e209fbf285ded2ad570c3f610ad8336037ebc5492b`, `c783a82110db60ce40c99e3773477109dc8dd9b7e8b22cc548d8150e0f1c8d08` and `451466cf0744699c2c4cebc1b6ce838959dfbe9cc34d91fda71a3aa15d2ef8d2`. All four isolated runs preserved saved rows, full 88-table inventory, nine historical test schema/content witnesses and all 7,515 original/archive media file hashes. Private isolated roots were removed after verification.

The corrected complete JavaScript run passed 20,661 tests across 385 suites.
Statement coverage was 93.75%, branch coverage 87.40%, function coverage
95.00%, and line coverage 95.10%. The full suite ran in-band and exited
successfully, with no worker-shutdown warning.

The first complete JavaScript run exposed five stage-mutation,
page-turn ownership and clipboard-fixture failures. The correction binds a
particular decoded image, URL, dimensions, stage identity and cancellation
owner, with a final retained-stage check before synchronous commit. The
corrected targeted six-suite run passed 258 tests, including the five
original failures and new exact late-stage mutation checks. A separate
Chromium preflight used the final candidate helper, the installed PDF.js
module and native synthetic response metadata with the fixture's verified
original bytes. The portrait and landscape pages rendered at 208 × 416
and 416 × 208 respectively under both missing and saved private routes;
one original fetch per route served both pages. All staging resources were
released. This preflight complements the actual installed editor replay.
The standalone PHP suite passed 1,811 tests and 4,625 assertions. All staged
PHP files passed syntax and coding standards. MediaWiki compatibility, PHP
class references, shipped assets, code-growth, bundle limits, atomicity,
rate-limit declarations, parallel lists, state keys and filename ownership
checks passed. The i18n verifier reported its existing 146 unreferenced-message
declarations and no missing or conflicting used keys. The offline tooling
suite passed 37 tests. Installed exact-module and browser replay results are
verified as part of normal 8080 publication.

## Remaining release gates

Additional native Parsoid proofs remain necessary for unresolved template-local
caption or option source whose original expansion frame is unavailable,
opaque extension tags, nested media/categories, arbitrary complex HTML,
conflicting equivalent captions, gallery, preview and historical complex
captions. Those occurrences retain the existing native presentation. The exact generated-caption tests cover
supported inline markup and the directly recoverable saved root occurrence.

Legacy individually admitted mixed-pin/duplicate-page PDF compatibility
sessions use their existing rendition pathway, and older unflagged API
callers retain the rendition contract. Import metadata preparation can still
request native thumbnails under its existing contract. Actual exact editor
background paint follows the authorized raster staging path. Broader
compatibility installation/upgrade, native default-parser acceptance, realistic
performance workloads, screen-reader and physical device acceptance remain
release gates. 8080 retains its approved temporary legacy article parser.
