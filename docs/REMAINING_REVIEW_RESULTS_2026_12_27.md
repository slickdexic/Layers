# December 27 engineering review · remaining repairs

**Continuation:** The [legacy access and export security follow-up](LEGACY_SECURITY_FOLLOWUP_2026_12_27.md)
records the later owner-approved export regeneration rule, shared-cache
authorization repairs, opening-source witness checks and qualification.

**Baseline:** `95f8d9d4748568d9284f239cd0417f4cf5521e4f`, MediaWiki 1.45.3,
Layers 2.0.0-alpha.1. The [first review](FRESH_CODEBASE_REVIEW_2026_12_27.md)
contains the original severity-ranked findings. The [second owner-approved
behaviour brief](REMAINING_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md) covers the
visible changes. This is a local engineering record. Details of unresolved
security boundaries are kept in the local integration until qualified.

## Disposition and evidence

| Finding | Criteria | Repair and qualification |
| --- | --- | --- |
| R27-01, R27-22, explicit part of R27-24 | SEC-2/6, HIST-6, PERF-2, UI-10 | Publish an identity marker for legacy numeric-ID embeds and retrieve the active reader's fresh admitted row. Local archived image and PDF bytes use the verified private native source route. MediaWiki retains its normal media behavior for authorized current renditions. The row ID, upload hash, source availability and visibility are checked again before delivery. The fresh native source test suite passes 11 tests and 199 assertions, including archival bytes, later visibility change, cached-marker behavior and the editor-opening source pin. |
| R27-03 | PERF-4/6 | Coalesce obsolete PDF zoom raster work. CSS zoom remains responsive. Actual bundled PDF.js in Chromium processed 12 rapid inputs spaced 8 ms apart with two renders (previously 12), a peak of one concurrent raster (previously three), and the same final 4,096 × 2,048 raster and CSS scale 2.64. The single controlled run settled in 266 ms, previously 449 ms. Navigation and export have independent cancellation and inclusion checks. |
| R27-09, R27-12 | DATA-3, HIST-4, UI-7 | Keep the editor open on canvas errors and attempt the applicable draft writer. Retain exact stored bytes on startup, clean Close, corruption, expiry, denied storage and failed writes. Foreground and buffered Save only retire a reviewed or editor-owned matching draft after confirmation. Focused tests include old dated recovery, empty malformed storage and both successful and failed backup outcomes. |
| R27-10 | PERF-4, FEAT-1/2, HIST-6 | Exact SVG source and style identity, teardown of pending object URLs and ordered redraw after decode. Chromium correctly rendered a green circle independently of the red rectangle sharing its shape ID. The formerly over-painted blue top layer remained blue after both decode callbacks. |
| R27-11 | PERF-4, FEAT-3b | Keep decode entries for the current active image sources. For 60 distinct 256-pixel PNGs across four redraws, image element creations decreased from 240 to 60. A switch to three active sources returns the cache to its 50-entry inactive LRU budget. The synthetic scene's encoded sources occupied about 269 KiB and theoretical full decoded RGBA area was 15 MiB. No measured browser memory or frame-time improvement is claimed. |
| R27-13 | UI-3/4/5/6/8, FEAT-6, DATA-1/3, HIST-6 | Add named folder move/removal with nesting, locks, cycle prevention and a current-destination guard. The move preserves layer and descendant geometry and relative internal order, places the branch with its destination in the layer list, and has one history step. Add explicit or automatic reading order through the existing page-owned working-copy history, restricted to editors with complete native recovery. Existing saved reading order remains independent of paint order. |
| R27-14 | FEAT-3d, TYPES-1, UI-3/6/8 | Add editor JPEG alongside one-click PNG. Quality 1–100% (default 92), size 50/100/200%, output dimensions, bounded size choices and white transparency backing. Uses the existing renderer and download path. No document change. |
| R27-25, legacy opening pin | DATA-1/3, HIST-6, SEC-2 | Editors opened with a verifiable legacy source carry the opening upload hash to foreground and buffered Save. Server admission compares it with the verified current source and refuses a replaced upload. Existing older callers may omit the parameter. Native tests cover a stale editor and a fresh exact editor. |
| R27-02, schema follow-up | DATA-1/2, SEC-2/6, FEAT-4 | Align whole-JSON Import with additional server refusals for escaped/comment-obfuscated external CSS resources, animated href, CSS behavior, self-closing SVG and invalid shape fill rule. Direct invocation of server validation confirms six refused cases and a valid escaped internal fragment. |

These synthetic browser cases establish specific correctness and work-reduction
claims. They do not replace the charter's representative first-visit, warm
paint, interaction, server Save/history, and many-set deferral qualification.

The authorization design follows [OWASP's access-control guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
for fresh checks on requests and default denial. MediaWiki's [parser-cache
model](https://www.mediawiki.org/wiki/Manual:Parser_cache) shares rendered
output across applicable page-view requests; per-reader source authorization
therefore belongs in the authorized data/delivery path.

MediaWiki 1.44 and 1.45 use a separate revision-output cache for old page
revisions; it does not call the current-page `RejectParserCacheValue` hook.
The follow-up adds a versioned cache-varying parser option, with a non-default
lazy epoch, so pre-repair historical revision HTML cannot be reached through
current revision-output keys. The existing targeted hook rejects old explicit
row markup in current-page parser output. The epoch causes a one-time cold
miss for previously cached historical pages and ordinary current-page entries
continue through their normal cache admission and refresh. Any external HTTP
reverse proxy requires its own upgrade cache invalidation.

## Integrated verification and screen review

- MediaWiki 1.45.3 native isolated candidate process: 70 tests and 1,532
  assertions, including the private pinned PDF route, exact historical row
  authorization before and after migration, cache markers, late visibility
  changes and opening-source pinning. The test process replaces only the
  Layers manifest in its test-only extension registry queue and uses native
  isolated test tables. Following the historical cache-epoch repair, the
  exact-source and migration-cache suites pass 20 tests and 259 assertions,
  including a seeded pre-upgrade-equivalent historical cache entry in an
  isolated core `RevisionOutputCache`. The installed wiki remains intact.
- Standalone PHPUnit: 1,780 tests and 4,493 assertions. PHP syntax, code style
  and executable-permission checks pass. Release packaging safety: 23 tests.
- JavaScript: all 20,258 tests in 373 suites pass. Coverage is 93.89% statements,
  87.34% branches, 94.94% functions and 95.11% lines. Grunt passes ESLint,
  stylelint and Banana with five existing JavaScript lint warnings. The
  localization verifier finds no missing, undocumented or miswired messages,
  with 146 scanner-unreferenced declarations reported as an advisory. Asset,
  type, architecture, compatibility and measured code-size gates pass.
- Native working-copy history and draft tests verify explicit reading order,
  automatic reset, deletion, Undo/Redo, image and slide local recovery and
  publication payloads independently of layer stacking.
- Actual HTML/CSS/JavaScript dialogs in Chromium pass at widths 1,024, 360
  and 320 pixels, including keyboard focus containment and return, shortcut
  isolation, wrapped long paths/text, primary action contrast of at least
  4.5:1 and JPEG controls. Screenshots and reproducible probe are retained in
  the local HTTP-denied review evidence directory for owner review.
- See [growth policy](CODE_GROWTH_POLICY.md#december-27--remaining-review-repairs)
  for the measured module budget adjustments and preserved timing targets.

## Remaining acceptance and engineering work

1. **High · R27-24, SEC-2/6, HIST-6, PERF-2.** Extend identity-only markup and
   fresh reader authorization across every ordinary legacy named/default
   thumbnail, gallery, link and parser producer. Preserve subset selection,
   set names, background visibility and lazy-loading behavior. Test repeated
   upload hashes, revocation with warmed caches, action=parse and CDN behavior.
   The explicit numeric-ID path has its own fresh authorization. Ordinary
   legacy cached markup remains an open Beta gate. Native private source
   delivery covers supported exact local bytes. Retain the approved plain
   refusal for unsupported archived renditions, and qualify immutable
   transformed derivatives and foreign source authorization separately.
2. **Medium · R27-25, DATA-1/3, SEC-2.** Retained server-generated legacy export
   delivery needs a retention policy tied to the original layer IDs, including
   deleted sets on an unchanged upload. Historical export URLs without such a
   manifest require an approved compatibility decision. Opening-source pinning
   covers the approved legacy editor path, with compatibility for existing API
   callers that cannot supply the new optional parameter.
3. **Medium · DATA-3, HIST-4.** Legacy historical localStorage drafts lack an
   upload identity. The opening-source pin prevents accidental Save against a
   replacement upload while that editor is open. Retain older drafts for
   explicit review. Per-session storage identity and migration are needed to
   make simultaneous cross-window writes transactional and bind old records to
   an exact historical upload. Byte equality protects observed replacements.
4. **Medium · R27-13, UI-3/4/5, HIST-6.** The reading-order control is offered
   in qualified page-owned image and slide working-copy editors. Extend the
   complete per-page native publication, Undo/Redo and draft recovery path to
   PDFs and any remaining creation workflows before exposing this control there.
   Existing PDF page timelines retain layer arrays rather than complete surface
   state; deleting a member named in a PDF's imported order may be refused by
   the snapshot adapter. Address that deletion case, absent versus explicit
   order, cross-page checkpoints, first Save, recovery and whole-PDF Import
   history in the same native surface-state design.
5. **R27-19, UI-3/5/6/8/9/10, PERF-0–7, OPS-2/4.** Run actual screen-reader,
   touch hardware, RTL, skin, keyboard and representative timing acceptance.
   The measured browser probes and unit tests cover defined cases. Review
   editor and reader screens with the owner. PERF-7 inline image storage and
   the existing Cargo, upgrade, publication and MediaWiki 1.44 release gates
   retain their prior scope.

## Deployment smoke follow-up · OPS-2/4, UI-1, PERF-0

The first 8080 deployment matched all 2,015 runtime file hashes and completed
schema, links, jobs and search maintenance. The live default-minified editor
module then failed JavaScript syntax validation in the blur clipping path.
The installed MediaWiki minifier emitted an invalid division/comment token
sequence around the duplicate textbox case. The source itself passed ESLint
and Jest, so those checks alone did not detect the delivered failure.

Consolidate the identical rectangle, rect and textbox clipping branches into
one case body, retaining identical rounded rectangle behavior. Multiplication
by 0.5 preserves the clamped radius and avoids the installed minifier's
ambiguous division-token handling after a nested call. All 248 distinct
registered JavaScript sources parse successfully after processing with the
actual MediaWiki 1.45.3 minifier. The 390 focused CanvasRenderer tests pass,
and 88 direct minified/unminified clipping cases produce identical canvas
operations across 11 shapes, four radii and both native and fallback rounded
rectangle paths. Require the
new [live ResourceLoader syntax verifier](../scripts/verify-resourceloader-syntax.py)
in the [development environment procedure](DEVELOPMENT_ENVIRONMENTS.md#main-wiki-update-check).
The verifier requests the installed wiki's ordinary JavaScript output for every
registered script module, checks the HTTP response and parses the served code
with Node. This complements source lint and the packaged runtime hash checks.
The syntax correction advances OPS-2/4 and UI-1, and reduces duplicate code.
