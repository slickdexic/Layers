# On-demand page-owned viewer qualification · December 29, 2026

PERF-1/2/6, UI-3/4/8/10, SEC-2, DATA-1 and OPS-3/4. The owner approved
[the behavior brief](PAGE_OWNED_VIEWER_ON_DEMAND_BEHAVIOUR_BRIEF_2026_12_29.md)
and requested continuing the native 8084 cold-reader and reliability work.

## Finding and repair

The exact previous build `787c85c0ee8454f24224c8007c8f04a04d77980f`
loaded all full-size viewer JavaScript as a dependency of the page-owned
article and history renderer. Most of these scripts cannot contribute to
initial inline paint. The new `ext.layers.viewer.inline` module carries
ReaderInk, LayerText, ViewerOverlay and a small shared activation coordinator.
The seven full-size viewer scripts retain their existing module name and
are loaded by native ResourceLoader after a deliberate page-owned View.
Existing legacy reader and File page dependency paths remain eager. The
inline rendering, styles, messages, independent native image link and
Layer actions remain available immediately on reader readiness. Edit
retains its existing route. A delayed comparison read now also skips a
host whose exact binding, revision or occurrence changed before mounting.

First View joins one module-loading operation across occurrences, uses a
localized status and `aria-busy`, and opens only the latest still-current
intent. Escape, pagehide, a replaced occurrence, changed marker/base or
revision, and a newer viewer session retire stale intent. The reader can
retry a failed load or use normal browser refresh if ResourceLoader
retained a failed state. The existing full-size viewer reauthorizes its
exact saved source and revision before it retrieves full media. Sparse PDF
occurrences still perform the eager exact read and rendition preload, with
no PDF renderer created until the full-size operation needs one.

## Source accounting and regression controls

| Resource | Previous raw bytes | New raw bytes |
| --- | ---: | ---: |
| Inline viewer JavaScript | 52,296 (within core) | 59,266 |
| Full-size viewer JavaScript | 180,745 (within core) | 180,745 (deferred) |
| History JavaScript | 119,356 | 121,454 |
| Viewer/reader styles | 21,753 | 22,451 |
| Initial page-owned total for these resources | 374,150 | 203,171 |

The source inventory drops 170,979 bytes from that initial closure. This
is independent of server minification, gzip, packing and browser timing.
The raw budgets account for the measured coordinator, bootstraps and local
status only. The original transfer and timing targets remain applicable.
Regression controls cover the transitive ResourceLoader module graph,
loading rejection and retry, latest intent, repeated activation, Escape,
pagehide, changed host, binding, revision, base, native link, PDF rendition
and creation entry, legacy session drift, and late comparison response.

## Source verification

Full staged Jest coverage passed **20,478 tests across 380 suites**, with
93.81% statements, 87.37% branches, 94.98% functions and 95.10% lines.
The latest comparison and coordinator regressions ran in that suite.
No worker shutdown warning was reported. The dedicated 20 coordinator
cases, 276 focused bootstrap cases, and 26 benchmark fixture regressions
passed. Grunt passed with five existing ESLint warnings and zero errors,
18 stylesheet files and the message-directory check. All 250 shipped JS
files passed the native MediaWiki minifier followed by Node parsing.
Bundle growth, source growth, i18n wiring, compatibility, PHP class
references, parallel lists, atomicity, rate-limit declarations, state keys,
filename extraction and shipped-assets checks passed. The metrics script
reported its existing skip of the coverage-summary JSON drift check since
this run wrote text-summary coverage.

## Live qualification method

The maintained native 8084 reference uses C:-local MediaWiki 1.45.3,
PHP 8.3, SQLite, APCu and OPcache. Its previous startup-only cache trial
produced a 1,097.6 ms standard cold reader and a 989.0 ms median for five
independent fresh reader visits (all five missed the 300 ms target). All
four warm visits met the target. All ten server Save/history samples met
the one-second threshold. Earlier packed-body resets and one failed
packed-cache HIT remain retained evidence. A further cache namespace is
used only for the already-qualified public startup manifest on the exact
new package. Packed and private responses continue through native
admission. Neither timing budget nor benchmark scoring is changed.

The exact-build deployment and measurement receipts are kept outside the
served extension in the native private evidence directory. Compare all
original visits, record every miss, witness both synthetic revision slots
before and after writes, drain jobs and reindex search. Run guarded actual
browser scenarios for cold/warm View, load rejection, cancellation, plain
reader and available sensitive media routes. Windows PDF rendition
conversion and physical device qualification remain distinct gates.

## Installed runtime verification

Reviewed integration `7ac2ad436847892db634ac5638662db8239fb132` has an
exact 3,199-file package, SHA-256
`020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`.
The 8080 publisher backed up 2,018 prior runtime files, 7,515 media
files and all 77 database tables. The new running root, API and
Special:Version match the exact integration. All 2,019 runtime files
match, the previous migration flag remains complete, schema update, link
refresh, search reindex and both job drains succeeded, the queue is empty,
and stored page/revision/slot/layer/upload counts are unchanged. The
separate independent runtime check and all 26 installed ResourceLoader
script syntax checks passed. The harmless `tmp`, `acceptance` and `.git`
HTTP canaries returned 403.

The guarded installed 8080 sparse-PDF DOM race fixture passed with exact
saved slots, native inline readiness, no full-size core loaded and zero
request-guard or page errors. The actual 320 × 568 Chrome page-owned image
viewer passed the viewport/focus/touch stress with exact saved slots and
zero page or guard errors. Both receipts and screenshots are under
`tmp/on-demand-viewer-20261229` in the protected local tree.

Native 8084 has the same exact 3,199-file package and a new, isolated
startup-only generation. Its root, API, Special:Version, migration and
both queues are verified. The four SQLite backups passed integrity
checks and the previous package was retained. The current native
installer caught a launcher capture-pipe inheritance stall after Apache
had started. Only the blocked operator process was retired. The actual
listener, exact package, maintenance logs and preserved fixture slots
were validated before further requests. All 18 native startup-cache
controls passed. The uncached first origin request during concurrent
main qualification took 832.67 ms and the independently complete
anonymous cache HIT took 11.8 ms. These are admission diagnostics;
the scored quiet-window results are recorded separately.

### Fresh-context reader results, startup-only cache

The independent native browser test preserved all six visits, unchanged
synthetic data, and zero guard or browser errors. Warm-up was 1,257.0 ms.
The five scored image-load-to-paint intervals were 1,005.1, 967.2,
979.8, 1,003.6 and 979.5 ms (median 979.8 ms). Every scored visit missed
300 ms. The previous startup-only median was 989.0 ms; the small change
does not establish a material cold-paint gain.

There is a consistent remaining document bottleneck. On all five scored
visits the exact public core stylesheet request
`ext.visualEditor.desktopArticleTarget.noscript|skins.vector.styles.legacy`
returned its headers after 877.7–922.1 ms and completed near 966–1,010 ms.
For the median visit the packed renderer's response finished at 341.1 ms,
versus stylesheet completion at 970.5 ms and the authorized read starting
at 1,015.4 ms. The matching earlier exact startup-only sample had a
197,459-byte encoded script pack and the new pack is 173,866 bytes
(23,593 fewer encoded bytes). Its delivery finished earlier. The core
stylesheet continues to dominate document readiness. The early reader
module already waits for the complete actual DOM host witness, and a prior
trace placed the parser-interactive event only 0.2 ms before DOMContentLoaded.
The existing server-side binding registration does not preserve duplicate
DOM occurrence multiplicity, so it cannot safely substitute for that witness.

Earlier native origin and Apache packed-cache HIT body resets both
occurred approximately 18.96 seconds after receiving HTTP headers. The
Python urllib implementation forces a fresh connection with `Connection:
close`; stale keep-alive reuse alone cannot explain those failures. Both
process identities remained stable. Preserve the original failure records
and scope any additional transport diagnosis to the exact public response.
No packed response cache is retained.

### Full comparator, startup-only cache

The unchanged standard benchmark completed with all 26 guarded POSTs and
exact cleanup to p4/r99. The 8084 Layers gzip transfer dropped from
112,745 to **89,362 bytes (20.7%)** across seven initial modules. All
five plain-page controls transferred zero Layers bytes. All five
20-slide visits deferred 17 offscreen slides, with no recorded long
task. The full reader intervals were 1,009.8 (cold), 184.2, 64.8, 61.1 and
60.5 ms. The cold visit missed the target and all warm visits passed.
All five server Save samples (130.376–201.666 ms) and all five server
historical reads (87.226–105.937 ms) passed the one-second criterion.
Browser Save click-to-response was 330.48–418.65 ms. The first
browser history navigation-to-visible-canvas was 1,152.68 ms, with the
four warm visits at 180.47–343.77 ms. The exact standard comparator,
independent fresh trace and guarded write evidence is retained in
`USERPROFILE/LayersReference8084/evidence/benchmark-runs/viewer-on-demand-7ac2ad436847`.

### Installed reader experience

The guarded native browser observed the inline module ready, core
registered and no full-size singleton or core request before View. The
first actual image View took 141 ms to the authorized visible canvas and
a warm reopening took 78 ms. The actual module request was coalesced.
Native request rejection displayed the existing load error, left View
focused and supported a normal reload/retry. Repeated activation and
Escape cancellation passed. Exact historical p4/r68 slide text and
full-size authorization passed, including preserved independent reader
controls. PNG download returned an actual 800 × 600 PNG (22,497 bytes).
The plain page made no Layers resource requests and the restricted Edit
route retained its existing keyboard action without loading core.

The first private smoke harness had wrong capitalization for two
existing viewer actions and attempted role lookup while the historical
overlay was hidden. The unchanged candidate passed all five affected
screens after correcting the harness to the actual existing labels and
native hover behavior. The two initially successful cases were retained.
The first and corrected receipts are kept separately; no benchmark was
repeated to resolve these harness defects.

Additional native smoke captured the settled full-size viewer and
replayed touch at an actual 320 CSS-pixel visible viewport at normal
scale. Both passed. The 8080 maintained real two-page PDF fixture passed
current revision 3153 and historical revision 3151, including page
1→2→1, exact authorized revision/binding, focus return, unchanged saved
slots and zero page/request-guard errors. The synthetic J93 File page
confirmed eager legacy/core readiness without View. Native 8084 does
not have the PDF conversion dependency, so this real PDF check uses
8080. The native keyboard/browser checks verified the localized `role=status`
region, `aria-busy` and focus movement. A new manual spoken screen-reader
run for this specific pending/error status was not performed. Physical-device
qualification remains pending.

The exact candidate script pack independently bypassed the startup cache
with HTTP 200, a complete 173,866-byte encoded / 729,150-byte decoded
response in 250.09 ms and zero transport resets. Saved data and startup
cache inventory were identical before and after. This is one complete
control, so the historic intermittent packed-body failure cause remains
open; the current observed control and all scored browser transfers
succeeded.

### Native transport investigation

The installed native script syntax sweep passed 25/26 on its first
run; `ext.layers.shapeLibrary.data.iso7010-w` reset with WinError 10054
during body delivery. The retained exact fresh-close controls reproduced
three failures across Python and curl on IPv6, each stopping at
195,297 of the advertised 211,279 gzip bytes, with an identical partial
decoded hash. They reset at about 19.0 seconds after the request began;
the last measured Python body chunk arrived at 96.67 ms. An interleaved
Python request received all 211,279 bytes in 62.12 ms, verified gzip EOF
and parsed correctly with Node. All 26 installed modules have complete
parse evidence across the initial sweep and exact control. The original
failure is retained. Apache emitted no new error-log event and its
process identity, both fixture slots and queues remained unchanged.
This establishes a native transport interruption across two fresh
clients and rules out malformed JavaScript or stale keep-alive reuse
as the sole cause. It does not identify a particular socket, Apache or
host component. The failure and the successful completion witness are
in `USERPROFILE/LayersReference8084/evidence/release-7ac2ad436847-native-syntax-transport-controls.json`.

### Native public core CSS trial admission

The consistently slow stylesheet consists of two actual native modules.
VisualEditor's manifest registers the noscript module as static LESS;
Vector's legacy SkinModule selects shared skin features and static
`skin-legacy.less`. The exact observed request uses `lang=en`,
`only=styles`, `skin=vector` and the raw percent-encoded separator.
A separate native origin preflight ran 12 controls for the exact
startup and stylesheet requests. Anonymous and restricted requests in
both admitted coding variants, and identity/no-store controls, returned
identical decoded bytes, no Set-Cookie and public 300-second native
cache metadata. Core CSS was 42,818 decoded / 8,908 gzip bytes and the
first complete native CSS response took 863.1 ms. The exact fixtures,
source, queues, config and old startup cache inventory were unchanged.
The private draft adds the exact CSS request to the existing narrow
startup allowlist with a fresh cache namespace; private and all other
requests retain the existing bypass. The deployment requires a second
complete native admission before any scores are collected.

The new exact Apache config validated and restarted only the existing
8084 listener with explicit file-backed process output. The previous
config and cache namespace remain byte-exact. The second admission
passed 48 controls, including eight complete public HITs, both admitted
encodings, exact anonymous/restricted CSS equivalence, native force
reload, private API, ineligible raw query/range/authorization/identity,
actual packed response bypass and three protected HTTP 403 canaries.
The CSS decoded SHA-256 is
`987b1607ce7f83af4d33f9b14915e757b6b2d12226c26658a6098832fb845a2d`.
The fresh stylesheet MISS paths took 818.44 and 849.47 ms, direct
native 928.07 ms, and the complete HITs were 11.13–14.65 ms. Startup
HITs were 12.55–14.11 ms. The active exact config SHA-256 is
`ef78a3add5552468ad757a77d4475199e239dbdaa211b4dcff1437425d41889a`.
All fixture/source/queue and old-cache witnesses remained exact.
The admitted new namespace contained 10 files/45,940 bytes. These
are strict native public 300-second freshness rules and no general
`load.php`, API or media cache. The initial admission exercised fresh
restricted login contexts and explicit force reload; it did not wait
through a complete natural expiry interval. Private evidence is under
`USERPROFILE/LayersReference8084/evidence/public-core-css-cache-7ac2ad436847-trial`.

### Fresh-context reader results with native core CSS cache

The separate unchanged independent test retained the warm-up at
381.8 ms plus all five scored intervals **363.0, 341.0, 360.5,
371.5 and 386.4 ms**, with median **363.0 ms**, a 62.95% reduction
from the 979.8 ms startup-only candidate median. All five still miss
the 300 ms all-visit target. Source/slots and request-guard witnesses
remained exact. For all five visits the core stylesheet now completed
32.6–36.0 ms before image load, with the 173,866-byte encoded packed
script response completing 248.2–282.8 ms after image load. The
authorized read started after 279.2–317.6 ms, with 42.6–48.8 ms for
its response and a further 16.7–20.0 ms until visible paint.
The remaining measured cold path is native packed JavaScript delivery
and exact read/paint scheduling. The load grouping experiment in the
earlier report was rejected, and the previously failing packed HTTP
cache is still disabled. Preserve the exact-source read and all gates.

### Full comparator with native core CSS cache

The full unchanged benchmark completed after its exact synthetic writes
and guarded normal cleanup. Initial transfer remained 89,362 bytes
(plain page zero). The cold reader improved to 382.9 ms, down 62.1%
from the 1,009.8 ms startup-only standard visit. The warm visits were
175.8, 77.4, 83.5 and 61.9 ms. The cold visit still misses the 300 ms
all-visit gate. All five server Save scopes (129.254–220.900 ms) and
all five historical server reads (92.356–129.718 ms) pass. Browser
Save was 344.94–422.96 ms. First browser history navigation was
1,337.16 ms; four warm histories were 160.94–372.45 ms. The separate
first-history browser delay remains open even though the server criterion
passes. Neither the application nor benchmarks were changed between
this and the startup-only candidate comparison.

The second guarded full run preserved all 26 POSTs and 31 new revisions,
restoring exact fixture slots to p4/r130. Native search/reindex and both
queue drains completed. All five 20-slide detection and long-task
criteria passed again. The post-restart matched-address diagnostic
completed four of four exact fresh-close controls on the formerly
interrupted script over explicit IPv4 and IPv6 Python and curl. All
returned the identical 211,279 gzip / 772,586 decoded bytes and
successful Node parse. Durations were 117.0, 65.7, 66.8 and 65.0 ms
respectively, with no resets, changed Apache error log, process, cache,
source, slot or queue state. The earlier fresh-close failures predate
the CSS-admission restart, so the controls do not establish a
particular address-family cause. Retain both failure and success
receipts. Host network settings were untouched.

The exact second-score and address-family evidence is under
`USERPROFILE/LayersReference8084/evidence/benchmark-runs/viewer-on-demand-core-css-7ac2ad436847`.

Natural cache expiration was exercised after the unchanged gzip-only
CSS entity reached 307.247 seconds of age. The exact request returned
`REVALIDATE` in 81.17 ms with the same complete public body and an
immediate request returned `HIT` in 11.77 ms at Age 0 with the same
digest. The first supplemental inventory assertion was overly strict
because Apache also rewrote the exact CSS URL's 31-byte Vary index
during revalidation. Both earlier raw cache/body hashes and the
post-expiry file timestamps establish that only the selected CSS header
and its own index refreshed; both CSS bodies and other entries remained
unchanged. The original failed assertion and corrected offline witness
remain separate. Native config, listener, saved slots, source and both
queues remained exact.

### Separate exact historical view diagnostic

A guarded unscored visit used the exact first standard benchmark seed
p4/r101 and the actual 100-layer `perf4_hundred` slide surface in a
fresh browser context. It rendered in 458 ms from navigation to visible
canvas, with document headers at 81.3 ms, CSS/startup complete HITs in
14.8/15.0 ms, DOMContentLoaded 133.5 ms, packed JavaScript completing
at 385.9 ms (248.4 ms request), and nonempty canvas pixels at 448 ms.
Core remained registered and inline was ready. There were zero guard or
browser errors. The first diagnostic selected the saved presentation
surface with one layer and its failed 100-layer assertion was retained.
The corrected exact surface trace is also retained without altering
benchmark scores. The cold-client/warm-origin history control is
consistent with remaining JavaScript delivery cost. It does not
retroactively explain all of the first standard 1,337.16 ms history
score, which remains an open browser-scope result.

## Disposition

Retain the reviewed on-demand viewer implementation and the narrowly
validated native-only startup/core-CSS cache. The transfer reduction,
public stylesheet admission, natural expiry, guarded source and viewer
controls, main installation, server Save/history and both score sets
are verified. PERF-2 remains open for cold independent and standard
visits even though the earlier native bottleneck fell by more than
60%. The first cold browser history and exact native intermittent body
reset cause remain open. Existing physical-device and manual status
speech scope remains separate. No general packed cache, network or
security setting was changed. The application runtime measured on native
8084 is the exact 7ac2ad436847 package. The documentation-only integration
records these results and preserves the measured runtime bytes.

## Subsequent cold-reader target qualification

The owner requested continuation of the cold-reader target, transport
and cold history investigation. The separate [native cold-reader target
and transport qualification](COLD_READER_TARGET_QUALIFICATION_2026_12_29.md)
records all subsequent configurations, measured outcomes and retained
failures. The results in this report remain the exact earlier baseline.
