# Linux-local 8083 PHP opcode disk-cache restart qualification

December 30, 2026 (UTC) · **PERF-0/2, OPS-2/4, SEC-2, DATA-1.**

The owner explicitly approved a reversible PHP second-level opcode
file-cache experiment on the maintained 8083 Linux-local reference
after the [direct Linux comparison](NATIVE_H2C_TRANSPORT_QUALIFICATION_2026_12_30.md).
That comparison independently verified the exact visible reader pixel
and protected source and request boundaries in all seven visits. Its
first visit after an application-process restart painted in 1,997.3 ms,
five fresh-browser warm-origin visits passed (median 245.6 ms), and
the first fresh browser after 361 seconds of genuine idle painted in
554.9 ms. The 300 ms image-to-correct-visible-canvas gate remains open
in those two cold conditions. Native Windows 8084's previous long-idle
miss of 983.7 ms, independent raw TCP reset evidence and direct browser
TLS certificate substitution remain separately recorded.

## Exact trial boundaries

PHP provides `opcache.file_cache` as a second-level opcode cache for
process restart, shared-memory reset and full-cache conditions. Its
own documentation identifies restart performance as a use case.
This experiment tests a real first fresh-browser visit after a
same-release process restart with organically accumulated disk opcodes.
It records the initial empty-file-cache visit independently. File
cache does not by itself establish a same-process long-idle benefit or
an empty-cache first-deployment pass. No startup manifest or Layers
HTTP response is precomputed or kept artificially fresh, and the
existing 300 ms pass/fail criterion remains unchanged.
[PHP OPcache runtime configuration](https://www.php.net/manual/en/opcache.configuration.php).

The exact maintained 8083 release stays MediaWiki 1.45.3 with reviewed
Layers runtime `7ac2ad436847892db634ac5638662db8239fb132` (3,199 files,
archive SHA-256 `020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`)
and native Linux image
`sha256:fa6168080ba99afdad721b4dde82ae7a158d32892eebb8374ce53852a46c3f92`.
It uses the existing C-backed Linux-local container, same named data
volume and only loopback-published port 8083. Preserve the exact
local API-close/static Keep-Alive recipe, original page 3/revision 4
with its generated 100-layer source, current benchmark page 4/revision
298 with earlier r267 slots retained, stable page 6/revision 9 and saved
PDF, synthetic accounts, migration and both empty queues. The prior
verified web SAPI has OPCache 256 MB, APCu 96 MB, live timestamp
validation enabled with 60-second revalidation, 375 registered modules,
and normal minification. The maintained 8083 Apache recipe has no
admitted shared HTTP cache.

The temporary candidate keeps in-memory OPcache enabled and timestamp
validation and checksum verification on. Use a new private
generation-specific directory outside the document root and media
aliases, with exact dedicated web process ownership and mode 0700, on
the existing container's writable Linux-local filesystem. The directory
survives a restart of exactly the same container, but is not a named
volume, package file, shared cache, source directory, or deployment
dependency. Append only a unique trial INI override and preserve the
existing config. Do not enable file-cache-only mode or CLI cache usage.
JIT remains off (the file cache does not accumulate newly compiled
scripts in supported PHP when JIT is enabled). Compiled settings can
contain private literals; index aggregate file counts and sizes only,
with no raw binary cache, private configuration content, or sensitive
filenames read, copied, archived or uploaded. Exact code and source
validation remain required.

The existing official pinned Linux browser image
`mcr.microsoft.com/playwright:v1.58.2-noble`
`sha256:6446946a1d9fd62d9ae501312a2d76a43ee688542b21622056a372959b65d63d`
is reused as temporary non-root test tooling. Sequential runner
instances share only the existing 8083 network namespace, preserving
canonical URL and Host `localhost:8083` with actual Linux socket
`127.0.0.1:80` and no new wiki, web port or wiki data mount. Re-admit
the exact live namespace after each existing-container restart. The
exact pinned Chromium 145.0.7632.6 browser and existing native
`observePaint` pixel contract and same-origin GET guard are retained.
Each browser gets a fresh isolated profile and its sole pre-navigation
HTTP site-identity GET, matching the previous direct Linux comparison.
No request deliberately primes startup or a reader pack before a sampled
visit. Verify exact source pixel, authorized saved layers, independent
reader controls, actual response and peer identity, no page/request
errors and both absolute navigation and image-relative timing.

### Compared conditions

1. A single fresh-browser visit on the newly restarted candidate with
   a genuinely empty private opcode file-cache directory before the sole
   identity GET. This ordinary measured visit populates the cache. Keep
   the result even if it misses 300 ms. Aggregate cache counts and bytes
   are then recorded without inspecting compiled data.
2. Restart the same exact container and candidate settings with the
   observed private cache retained. Verify preserved aggregate state,
   live image, source, process and settings using non-HTTP witnesses;
   measure the first fresh-browser visit without any additional origin
   warmup beyond the sole identity GET.
3. Measure the same five additional fresh-browser warm-origin visits as
   the preceding Linux comparison, with their individual scores, then
   wait at least 361 seconds genuinely idle with no browser or HTTP
   traffic before measuring a fresh browser on the same process. The
   warm visits are explicit measured workload, not hidden priming.
4. Independently verify actual web-SAPI settings and aggregate cache
   state after all scored conditions. Remove the exact temporary INI
   and private generated cache directory and restart the original
   reference. Verify original source, package, configuration, root/API,
   Special:Version, permissions, source admission, fixtures and empty
   queues and absence of candidate artifacts. The temporary browser
   runner is removed; the previously pinned official image stays
   available for repeat testing.

This is an independent actual-pixel qualification under the same 300 ms
gate, not a reclassification of PHP-origin coldness. The actual images,
startup and packed reader requests, authorization and final canvas are
the primary evidence. The restored original 8083 gate and unchanged
native Windows 8084 results retain their respective scopes.

### Candidate setup and empty-cache handoff

The baseline preflight verified the exact existing container and image,
all reviewed runtime files, source/slot/PDF/account witnesses and
existing policy. The original CLI INI inventory provided exact file
digests for restoration and confirmed `opcache.file_cache` empty,
`opcache.file_cache_only=0`, checksum checks enabled, timestamp
validation enabled, revalidation frequency 60 seconds, CLI OPcache
disabled, comments saved and CWD-sensitive keys retained. The JIT buffer
size was zero (the configured optimization mode text did not enable JIT
without a buffer). No source, named volume or original INI file changed.

The uniquely added override under the existing container's PHP INI
directory has SHA-256
`e3c2eb212eba111644c8495fa25d00648f3ba10b97173907e280580632b7cead`.
It sets only the private generation cache path, file-cache-only false
and file-cache consistency checks true. The generation directory
`/var/cache/layers-reference/opcache-7ac2ad436847-fa6168080ba9` was new,
owned by guest user/group 33 and mode 0700, verified on the same
container-local overlay filesystem rather than the persistent named
volume. The exactly same container/image restarted at
`2026-12-30T03:13:23.334107563Z`. The private directory remained empty
(0 files, 0 subdirectories, 0 bytes) after restart and all non-HTTP
admission checks. No HTTP request had occurred before the first
ordinary browser identity GET.

The private baseline and A handoff receipts under
`testing/layers-reference-8083/release-7ac2ad436847/opcode-file-cache-trial-20261230/`
have respective SHA-256 values
`8908827795f916e18a3893494827eee2249ad00c60a2c2b622f960508c8f836c`
and `a23c176e61456e7474202f21f50cfe266a8c4c79e989c85b26d1fa52e5de59a8`.

## A · Actual first visit with the file cache initially empty

The first ordinary fresh full-Chromium profile on the newly restarted
candidate passed the exact source SHA-256, 100 authorized saved layers,
page/revision 3/4, direct Linux socket/Host, original visible canvas
pixel and request/page/control guards. Image load was at 578.7 ms
from navigation, and correct paint at 2,413.9 ms. The unchanged
image-to-layer-paint interval was **1,835.2 ms**, a miss. Full observed
navigation through paint was approximately 2,431.0 ms. Native startup
request began at 571.7 ms and finished at 1,905.1 ms, with TTFB
1,329.7 ms. The reader pack finished at 2,246.0 ms (TTFB 323.9 ms),
authorized API at 2,379.5 ms (TTFB 89.3 ms). Native startup preserved
its ordinary public 300-second freshness and 60-second grace headers;
there was no shared HTTP cache hit or browser disk/worker cache result.
The actual visit, including its sole pre-navigation siteinfo GET,
is the only HTTP workload used to populate the candidate opcode files
before the retained-cache restart.

The empty-arm browser receipt SHA-256 was
`08d41b489a4b7dfe25429c98161c8cd1bd254ef3ae3cf97a70a82289e8cf09be`
and exact runner cleanup SHA-256
`f51ecf9457f5512a8cdbf41a2554911b5b26943008c1258a3be79bc126494b53`.
Both passed their exact guards, and the runner and profiles were closed
and verified absent, with the wiki process unchanged. This initial
timing miss remains part of the candidate evidence.

## B · Same-release restart retaining the ordinary visit's opcode files

The matched ordinary A visit and its identity request organically
generated 1,567 private binary files in 343 directories, totaling
39,039,520 bytes. Only type, ownership/confinement, count and aggregate
size metadata were read. The exact validated aggregate was unchanged
through the same-container restart, and through subsequent CLI and
source/fixture/package admission. The browser B handoff was the exact
same container, image, volume, PHP validation settings and source
generation, with new process start `2026-12-30T03:15:04.900441807Z`.
No HTTP request was issued between the A completion and B's sole
site-identity GET, and no auxiliary SAPI or startup request was issued
after the B restart. The retained-cache handoff SHA-256 was
`6e40ffb787ebd833042849ef33bb56d759d651a48d07813887cd420cc497f8bc`.

The first actual fresh-browser retained-cache restart visit painted
the correct layer set in **825.4 ms after image load**. Every exact
browser/source/authorization/transport guard passed. Compared with the
initially empty candidate A at 1,835.2 ms, the observed interval fell
by 1,009.8 ms (about 55%). The improvement is substantial for this
same-release restart condition, with retained compiled-file state and
the same timestamp/checksum policy. The actual first-visit interval
still exceeds 300 ms by 525.4 ms. The prior unchanged no-file-cache
first-process result of 1,997.3 ms remains independently qualified as
a timing miss with a different process start and no file-cache state.

In the retained-cache B visit, the image loaded at 158.1 ms from
navigation, startup finished at 442.1 ms (TTFB 286.9 ms), the reader
pack at 837.0 ms (TTFB 378.4 ms), and the authorized read at 960.2 ms.
Correct paint was at 983.5 ms and full observed navigation through
paint approximately 996.3 ms. Startup TTFB fell by 1,042.8 ms (78.4%)
relative to the empty candidate A. The first reader pack TTFB remained
large, and its measured 378.4 ms was above A's 323.9 ms. This identifies
another native origin stage that compiled PHP files alone did not
eliminate. No public shared HTTP cache was introduced during this trial.

The same five additional fresh browser profiles were then measured on
the same process, all with exact parity and zero guard/page errors:

| Candidate fresh warm-origin visit | Image-to-correct-paint |
| --- | ---: |
| 1 | 268.8 ms |
| 2 | 260.6 ms |
| 3 | 246.7 ms |
| 4 | 241.8 ms |
| 5 | 255.4 ms |
| Median | 255.4 ms |

All five meet the 300 ms gate. These actual warm visits are the same
number and fresh-profile pattern as in the previous unchanged Linux
comparison, whose median was 245.6 ms. The next condition is the
genuine at-least-361-second quiet period and first fresh browser
while the retained-cache process continues running.

Candidate warm medians from navigation: image load 71.8 ms, startup end
150.0 ms (TTFB 80.7 ms), reader pack end 221.9 ms (TTFB 56.7 ms),
authorized API end 286.2 ms (TTFB 20.0 ms), correct paint 324.9 ms,
and full observed navigation through paint 336.9 ms. The slight
warm-origin median difference (+9.8 ms) does not establish a warm
runtime improvement. All direct responses preserved the original
HTTP/1.1 socket and canonical authority, native public cache headers
and existing browser-cache guards.

## C · Genuine idle with the second process still running

After the final measured warm visit and its closed browser profile,
the operator held a normal 361.100-second quiet interval without HTTP
traffic. Startup response age at the next identity GET was 361.824
seconds; the browser was fresh and the same B process was still
running. The exact visible canvas appeared in **771.6 ms after image
load**, exceeding the 300 ms gate by 471.6 ms. All exact source,
role, pixel, direct-peer/Host, request and control guards passed,
with no page error. The underlying image loaded at 116.4 ms from
navigation, startup ended at 387.3 ms (TTFB 275.8 ms), reader pack
ended at 774.3 ms (TTFB 366.8 ms), authorized API ended at 853.7 ms
(TTFB 34.9 ms) and exact correct paint at 888.0 ms. Full observed
navigation through paint was 899.4 ms. Native startup retained the
normal 300-second public freshness and 60-second grace policy with
no shared HTTP-cache hit or browser disk-cache result.

The same-process idle result is 216.7 ms (39.1%) slower than the prior
direct Linux no-file-cache diagnostic (554.9 ms). The native initial
reader pack TTFB in this visit was materially larger than the previous
idle measurement (366.8 ms versus 159.9 ms). The conditions were both
genuine idle diagnostic visits; natural process/request variance
requires caution attributing that difference to a file cache. A
persistent opcode disk cache affects PHP restart and compilation
conditions. The actual idle measurements do not establish a benefit
for the already running origin.

| Exact direct Linux measurement | Previous no-file-cache comparison | Opcode file-cache trial |
| --- | ---: | ---: |
| First visit after restart with empty file cache | 1,997.3 ms | 1,835.2 ms |
| First visit after restart retaining actual prior-visit opcode files | Not tested | 825.4 ms |
| Five fresh warm-origin visits, median | 245.6 ms | 255.4 ms |
| First genuine >361-second idle fresh-browser visit | 554.9 ms | 771.6 ms |

Every actual browser across A and B/C (eight total) passed the exact
guards. Only the five warm-origin visits met the 300 ms timing gate.
The two initial restart conditions and genuine idle timing miss are
retained. The B/C aggregate browser comparison receipt SHA-256 is
`23cb8835ecd8f8d9974be93f17062c9ede28e6b5c0d11e469be0963f9ab478e8`.
Its exact independent runner cleanup receipt SHA-256 is
`f72e20042e5da0f3f280d2f9a37e10a659c1138609c2d9dd8f3d6e1e7fe6163e`.
Both runner instances were sequential and removed after their respective
measurements, with the exact wiki container/image/process verified
unchanged at each cleanup. These private browser receipts live under
`testing/layers-reference-8083/opcode-file-cache-7ac2ad436847-browser/`.

## Actual web-SAPI verification and original configuration restoration

Only after all eight browser measurements and both sequential runner
cleanups, a separate bounded guarded internal diagnostic proved actual
Apache PHP 8.3.31 `apache2handler` configuration, matching private
OPcache file path, shared-memory cache enabled, file-cache-only 0,
checksum validation 1, timestamp validation 1 and revalidation frequency
60 seconds. CLI caching and JIT remained disabled, APCu enabled and
shared OPcache not full, with 1,568 cached scripts. The private generated
directory before that auxiliary diagnostic held 1,568 `.bin` files,
343 directories and 39,049,280 bytes, validated root mode 0700, ownership
33:33 and exact safe tree. No file contents or individual cache names
were read, printed, archived or copied. A harmless diagnostic canary
verified host-facing HTTP 403 and internal loopback HTTP 200 before
the quantitative web proof. The temporary diagnostic files were removed.

The post-score observer also confirmed an effective realpath cache TTL
of 120 seconds, capacity 4,194,304 bytes, current usage 11,516 bytes
and 104 entries, with `open_basedir` disabled. These are aggregate
metrics from the isolated diagnostic worker after scoring. They do
not measure the exact expiry cost of the earlier startup and pack
requests in their own Apache workers.

The exact trial INI was removed and all original scanned INI hashes
and effective PHP settings compared. The original same wiki container,
image and named volume restarted at `2026-12-30T03:22:46.706856948Z`
with the file cache disabled. Once the original PHP workers were running,
the exact generated private directory was revalidated and removed.
The original exact source/package (all 3,199 files), runner absence,
fixtures, 100-layer source, saved slot history, stable PDF and accounts,
root/API/Special:Version, protected HTTP guard denials, authorized
reader exact source, existing API-close/static Keep-Alive behavior,
migration and empty queues all passed the restoration verification.
No new wiki, volume or port was created. The maintained 8083 baseline
configuration is current and its other local wiki services remain intact.

Private `ordinary-visit-populated-proof.json` SHA-256
`756db25f5a6e006787fe5dd94d8e2c783f4f109ac8766d5434fd00bc20215579`
and `restore-245cd7598ab548abbf47cfd804840765.json` SHA-256
`3d894a65fd511a152f3f5397b6def8c73b89b1870f2fefd5b130571a6b07dd00`
under `testing/layers-reference-8083/release-7ac2ad436847/opcode-file-cache-trial-20261230/`
record the exact ordinary cache population and complete post-score
verification and restoration. The browser runner receipts and original
private configuration remain unchanged. The private generated compiled
artifacts have been removed.

## Disposition and next supported performance path

**PERF-0/2, OPS-4.** The PHP second-level file cache has demonstrated
substantial measured same-release restart improvement. It still misses
300 ms after a retained-cache restart and in a genuinely idle origin
visit. The original configuration is restored. The existing independent
Linux baseline warm visits and current candidate warm visits pass their
unchanged gate. There is no established improvement for the already
running true-idle origin. No Layers runtime change follows from these
measured native origin bottlenecks.

The exact public reader-pack delivery is the next evidenced production
cache candidate. In B, the native startup and reader-pack TTFB total
was 665.3 ms out of the 825.4 ms real paint interval. The earlier exact
8084 finite public-cache tests recorded packed-script delivery HITs
within approximately 18–21 ms when the precise native versioned key
and body were admitted. Current Linux Apache has no such shared cache.
As a hypothesis, exact valid retained startup and versioned reader-pack
HITs may materially accelerate ordinary same-release restart visits.
For genuine >360-second expiry, the startup and unversioned styles
require the existing native origin freshness/conditional validation;
only a still-valid versioned pack can remain a native public HIT. In C,
even an illustrative 20 ms reader-pack TTFB in place of 366.8 ms would
leave approximately 424.8 ms image-to-paint, with a further 124.8 ms
needed. None of these illustrative timing substitutions is a measured
new candidate result.

A coordinated production-like test could qualify the existing finite
six-route/two-encoding public cache pattern on Linux with exact
8083-derived versions, same-release private opcode cache, and a
600-second realpath TTL in this immutable source image, keeping PHP
timestamp validation at 60 seconds and MediaWiki module version/source
checks enabled. The path TTL is a distinct supported setting for rarely
changing paths, and the active 120-second baseline is now witnessed.
The exact source image and restart discipline matter. A new cache
admission must first establish exact native anonymous/restricted role,
status, body, ETag, Vary, freshness and encoding parity, no private, API,
media or unapproved URL caching, ordinary force-reload/no-store
behavior, and actual admitted cache inventory. A separate, new scored
generation can then measure an ordinary initially empty visit, a
legitimate retained-valid restart and genuine >361-second idle startup
revalidation with the unchanged 300 ms gate. A combined configuration
trial needs the owner's explicit scope approval and its own exact
rollback and verification. Keep all native freshness limits and
public/private boundaries intact.
[MediaWiki ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture),
[Apache mod_cache](https://httpd.apache.org/docs/2.4/mod/mod_cache.html),
[PHP realpath cache TTL](https://www.php.net/manual/en/ini.core.php#ini.realpath-cache-ttl).

**OPS-2/4.** The earlier exact native Windows TCP reset and trusted
browser TLS interception remain independent open host-path findings.
The owner declined vendor submission and independent direct Linux HTTP
and raw TCP controls were previously all exact. The native 8084 reference
has not been modified or represented as repaired by this Linux opcode
trial. No new Windows, security protection or root certificate setting
was changed. The native 8084 exact original restoration witness from
the previous transport task remains valid.

**SEC-2, DATA-1.** All eight actual browser correctness guards passed,
all temporary runtime/cache files and runners were removed and original
configuration restored. The maintained 8083 exact reviewed source and
synthetic saved data remain verified. The main 8080 integration update
is documentation-only, with its actual runtime/fixtures preserved.

The [Linux combined-cache qualification](LINUX_COMBINED_CACHE_QUALIFICATION_2026_12_30.md) records the subsequent owner-approved combined cache trial and true-expiry results.
