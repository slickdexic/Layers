# 8080 startup latency and accessibility repair · December 28, 2026

**PERF-0/1/2/3, OPS-1–4, DATA-1, FEAT-4, UI-3/4/8/10.** The owner requested
work on the server-side startup delay and accessibility after the
[December 27 viewport and compatibility qualification](READER_VIEWPORT_COMPATIBILITY_2026_12_27.md).
The owner approved the [keyboard and reader focus behavior](STARTUP_ACCESSIBILITY_BEHAVIOUR_BRIEF_2026_12_28.md).
This is a continuation of the current local integration checkpoint
`d7284db01ee46657efb1fadb040eee7a83e15f3a`.

## Startup investigation

The maintained 8080 wiki directly mounts the development extension source
on MediaWiki 1.45.3. The previous server profiling identified significant
ResourceLoader version hashing over the host filesystem and plain PHP/core
response costs. The stock startup manifest needs the version hashes of
all eligible registered modules. ResourceLoader caches file content hashes
by path and modification time. Its filesystem change detection remains
necessary for correct development deployments and cache invalidation.
[MediaWiki ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture)
· [MediaWiki object cache](https://www.mediawiki.org/wiki/Manual:Object_cache).

Fresh sequential, proxy-free IPv4 HTTP measurements used actual default
minification, three rounds, no user writes and the existing root. Median
time to first byte before tuning follows. A diagnostic StartupModule
`debug=true` request uses different JavaScript and hash/cache behavior; it
is evidence about the path rather than a substitute for production-mode
measurements.

| Root request | Median first-byte ms before |
| --- | ---: |
| Static mediawiki SVG | 7.4 |
| Core siteinfo API | 613.6 |
| Core blank Special page | 1,062.9 |
| Small core module | 558.0 |
| ResourceLoader startup | 5,428.9 |
| Layers history module | 711.4 |
| Layers editor module | 2,139.5 |
| Diagnostic startup debug | 1,263.0 |

The first proxy-free Python `localhost` sample contained an approximately
two-second address-family fallback even for a static asset. It is retained
as a diagnostic only. The corrected IPv4 `curl` probe isolates server/network
response time more accurately. A conditional startup validation still incurs
cost to obtain the current module versions. Do not disable minification,
version hashing, permission checks or native freshness to claim a pass.

A separate temporary aggregate-only Apache web-SAPI diagnostic proved the
existing cache capacity problem. Before adding its probe file, a harmless
canary returned HTTP 403 from the host and exact HTTP 200 via container
loopback. The probe emitted aggregate metrics only and was removed. The
128 MiB opcode cache was full with only 4,672 bytes free, the 8 MiB interned
string buffer had 24 bytes free, and 4,046 PHP scripts were cached. The
historical opcode-cache hit rate was 92.7%. APCu had approximately 8.3 MiB
free of 32 MiB and recorded 21 expunges. The cache shortage is a separate
observed server defect from the version-hash filesystem overhead.

MediaWiki's actual `MainCacheType` is `CACHE_NONE`. Message, parser and session
cache defaults resolve to database-backed stores, so the PHP-local cache
capacity change does not replace persisted session storage. The existing
single web service has no explicit container memory limit, and measured VM
and host available memory support a bounded increase. The operator-only
experiment targets OPcache 256 MiB, interned strings 32 MiB, 16,000 accelerated
files and APCu 96 MiB. Timestamp validation and revalidation, MediaWiki
configuration, database, source mount and normal caching contracts stay
the same. This is local development configuration; deployed Layers has no
PHP cache size or local container runtime dependency. [MediaWiki performance
tuning](https://www.mediawiki.org/wiki/Manual:Performance_tuning).

## Reproduced accessibility findings

The actual installed legacy image at synthetic page 282/revision 2987 and
controlled Chromium fixtures expose nested focusable Edit/View actions inside
a native link. The browser accessibility tree then names the link with the
image name plus toolbar text, and a separate unnamed synthetic host is a
redundant tab stop. A controlled rendered page-owned native rendition
reproduces the same structure. The native HTML anchor content model excludes
interactive descendants. Both exact standard and browser semantics matter;
axe's nested-interactive rule did not report this particular link case.
[HTML anchor element](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-a-element).
The actual installed full-size viewer also loses active focus to the document
body when a focused pan button reaches an extent and becomes disabled.
Existing Escape focus return and 18 forward/reverse Tab presses passed,
both themes had zero axe findings, and source revision/slot witnesses
were unchanged. Previously documented slide/PDF fixture IDs no longer
matched the expected pages, so those checks await verified current fixtures.

An independent real Chromium offline test with actual classic editor
scripts and keyboard events confirmed that a focused row's Delete/Backspace
can open that row's existing confirmation and separately delete a selected
different layer with no confirmation. Focused row V/L can also switch tools
and deselect an unrelated layer. A native properties select loses its native
type-ahead to the tool shortcuts; rename Home/End/arrows can leave its
editable field and commit prematurely. The global Delete and Escape paths
can run twice (including after angle cancellation); composition and Alt-key
sequences can trigger unintended tool shortcuts. This is a DATA-1 reliability
issue as well as keyboard accessibility. The previous keyboard brief already
protects these controls, and the owner approved the focused command ownership
and native reader focus repairs on December 28.

Evidence is retained under the private task directory
`tmp/startup-accessibility-20261228/`: `server-web-cache-profile.json`,
`ipv4-http-before.json`, `reader/live-8080-reader-a11y.json`,
`reader/offline-reader-a11y.json`, and `editor/keyboard-ownership-before.json`.
The desktop automation environment failed initialization for the native
Windows accessibility tool, so actual screen-reader listening and physical
device acceptance remain distinct open gates. Chromium accessibility trees,
keyboard journeys and axe qualify their own scope.

### Operator cache headroom experiment

The existing 8080 publisher verified the current 2,018-file runtime before
an operator-only preparation. A fresh standard backup verified 2,018 code
files, 7,515 media files and all 77 main database tables. The combined Compose
configuration was compared structurally before the change; its only difference
was one read-only PHP ini bind for the existing 8080 service. The operator ini
sets cache capacity alone. The old combined override is retained alongside the
prospective file and exact configuration/hash receipts outside the served
checkout under `testing/layers-8080/cache-tuning-20261228/`. The original
`LocalSettings.php` and image identity are unchanged.

Only the existing 8080 test service was recreated using the normal combined
Compose configuration. Its pre-existing data and extension mounts, ports and
MediaWiki version remain identical. The other four services retain their
original container and image identities. The root API and Special:Version,
all runtime hashes, migration flag, publisher maintenance receipt and zero job
queue matched the integration commit. The preserved before/after counts were
196 pages, 3,058 revisions, 5,843 slots, 725 legacy layer records, 81 uploads,
four surfaces, five layer rows and two fields. CLI inspection confirmed the
intended values and enabled timestamp validation. The live Apache SAPI and
measurement results follow separately.

Internal loopback HTTP with the same Host as the direct IPv4 test confirmed
a genuine server cost: static 0.5 ms, API 576.8 ms, core plain Special page
1,420.9 ms, small core module 522.2 ms, Layers history 679.4 ms, actual startup
5,515.7 ms, and conditional startup 304 at 5,474.4 ms. Diagnostic debug startup
was 1,258.3 ms. A host localhost address-family fallback is separate.

After recreation the actual web-SAPI verified configured sizes and unchanged
`validate_timestamps=1` and `revalidate_freq=60`. OPcache no longer reported
full, interned strings had over 20 MiB available and APCu had nearly 99 MB
available with zero expunges in the post window. The new application cache
headroom is established, but the warm startup bottleneck persists. The first
cold-after-recreation manifest took 18,534 ms (separate from scored warm
values); warm internal startup rounds took 5,585 and 5,573 ms. The conditional
startup median was 5,694 ms. Debug startup remained about 1,305 ms.

| Direct IPv4 median TTFB (ms) | Before | After PHP cache sizing |
| --- | ---: | ---: |
| Static asset | 7.4 | 7.8 |
| Siteinfo API | 613.6 | 601.4 |
| Blank Special page | 1,062.9 | 1,079.6 |
| Small core module | 558.0 | 550.4 |
| Startup manifest | 5,428.9 | 5,602.7 |
| Layers history | 711.4 | 660.2 |
| Layers editor | 2,139.5 | 2,124.7 |
| Debug startup control | 1,263.0 | 1,270.5 |

The evidence supports retaining memory headroom against code cache saturation;
it does not establish a warm-startup improvement from this change. The
internal plain-page median fell from 1,420.9 to 1,047 ms but direct host
plain-page timing did not reproduce that difference. General small shifts
are not sufficient to attribute a speed gain. A startup response with
`Cache-Control: public, max-age=300, s-maxage=300` is explicitly designed by
MediaWiki for ordinary shared HTTP caching and conditional revalidation.
Any bounded local experiment must honor those semantics, preserve authorization
and query distinctions, and verify current deployment freshness.
[MediaWiki startup caching](https://www.mediawiki.org/wiki/ResourceLoader/Architecture#Startup_offline_cache)
· [Apache HTTP cache](https://httpd.apache.org/docs/2.4/mod/mod_cache.html).

The exact prior guarded 8080 native owner fixture (page 282, revision 2987,
100 layers, opaque pixel `[216,25,171,255]` at 50,50) was replayed in Chromium
145.0.7632.6. The five fresh scored context image-to-paint timings were
8,771.2, 9,194.4, 8,469.0, 8,563.8 and 8,221.0 ms (median 8,563.8). All six
visits including the warm-up verified exact native revision/pixel and network
admission without browser errors. None of the scored visits met the unchanged
300 ms target. The preceding median was 8,069.7 ms; elapsed-date/host load and
candidate differences prevent attributing the timing change to cache capacity.
Startup median was 5,646.1 ms (previously 5,245.9); combined resource module
2,652.7 ms (previously 2,526.1); authorized API read 693.5 ms (previously 717.5).

An isolated native `FileContentsHasher` control selected 120 of 266 tracked
ResourceLoader JS/CSS paths (4,504,757 bytes). It compared the actual mount
with byte-identical temporary local copies in the same container, using the
same core implementation and CLI APCu process. All individual SHA-256
witnesses and the stock combined hash matched. The temporary copies were
removed and the current editor's source mount was preserved.

| Measurement | Existing mounted paths | Identical local paths |
| --- | ---: | ---: |
| Cold combined native hash | 1,049.76 ms | 7.98 ms |
| Warm combined native hash (median) | 273.324 ms | 0.590 ms |
| Modification-time lookup alone (median) | 276.492 ms | 0.359 ms |

The approximately 463-fold warm-hash and 770-fold timestamp lookup ratios
isolate the filesystem overhead on identical content. The charter's reference
configuration specifies local-disk files. The 8080 owner's live source mount
remains required, so a relocation or different installation is outside this
repair. Container-local 8082 has already shown a 291.1 ms median on its own
preserved fixture. The native filesystem and exact browser receipts include
`native-filehash-filesystem-comparison.json` and the guarded native reader report.
[Docker Desktop WSL best practices](https://docs.docker.com/desktop/features/wsl/best-practices/).

### Scoped HTTP cache feasibility

The installed Apache 2.4.67 includes the unloaded standard cache and shared
object-cache modules. Actual Chromium requests the canonical startup manifest
at `load.php?lang=en&modules=startup&only=scripts&raw=1&skin=vector`.
The considered 30-second operator-only trial needed exact request-specific
admission and full normal-handler authorization. A private temporary syntax
check found that Apache rejects `CacheEnable` in `<If>`; `CacheDisable` is
also unsupported in that context. The `no-cache` environment variable controls
whether a response may be stored, while an existing stored response may be
served. An exact-credential exclusion therefore cannot be established by
that simple directive combination. A general cache of `load.php` or an
internal rewrite alias was not installed. The origin retains stock startup
version and permission semantics. The separately retained performance evidence
dossier documents the trial requirements and alternatives. [Apache caching
reference](https://httpd.apache.org/docs/2.4/mod/mod_cache.html) ·
[Apache no-cache environment behavior](https://httpd.apache.org/docs/2.4/env.html#no-cache).

Relocating the live checkout onto a Linux-native filesystem could address the
measured metadata cost but requires a separate approved development-environment
arrangement that preserves the owner's editable workspace, exact integration
branch and publisher. The existing direct-mounted 8080 arrangement remains in
its declared scope. The reference-performance threshold stays unchanged.

## Approved editor repair and regression coverage

The editor now recognizes an event already handled by the local row or
another active control, native editing/select contexts and IME/AltGraph
composition before performing global actions. The toolbar retains its
original tool/group/zoom actions. EventManager is the sole document-level
owner for Delete/Backspace and Escape, including exact angle cancellation,
Pointer transition and the different legacy/page-owned close paths. Local
row Delete/Backspace retains its focused-layer confirmation, V and L remain
row actions, and rename navigation keys remain within the native edit. The
existing intentional arrow-based transforms, browser shortcuts, modal
commands, Undo/Redo and native clipboard paths stay available.

Seven affected JavaScript suites passed 668 tests. Source ESLint passed.
A 19-case real Chromium isolated probe using the actual classic scripts
verified the previous failures and the corrected command event order,
including wrong-layer deletion/confirmation, visibility/lock, global single
deletion, angle cancellation, legacy/page-owned Escape, native select
option choice and editable name caret keys. Explicit modifier and composition
regressions also verify that AltGraph/Alt-letter cannot initiate editor
Save, Delete, Undo/Redo, Duplicate or tool selection while intended
Alt-arrow transforms remain covered. The guarded offline probe had no
browser errors, and it performed no wiki writes. Its before/after result
files and reproducible probe are retained under the private task editor
evidence directory.

### Owner's NVMe reference suggestion and direct Windows control

The owner noted that the existing source mount is on an external USB drive
and suggested considering a C: NVMe reference environment, including a
native Windows installation or a Docker installation without the present
storage arrangement. The same 120 public, byte-identical source files were
then compared directly in host PHP 8.4.11 CLI, using the original F: checkout
and a temporary C: copy. All 4,504,757 bytes matched. One priming pair and
ten alternating warm pairs measured the operations. No OS cache was flushed;
the result is a warm small-file experiment, not a disk-throughput or full
MediaWiki benchmark. Generated C: files were removed.

| Host PHP median operation | F: original | C: temporary copy |
| --- | ---: | ---: |
| Modification-time lookup | 8.5815 ms | 13.25995 ms |
| SHA-256 content reads | 18.0004 ms | 22.6026 ms |

Both native Windows metadata times were far smaller than the 276.492 ms
through the mounted Linux 9p path, which isolated the shared-filesystem
metadata overhead. The same-container Linux-local 0.359 ms control was much
faster again. The warm host test is insufficient to rank the raw USB and
NVMe drives; cached data, filesystem metadata and test conditions differ.
It supports testing a MediaWiki 1.45.3 reference installation whose code and
synthetic data are on Linux-local storage backed by C:, with production-like
caches, preserving the direct-mounted 8080 wiki and the existing version
lanes. Native Windows is a separate possible reference arrangement requiring
a compatible web/PHP/database stack and media handlers. The project rules
require owner authorization before a new maintained installation or port;
no additional wiki was created by this control. The exact paired evidence is
`tmp/startup-accessibility-20261228/host-c-vs-f-filehash.json`.

The owner chose the reference-storage investigation and subsequently explicitly approved one maintained C:-backed local
reference wiki on a separate port, with only synthetic data. The reference
lane is a distinct development qualification arrangement, with no source
bind on the Windows mount, and no change to 8080, 8081 or 8082. The exact
MediaWiki 1.45.3 reference package, PHP/database/cache configuration, target
fixture, host storage placement and measured outcome must be verified before
claiming PERF-2 reference acceptance.

The reference provisioning preflight confirmed Docker Desktop's active WSL2
virtual disk under the C: NVMe SSD, overlay filesystem inside the Linux VM,
and available loopback port 8083. The reference plan uses the official local
MediaWiki 1.45.3 image and its supported SQLite database, a dedicated persistent
Linux-local named volume and a verified installed source-only package. The
native read-only benchmark explicitly admits this one new maintained localhost
lane and refuses to classify 8082 or 8083 as disposable. All normal target
identity and same-origin GET-only checks remain. The test fixture uses an
independently generated synthetic original and deterministic 100 layers;
record differences from the 8080 MySQL/configuration/modules instead of
assuming direct cross-lane equivalence.

## Approved viewer repair and regression coverage

The media renderer keeps its original link target and visual geometry while
providing separate authorized toolbar controls. Simple native links retain
the existing positioned renderer host, with the original link moved around
only its media node. Complex or multiple-content anchors remain untouched;
their independently positioned actions share one bounded scroll/resize
observer lifecycle and batch geometry reads before styling. The link's
original accessible name is retained even when an authorized composite
hides the original background; authored link labels take precedence. The
owned link label/class and owned action containers are removed safely on
teardown. If a captured external media occurrence is removed or replaced,
its action admission and asynchronous callbacks are rechecked and stale
controls are retired. Existing native PDF click intent and modified link
clicks, exact-source authorization, `noedit`, overlay dismissal and layer
link targets remain protected. The existing pan controls transfer keyboard
focus only when the currently focused button reaches its disabled boundary.

Eleven affected suites passed 596 tests; targeted ESLint and stylelint passed.
Chromium actual-script controls checked exact unchanged 320 × 200 image and
canvas bounds, the original destination and image-link name, separately
reachable Edit layers and View full size, no unnamed duplicate host stop,
reverse Tab reveal, Escape return and zero scoped axe findings. The hidden
background control retained the original media name and hit target without
altering painted content. Mixed-content external toolbar positions matched
the associated media within one CSS pixel after scroll and resize; captions
and neighboring media remained intact, and independent layer links retained
authorized names and destinations. Their owned action hosts were removed
independently during teardown. A detached-image regression refuses stale Edit
and View while preserving an author replacement. The pan limit focus reached
the opposite enabled direction and Tab stayed inside the full-size dialog.
The browser test evidence lives in the task reader directory. Manual
screen-reader and physical device gates remain separate.

The reader-focus and editor command replay before the additional visible-list repair passed **20,378 JavaScript tests in 378
suites**, with 93.77% statement, 87.28% branch, 94.88% function and 95.05%
line coverage. All 249 registered JavaScript sources passed the installed
MediaWiki 1.45.3 minifier and syntax parser. Grunt ESLint passed with five
pre-existing warnings, all 18 stylelint sources passed and localization
validation completed. TypeScript, message wiring, supported-version/static
compatibility, shipped assets, state keys, filename ownership, reviewed
handwritten source and raw module size checks passed. No PHP runtime file
changed; the preceding PHP/native qualification retains its existing exact
backend scope. Actual installed browser execution and the newly approved
reference measurements are recorded separately after integration.

## Additional approved visible-list keyboard repair

The actual LayerItemEvents, LayerListRenderer and VirtualLayerList classes
reproduced another UI-3 defect. When raw order contains a hidden child of a
collapsed folder between two shown rows, Up/Down can stop on the currently
focused row. Searching two matches with unmatched rows between or outside
the results similarly prevents appropriate Up/Down/Home/End focus. A
100-layer virtual list initially rendered 14 rows; End from its first row
stayed there. The existing renderer's explicit reveal operation correctly
mounted row 99, but Home from that row remained stuck. Actual grab-area
ArrowDown dispatched a single reorder callback and retains that meaning.
The owner approved the focused repair in the
[filtered and virtual navigation brief](LAYER_LIST_FILTER_KEYBOARD_BEHAVIOUR_BRIEF_2026_12_28.md).
The visible navigation sequence and raw stack-reorder behavior are separate.
Evidence `editor/layer-navigation-before.json` retains the negative controls.

The corrected layer-item controller receives the existing raw layer source
and the visible navigation sequence separately. For a row beyond the visible
DOM window, it reuses `LayerListRenderer.findLayerRow(id, true)` to reveal and
focus the existing row. The fallback panel uses the same visible sequence
and reveal path; grab-area arrow commands retain the real stack operation.
The final editor targeted selection passed 741 tests in nine suites, with
source ESLint clean. Real Chromium actual-renderer controls showed collapsed
folder Down to the following visible row and Up back, filtered A to B/End and
B to A/Home, and 100 virtual rows End from L0 to L99 (nine mounted rows,
scroll position 4,224) then Home to L0 (14 mounted rows, scroll position zero).
The grab reorder callback occurred exactly once as before. There were no
browser errors or network requests in the isolated positive control. The
five changed editor runtime files together reduce seven handwritten source
lines compared with the preceding integration checkpoint. Evidence
`editor/layer-navigation-after.json` retains the positive controls.

The exact integrated candidate, including the final visible-list repair and
8083 maintained target guard, passed **20,382 JavaScript tests in 378 suites**
with 93.76% statement, 87.28% branch, 94.87% function and 95.05% line coverage.
All 249 registered source files again passed the installed 1.45.3 default
minifier and syntax parser. Grunt passed, retaining the five prior lint
warnings; stylelint and localization passed. Handwritten source now measures
124,425 lines within the reviewed 124,450 total. The raw editor module is
2,338.0 KB, reader core 223.6 KB and reader styles 19.3 KB within their
explicit reviewed limits. PHP runtime files are unchanged. The exact
installed browser and reference performance checks will complete after the
local publisher handoff.

## Corrected local integration deployment

The reviewed commit is `4dcb484d0a25a70ddfb4e2b71c0e43ea2be83dae`, Layers
2.0.0-alpha.1. An independent public-file package contains 3,185 files with
SHA-256 `d17390fa3cfec145ec8766519b8573e92e3233e4b35ae1061d2a9dd21c0e7652`.
The canonical worktree remained clean after committing the verified 36 paths.
Its documentation inventory check passed 279 maintained/policy documents
and 53 historical records. No public release or remote push was made.

The standard local publisher used the preserved verified backup and updated
only the ten changed runtime files. It completed schema, link refresh,
queued jobs, the Layers search reindex and the final job drain on the existing
8080 root. Maintenance receipt `run-4dcb484d0a25-1798484368601783400` records
the unchanged before/after counts (196 pages, 3,058 revisions, 5,843 slots,
725 legacy layers, 81 uploads, four surfaces, five layer rows, two fields).
The running 1.45.3 MediaWiki root API, full integration and mounted Git SHA,
Special:Version, all 2,018 runtime hashes, completed migration and maintenance
receipt match. Editing is enabled and jobs are zero. The operator PHP memory
headroom remains in the existing combined Compose configuration.

### Installed reader accessibility on 8080

Guarded Chromium checked the exact installed commit at the actual root. The
current synthetic image owner page 282/revision 2987 and group acceptance
page 277/revision 2898 supplied the image, PDF and slide cases. The prior
expected slide host on page 228 no longer mounted for the current fixture;
that attempt was retained and the actual existing group-slide was qualified
instead. The reader AX snapshots returned original native-link names and
independent authorized overlay controls without nested interactive/tabindex
descendants. Layer text appeared in the accessibility tree, including the
slide's “Move, rotate and scale together” text. In both themes, all three
full-size modal scopes had zero axe violations; 18 forward and reverse
Tab presses stayed inside. Escape restored the invoking View full size action,
and the reverse focus journey reentered the authorized toolbar. Panning to
an extent focused the opposite direction. On the native PDF, navigation
advanced Page 1 / 11 to Page 2 / 11; the counter kept its status role, Next
page retained focus, and the original page's text node detached. Page 2 has
no saved eligible Layer text, so no stale group was announced. Guarded reads
caused no browser/request errors and before/after page/revision/slot SHA
witnesses matched exactly. Screens and receipts in the private reader test
evidence include `postinstall-8080-reader-a11y.json` and
`postinstall-8080-slide-a11y.json` plus article/light/dark viewer captures.

### Actual editor integration discovery · follow-up

The guarded real 8080 editor on exact page 282/revision 2987 and the existing
100-layer layer set initially failed the End-to-last-layer journey even after
the visible sequence/reveal repair passed its controlled browser cases.
The actual `VirtualLayerList` chose `.layers-panel`, whose client and scroll
height both measured 620 px and whose scroll position could not change.
The real `.layers-list` is itself scrollable by its existing CSS. The renderer's
scroll-container discovery started at that list and skipped it before
checking overflow on the parent. The direct renderer reveal likewise failed
to mount the last row. This is an integration defect in virtual scrolling,
not a keyboard-label or timing assumption. Both negative real-browser
attempts retained exact saved page/revision/slot witnesses and zero network
or page errors. The correction to use the first actual scrollable element,
including the list itself, is within the owner-approved virtual keyboard
navigation brief. Its successor integration and actual repeat are recorded
separately.

An actual repository CSS browser control with the existing nested panels and
100 visible layers reproduced the original wrong-parent path. The corrected
`LayerListRenderer` tests the list element before walking ancestors, leaving
the explicitly supplied scroll-container option unchanged. End then reveals
and focuses L99 with 11 mounted rows and actual internal scroll position
4,146, while the outer panel's scroll position stays zero. Home returns
focus to L0 with internal scroll zero and 16 mounted rows. Actual row height
was 42 px; the documented overscan handles this fixture's CSS layout. Five
focused suites passed 347 tests, including two renderer regression tests,
and source ESLint passed. This is a one-function runtime correction with no
additional handwritten lines and a slight raw-source size reduction.

The initial exact 4dcb package also installed on the new approved reference
lane before this real-editor discovery. Native stock install, fresh empty
page-history migration, deterministic 800 × 600 image/100-layer Save,
search reindex and queue drain passed. The existing services were preserved.
Reference original image bytes matched the independent generator, the
authorized synthetic binding read matched the exact source and layers and
both SQLite queues drained. The core/source filesystem is overlayfs and the
persistent SQLite/upload/cache volume is Linux-local on the verified C:-backed
Docker VHD. The fixture has three pages, four native revisions, one original
upload and two test/core users. All 3,185 package bytes and file modes passed
inspection. The operator guard refused harmless development-path and uploaded
PHP requests; the private-data path remained outside the public document root.
The initial package and synthetic database backup were retained. The final
reference score waits for the corrected successor so both the main wiki and
reference lane use the same reviewed code.

The exact scroll-container successor full replay passed **20,384 JavaScript
cases in 378 suites**, with 93.78% statement, 87.31% branch, 94.91% function
and 95.07% line coverage. All 249 native-minified registered sources parsed.
The changed source/test ESLint, handwritten growth and raw bundle budgets
passed; the editor raw module measures 2,337.9 KB within the 2,338 KB reviewed
allowance. No PHP, schema or public release change is part of this successor.
A fresh standard 8080 backup was verified before the next publisher update,
including all 77 main SQL tables, 2,018 code files and 7,515 media files.

### Corrected successor installation and real editor replay

The virtual-scrolling local integration checkpoint is
`d037314da42b01a46de4baf962d16de169add6cd`, package SHA-256
`a82d2e474394126ae5c69910e43c81895f690c980913e6b1edd1616ac8c40dc9`
(3,185 public files). The 8080 publisher updated the single changed runtime
file, verified all 2,018 mounted files and completed schema, links, job
drain, search and final job drain. Receipt
`run-d037314da42b-1798485103557252700` records the unchanged eight content
counts from the preceding integration and complete migration. Root API,
Git HEAD and Special:Version match the installed successor.

The actual guarded 8080 editor replay then passed on the existing synthetic
page 282/revision 2987, surface `performance-image`, with exactly 100 layers.
End focused the last layer immediately (11 rendered rows); Home returned to
the first (16 rows). The focus-only trip preserved selection, shape order
and dirty state. Delete and Backspace each opened a single confirmation for
the focused layer even with another layer selected; Cancel preserved both.
V and L acted on the focused row alone, keeping Pointer, selection and focus;
Undo and Redo restored visibility. Native Blend type-ahead selected Color
Dodge. Name editing kept Home, End and the arrows in the native field and
Escape restored the name. The first Escape with a drawing tool active
restored Pointer; a subsequent Escape opened the unsaved decision. Cancel
kept the editor open and explicit Discard closed it. Both saved main and
layers slot SHA-1/SHA-256 and the owning revision matched before/after.
The light and dark editor screenshots and guarded receipt remain in private
`editor/installed-editor-keyboard/` evidence. No request guard or browser
errors were recorded. Filter-aware navigation is separately covered by the
isolated browser and Jest witnesses.

The installed successor reader also passed the 20-card, 100-layer-per-card
guarded DOM-only fixture using the live default-minified `ext.layers` module.
Three visible cards requested and painted layers initially; one offscreen
keyboard focus raised the count to four, scroll to seven and print admission
to all 20. No duplicate requests occurred and peak concurrency stayed at
five. The exact painted pixel `[216,52,52,255]` matched. The first native image
link retained its original `href`; its independent View full size button was
outside the link and received the next Tab focus. No browser errors or long
tasks were recorded. Synthetic response latency was 30 ms; this validates
client admission and focus rather than database or production paint speed.
No wiki writes were admitted.

The actual 8080 live minified ResourceLoader syntax check passed all 25
modules. Owner-only, legacy-only and mixed Layers reader dependency closures
transferred 109,676, 107,961 and 132,660 compressed bytes respectively,
each within the 150 KiB budget. Harmless HTTP canaries in `tmp/`,
`acceptance/` and `.git/` were all denied (403) and removed.

The editor's light axe run reported zero violations. An immediate dark theme
switch reported a transient Presets label contrast issue, which an independent
offline exact-style Chromium measurement confirmed. Settled dark has 12.32:1
contrast and no axe violations in that control, but switching drops to 1.12:1
because the text changes immediately and the background interpolates for
100 ms. The owner approved the [immediate theme contrast correction](PRESET_THEME_CONTRAST_BEHAVIOUR_BRIEF_2026_12_28.md).

The separate Presets dropdown inspection found that the current native Tab
journey skips both built-in and custom Apply rows, then lands on the custom
Default button. Arrow Down does not move from the disclosure trigger. Escape
also invokes editor cancellation. The actual dropdown's listbox includes
unnamed/nested interactive items (one critical and two serious axe findings).
An isolated reproduction used actual editor sources, admitted no network or
persistent changes and observed zero page errors. The proposed
[Presets dropdown keyboard and focus repair](PRESET_DROPDOWN_KEYBOARD_BEHAVIOUR_BRIEF_2026_12_28.md)
preserves every existing action with independent native keyboard controls.

### NVMe reference package and native startup measurements

The authorized synthetic reference uses the exact d037 Layers package and
MediaWiki 1.45.3 in `mediawiki-reference-8083`, bound only to
`127.0.0.1:8083`. The image's SHA-256 is
`508ab87866de3e3dba212aa84dbd83eb4edef1afcd6a9413308f015eb1b26b34`;
all 3,185 public package blobs and modes match. The original local named
volume survived the independently verified successor installation. Both
SQLite queue databases have zero jobs; the three pages, four revisions,
one original upload and two test/core users are unchanged. Root API,
Special:Version, completed page-history migration, links and search were
verified. Harmless development, private-data and uploaded PHP URL canaries
returned 403; required public asset delivery returned 200. The existing
five version/database services retained their original identities and mounts.

The reference runs locally in the Docker data VHD on the C: NVMe drive,
without a Windows source bind. The guarded web-SAPI diagnostics verified
APCu, OPcache capacity and timestamp validation, SQLite-backed native
message, session and parser caches and native ResourceLoader minification.
The reference registers 374 modules versus 436 on the main 8080 installation.
It uses bundled extensions and SQLite instead of 8080's larger extension
set and MariaDB, so the absolute timings compare representative environments,
not a controlled single-variable application benchmark. The identical-file
storage experiment above isolates the Windows shared-mount contribution.

The direct IPv4 HTTP profile returned 200 for all 24 uninstrumented requests.
Median milliseconds to first byte were 6.992 static, 18.423 API, 31.194
BlankPage, 16.416 core script, 75.764 startup, 18.063 Layers history,
64.586 editor and 28.156 debug startup. The first startup visit was 774.21
ms; the next two were 72.012 and 75.764 ms. The first editor visit was
376.097 ms, then 62.09 and 64.586 ms. No private content was cloned and no
new HTTP intermediary cache was deployed.

The first independent native pixel smoke timed out because its observer wrongly
expected the original image element to remain attached after the reader
finished replacing it with the rendered presentation. The retained diagnostic
showed an 800 × 600 canvas with the expected pixel, 100 loaded layers, native
HTTP 200 responses and no browser errors. Correcting only the private observer
to capture the original at its load event verified the source pixel
`[215,220,226,255]`, overlay pixel `[216,25,171,255]`, exact 800 × 600
dimensions and the authorized API read. The original timeout and diagnostic
are retained. The shipped scored test was used without changes.

The exact native 100-layer test passed (Chromium 145.0.7632.6) on the maintained
root, owning page 3/revision 4, in six fresh contexts. Warm-up image-to-paint
was 255.8 ms. The five scored times were 257.9, 266.6, 262.7, 276.6 and
285.5 ms, median **266.6 ms**, five of five within the 300 ms charter
threshold. All required pixel, revision and request guards passed; no errors
were recorded. Browser startup first-byte median was 105.2 ms, combined
history 104.5 ms and authorized `layersread` 30.7 ms.

| Measurement | Mounted 8080 | NVMe reference 8083 |
| --- | ---: | ---: |
| Three-round startup direct IPv4 median TTFB | 5,602.7 ms | 75.8 ms |
| Native 100-layer image-to-paint median | 8,563.8 ms | 266.6 ms |
| Correct native scored visits within 300 ms | 0/5 | 5/5 |

This closes the warm-server PERF-2 native image reference gate for the
verified d037 package and synthetic reference fixture. It leaves mounted
8080 timings, the remaining broader reader, save, physical device and
manual screen-reader qualification as separate recorded gates. The first
reference startup after replacement and the independently registered module
inventories are retained to keep the comparison honest.

### Approved Presets follow-up

The owner subsequently approved both the immediate contrast correction and
the independent keyboard/focus design. The corrected trigger switches text
and background simultaneously, holding 12.32:1 from the first dark frame
and 15.30:1 when returning to light while retaining the border transition.
The separate dialog audit reproduced Enter on a focused Cancel button in
the shared native text prompt resolving its value as if confirmed. The
prompt now submits on Enter from its input only, lets both native buttons
activate normally, ignores composition, and exposes the existing prompt
text as its input name. This preserves the intended Save, Cancel and Rename
decisions.

Preset application and management now use named native buttons in a labelled
region and list, with a single local keyboard owner. Default and Delete
remain independent actions, with visible 24 × 24 px hit targets and
theme-aware focus outlines; the ordinary list and status of the default
preset are exposed without nested listbox options. Focus is restored to the
surviving action or Apply row when a management operation refreshes the
list; dialog Cancel restores the invoking control. Escape closes the
disclosure first. The compact-toolbar audit caught clipping of the prior
absolute-positioned popup when toolbar overflow became scrollable. The
existing Arrange-style fixed-position approach keeps the Presets popup
in its original DOM tab order, repositions it on viewport/ancestor scroll,
fits above or below the trigger and keeps the focused row visible without
scrolling the editor.

The corrected offline Chromium replay independently passed 17 real-manager,
storage, shared-dialog and global-keyboard checkpoints. Light/night and
RTL/LTR scoped axe checks had zero findings, including the visible focus
and target-size repairs. At 768 × 420 and 420 × 300, both directions positioned
correctly, scrolling all the way to the final preset, maintaining focus and
viewport bounds during resize and moving the popup by the exact 12 px
ancestor-scroll delta. Forced-color focus remained visible. No page errors
or network requests occurred. The private `reader/preset-independent-*`
receipts and screenshots record these cases. The focused Jest selection
passed 322 cases in four suites, and JS/CSS lint passed. Source review
measured 124,578 handwritten lines and 2,345.6 KB raw editor code; the
bounded allowances of 124,590 lines and 2,346 KB cover only this approved
editor repair. Reader size and timing thresholds remain intact.

The complete successor replay passed 20,392 JavaScript cases in 378 suites,
with 93.78% statement, 87.32% branch, 94.92% function and 95.07% line
coverage. All 249 registered sources passed the installed native 1.45.3
minifier/parser. Full Grunt passed with the five previously recorded lint
warnings, style checks and localization. The parallel replay passed but
reported a worker shutdown warning; the two changed Jest suites passed the
subsequent serial open-handle check (187 cases, no reported handles). The
serial complete replay also passed all 20,392 cases in 378 suites, with
identical coverage and no worker shutdown or reported open-handle warning.

### Presets successor deployment

The approved local successor is `8df67d74d8020d4198a286d89bf0c98fa9f860d5`,
with 3,187 reviewed public files, package SHA-256
`2ed340437afeacf8b57965117cbddbd0cec32530a3cb953271d1108f387ad5ed`.
The canonical integration checks passed 281 maintained/policy documents
and 53 historical records. The verified standard 8080 backup contains
2,018 code files, 7,515 media files, 77 SQL tables and a complete
2,023,647,481-byte uncompressed database dump, SHA-256
`871e425a669d5bf69126b6149f95150f7a7ea5f1326b363d0a84491289ec9c4b`.
No public release or remote publication occurred.

The local publisher updated only the three changed editor runtime files.
Receipt `run-8df67d74d802-1798486519991788600` records completed schema,
links, search and both job drains, with the same eight main wiki content
counts. The 8080 live SHA and root API, Special:Version, all 2,018 files,
migration and maintenance receipt match. Jobs are zero.

The same 3,187 package bytes and modes were independently verified on the
8083 maintained root, image SHA-256
`bd4df0ad1208673b21da045037f6845ceba373f14c3e312233e59fd144ffa2ce`.
The reference snapshot integrity check and native maintenance passed. Its
original synthetic volume, page 3/revision 4, image bytes and 100 layers
are unchanged, both queues drained, and harmless privacy/upload canaries
returned 403. The required public asset returned exact bytes. Aggregate
cache diagnostics again confirmed timestamp validation and the intended
APCu/OPcache and native database caches. The installed reference and 8080
retain their separate source/storage layouts. Existing version services and
their ports remain unchanged.

The guarded installed successor editor passed on the actual 8080 synthetic
page 282/revision 2987, including all 100 native saved layers. The disclosure
consumed Delete, Backspace, V, Ctrl+S and its first Escape. Keyboard Apply of
Highlight set the rectangle creation style to `#ffff00`; no saved layer was
edited. Tab reached the synthetic custom Default, Delete and Save actions;
Delete Escape and Save Cancel by Enter restored their invoking controls.
The synthetic preset remained byte-identical with zero preset writes, and
both stored main and layers SHA witnesses remained equal. Closing retained
the clean author state. All browser and guarded request error lists were
empty. Scoped installed light → dark → light axe checks returned zero
findings; contrast was 15.30:1 in light and 12.32:1 in dark including the
immediate, first-frame, 25 ms and settled samples. Screens and receipt are
in `editor/installed-preset-accessibility/` private evidence.

All 25 live default-minified ResourceLoader modules passed syntax validation
against the final 8080 root. Harmless private-path markers in `tmp/`,
`acceptance/` and `.git/` returned 403 and were removed. The earlier d037
installed native reader and 20-card viewport tests cover source-identical
reader modules in this successor. The new reference score separately
exercises the final exact package and its manifest.

Independent final `testing/layers-8080/verify.py` after installed editor and
HTTP checks returned MediaWiki 1.45.3, Layers 2.0.0-alpha.1, exact
`8df67d74d8020d4198a286d89bf0c98fa9f860d5` at the main root and in the
mounted checkout, 2,018 runtime files, zero mismatches, completed migration,
Special:Version and maintenance true, editing enabled, and jobs zero.

### Final reference performance qualification

The exact 8df67 package independently repeated the original native 100-layer
image test on maintained 8083, with the committed harness unchanged, same
Chromium 145.0.7632.6, same synthetic page 3/revision 4 and six fresh browser
contexts. Independent source capture again verified original and overlay
800 × 600 dimensions and exact pixels `[215,220,226,255]` and
`[216,25,171,255]` at 50,50, with no errors.

| Native scored visit | d037 reference (ms) | 8df67 reference (ms) |
| --- | ---: | ---: |
| Warm-up (excluded) | 255.8 | 243.3 |
| 1 | 257.9 | 237.6 |
| 2 | 266.6 | 234.5 |
| 3 | 262.7 | 238.0 |
| 4 | 276.6 | 245.1 |
| 5 | 285.5 | 262.2 |
| Median | 266.6 | 238.0 |
| Within 300 ms | 5/5 | 5/5 |

The final unchanged native test passed in 9.3 seconds and reported no
errors. Browser first-byte medians were 96.9 ms startup, 91.1 ms combined
history and 26.1 ms authorized `layersread`. The separate uninstrumented
direct IPv4 profile returned 24/24 HTTP 200, median TTFB (ms) 6.192 static,
17.834 API, 31.056 BlankPage, 15.321 core module, 65.296 startup, 13.723
history, 59.282 editor and 26.631 debug startup. First startup was 843.757 ms;
the two following samples were 65.071 and 65.296 ms. This is a warm-server
native PERF-2 image reference pass for the final reviewed candidate; both
benchmark series remain retained. The improved reference measurements do
not by themselves establish a change in Layers' reader code between these
two editor-only integration checkpoints. The main mounted wiki still has
the separately measured 5.6-second warm startup path.

Post-score witnesses match the final running runtime/image and persistent
volume, three pages, four revisions, one original upload, two test/core
users, the exact synthetic source SHA and 100 layers at page 3/revision 4.
The main and dedicated SQLite job queues remain empty; the other five
existing services retain their identities. The final installed reference
receipts are under the private operator directory
`testing/layers-reference-8083/release-8df67d74d802/`. The earlier d037 evidence
remains in its separate release directory. Production and the existing 8081
and 8082 installations were preserved.
