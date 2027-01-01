# Native C-drive reference qualification · December 29, 2026

**PERF-0/1/2/5/6, OPS-2/3/4.** The owner directed creation of a native
C-drive reference environment without Docker and continued work on the
remaining reader and Save/history performance criteria. This is a
separate maintained synthetic development/reference lane at
`http://localhost:8084/`. The existing 8080 main wiki, 8081 and 8082
compatibility lanes and retained 8083 Docker reference remain in place
for controlled comparison. No production data, user accounts, settings
or database were copied into the native lane.

## Native installation and verified development boundary

Native root: `USERPROFILE/LayersReference8084`. Apache's only web
document root is its `www` subdirectory. The native SQLite database,
settings, caches, session/temp data, logs, credentials, download archives,
operator tools and test receipts are outside the document root. The
existing local system PHP and services were preserved. Native Apache is
a dedicated hidden-console process owned by the current user, with
both IPv4 and IPv6 listeners confined to localhost port 8084. It is
neither a Docker runtime nor a PHP development server. Its private
launcher checks the exact executable, configuration, PID and both
loopback listeners. A separate strict stop helper targets only the
recorded Apache console/process tree. No system service, firewall rule,
security exclusion, global runtime upgrade or automatic OS startup
was added.

The native comparison uses exactly official MediaWiki 1.45.3 (matching
the existing Docker reference) and bundled Vector/PdfHandler, despite
the newer core patch available from the publisher. This is a controlled
loopback-only reference version match rather than production version
advice. The native server uses Apache 2.4.72 Win64 VS18, official
PHP 8.3.38 TS, SQLite 3.54.1, GD, Intl, APCu 5.2.0 and OPcache.
The current native PHP patch differs from Linux PHP 8.3.31. The existing
VC++ 14.51 runtime successfully loaded native Apache and PHP components;
no global VC++ installation was attempted. Exact stock and local
configuration, source, identities and native receipt paths are recorded
under the private reference evidence directory.

The official MediaWiki ZIP (98,692,390 bytes, SHA-256
`6de2915a818f1c846578d90fad7a3790a9b75bc5ca713f7ffafb977cb54d80ce`)
was verified against its detached release signature and the official
Wikimedia release-key fingerprint
`1D98867E82982C8FE0ABC25F9B69B3109D3BB7B0`. The 34,419 native archive
entries were verified. Apache and PHP binary archives SHA-256 are
`12940ba85884332b3cbf6c0e3b03dd74819087df6bc42032b4105b7d847c61a2`
and `302f54e27d56df546f88ed684263d0197a5c2aa091fa09499125058a06d047a7`.
APCu archive SHA-256 is
`f6f074d3b39e346e6918295468183e7c8b1dea6b6b3d16543f17dfdaadcc88c3`.
The exact reviewed Layers commit is
`f1b0e3fd95d2cd3a5aaba63d479ff293a7b03574`, package 3,194 files,
SHA-256 `8fdf8d4612056e37ccc4f1f897b1b99e94f3770ec4e7e8ae248ed9f26a82929b`,
independently verified per file. The installed package has no
Git metadata; exact package identity is established by verified bytes
rather than a mutable manifest version alone.

The ordinary native CLI configuration and Apache syntax/module load
passed. Running native Apache process modules matched the isolated
PHP, APCu, OPcache, SQLite, Intl and GD binaries. The configured web
SAPI has OPcache 256M/32M interned strings, 16,000 file capacity,
timestamp revalidation enabled, APCu 96M and realpath cache 4M.
Root performs the normal same-origin redirect to the native Main Page;
API and Special:Version return the exact reference wiki identity
`layers_reference_8084`, MediaWiki 1.45.3, Layers 2.0.0-alpha.1,
native PHP 8.3.38 apache2handler, empty script path and migration state.
Benign .git, tmp, acceptance, uploaded-PHP and unapproved direct PHP
canaries all returned 403 and were removed. Existing public native
entry points and PATH_INFO remain available. Web routing serves
no native private database/settings/test receipts.

Fresh native install, schema update, link refresh, queue drainage,
empty legacy reporting check, dry-run and commit migration and
search reindex passed. Three stock pre-queue-split installer rows
were drained with native runJobs via the exact fresh primary DB
route before restoring the default separated SQLite job queue;
both queue counts then zero. The native reader original pinned
deterministic 800×600 PNG is page 3/revision 4, SHA-1
`7bccfc9c2bdd86789f3c2e60665cb872ed6d5950`, SHA-256
`e781efc184a7b3bcf547a996d086879054146186f18b6b6fdc5ec5ff9dffaf9e`,
100 exact saved layers and the original pixel probe. Separate
benchmark owner page 4/revision 6 uses a newly generated restricted
actor, exact main/JSON baseline and existing Save paths. Initial
seed state: four pages, six revisions, one synthetic image, three
users, zero legacy records and both queues zero.

PdfHandler is installed, but native PDF conversion tools and the
platform-specific metadata shell have not yet qualified this
Windows reference for actual PDF rendering. The measured tasks are
PNG/image and slide reader and editor Save/history. Existing tested
PDF paths in 8080/8083 remain distinct.

References: [MediaWiki installation requirements](https://www.mediawiki.org/wiki/Manual:Installation_requirements),
[Apache Windows installation](https://httpd.apache.org/docs/2.4/platform/windows.html),
[PHP Windows packages](https://www.php.net/downloads.php?os=windows&version=8.3).
Private receipts in `USERPROFILE/LayersReference8084/evidence/`
include core-package, initialization, web admission, fixture,
native-web-module and launch records. Private credentials are
never included in this report.

## Initial unchanged native qualification

The private local runner froze the exact six canonical benchmark files
and changed only the explicit native 8084/identity admission; all original
thresholds, browser actions, source/slot checks and restricted fixture
write guards were retained. The independent native reader was run
first, retaining its actual first warmup. No extra startup request was
used to pre-prime the new browser test.

Native fresh reader first observation 2,014.9 ms after image load;
five scored visits **1,145.3, 1,247.3, 1,249.6, 1,163.0 and 1,169.5 ms**
all fail the 300 ms gate. No browser/guard error occurred.
First native startup from navigation took 11,481.1 ms, while core image
loaded at 10,608.8 ms; its script response ended +1,084.5 ms after the
image. The first packed script response ended +1,900.3 ms, then authorized
read and paint +2,014.9 ms. Later startup duration was 307.6–542.3 ms,
packed response 329.8–374.1 ms, followed by about 228–539 ms
post-packed-to-read delay, read duration 88.5–158.8 ms and the
read-to-paint tail about 20 ms. The cold problem is not canvas paint
itself; native startup, script delivery/readiness and API scheduling
dominate the measured path.

The separate unchanged full standard workload completed all five
iterations, 26 guarded posts, zero browser/guard errors, and exact
synthetic baseline cleanup page 4/revision 37 (31 added revisions).
All ten tagged native origin PERF-5 durations pass one second:

| Run | Native Save (ms) | Native history (ms) | Browser Save (ms) | Full image paint (ms) |
| --- | ---: | ---: | ---: | ---: |
| 1 | 139.379 | 133.460 | 395.98 | 1,348.7 |
| 2 | 153.369 | 121.891 | 391.46 | 193.5 |
| 3 | 172.070 | 111.147 | 368.24 | 57.9 |
| 4 | 291.010 | 153.401 | 497.63 | 67.0 |
| 5 | 136.692 | 99.089 | 352.75 | 58.8 |

All five browser Saves are below 498 ms. Browser history navigation
measured 1,455.36, 364.04, 263.13, 380.46 and 259.49 ms; the first
visual history visit therefore remains slow notwithstanding the
matched server-only gate. PERF-1/3/4/6 passed. PERF-7 retains the
existing approved storage exception. PERF-2 standard all-visit
criterion fails due the cold first observation. Its packed module
arrived +679.6 ms after image load and ready +1,084.6 ms; the
authorized read ran +1,077.9→+1,320.1 ms then paint +1,348.7.
There were no previous multi-second server Save/history failures
and no Docker forwarding path in this native run.

Post-score fresh native direct GET controls, eight HTTP 200 and
exact repeated decoded-body equality:

| Path | First / second headers (ms) |
| --- | ---: |
| Static asset | 23.6 / 23.5 |
| Core script | 44.0 / 39.8 |
| Public native startup | 419.6 / 392.4 |
| Authorized reader | 56.2 / 58.6 |

The public startup response retains its native 300-second browser/shared
cache age; the private authorized read remains private, must-revalidate,
max-age zero. These measurements demonstrate the remaining native Windows
startup cost independent of Docker, and substantially better Save/history
origin stability in this run. The exact original and benchmark baseline
slot witnesses matched after direct controls; no gate retry erased the
failed observations. The private exact score and control receipts are
in `USERPROFILE/LayersReference8084/evidence/benchmark-runs/final-reference/`.


### Native cache and transport diagnostics

The scoped temporary aggregate probe used the ordinary native API
response and restored the private settings file byte for byte. The
Apache process reported OPcache enabled and not full, 183,164,048
free bytes, 1,991 cached scripts, 3,935 keys of 16,229, 99.55% hits,
zero restarts, 7,656 wasted bytes and 16,183,368 interned-string bytes
free. APCu had 2,869 entries, 91,993,824 bytes available of 96M and
zero expunges; the web SAPI's native local/main caches were APCu,
parser/session/message caches native SQL. Realpath cache was 70,099
bytes across 374 entries of 4M. The capacity remedy that had been
necessary in 8080 is already functioning in the native reference.
Post-score host CPU was 15–13%, available memory 12.65–12.62 GB,
commitment 81% and page input 32,461→24,076/s with C idle in the
snapshots. These after-score counters do not prove what caused
browser scheduling or server response delay. No host configuration
or security policy was changed.

The native public startup exact vector request returned equal anonymous
and restricted-authenticated decoded bytes for gzip and identity,
39,281 decoded bytes, native public max-age/s-maxage 300, Vary
Accept-Encoding, no Set-Cookie. The exact versioned public reader
packed request xneit returned 825,933 identical decoded bytes with
anonymous/restricted gzip and authenticated identity, public native
max-age/s-maxage 2,592,000, Vary Accept-Encoding, no Set-Cookie.
Two anonymous Python urllib identity-body requests reset with
WinError10054; the second had declared full Content-Length, and
neither yielded a valid complete digest. Native parent and child
process identities remained the same and no corresponding native
restart/error was logged. Two bounded direct curl identity controls,
one keep-alive and one Connection: close, both returned HTTP 200 and
all 825,933 exact bytes in 265/211 ms. The two earlier resets are
retained as an unresolved client/transport reliability observation.
Only independently matched gzip responses may be considered for
the limited shared-cache experiment; identity requests remain native.

The controlled read-only observer using the C-local benchmark driver
confirmed actual Chromium's request Accept-Encoding
`gzip, deflate, br, zstd`; anonymous/vector startup and packed xneit
matched the previous exact URLs and public gzip digests.
The logged-in historical P1 context included the stock public
watch AJAX client library in packed version 1rbf3
(833,040 decoded bytes). Both visits had exact fixture witnesses and
no guard or page errors; the diagnostic paints were approximately
1,181 and 1,238 ms respectively. This is separate from the untouched
official first native qualification.


The source audit identified seven full-size viewer/export scripts,
180,745 raw JavaScript bytes (approximately 47 KB gzip without native
minification) in the initial page-owned article dependency closure.
The initial inline reader requires its existing ReaderInk, LayerText and
ViewerOverlay controls, existing CSS, render/bounds/history dependencies
and authorized inline read. Full-size PDF rendering/export/toolbar/pan
and lightbox code can instead be loaded on deliberate View. This
requires an approved first-click loading/cancellation/focus/retry
behavior brief, including unchanged native legacy, mixed and exact-source
routes. The proposed private brief is
`tmp/native-reference-8084/PAGE_OWNED_VIEWER_ON_DEMAND_BEHAVIOUR_BRIEF.md`.
No visible behavior change may proceed until owner approval. The
raw source reduction is an estimate until measured by the native
ResourceLoader; native startup alone can still exceed the deadline.


### Public ResourceLoader cache experiment

MediaWiki's documented public startup/versioned resource caching is
an operator deployment mechanism, not a Layers runtime dependency.
The native reference trial used Apache mod_cache with the normal
authorization path (`CacheQuickHandler Off`), a fresh private dedicated
cache directory, exact verified public URL and gzip request allowlist,
native Cache-Control/Vary, and explicit no-store/no-cache bypass for
every unmatched load.php request. Private API, media and user-specific
responses were excluded. No global cache, main-wiki setting or
security setting was changed.

The combined startup/one public packed script candidate was rejected.
Its first native startup MISS returned HTTP 200 and a new current
unversioned manifest digest after restart at 1,560.75 ms total, with
expected native public headers. The pre-restart digest mismatch was
retained. A separate no-store/no-cache re-admission established that
both anonymous and restricted authenticated current origin responses
matched the current MISS exactly (digest e533fcbf…); the unchanged
current pack xneit remained exact. No claim about the specific
version-hash change across restart is made. A subsequent startup
HIT matched the current origin digest at 10.56 ms total. The
public xneit pack first MISS succeeded with exact bytes at 281.64 ms.
Its anonymous HIT headers arrived in 9.53 ms, but the body reset
after roughly 18.97 seconds. The trial stopped at that failure,
and no comparison workload was run under the combined cache.
The excluded authenticated packed variant 1rbf3 had independently
failed anonymous gzip parity due a native body reset, while the
restricted request returned the expected bytes. The source and
native fixture witnesses matched before/after each diagnostic; the
private trial-cache files and every failure are retained as evidence.

A later narrow startup-only comparator uses a distinct empty private
cache generation, never admits either packed URL, and must separately
verify current native public startup parity and full HIT body,
ineligible query/header/identity and private-path bypass before
any fresh-context performance run. This is a distinct shared-cache
operating condition; the first empty-cache origin response remains
part of the evidence, and historical failed gates remain visible.
Apache's supported cache model is described in the
[official mod_cache documentation](https://httpd.apache.org/docs/2.4/mod/mod_cache.html).


The startup-only native validation passed all 18 protected and public
requests under the narrow comparator. Its no-store anonymous first cold
native response was 880.8 ms total and restricted native response
361.48 ms, both equal current public body digest e533fcbf… and no
Set-Cookie. First startup MISS 200.85 ms total, anonymous HIT
21.02 ms, restricted HIT 12.24 ms, exact decoded body and native
headers. Force reload returned native MISS (200.59 ms headers).
Actual xneit and 1rbf3 packed authorized browser-gzip GETs bypassed
native cache, completed with expected exact digests and no storage.
Identity, unknown, duplicate query, Authorization, Range, no-store,
private API and protected harmless canaries all bypassed or refused as
appropriate; three protected paths returned HTTP 403 and no witness
marker was exposed. Cache entries were one startup entity, three files
13,283 bytes outside the web root. Exact slot, source, DB counts, both
queues and local config matched before and after. No broad URL or
packed response entered the active startup-only cache.

The native-only comparator uses the observed exact vector startup URL
and admitted gzip headers; native max-age/s-maxage are retained with
a private 300-second maximum cache age. Versioned pack and all other
paths stay outside the active cache. The temporary combined candidate
was stopped gracefully; no failed measurements or logs were removed.
The exact-stop utility now explicitly recognizes its own System32
console host while refusing all other non-Apache children and confirming
the exact console cohort before Ctrl-C. Graceful native stops and the
new launcher verified both localhost listener families and preserved
the synthetic SQLite backups and existing services.


## Startup-only comparator (validated, partial improvement)

The same exact native package and saved original fixture were retained.
The separate scored comparator derived its start from the independently
verified previous benchmark page 4/revision 37, without altering its
old records, slot content or old score. It also used the same Playwright
1.58.2 browser/test harness packages byte-verified in a C-local private
operator directory and the same C-local Chromium. The prior baseline
used the existing F-backed Playwright dependency path; record this
small setup difference, along with the startup-only public-cache
condition. No threshold or benchmark browser operation changed.

Independent reader initial retained observation 973.3 ms, five scored
visits **1,018.7, 994.6, 983.8, 989.0, 970.0 ms** (median 989.0 ms),
improved from 1,169.5 ms, all above the 300 ms target. Zero browser
or guard errors. Its startup requests all took 11.1–12.6 ms and ended
2.4–9.4 ms before core image load; the actual scored X-Cache response
header was not instrumented, so the validated startup-cache operating
condition and measured fast responses are retained separately from
unproven individual HIT classification. Packed responses took
261.8–335.3 ms, ended +260.7–340.3 ms after core image, and the
authorized read began +901.4–949.7 ms. The large remaining gap
(about 608–675 ms after packed response) is browser
module/dependency/document readiness, not canvas rendering.
Authorized read durations were 39.6–53.2 ms and read-to-paint about
16–19 ms.

The unchanged full standard comparator completed:

| Run | Native Save (ms) | Native history (ms) | Browser Save (ms) | Full image paint (ms) |
| --- | ---: | ---: | ---: | ---: |
| 1 | 202.951 | 120.577 | 340.25 | 1,097.6 |
| 2 | 121.936 | 89.846 | 334.28 | 173.5 |
| 3 | 201.751 | 112.158 | 361.61 | 63.2 |
| 4 | 174.544 | 93.993 | 332.40 | 83.7 |
| 5 | 197.277 | 90.828 | 430.97 | 92.4 |

PERF-5 native all ten under one second again, all browser Saves below
431 ms. Browser history visits were 1,380.91/291.28/282.42/161.25/242.33
ms. The first visual history remains slow despite the server gate.
PERF-2 standard all-visit criterion still fails at cold 1,097.6 ms,
with all four warm visits passing. The first packed request started
+7.6 ms, ended +324.94 ms, ready +1,019.3 ms (694.36 ms after
response), read +1,025.3→1,076.2 ms, paint +1,097.6. This corroborates
the post-delivery bottleneck observed in independent fresh native
contexts. PERF-1/3/4/6 passed, PERF-7 retains its approved storage
exception. The comparator completed 26 guarded posts, zero browser
errors and the expected cleanup page 4/revision 68 (+31 from r37);
original and complete baseline main/layers slots exactly matched.

The post-score private cache still contained a single startup
entity (three files, 13,466 bytes), exact current decoded manifest
e533fcbf…, refreshed within the native cache age. No packed response
was retained. The exact first empty-cache origin and every first
fresh-client miss remain in evidence. The qualified startup-only
local operator mitigation is useful for repetitive cold browser
requests but is insufficient for full PERF-2. Keep the active
startup-only cache limited to this exact runtime generation, regenerate
the reviewed finite cache rule and use a fresh private generation
directory after runtime deployment, and retain native force reload,
URL/version and private bypass semantics. The failed combined pack
cache namespace remains inactive evidence.

Both native baseline and startup-only comparator removed the previous
Docker reference's intermittent server Save/history duration failures
in their respective scored workloads; independent native and standard
cold reader acceptance remains open. The full-size viewer dependency
split remains a proposed behavior requiring owner approval.
Private comparator receipts:
`USERPROFILE/LayersReference8084/evidence/benchmark-runs/public-cache-reference/`.


Post-comparator, ordinary native runJobs, Layers search reindex and
final native runJobs drained the one pending separate queue job.
Before/after receipts prove p3/r4 and p4/r68 complete native main and
Layers slot bytes, pinned original media digest and geometry unchanged;
both primary and active queue counts zero. Setup and native
maintenance/witness scripts were copied byte-exact into the private
operator directory. Current native reference data remains available
on port 8084; the existing services at 8080–8083 were preserved.


### Bounded native browser readiness trace

A single non-scoring C-local anonymous Chromium trace used exact
original p3/r4 under the current startup-only native cache condition.
The guarded before/after original and benchmark p4/r68 main/Layers
slot bytes, PNG source and both empty queues matched. The browser
closed, with zero browser/guard errors. This is a separate diagnostic,
not a replacement scored visit.

Paint was 1,087.6 ms after image load (image absolute 139.0 ms,
paint 1,226.6 ms). Startup response ended 534.3 ms, packed response
ended 882.5 ms and the authorized read began 1,162.1 ms, a 279.6 ms
post-packed interval. The history.read and mediawiki.api modules
were already observed ready on the first rAF sample at 1,115.7 ms
while the document still reported loading. DOMContentLoaded occurred
at 1,159.3 ms, only 2.8 ms before the read. Render/styles were ready
at 1,153.3 ms; full viewer core/history at 1,163.1 ms. rAF
observations are upper bounds, not precise module execution times.

The numeric anchored renderer trace observed 9,631 events with zero
reported dropped data, retaining no raw trace. During the 279.6 ms
gap, main-thread task interval union was 65.459 ms (about 23%),
EvaluateScript union 1.362 ms, longest task 29.883 ms, FunctionCall
union 23.55 ms, layout 18.115 ms and idle callback 17.628 ms.
This sample establishes a material document readiness/scheduling
component along with the slow script delivery, rather than attributing
the entire gap to Layers evaluation. The stock ResourceLoader
dependency propagation uses idle callback scheduling and waits for
registered dependencies. An earlier read is safe only if the complete
exact article host list is already witnessed, preserving the existing
identity and no-duplicate-request checks. No complete earlier host
witness was established. Do not change the read admission or speculate
about incomplete targets. The proposed on-demand View split still
reduces the initial source closure substantially, but it cannot alone
guarantee the full timing target.

Evidence `USERPROFILE/LayersReference8084/evidence/native-main-thread-trace-r68.json`.
Both native queue counts remained zero after the ordinary maintenance
and trace. The native 8084 dedicated process and validated startup-only
cache remain installed; prior 8080/8083 packages and data are preserved.

### Durable native benchmark admission

The repository's benchmark admission now explicitly recognizes
`reference8084` for the exact native 8084 base/wikiid only, alongside
the independent existing `reference8083` gate. It rejects cross-lane
flags/IDs, both flags, wrong owner, 8080 fallback and disposable use of
the native lane; the read-only native reader whitelist independently
admits 8084 only as a maintained target. No runtime source, native
reader rendering, benchmark scoring threshold or write/cleanup guard
changed. The full 26 fixture regressions passed including explicit
native admission and cross-lane rejection. Targeted ESLint passed all
nonignored changed benchmark code with zero errors (the test fixture
file retains the repository's existing ignore pattern and was executed
directly). The actual native scoring receipts were created using the
previous equivalent independent private admission adaptation and remain
at their exact measured runtime commit.


The persistent native operator now provides a C-only continuation
driver under `USERPROFILE/LayersReference8084/operator/benchmark-driver`,
with exact Playwright 1.58.2 dependency manifests and browser on C:.
The original and continuation runners, their hashes and earlier
measurements remain separate. Future comparison uses an explicit
fresh run label, prior verified full cleanup receipt and unchanged
fixture/budget/guard logic. For the current native runtime consult
`operator/benchmark-driver/CONTINUATION.md` and the cumulative
`evidence/Native-reference-performance-evidence-2026-12-29.md`.
The old benchmark-driver package and source receipts remain immutable
evidence; fresh reviewed integration packages need their own explicit
source/fixture admission before scoring.

### Owner-approved on-demand viewer follow-up

The owner approved the [on-demand View behavior](PAGE_OWNED_VIEWER_ON_DEMAND_BEHAVIOUR_BRIEF_2026_12_29.md)
after the measurements above. The implementation and exact-build
qualification are tracked in the [on-demand viewer qualification](ON_DEMAND_VIEWER_QUALIFICATION_2026_12_29.md).
The original observations and gates remain available for comparison.
