# Page-history performance

## December 17 · reader and complex slide follow-up

**PERF-0–7, UI-10, SEC-2, OPS-3/4.** Tested only on disposable
localhost:8080 sites with MediaWiki 1.45.3, SQLite and Chromium. No
Cargo or Page Forms. The same synthetic page, layer and viewport were
used on separate fresh installs. Both candidate installs matched all
1,979 runtime files. Independent reads checked all five editor Save
parents and both restored slots on each site. No read checks were removed.

### First visible layer

Viewers now request the shared renderer and fonts without six editor
helpers. Both editor paths still receive those helpers. The viewer and
history styles load alongside their scripts. The combined budget for
the reorganized modules stays at 818 KiB of uncompressed source.

| Build | Gzip bytes on annotated / plain page | First visible layer after image load | Four repeat visits in order |
| --- | --- | --- | --- |
| 5d246bbd | 104,131 / 0 | 751.4 ms | 204.5, 88.5, 71.3, 76.1 ms |
| Reader change | 100,488 / 0 | 709.6 ms | 174.8, 72.9, 90.1, 83.2 ms |
| Same runtime with request checks | 100,488 / 0 | 717.1 ms | 182.5, 71.4, 80.4, 78.0 ms |

**PERF-1 passed locally.** Each final sample recorded a non-blocking
Layers request on the annotated article and none on the plain article.
The scorer preserves unknown browser classifications as unverified.
A single blocking Layers request or a Layers request on the plain
control fails the run. The median is descriptive only.

**PERF-2 remains open.** In separate fresh-context traces at the same
historical revision, median time from the end of the skin stylesheet
request to history module readiness went from 77 ms (three visits)
to 51 ms (five visits). Full waits were 804 and 796 ms at the median.
The browser marked the core/skin stylesheet request as blocking. The
final benchmark delivered viewer code at +375 ms, recorded it ready
at +639 ms and showed the first red layer pixel at +717 ms. This
does not demonstrate a reliable end-to-end speedup or meet 300 ms.
Measure on the charter reference configuration locally. Keep the
image load as time zero and include all waits. Do not change the
skin, bypass authorization or prefetch private content on plain pages.

**Final controls.** The four warm editor starts took 267–440 ms. All
three gestures reached at least 60 fps. Worst typing delay was 20 ms.
Independent server profiles gave median/max Save times of 112.07/118.74
ms and historical view times of 71.91/82.54 ms. Each vector pass
deferred all 17 offscreen slides and painted all 20 on traversal.
No long tasks were observed. Each text edit repeated 200,034 image
bytes. Preserve browser and server evidence separately.

### Complex slides and controls

Renderers prepare embedded images and SVGs in their existing private
caches. An inline slide paints on visibility, keyboard focus or page
Print. A missing observer falls back to eager rendering. Full-size and
historical views retain their own rendering paths. Decoding still costs
memory and CPU. This change defers canvas work only.

1. Use 20 slides at 800 × 600 in a 1600 × 960 viewport. On each, put
   a green PNG at (0, 0) and 49 text layers below y=90. Wait for a
   visible green pixel at (10, 10). Previously all 18 offscreen slides
   were painted. On three new visits zero of 18 were painted and all
   20 passed on traversal. No observed long tasks.
2. Replace one text layer per slide with a magenta SVG at (120, 0).
   Read both (10, 10) and (130, 10). Two full traversals showed both
   marks on every slide with no observed long tasks. Independently
   focus the last slide host with scrolling prevented. It painted
   both marks immediately and slide 19 stayed blank until Print.
   The initial probe targeted a hidden child button. The tab stop is
   the slide host. Check late decoding and disposal with
   `PageOwnedInlineDeferral.test.js`.
3. Print the article in Chromium and rasterize the output. All 20 pages
   contained both marks. Open the last slide full size. Both marks
   survived PNG and PDF Download and the Print frame. PNG colours
   matched exactly. JPEG in the Print frame differed by one channel
   level, within two levels allowed for compression.
4. The 50-page, 1,874,817-byte vector PDF passed the alternating colour
   check from page 1 through 50, back to 49 and forward to 50. One
   PDF response served all 52 observations.

### Storage boundary

The [isolated slot review](EMBEDDED_IMAGE_STORAGE_REVIEW.md) verified
physical reuse and found an XML recovery limit. No storage change is
enabled. The live format still repeats the embedded bytes on a text Save.

## December 17 qualification on 5d246bbd

**PERF-0 to PERF-7, OPS-3/4, TYPES-2/3.** Two empty synthetic
localhost:8080 sites used MediaWiki 1.45.3, SQLite and Chromium without
Cargo or Page Forms. Both used the published runtime and local scoring
corrections. Each ran the five-iteration benchmark and five server
profiles. Independent MediaWiki reads matched all editor Save parents,
the revision chains, the original and restored slots and the timing labels.
The second run waited for a visible slide before sampling offscreen
pixels. These local numbers are separate from reference qualification.

| Criterion | Evidence from the second run | Decision |
| --- | --- | --- |
| PERF-1 | 104,132 gzip bytes on the annotated page, zero on the plain page in every run | Payload within budget. Render blocking still needs measurement. |
| PERF-2 | 717.2 ms first, then 189.9, 81.1, 79.4 and 73.3 ms | **Miss.** First visit exceeds 300 ms. |
| PERF-3 | Editor ready in 738 ms first, 266–452 ms on repeats | All warm visits within three seconds. |
| PERF-4 | Minimum 60 fps across drag, resize and pan. Slowest character 20.1 ms | All 100-layer runs within budget. |
| PERF-5 | Save median/max 118.19/139.29 ms. Previous revision median/max 80.56/83.09 ms | All ten server timings within one second. The browser report alone cannot establish this. |
| PERF-6 | For 20 vector slides, 17 were initially offscreen and unpainted on every run. All 20 painted on traversal. No long tasks observed. | Pass for vector slides only. Mixed content failed deferral below. |
| PERF-7 | All five text edits copied the unchanged 200,034-byte inline image payload into the next revision | **Miss.** Equal slot lengths hide the copy. Follow FEAT-3c. |

**First visit.** The first run took 740.3 ms. Five additional fresh
browser contexts on that site took 830.4–904.1 ms. Holding the logo
delayed full page load to 2,512 ms while the annotation appeared at
+865.9 ms relative to image load. In the second run, module delivery
ended at +385 ms, module readiness was +676 ms and rendition decode
finished at +709 ms. Profile the module request and initialization first.
Do not loosen authorization, prefetch private content on plain pages or
attribute the entire delay to the API.

**Complex slides.** Create 20 slide sets at 800 × 600, each containing
one 100 × 80 embedded PNG and 49 text layers. The 1,000-layer document
reaches the total limit. A separate 2,000-layer attempt was rejected.
On each of six reads at 1600 × 960, the PNG witness pixel was already
present in all 18 offscreen slides when the first visible slide painted.
All 20 rendered on traversal. Separate image preparation from canvas
paint in a future experiment. Verify keyboard focus, page Print, full-size
Print, Download and disposal before changing the current eager path.
Custom SVG needs its own case.

**PDF navigation.** Generate 50 labeled pages of 800 × 600 points.
Give every page a text layer and alternate red and blue corner rectangles.
Open full size, visit pages 1 through 50, go back to 49, then return to
50. Check the page indicator and expected colour on every turn. The
14,315-byte text PDF and the 1,874,817-byte PDF with 1,700 vector segments
per page each used one PDF response. Opening took 670 and 672 ms.
Across 51 turns per file, median/p95/max click-to-witness times were
84/99/100 ms and 100/111/124 ms respectively. A larger upload was refused
by the test installation. Limits were unchanged. Image-heavy scans and
larger byte sizes remain unmeasured.

**Repeat.** Follow the [disposable procedure](RELEASE_CHECKS.md#measure-a-disposable-local-benchmark).
The scorer now checks every applicable sample, retains first-visit
evidence, and leaves incomplete verdicts unset. Missing long-task
observation fails the probe. Re-run `node --test scripts/tests/benchmark-fixture.test.js`
and use `VERBOSE=true npm run test:benchmark` for the separate mocked
canvas and selection checks. The supplemental PDF and mixed-slide
observations are manual qualification evidence outside that command.

## Catalogue candidate benchmark

**M4 · PERF-0 to PERF-7, OPS-3, DATA-1.** Local synthetic
MediaWiki 1.45.3, SQLite, Chromium, no Cargo or Page Forms. This
measures the working tree on `9231514f`. All 1,979 runtime files
matched the general-suite manifest. Run the
[disposable benchmark](RELEASE_CHECKS.md#measure-a-disposable-local-benchmark)
separately from the [large slide catalogue](M4_BROWSER_QUALIFICATION.md#large-slide-catalogue-on-the-local-candidate).
Reference qualification remains in M8.

### What the reader actually saw

The benchmark used to wait for the whole page before looking for the
red rectangle. On saved revisions 5, 11, 17, 23 and 29 we observed
the same pixel from document start and again after the load event.
The four repeat visits painted in 56–68 ms, but the later observation
reported 1,051–1,116 ms. A missing skin logo on the disposable site
redirected to the main wiki. Serving the exact standard logo from
the test path removed that redirect. The original and repaired
fixture results cannot be used to claim an extension speedup.

The benchmark now starts observing at navigation commit. It records
the first matching frame before waiting for remaining resources and
reports page load separately. Preserve late and early paints. Keep
the first visit in the evidence even when assessing a warm target.

### Five iterations with the corrected observer

| Check | Measured here | Follow-up |
| --- | --- | --- |
| PERF-1 · compressed Layers modules | 104,094 bytes on the annotated page, zero on the plain page | Check render blocking separately on the reference configuration. |
| PERF-2 · image to visible annotation | 720.1 ms first, then 188.7, 92.2, 77.5 and 84.8 ms | Warm median 88.5 ms. First visit exceeded 300 ms. |
| PERF-3 · Edit to usable canvas | 717 ms first, 270.5 ms warm median | Keep the three-second warm budget. |
| PERF-4 · 100 layers | Drag, resize and pan each 60.5 fps median. Slowest character 19.6 ms. | Preserve movement and actual text checks. |
| PERF-5 · server | Save 116 ms median, 121 ms maximum. Historical response 73 ms median, 78 ms maximum. | Each of the ten requests was under one second. |
| PERF-6 · 20 slides | All 20 painted. No long tasks in five runs. | Confirm offscreen deferral separately. |
| PERF-7 · text edit with an embedded image | Each slot was 200,787 bytes. All five pairs repeated the same 200,034-byte data URI. | **Open.** A zero size difference still means a full copy. Carry this to FEAT-3c and retest in M8. |

The first image visit received the viewer module at +382 ms. The
viewer was ready at +683 ms and the source loaded at +717 ms.
Profile module delivery and initialisation before changing how the
reader loads. Do not prefetch private values or load Layers on
plain pages to improve a score.

The editor's separate click-to-response median was 357 ms and opening
a previous revision to a visible canvas took 254 ms median. The server
profile measures Apache request start through the PHP shutdown callback
in the disposable entry point, including work after a response may
have reached the client. Compare like intervals.

### Verify the evidence

In `tmp/m4-catalogue-lead/perf/` compare `observer.json` with
`observer-after.json`. Use `qualified/identity.json`, the report
in `qualified/results/`, `qualified/verified.json` and
`qualified/perf7.json` for the corrected tests. Every editor Save
had its own 100-layer seed as parent. The five separate profile
pairs matched too. Revisions 73 and 80 restored both slots to the
baseline at revision 4. All 77 parent links from creation matched.

A read-only control repeated the same saved image at revision 43
in five fresh anonymous browser contexts. Paint took 752–794 ms
after image load. Module readiness was at 735–762 ms. In the sixth
context we deliberately held only the skin logo for 2.4 seconds.
The corrected observer still caught the red pixel at 770 ms,
1,651 ms before full page load. See `qualified/cold.json`. The
test site, SQLite stores and uploads were removed after readback.
The shared site's metadata matched. See `99-cleanup.json`.

## Stable 1.8 owner decision — November 21, 2026

The owner accepts the USB-backed development wiki timings as nonblocking for
stable 1.8. The 300 ms PERF-2 target still applies on the reference install.
Reference performance remains unverified until measured there. The recorded
samples below retain their original outcomes. [Charter release gate](PROJECT_CHARTER.md#32-independent-page-history-release)

## Reviewed viewport candidate follow-up — November 21, 2026

The retained installed-1.44.6 check of application commit `69f0d828` uses the
same unchanged benchmark, fixture, browser and 300 ms target described below.
Warm-up is **482.3 ms**; its five measured visits are **315.2, 297.8, 298.4,
296.8 and 315.6 ms**. Exact identity/pixel and request/error checks pass. Two
samples miss the budget, so the run fails; it is not repeated until green.

Reviewing the retained trace places measured startup at 101.6–112.2 ms, the
combined script response at 98.2–109.1 ms, script-end-to-read dispatch at
30.4–33.5 ms, the authorized read at 72.0–81.9 ms and subsequent paint at
7.7–9.9 ms. These phases overlap other requests and are not additive measures
of extension CPU cost. The existing lightweight read dependency is present;
this review does not reintroduce the withdrawn transport-callback experiment.
The observations establish no causal change from the preceding candidate.

The installed extension has local code storage, while retained private data and
reference-hardware limitations remain. The primary 8080 wiki is still the
owner's latest-code testing environment; the separate compatibility measurement
does not redirect their testing to 8082. Reference qualification was open at
this checkpoint. The run used the existing settings, runtime source and budget.

## Recorded successor reader checks — November 20, 2026

Application commit `1335bf0e` uses the unchanged read-only native benchmark:
one recorded warm-up, then five fresh browser contexts with empty browser caches
and a warm server. Exact wiki/page/revision, expected painted pixel, same-origin
GET admission and browser-error checks pass. Chromium is 145.0.7632.6. All
observations remain recorded before evaluating the unchanged 300 ms target.

| Lane and fixture | Warm-up (ms) | Five measured image-to-layer observations (ms) | Result |
| --- | --- | --- | --- |
| Installed MediaWiki 1.44.6, authenticated retained image fixture | 347.4 | 326.5, 327.8, 323.8, 328.8, 315.1 | Five misses |
| Primary MediaWiki 1.45.3, authenticated dedicated 100-layer image fixture | 8788.0 | 8727.9, 8952.4, 8910.9, 9207.4, 9395.7 | Five misses |
| Same primary fixture, anonymous | 9713.4 | 9264.3, 9323.8, 9242.7, 9528.9, 9104.3 | Five misses |

The primary wiki uses the shared working-source mount and has object caching
disabled (`MainCacheType = CACHE_NONE`); it does not meet the charter's reference
conditions. Its first measured authenticated visit loads the image at 1811 ms,
receives MediaWiki startup at 6994.7 ms, receives the combined scripts at 9763.8 ms,
finishes the authorized layer read at 10489.1 ms and paints at 10538.9 ms.
Startup itself takes 5535.9 ms, the large combined response 2763.8 ms and the read
688.7 ms. These observations locate the waiting phases; they do not alone prove
the cost of a particular extension or storage component.

A separate fresh authenticated context opens the primary wiki's plain main page
without requesting any Layers module or `layersread` response. MediaWiki startup
takes **6018.9 ms** there; total load reaches 8979.2 ms. This single diagnostic
control supports a substantial shared startup/environment contribution to the
primary delay, without proving that every additional layer-page cost is shared.
It is not a reference benchmark or a budget waiver.

On the installed 1.44 fixture, the first measured image loads at 881.9 ms,
startup completes at 971.6 ms, combined scripts at 1081.7 ms, the authorized
read at 1193.3 ms and paint at 1208.4 ms. The read takes 78.5 ms. Different
fixtures, core versions, settings and storage make this a comparison of two
development lanes, not controlled attribution to MediaWiki versions or Layers.
The installed extension is local, but retained private data and reference
hardware limitations remain explicit. Neither lane establishes a reference pass.

Two earlier primary runs also failed, reporting first measured samples of
8285.2 ms authenticated and 7765.4 ms anonymous. Their list reporter did not
persist the buffered timing attachment, so the remaining individual timings
are not claimed. The separately labelled runs above retain every attachment;
no sample or threshold was removed to obtain a pass. Reference qualification
and owner disposition remain open. This advances Milestone 1 / PERF-0/PERF-2
through measured evidence, not a performance acceptance or runtime change.

## Owner observation — November 20, 2026

After testing multi-page PDF edits, downloads, rollback and the corrected whole-PDF
restore flow on 8080, the owner reports that performance feels good. Editor
opening was also reported much faster after the recovery/Save repairs. This is
positive normal-use evidence for Milestone 1 / PERF-3 and HIST-4, without device
specifications or measured timings. The reference budgets remain unchanged.

## Owner observation — November 7, 2026

The owner reports that ordinary page loads are fast and the earlier performance
problems are no longer visible. Ctrl-Shift-R is slow on pages with layers and
also on plain pages, including the main page. This advances Milestone 1 / PERF
and OPS-1 as owner evidence of satisfactory normal-use responsiveness. No exact
port, candidate, browser/device or timings were specified in this report.

This suggests a shared loading/cache/environment contribution, not a demonstrated
Layers-specific regression. Establish any remaining extension cost with matched
plain-page/layer-page observations on the same lane and recorded browser/server
cache states. A forced browser reload does not itself establish a cold server.
Do not change runtime behavior or undertake a broad rewrite on this observation.

Keep total page loading distinct from PERF-2, which measures layer appearance
after its image loads. The retained rc.1 benchmark's 312.4 ms sample against
300 ms used a fresh browser cache and warm server. The owner feedback neither
erases that measurement nor changes the target; it narrows the remaining work
to attribution/reference-measurement disposition and does not imply continuing
visible problems in ordinary use. No new benchmark was run for this entry.

## Installed 1.44 candidate recheck — large-image correction

Public candidate `58827e3ff355296cf69d6a0a24461d8c3ff8606e` was installed on the existing 1.44 wiki. The unchanged, read-only reader benchmark retained its identity, pixel and request guards, with no reported request or browser errors. The first warm-up after the service restart took 2,810.5 ms. Five fresh-browser samples took **314.3, 295.1, 301.0, 335.4 and 299.2 ms**; three exceeded the unchanged 300 ms target. The benchmark therefore failed. The timing is a result for this development machine and its retained private data storage, not a reference-device qualification.

The authorized layer read completed about 73–77 ms after it began; in these observations it began after the main combined script response. Resource timings alone do not isolate a cause or justify changing request admission. No page content was edited.

## Installed 1.44 candidate recheck — October 29, 2026

This check advances Milestone 1 / PERF-2. The maintained MediaWiki 1.44.6
installation used the verified public candidate `0fd1a246`, after its normal
schema upgrade and idempotent rerun. The unchanged native reader benchmark used
one warm-up and five fresh browser contexts, with the existing exact owner,
revision, pixel, request-admission and 300 ms checks. It made no content writes.

The warm-up took 643.4 ms. The five measured visits took **326.1, 319.8,
325.3, 323.0 and 323.9 ms** after image load. All five exceeded the target;
the benchmark failed. In one measured visit, the source image completed at
about 886 ms, MediaWiki's startup module at 983 ms, the combined script response
at 1,094 ms and the authorized layer read at 1,205 ms. These are observational
resource timings, not a controlled attribution to any one component. The
private data mount and desktop hardware limitations described below still
apply. This result does not establish reference-device performance or justify
weakening authorization or changing the target.

This checkpoint advances Milestone 1 / PERF-0 to PERF-5. It records native HTTP
Save/history responses and browser asset size, image paint, editor opening and
100-layer interaction measurements. Results qualify only the environments and
compositions described below; they do not certify every performance criterion.

The [charter's reference conditions](PROJECT_CHARTER.md#53-fast-perf) already
require production settings and local-disk files, explicitly excluding the shared
development mount. A slow shared-mount observation is useful diagnostic evidence;
it does not by itself establish failure on the required reference installation.
The 300 ms paint target is unchanged.

## October 24, 2026 observations

Runtime: reviewed commit `c07ff0e`, MediaWiki 1.44.6, PHP 8.3 and MySQL 8.
Extension code, media, object cache and logs were on server-local disk; the
object cache was enabled. A new disposable wiki held the test owner. No ordinary
wiki or previously accepted owner was edited.

| Operation | Five observed responses (ms, sorted) | Median | Maximum | One-second server budget |
| --- | --- | --- | --- | --- |
| Save one changed property among 100 layers | 98, 100, 101, 103, 122 | 101 ms | 122 ms | Met in this scope |
| Serve the exact preceding revision through the historical special page | 97, 99, 114, 116, 447 | 114 ms | 447 ms | Met in this scope |

Timing includes loopback HTTP overhead and complete response receipt; it is an
upper bound for the server work in each request. Each Save added exactly one
native owner revision. Every new snapshot, unchanged main text, all 100 layers
and reading order were checked. Each historical response contained the complete
preceding surface and its exact revision, rather than newer layers.

The first historical response is retained in the five samples. Caches were not
cleared; these are serial observations on a warm server, not a formal cold-cache
experiment. The initial untimed publication took 198 ms. Setup created one new
main revision and six layer-set revisions, all on the new disposable owner.

## Repeating the measurement

The existing `npm run bench` suite remains the broader repository benchmark.
Provision its explicitly authorized fixture first; do not point a write
benchmark at ordinary content. For this narrower server measurement:

1. Reuse the [maintained wiki for the target MediaWiki version](DEVELOPMENT_ENVIRONMENTS.md).
   Verify its candidate source and original-data witnesses. Use a dedicated
   synthetic owner and normal isolated test tables/repositories where applicable;
   do not copy a wiki or create containers, ports or database clones without the
   owner's separate approval. The earlier disposable environments above are
   historical evidence, not instructions to recreate them.
2. Create one disposable owner containing a slide with 99 rectangles and one
   textbox. Publish and verify the complete 100-layer initial snapshot.
3. Make five serial one-property edits through the native publication API using
   real authorization, CSRF and exact base revisions. Time each complete response.
4. Read back every saved slot and request the exact preceding revision through
   `Special:ViewLayersPage`. Time its response and verify the embedded historical
   initialization against the preceding complete surface.
5. Preserve individual timings, compare all original rows and sources, and
   confirm that only the disposable owner's planned revisions were added.

No successful Save is repeated to repair an observer. The first sample here was
retained after correcting a harness expectation: native historical HTML uses
`no-cache, no-store, max-age=0`, without the literal `private` directive.

## Browser observations — October 24, 2026

The published candidate `c257243` has the same application runtime as the server
measurement above. A separate disposable copy retained all 24 existing revisions,
including the complete 100-layer owner. One new image owner added two fixture
revisions: its main text and one layer-set publication with a known-color rectangle.
No browser Save was performed. Changes made during interaction testing were
discarded through the normal Close dialog; all original owner rows stayed exact.

Browser: headless Chromium 145.0.7632.6 on Windows, AMD Ryzen 7 3700X, 32 GiB RAM,
1920 × 1080 viewport. MediaWiki 1.44.6, PHP 8.3, MySQL 8, enabled object cache and
server-local code/media/cache/logs were retained. This desktop is not the charter's
mid-range-laptop reference device. Caches were not deliberately cleared.

| Check | Observed result | Existing budget | Result in this scope |
| --- | --- | --- | --- |
| Layers modules on an image page | 97,658 bytes transferred with actual HTTP gzip | At most 150 KB | Within budget |
| Plain page | No Layers modules loaded and no Layers module requests | None | Within budget |
| Image load to known layer pixel, five warm visits | 93.2, 93.2, 94.8, 94.8, 99.8 ms; median 94.8 ms | At most 300 ms | Within budget when warm |
| First browser visit in the complete normal-Close run | 409.1 ms after image load | At most 300 ms | Exceeds budget; remains open |
| Edit overlay to ready editor, five warm openings | 187.15–201.46 ms; median 192.67 ms | At most 3 seconds | Within budget |
| First editor opening in that run | 495.07 ms | Warm target is 3 seconds | Reported separately |
| Drag, resize, pan with 100 layers | 60.5, 60.5, 60.0 frames/second respectively | At least 50 frames/second | Within budget in one sample per operation |
| Twenty typed characters | Median 2.2 ms; maximum 16.4 ms | Each at most 50 ms | Within budget |

The asset result requests the exact five Layers modules that became ready on the
image page, separately from core/skin dependencies. The raw HTTP response used
`Content-Encoding: gzip`; the number is compressed body bytes, excluding headers.
The plain-page check used a separate page, rather than counting modules left ready
in the image page's JavaScript environment. This does not establish the separate
criterion that nothing added by Layers blocks rendering.

Image timing begins at the native image's actual load event and ends when a frame
callback first reads the expected opaque rectangle color from the layer canvas.
It does not substitute API completion for painting. Module and native layer-read
resource timings were retained. In the 409.1 ms first visit, the core ResourceLoader
startup response took 144.3 ms, the combined core/skin/extension script response
155.4 ms and the native layer read 37.2 ms. Their sequential startup contributes
to the delay; these numbers do not attribute all of it to Layers.

The initial exploratory visit took 2,024.6 ms while fresh server assets were being
prepared. Another exploratory first visit took 274.4 ms. These observations remain
recorded and are not replaced by the warm median. First-visit PERF-2 is not closed.

Editor readiness requires the actual instance, initialized page-owned drafts,
expected layer count and a displayed canvas. The complete measurement uses normal
Close between openings. An earlier observer navigated away abruptly, accumulating
draft candidates; the recovery choice then correctly prevented the readiness
condition from finishing. That interrupted run is retained separately and does
not establish an editor-load defect or authorize bypassing recovery.

Interaction testing uses the existing benchmark's unchanged two-second motion
functions and confirms actual position, dimensions and pan offsets changed.
Typing starts with an empty inline textbox; each key is observed through the
visible editor and the following frame, and all twenty characters must reach the
layer. These are synthetic pointer events and headless frame observations, not a
physical display or touch-device measurement.

### Repeating the browser measurement

1. Use an isolated copy with verified candidate source, local files and enabled
   cache. Retain original rows and keep ordinary wikis outside its configuration.
2. Add one disposable image embed with an exact-version source and a solid-color
   rectangle at a known canvas coordinate. Retain its complete saved snapshot.
3. Observe the native image load event and poll the expected painted pixel from
   animation frames. Record the first visit separately from five warm visits,
   including ResourceLoader and native-read timing entries.
4. Press the normal Edit overlay and wait for drafts, expected layers and visible
   canvas. Close normally before the next observation; do not navigate away and
   treat a recovery choice as startup time.
5. Request only the loaded Layers modules with gzip and count raw response bytes.
   Check a separate plain page for both loaded modules and Layers requests.
6. Reuse the existing 99-rectangle/one-textbox composition and benchmark motion
   functions. Verify actual movement, resizing, pan changes and complete typed
   text. Discard temporary interaction edits through the normal dialog.
7. Compare all original rows, owner revisions and installed source after testing.
   Preserve unsuccessful observations alongside complete results.

## Limits

The server results and the browser cases above are bounded measurements.
First-visit image rendering remains over budget in retained observations.
Twenty-layer-set deferral/long tasks (PERF-6), image-data reuse across revisions
(PERF-7), physical devices, large PDFs and worst-case layer compositions are not
qualified by this checkpoint. Earlier development shared-folder timings are a
separate environment comparison. No charter target or reference-device requirement
has been changed.

## Controlled first-visit follow-up

The earlier fixture enabled full MediaWiki developer logging. A separate copy
compared that setting with `$wgDebugLogFile = false`, retaining dedicated Layers,
PHP-error and database-error logs. Source, data, permissions, quotas and cache
settings stayed the same. The server was warmed once, then each observation
used a fresh browser context. Modes were counterbalanced across ten observations.

| Logging mode | Five fresh-browser paint delays (ms) | Median | Maximum |
| --- | --- | --- | --- |
| Full developer logging | 350.2, 274.5, 271.1, 268.9, 255.2 | 271.1 ms | 350.2 ms |
| Production general logging | 264.3, 272.7, 258.7, 258.9, 254.5 | 258.9 ms | 272.7 ms |

All five production observations were within 300 ms on this desktop. Full logging
added 380,754 bytes across its five observations; production observations added
none to that general log. The median difference was only 12.2 ms, so logging alone
does not explain every earlier slow visit. The first server warm-up, with full
logging, took 1,997.1 ms and remains recorded separately. No production cold-server
result or complete PERF-2 acceptance is claimed, and no application loading change
was justified by this comparison. All seventeen witnessed tables and all 26 source
revisions remained exact; there were no content edits or browser Saves.

### Reusable read-only reader benchmark

`npm run bench:native-read` runs
[native-reader.spec.js](../tests/perf/native-reader.spec.js). Without
`LAYERS_NATIVE_PERF_CONFIG` it skips before launching a browser. The configuration
must explicitly identify a read-only target, its exact wiki ID, owner page ID and
revision, plus an opaque known-color pixel in an existing saved image layer set.
Use `readOnlyMaintainedWiki: true` for the maintained supported-version lanes on
ports 8080 or 8082. Selection is never implicit. Port 8081, foreign origins,
credentials in URLs, non-root paths and ambiguous target flags are refused before
fixture requests. Do not reuse the broader write benchmark's ordinary-content fixture.

Keep configuration and authenticated Playwright storage state outside published
source. Set `LAYERS_NATIVE_PERF_CONFIG` to a private JSON file shaped as follows;
the owner must contain one image embed with the stated probe pixel:

```json
{
  "readOnlyMaintainedWiki": true,
  "base": "http://127.0.0.1:8082",
  "wikiId": "layers_performance_fixture",
  "owner": "Performance image",
  "pageId": 10,
  "revision": 20,
  "probe": { "x": 50, "y": 50, "rgba": [216, 25, 171, 255] },
  "storageState": "/private/native-perf-state.json"
}
```

Select a pre-existing synthetic fixture whose source pixel differs from the
layer's opaque probe pixel; otherwise the background could produce a false paint
observation. Verify its exact page/revision before measuring. Keep settings fixed
and record whether they are representative of production; developer logging is
not a production baseline. The benchmark never provisions content, changes settings
or Saves. Browser requests are restricted to GET on the
fixture origin. The test verifies wiki/owner/revision identity, the actual native
image load, authorized native layer-read timing and the expected canvas pixel.
It retains one warm-up and five fresh-browser observations, including failures,
and applies the unchanged 300 ms budget to all five warm-server samples. Point
Playwright's `--output` at a private results directory to retain its attachments.
Authenticated storage state is optional only for an anonymously readable fixture.
An existing separately approved disposable fixture can still use `disposable: true`
on its admitted non-default port; this compatibility mode does not authorize
creating another wiki, container or port. Reuse maintained version wikis.

The earlier maintained test passed five observations at 296.0, 273.8, 275.5, 286.0
and 287.7 ms. Its request guard adds observation overhead; these remain separate
from the comparison above. No-configuration skipping and ordinary-port refusal
were also checked. The same host/device and cold-server limitations still apply.

### Maintained 1.44 lane — October 26, 2026

The current read-only check used an existing image owner on MediaWiki 1.44.6,
PHP 8.3.33 and Chromium 145.0.7632.6. The original image's probe pixel differs
from the saved layer color. All six exact page/revision and canvas-pixel checks
passed, with no request-guard violation. No fixture creation, content Save,
settings change or service restart was performed.

**The performance gate failed.** The separate warm-up measured 3,038.4 ms;
the five fresh-browser/warm-server samples measured **3,025.7, 2,803.0,
3,080.7, 3,072.3 and 3,447.0 ms**, all above the unchanged 300 ms target.
Earlier faster observations remain dated evidence, not qualification of this lane.

Resource timing locates most delay in serial server responses: approximately
673 ms for ResourceLoader startup, 1,680 ms for the combined core/skin/Layers
scripts, then 618–1,036 ms for the authorized layer read. Separate read-only
requests measured core site-information responses at 414–614 ms and layer reads
at 638–754 ms. This demonstrates shared server overhead and additional Layers
work; it does not establish their causes or isolate a Layers regression.

A separate response-size/header check measured 34,793 decoded bytes for startup,
906,171 for the combined scripts and 788 for the layer read. All used gzip;
scripts advertised public caching and layer data retained private caching.
These are decoded sizes, not transferred byte counts. The compatibility wiki
was writing its development debug log during the comparison. No logging-off
control was run, so neither logging nor filesystem/cache configuration is
claimed as the cause. CLI extension/settings probes do not prove the web
server's OPcache hit rate or available cache memory.

Next work is a bounded server/profile and module-loading investigation on this
maintained lane, followed by the unchanged reader gate after a demonstrated
correction. Cold-server and reference-device qualification also remain open.
The reusable test now retains response-start, transfer/body sizes and initiator
type with future resource observations. Its explicit target admission passes
17 focused cases; copied guards that accept a truthy string or a foreign host
each fail the corresponding unchanged test. The existing GET-only/cache-preserving
guard and unconfigured skip remain covered. This qualifies the test-tool change,
not the failed product performance budget.

### Server and linked-filesystem investigation — October 27, 2026

The owner identified that extensions are linked from a local USB drive into the
development containers. That was treated as a hypothesis, not the assumed cause.
The following checks reuse the maintained wiki; no new wiki, port or service was
created, and product source, content and permissions were unchanged.

Seven tagged read-only requests captured native API phases and the actual Apache
PHP cache state. OPcache was enabled, not full, with 1,774 cached scripts,
approximately 76.8 MB free and a cumulative hit rate above 99.8%. No cache restart
was pending. This rules out the suspected full bytecode cache for these requests;
it does not establish that every other cache or I/O path is efficient.

A counterbalanced comparison changed only general developer logging for tagged
requests, retaining explicit channel routes and the same profiling. Two samples
per mode/type produced:

| Response | General logging on | General logging off |
| --- | --- | --- |
| Core site information | 442.7–483.7 ms | 66.9–70.7 ms |
| Authorized Layers read | 787.2–810.4 ms | 115.7–130.2 ms |
| Combined core/skin/Layers scripts | 1,768.9–2,053.2 ms | 1,644.8–1,650.7 ms |
| Script-loader startup | 774.2–792.1 ms | 769.6–771.8 ms |

Layers and script bodies match byte for byte across modes. Core includes its
current clock: all four original full response hashes were independently
reconstructed by changing only that documented field in a fresh response.
Actual general-log state was checked after setup and at shutdown. Explicit
channel logging remained, so logging-off requests could still append to the
same file.

This demonstrates a substantial general-logging cost for API responses in this
development setup. It does not explain the remaining script delay: neither
script response wrote to the general log in either mode. Two observations per
mode are a diagnostic comparison, not broad production or release qualification.
Temporary generated test settings were restored byte-exactly after each check;
the main wiki's settings were not read or changed.

A separate public-file I/O test compared five identical files on the linked
extension path and temporary container-local copies. Four rounds reversed the
order; hashes and source bytes stayed exact. Each round measured:

| Operation | Linked extension path | Container-local copies |
| --- | --- | --- |
| 250 metadata reads, with PHP stat caching cleared | 413.5–437.9 ms | 0.665–0.799 ms |
| 50 complete file reads | 171.8–180.4 ms | 0.608–0.657 ms |

This establishes a large I/O cost for that linked path under the recorded test.
It does **not** isolate the USB device from Windows/Docker file sharing, measure
cold storage, or prove how many milliseconds of an actual page request it causes.
Copied source was never executed, and the five owned copies were removed.
The core script loader does read module files and compute version registrations;
attributing the remaining request delay requires a controlled loader comparison.

Keep production general-debug logging disabled outside troubleshooting while
preserving required channel/error logging. Diagnose slow development mounts
separately from extension behavior. No Docker-specific runtime backend, relaxed
authorization, stale source selection or weakened freshness check is justified
by these observations. The 300 ms target and the failed current-lane result
remain unchanged; no new end-to-end pass is claimed.

### Native loader path comparison — October 27, 2026

On the same maintained 1.44 wiki, eight counterbalanced GET requests compared
the existing linked resources with verified container-local copies of the same
public files. Both modes used identical native registrations, public URLs and
general-logging settings. Existing indirect dependencies were read through, with
all dependency updates confined to request-local memory.

| Response | Linked resources | Identical local resources |
| --- | --- | --- |
| Combined core/skin/Layers scripts | 1,954.9–1,959.7 ms | 127.1–154.6 ms |
| Script-loader startup | 741.2–787.6 ms | 107.2–137.0 ms |

Every response matched the accepted original body byte for byte; all 23 module
definitions matched apart from local base paths. Native dependency records stayed
unchanged, and the expected duplicate-registration warnings were accounted for
equally in both modes. This demonstrates a large linked-path contribution to
these loader responses; it does not isolate USB hardware from the sharing stack.

The existing reader test was then run with diagnostic headers, general logging
off and local public resource inputs. Import/header insertions reconstruct the
original benchmark exactly; sample, identity, pixel, request and budget assertions
were retained. The five fresh-browser/warm-server observations were **487.1,
480.7, 475.1, 455.6 and 498.3 ms**; the separate warm-up was 648.1 ms. All six
page/revision/pixel checks passed, with no guard violations. **All five samples
still exceed 300 ms.**

This was a partial path diagnostic, not a fully local reference installation:
PHP extension code, media and the LESS-only module remained on their deployed
paths. Keeping LESS inputs there avoided leaving temporary paths in its cache.
The remaining trace has roughly 140 ms each for startup and the combined script
response, followed by JavaScript setup and the authorized read. Those stages are
serial. Further reference testing should distinguish remaining deployment costs
from opportunities to overlap existing work without weakening admission.

No product source, content, permission, public URL, service or installed wiki was
changed. Generated test settings were restored exactly and all 1,761 verified
temporary public-resource copies were removed after each run. No copied PHP was
executed. The earlier capture race and preflight refusal remain retained locally;
the completed comparison uses atomic capture publication. No end-to-end pass,
cold-server result or reference-laptop qualification is claimed.

### Installed 1.44 candidate — October 27, 2026

Following owner approval, the existing 8082 wiki now uses an installed public
candidate on local image storage rather than the working-folder mount. Core,
database, accounts, data, port and explicit logging routes were preserved. This
is the maintained version wiki, not another task-specific installation.

The unchanged reader spec ran without diagnostic headers, import changes or
request-scoped path replacements. The first warm-up measured **2,515.2 ms**;
the five fresh-browser/warm-server samples measured **367.9, 351.9, 363.1, 349.5
and 340.8 ms**. Every page/revision/pixel assertion passed, with no guard errors.
**All five measured samples still fail the unchanged 300 ms target.** The warm-up
is retained separately; it is not a formal cold-server measurement.

The warm trace has 108–127 ms for startup and 100–104 ms for the main script
response. The authorized Layers request starts 68–81 ms after that response ends,
takes 70–74 ms, and painting follows 7–17 ms later. The next bounded investigation
is the client dispatch/dependency gap: overlap the existing authorized read with
renderer preparation if it can preserve exact identity, errors, controls and one
request per batch. No such product change is included in this setup checkpoint.

Deployment checks verify all 2,851 public files, unchanged slots on three owners,
image/slide/PDF reads and exact original two-page PDF delivery. All 25 witnessed
persistent tables/schema and all 25 original uploads match; one normal derived
JPEG thumbnail was added. A harmless canary proves source-directory HTTP denial.
The other two web services and both database services remain unchanged.

This verifies the installed-candidate setup and records the remaining timing
failure. Private configuration/media/log storage still uses the retained data
mount, and the reference laptop has not been qualified. No broad reference,
all-media, cold-server, physical-device or release acceptance is implied.

### Earlier authorized read — October 27, 2026

The installed 1.44 candidate now starts the existing authorized inline read from
a small ResourceLoader dependency that needs only jQuery and `mediawiki.api`.
It can request the exact displayed revision while renderer dependencies finish
initializing. Rendering and overlay mounting still wait for the existing ready
callback. The response is used once, only for the same document, owner, revision
and ordered bindings; a changed context takes the existing fresh-read path.
Leaving the page discards it. No persistent response cache, permission bypass,
extra retry, UI change or new endpoint is introduced.

The unchanged six-visit benchmark retains its separate warm-up and all five
measured samples, identity/pixel assertions and 300 ms limit:

| Installed candidate | Warm-up | Five measured visits | Result |
| --- | --- | --- | --- |
| Earlier baseline | 2515.2 ms | 367.9, 351.9, 363.1, 349.5, 340.8 ms | Five over budget |
| Preparation inside renderer-dependent bootstrap | 353.8 ms | 341.2, 335.5, 320.6, 330.7, 336.8 ms | Five over budget; not selected |
| Separate light read dependency | 299.4 ms | 300.4, 301.8, 296.5, 292.4, 296.2 ms | Three pass, two over budget; selected |
| Additional transport callback bridge | 305.4 ms | 306.9, 304.3, 297.8, 305.3, 305.9 ms | No reliable additional benefit; withdrawn |

The selected change reduces the measured script-end-to-read dispatch interval
from about 68–81 ms to 28.6–30.9 ms. The API transfer remains about 71–74 ms.
These serial measurements demonstrate a scheduling improvement in this recorded
environment; they do **not** pass the five-sample budget. The selected source was
restored exactly after the callback experiment, without repeating the benchmark
until green. All slower observations stay retained.

Focused tests cover exact context reuse/refusal, batching, duplicate embeds,
failures, page disposal and unchanged mounting timing. Copied-source controls
demonstrate the missing early request and duplicate-request regression. Native
image/slide/PDF views, selected-page PDF navigation, historical Edit refusal and
the maintained exact image pixel pass. Each recorded visit makes one inline
batch for its displayed bindings. The final delivered-script observer initially
ignored combined ResourceLoader responses without `only=scripts`; correcting
that filter confirms the selected helper, with no product change.

The same core, settings, accounts, data, uploads and port remain in use. Private
data/configuration storage is still on the retained mount. Cold-server,
reference-device and broader-media performance acceptance remain open; this
checkpoint does not attribute the remaining time to USB storage alone or waive
the original budget.

### Selected-candidate follow-up diagnostic

A single instrumented CPU profile of the selected candidate records a 23.3 ms
script-end-to-read interval, including 10.26 ms sampled as browser idle. The
largest other sampled stacks each account for about 1.5–1.7 ms; it does not
identify another large JavaScript hotspot. This is a diagnostic, not a replacement
for the retained five-sample benchmark or a new performance pass.

A tagged, temporary server profile captures one core request and one exact
Layers read before its observer reads an incompletely written profile file.
The original refusal is retained. After request completion, both complete files
parse successfully: their shutdown callbacks occur about 61 and 65 ms after
request start respectively. The Layers module's execution interval is about
48 ms and includes its source, rendition and editor-admission work; five backend
file-existence calls account for about 4.8 ms within that request. These are
overlapping measurements, not additive costs or isolated proof of a bottleneck.
No complete repeated server comparison is claimed. Test settings are restored
byte-exactly, and persistent data and uploads remain exact.

This follow-up does not justify removing fresh visibility/source checks or
changing controls. The retained mount and reference-install limitations still
apply. The selected runtime and the two measured budget misses remain unchanged.

### Installed asset and editor-entry checks — October 27, 2026

The same maintained 1.44 installation now qualifies the asset-size and warm
editor-entry checks on the reviewed early-read runtime. Existing synthetic
image, slide and two-page PDF content is reused without saving changes or
altering settings. Browser traffic is restricted to same-origin GET requests.

The six Layers modules actually ready on the combined page transfer **102,129
bytes** in one real HTTP gzip response, including their code, styles and messages.
The decoded response is 518,340 bytes. This is below the unchanged 150 × 1024
byte limit. A separate fresh browser context for the existing plain main page
loads no Layers module and makes no Layers module request. Core/skin modules
are excluded from the Layers byte total; fonts and other binary assets are
outside this code/styles measurement. Render-blocking behavior is not separately
certified by the size check.

| Native Edit overlay entry | First opening, recorded separately | Five warm openings (ms) | Three-second warm budget |
| --- | --- | --- | --- |
| Image | 1677.0 ms | 929.6, 822.2, 829.4, 831.4, 813.7 | Passed |
| Slide | 800.5 ms | 802.9, 801.1, 862.0, 800.6, 800.2 | Passed |
| PDF, embedded second page | 1107.6 ms | 837.8, 845.0, 881.6, 896.4, 843.7 | Passed |

Timing starts in the actual overlay click handler and ends when the editor has
a visible canvas, ready draft handling and a ready, writable, clean session.
Every opening matches the saved owner, revision, selected surface and layer IDs;
the PDF opens its actual embedded second page. All eighteen normal Close actions
return to the owning page without saving. The same browser context reuses assets
within each run; first openings are not a formal cold-server measurement.

The first observer selected the first *stored* PDF page, which was not embedded
on the page, and stopped before opening the PDF. That refusal and the twelve
completed image/slide openings are retained. A fresh PDF-only replay selects
the actual rendered binding and matches it to the saved surface; it passes all
six openings. Earlier successful cases are not repeated to repair the observer.

All three owner revisions/slots, 25 persistent tables/schema and 26 uploads
remain exact. Runtime, tests, permissions, settings and other version services
are unchanged. This qualifies these representative desktop asset/entry cases;
it does not qualify reference-laptop hardware, physical touch, cold-server or
large-PDF combinations. The two retained 300 ms reader-paint misses remain open.

## Offscreen slide rendering

The native twenty-set check reproduced eager painting of all twenty slide sets,
including eighteen outside the desktop viewport. Inline vector/text slides now
defer painting until they enter the viewport or receive keyboard focus. Their
canvas dimensions and both overlay buttons are present immediately. Authorization,
the exact saved snapshot and the existing batched read remain unchanged.

| Native check | Result |
| --- | --- |
| Desktop, 1280 × 800 | Two sets painted initially; no offscreen sets painted |
| Narrow viewport, 390 × 844 | Three sets painted initially; no offscreen sets painted |
| Traversal | All twenty sets painted correctly when visited, at both widths |
| Layout and controls | Original dimensions and both buttons retained on all twenty hosts |
| Browser tasks | No task of 50 ms or longer reported in either positive traversal |
| Observer control | A deliberate 240 ms page-timer task was detected and correctly exceeds the 200 ms budget |
| Keyboard and page-print preparation | Focus starts the selected slide synchronously; `beforeprint` prepares every pending vector slide |
| Full-size Print preparation | Exact selected owner/revision, complete 400 × 300 image, text and colored layer verified |

The existing benchmark's PERF-6 section now checks that offscreen canvases are
unpainted, visits each host, and then retains its all-twenty-painted assertion
before reading task entries. Waiting for all offscreen slides to paint without
visiting them would contradict deferral. The broader write benchmark was not
run against ordinary content for this correction.

The scheduling change is limited to ordinary inline slides without image or
custom SVG layers. Image/PDF sources and slides containing those asynchronous
assets keep their existing eager preparation. Dedicated history/diff views,
full-size viewing and export preparation keep their existing rendering paths.
Missing or failed viewport observers fall back to immediate painting. Disposal
cancels pending callbacks and releases an activated renderer once.

These results qualify the recorded twenty-slide case. They do not close all-media
PERF-6, large-PDF or reference-device qualification. Full-size Print was exercised
through actual composition; only the final print transport was intercepted.
Physical printing and the operating-system dialog remain outside this result.

The affected first-visit reader check also retained over-budget samples. One
candidate run measured 346.1, 279.8, 286.1, 306.1 and 291.0 ms; the prior-code
comparison measured 284.1–299.7 ms, and the restored candidate measured
280.0–346.6 ms. These serial observations do not establish whether the outliers
are caused by the change. Image and dedicated-history rendering retain the
original direct call in the final dispatch. First-visit PERF-2 remains unqualified;
none of these slower observations or the 300 ms target was removed.

### Cache-preserving reader measurement

The October 24 follow-up found measurement overhead in the native-reader test.
Playwright routing disables HTTP caching: every intercepted visit downloaded
the same source image twice. Five counterbalanced ordinary-browser visits took
261.4–287.1 ms (median 270.7 ms), with one image transfer each; intercepted
visits took 291.2–302.8 ms (median 295.0 ms), with two transfers each. These are
separate observations on unchanged application code, not a product speedup.
The original routed run's 288.6–364.5 ms samples remain retained.

The maintained Chromium benchmark now admits page requests through native
Fetch interception without changing cache settings. It retains exact-origin
GET-only admission before navigation, blocks service workers and rejects
unexpected pages, frames or workers. It is a single-page image benchmark;
other execution targets require their own admission before extending its scope.
All existing fixture, identity, pixel, sample and 300 ms checks remain.

A second counterbalanced comparison measured 265.0–275.2 ms with the native
guard and one image transfer, versus 274.2–290.2 ms with Playwright routing
and two transfers. Live loopback controls prove same-origin GET and cache reuse,
refuse POST and foreign/redirected origins before server receipt, and force a
second transfer when caching is deliberately disabled. Copied-source controls
also fail when method admission is removed or caching is disabled.

The corrected maintained test passed five fresh-browser contexts at 285.6,
295.5, 273.3, 269.9 and 268.7 ms, each with one source-image transfer and no
guard violations. Its server was warmed separately. This qualifies the recorded
desktop/warm-server case only; cold-server and reference-laptop acceptance remain
open. A failed attempt to restore caching through an additional CDP session did
not remove duplicate transfers and was not adopted. No application runtime,
permissions, quota, source selection, UI or performance target changed.
