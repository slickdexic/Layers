# Linux cold-start and deployment readiness qualification

December 30, 2026 (UTC) · **PERF-0/2, OPS-2/4, SEC-2, DATA-1.**

The owner requested optimization of the remaining first-process
cold reader on the maintained 8083 Linux-local reference. The
[previous startup qualification](STARTUP_REVALIDATION_TRANSPORT_QUALIFICATION_2026_12_30.md)
established the original Apache/PHP native caching condition under
the owner's verified retained WSL `autoMemoryReclaim=disabled`
configuration. Five fresh warm clients passed (214.6 ms median),
and the first fresh client after a genuine 361-second idle passed
at 208.5 ms. The fresh-process first visit was 711.5 ms. The
temporary exact combined production-style cache comparison also
passed genuine idle at 173.5 ms, while its initially empty
process missed at 806.4 ms. All experimental Apache/PHP settings
were restored. WSL cache-drop events were independently verified
absent and the owner-approved conventional Linux-like test setting
retained. The existing 8083 wiki, container, runtime, original
data and port remain the representative Linux reference.

The unchanged 300 ms criterion is image-loaded to correct visible
layer paint. A genuine initially empty origin is distinct from a
fresh client's first visit to an already ready origin. Both are
measured, and the first cold samples remain in the evidence. A
controlled readiness phase may prepare the supported native
MediaWiki public caches before a production deployment admits
readers. Any such readiness qualification must report its own
elapsed startup and first native request time. It does not change
an observed first-empty-origin miss into a pass.

## Supported native origin review

The current 8083 reference is MediaWiki 1.45.3 with the exact
reviewed Layers runtime `7ac2ad436847892db634ac5638662db8239fb132`,
3,199 files, archive SHA-256
`020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`.
It retains the exact synthetic current p3/r4 image/100-layer source,
the separate fixed history and PDF fixtures and existing account/
role/authorization checks. Docker/WSL running on the C:-backed
Linux-local storage is development infrastructure, not a Layers
runtime dependency. The current original PHP settings include
native shared-memory OPcache/APCu, normal PHP timestamp validation
at 60 seconds, and realpath TTL120. No temporary Apache shared
response-cache or PHP second-level disk cache is active.

The earlier actual ordinary A request timings were:

| Request | Actual first TTFB ms | Warm origin median ms |
| --- | ---: | ---: |
| Native startup manifest | 245.5 | 69.6 |
| Native core/Vector stylesheet | 617.7 | 11.0 |
| Versioned mixed core/reader module pack | 318.1 | 49.4 |
| Authorized private layer read | 38.9 | 16.2 |

The startup manifest, stylesheet and pack are native ResourceLoader
operations with independently verified current versions. MediaWiki
core computes the current manifest dependency/message/file version
hashes before answering a conditional request. It also compiles
native LESS and minifies and packages scripts when its native local
cache misses. The installed core uses its automatic local APCu
server cache for file-content hashes, LESS compilation and minified
content. Those entries do not persist across a complete Apache/PHP
restart. The installed automatic local cache selection is distinct
from configurable main WAN and parser/message caches. The initial
core stylesheet query includes VisualEditor noscript and Vector's
legacy styles, outside Layers. Prior Layers module-partition trials
did not improve the cold-reader result, and the current page-owned
reader already defers the full-size viewer until needed.

The earlier isolated native cold conditional profile took 1,645.952
ms in PHP with 1,198 new cached PHP scripts and 2,234 newly populated
file-content hash entries. The immediate warm native conditional
took 58.306 ms, and the source validation and local state were
retained across later qualified same-process idle. The representative
no-reclaim ordinary cold browser has an important overlapping
native core stylesheet and script-pack generation cost independent
of Layers' source authorization and image paint. A fresh browser
must still load all essential native modules and the authorized
layer data. Changing the public freshness expires values, caching
private reads, artificially delaying the image, bypassing
ResourceLoader or patching core would change the actual gate or its
security/invalidation guarantees. No such change is part of this
qualification.

[MediaWiki ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture),
[MediaWiki object cache](https://www.mediawiki.org/wiki/Manual:Object_cache),
[MediaWiki performance tuning](https://www.mediawiki.org/wiki/Manual:Performance_tuning),
[previous cold-reader and native request partition qualification](COLD_READER_RELIABILITY_FOLLOWUP_2026_12_29.md).

### Supported operational readiness

The existing [development environment readiness procedure](DEVELOPMENT_ENVIRONMENTS.md#native-resourceloader-deployment-readiness--december-29)
documents checking native public ResourceLoader responses after
deployment or worker restart. Production readiness is a standard
operational contract: a process can perform required native file
loading and cache initialization before receiving traffic. This
requires no extension-specific middleware, hidden background requests
or new server architecture. An explicit, bounded public-only
readiness test before a separately fresh browser would preserve
normal native cache expiry and complete authorization checks. The
first-native request waits and total startup-to-ready wall time
belong to the deployment-readiness evidence. The first actual
browser after readiness retains the complete charter pixel/source
gate, along with fresh-origin and genuine idle comparisons.
[Kubernetes workload readiness guidance](https://kubernetes.io/docs/concepts/workloads/pods/probes/).

PHP's supported private `opcache.file_cache` retains compiled
opcodes across same-release restarts with normal source validation
and checksum checking, but does not retain APCu native file hashes,
LESS or minification artifacts. An earlier retained-opcode-only
trial, before removal of WSL idle cache reclamation, improved an
empty fresh visit of 1,835.2 ms to 825.4 ms after a retained restart,
both timing misses. A true empty first generation cannot benefit
from already populated persistent opcode files. PHP preloading
requires a process restart to refresh preloaded classes and
introduces an exact immutable deployment lifetime constraint.
MediaWiki's experimental static-array localization store and
changed main-cache selection have no measured dominant cold-reader
cost justification in the existing CDB/APCu configuration. These
mechanisms are separate from the supported native public readiness
flow and from code changes to Layers.
[PHP OPcache configuration](https://www.php.net/manual/en/opcache.configuration.php),
[PHP preloading](https://www.php.net/manual/en/opcache.preloading),
[MediaWiki localization cache configuration](https://www.mediawiki.org/wiki/Manual:$wgLocalisationCacheConf).

## Actual native cold reader origin diagnostic

The exact retained no-reclaim 8083 baseline and original process
configuration were verified against the preceding final restoration
receipt. A temporary private PHP `auto_prepend_file` observer was
admitted only for anonymous exact marked local diagnostic requests
matching the known synthetic page and native public startup, core
stylesheet and reader-pack routes. It recorded numeric request
wall and `getrusage` CPU deltas and aggregate OPcache, APCu and
file-content hash state. Initial and final snapshots, numeric
storage writes and private observer overhead were excluded from the
native interval. It emitted no web response output and retained no
protected payload, credentials, paths, cache keys or values.
The actual pinned direct guest browser received the exact source,
page/revision/role, correct visible layer pixel, native body and
freshness, direct peer/Host and control guard checks. These two
instrumented browser visits are diagnostics, not substitute scores
for the existing uninstrumented 711.5 ms first-origin result.

The diagnostic fresh-process cold browser painted in 789.8 ms and
its immediate fresh warm browser in 228.8 ms. All guards passed.
The following are actual observed per-request native times, excluding
the observer snapshots:

| Native request | Cold PHP wall ms | Cold PHP CPU ms | Warm PHP wall ms |
| --- | ---: | ---: | ---: |
| Identity | 349.865 | 344.518 | — |
| Article | 202.425 | 202.384 | — |
| Startup manifest | 260.406 | 260.265 | 68.585 |
| Core/Vector stylesheet | 668.601 | 668.516 | 11.450 |
| Reader pack | 335.718 | 335.725 | 48.042 |
| Concurrent VisualEditor pack | 68.701 | 68.688 | — |

Every one of the 14 observed native requests recorded zero block
inputs and zero major faults. The enabled WSL Linux-like page-cache
policy and already-running host remove the earlier observed idle
disk-cost confounder from this measured initial process. The reader
pack and stylesheet native generation are CPU-bound in this actual
diagnostic. Their initial cold costs overlap with startup but
remain on the actual first-render path. Relative to the canonical
article native start, article ended202.425 ms, CSS ran232.428 to
901.029 ms, startup232.688 to493.094 ms, reader pack523.403 to
859.121 ms and concurrent VisualEditor pack526.546 to595.248 ms.
The initial CSS request outlived the other native pack generation.

| Native cold interval | APCu Δentries / misses | File hash Δentries / hits | OPcache Δscripts / misses |
| --- | ---: | ---: | ---: |
| Identity | 6 / 9 | 0 / 0 | 1,125 / 1,125 |
| Redirect | 0 / 0 | 0 / 0 | 43 / 43 |
| Article | 47 / 105 | 13 / 0 | 263 / 263 |
| Startup | 2,502 / 2,874 | 2,235 / 365 | 76 / 77 |
| Core CSS | 2,577 / 2,951 | 2,235 / 727 | 76 / 77 |
| VisualEditor pack | 23 / 25 | 0 / 276 | 0 / 0 |
| Reader pack | 67 / 70 | 0 / 343 | 0 / 0 |

Startup and CSS overlap across workers, so shared-memory aggregate
deltas are not additive or independent per-request attributions.
The identity request alone compiled 1,125 scripts before browser
navigation, and the article another 263. The actual initial reader
pack has zero opcode misses (1,508 cached scripts unchanged) while
it consumes 335.7 ms CPU and causes 70 total APCu misses. Warm
stylesheet/pack had zero opcode misses and CPU about11.46/48.05
ms, respectively. The observer retained only total and file-hasher
APCu aggregates; it did not separately attribute cache keys or
minification and LESS entry categories. CSS and startup cold
observer snapshots cost about11–20 ms separately from the native
interval, and reader pack before/after snapshots took15.592 and
11.229 ms. Warm main route snapshots cost roughly11–14 ms before
and11–13 afterward. The actual development qualification uses
uninstrumented browser scores separately.

This directly localizes the remaining first-visit native cold
processing to CPU and initial native cache population on the
measured requests. Persistent PHP opcodes cannot eliminate the
actual CSS/manifest/reader-pack CPU associated with native cache
generation. Given the preceding retained-opcode-only comparison
and current profile's zero reader-pack opcode misses, repeating
that independent PHP disk-cache trial offers no persuasive route
to the 411.5 ms reduction required by the earlier 711.5 ms empty
browser. No new opcode-only, JIT, main/WAN cache, CDB, preloading,
version or freshness change was installed. Instead qualify the
normal supported public native readiness operation and retain the
first-empty-origin evidence.

Numeric diagnostic comparison SHA-256
`c09de50c6a1085c2c6362923506888f487f849dc9c4522893bc18db90d6e105e`.
The temporary observer and Apache configuration were removed, the
exact browser runner stopped and absence verified. Original Apache
and PHP settings, same wiki/container/image/volume, all 3,199 source
files, fixed media/PDF/source/history slots, synthetic accounts,
role-specific authorized source, root/API/Special:Version, private
HTTP-denial and original API/static transport, migration and
empty queue passed. The same-reference original process restored
at05:20:41.552000923 UTC PID12821. Final private restoration receipt
`testing/layers-reference-8083/release-7ac2ad436847/cold-origin-profile-20261230/restore-26cef10bbd9a4eb7a6e3a7b700dee333.json`,
SHA-256 `c224210b2adebc3fa1c361f499d0b032ee26eb8022b79a221d77b87fd52aceba`.

## Native deployment readiness and first real reader

The actual profile identifies native first-use computation. Apply
the existing supported operational distinction by measuring a
bounded standalone readiness phase followed by the unchanged real
fresh-browser probe. The exact original reference configuration is
retained, no PHP/Apache setting or shared public cache is added,
and the normal current public ResourceLoader routes are fetched
using the pinned direct Linux guest runner before the first browser
exists. The operation uses only the three previously independently
admitted public representations required by the benchmark's reader:
unversioned startup `xt07k`, core stylesheet `170dt` and versioned
reader pack `1xwc6`. Actual current exact native raw queries and
role/body/header/coding proof are bound to the earlier no-reclaim
origin receipt (SHA-256 prefix `6498d4b9`). The URL tokens belong
to the verified current site/release and must be rederived for
changed source or configuration. A normal first pass and exactly
one repeat of these three public requests, in that fixed order,
constitute the explicit readiness workload. No private/API/media
request or browser profile is prepared. No background warming,
new proxy, service, cache policy or Layers runtime code is involved.

The first pre-input harness attempt stopped before any HTTP because
the serialized exact public input object had sorted keys while
the guard expected insertion order. The exact runner was removed;
the failed receipt is retained. The corrected unique harness checks
the exact expected key set and then explicitly iterates the fixed
order. There were no requests or response records in the failed
attempt and no origin warmup or restart between the failed and
corrected input checks. Source, HTTP status/peer/headers/body/role
and native freshness gates were unchanged. The fresh native process
began05:21:50.827 UTC PID13806.

The corrected attempt passed all six actual native public response
guards (ordinary HTTP200, exact peer/canonical Host, no cookies or
Auth header, no redirection or private routes, no shared-cache
response Age/X-Cache, exact ETag, body sizes and independent encoded
and decoded SHA-256, native 300-second or 30-day freshness with
native revalidation guidance, JavaScript syntax and CSS MIME).

| Public route | First TTFB ms | First total ms | Repeat TTFB ms | Repeat total ms |
| --- | ---: | ---: | ---: | ---: |
| Native startup manifest | 674.58 | 678.61 | 73.01 | 73.49 |
| Core/Vector stylesheet | 624.20 | 624.70 | 18.47 | 19.00 |
| Exact versioned reader pack | 313.98 | 332.20 | 47.40 | 51.81 |

The total six-request readiness loop took1,783.18 ms, host-observed
readiness wall2,110.94 ms. Actual container-start-to-ready elapsed
131,335.84 ms including operator staging and the first fail-closed
input correction. That full wall receipt is retained separately
from the actual initialization loop. This is a controlled, explicit
pre-admission native readiness operation whose first requests have
the real CPU cost of populating MediaWiki's existing caches.
It is not a measurement of a browser on a genuinely empty server
process. The existing earlier unprepared 711.5 ms browser and
profiled 789.8 ms diagnostic remain recorded timing misses.

### First-ready actual fresh-browser result

Immediately after successful readiness, the identical previous
ordinary native Linux baseline browser driver created its first
new independent profile and visited the exact source/owner stored
reader. No browser cache, private read, user session or prior
visitor was primed by readiness. All exact source and pixel, role,
private authorized-read and canonical direct-peer/Host guards
passed with zero page or guard errors. The pinned browser driver
retains its original raw first-sample label and behavior; the
separate host conditions describe this actual first visit as the
first fresh browser after explicit deployment readiness.

| Navigation-relative event | First-ready ms |
| --- | ---: |
| Document headers / end | 126.2 / 128.6 |
| Image loaded | 148.1 |
| Startup request / headers / end | 133.4 / 213.7 / 216.6 |
| Core CSS request / headers / end | 133.1 / 154.3 / 156.4 |
| Reader pack request / headers / end | 223.0 / 274.5 / 280.5 |
| Authorized read request / headers / end | 312.9 / 364.6 / 367.4 |
| Correct visible pixel | 383.9 |
| Reader paint after image | **235.8** |
| Full observer interval | 395.9 |

The unchanged 300 ms target passed by64.2 ms on the first actual
fresh browser admitted after explicit readiness. Normal startup,
core CSS and reader-pack native TTFB were80.3,21.2 and51.5 ms.
The ordinary identity request took70.35 ms before navigation; the
separate VisualEditor module loaded naturally from the browser
and had not been included in readiness. All subsequent five fresh
warm browsers also passed (207.3, 226.0, 216.6, 214.2 and 204.5 ms,
median214.2). All six browser visits retained exact source and
current native version authorization, original 800×600 image with
100 saved layers, canonical direct peer, one authorized private read,
visible controls, inline readiness and deferred full-size View.
No public response was delivered through a shared cache. The last
startup response finished05:24:17.086 UTC, last browser closed and
quiet began05:24:17.772 UTC. Earliest C05:30:18.772, with no other
operator HTTP/CLI during the genuine idle interval.

### Genuine idle after explicit readiness and final proof

The seventh independent fresh browser reached the correct visible
pixel in **216.6 ms**, after 361,070 ms of genuine no-request/no-browser
inactivity and a prior startup response age of361,756 ms. The actual
same native process and original Apache/PHP settings remained active
from the explicit native readiness through all seven fresh profiles.
The unchanged full actual source, correct pixel, native public version
and private authorization, direct peer/Host, reader controls and
freshness guards all passed. No shared HTTP response cache, PHP disk
cache or changed source-validation/realpath setting was used.

| Navigation-relative event | Idle C ms |
| --- | ---: |
| Image loaded | 58.4 |
| Startup request / headers / end | 49.2 / 126.7 / 128.9 |
| Core CSS request / headers / end | 48.7 / 66.2 / 68.4 |
| Reader pack request / headers / end | 135.3 / 188.3 / 195.1 |
| Authorized read request / headers / end | 226.1 / 247.8 / 249.8 |
| Correct visible pixel | 275.0 |
| Reader paint after image | **216.6** |
| Full observer interval | 286.8 |

The actual native startup TTFB was77.5 ms, CSS17.5 ms, reader
pack53.0 ms and private authorized read21.7 ms. All seven actual
readiness-following browser visits passed 300 ms and all source,
role, freshness and pixel guards. The separate readiness result
preceded the initiation of the fresh-browser benchmark by8,561.33
ms, with no other requests or preparations in between.

The exact verified prior public role/body manifest SHA-256 is
`6498d4b9b192dceec792fcac05126f16865094c68d90eb5e79ab31b79b577f23`.
The failed pre-request input receipt SHA-256 is
`81079ea3088de3f01d524012d5b5b8a1797c849cf414f8eb5c196d28e5e1c392`;
its exact runner absence/cleanup SHA-256
`c3ad01fdf192de280779b0fdc3b27c6dd3e952287f84c66e31b505ad610901e9`.
The exact successful six-request readiness receipt SHA-256 is
`f88e1b9da73fc9ec6ec4298f2f44bd1bbed793d3cbb0da3c976485c00edcaf8f`.
The final actual browser comparison SHA-256 is
`9fd1c64e8ba15b618ddfdf221e631cef1d93545d6523125a51c0b633d8663a2b`;
event file SHA-256
`c752f1eed2db0c8e7049c6eb95c8e29b3ebf02efad21836ae5a3964af55f300f`.
Exact corrected runner stopped and verified absent (cleanup SHA-256
`0f57083174691c5717df305ff656feed7d6059143fdcda1e5771cff72fccb5fb`).
The successful readiness and browser receipts are under the private
`testing/layers-reference-8083/readiness-native-baseline-7ac2ad436847-browser-v2/`
root. Independent final original 8083 verification at the same
process PID13806 started05:21:50.82752182 UTC, with no failures, all
3,199 runtime files/modes, exact original Apache/PHP settings,
source/PDF/raw history slots, fixture/accounts/roles, root/API/
Special:Version, HTTP protection and native transport policy,
migration and empty queue. `final-original-verification.json`
SHA-256 `bfaf21fdd48807174ea7bc62c974629c58e9f6e747913ed2e47a5d94e714f3ba`.
No temporary configuration, cache or runner remains on 8083.

## Owner's separate local test account

During the task the owner explicitly requested a personal local
8083 testing account and approved the private username with local
administrator rights. Creation was deferred until the actual
performance measurements and original-account/fixture verification
finished. The owner can sign in to `http://localhost:8083/` with
the unique generated temporary password provided privately in the
owner's Windows profile, outside the served checkout and version
control. Do not copy that credential into benchmark artifacts,
documentation or any other wiki. The new account has the local
`sysop` group and verified `edit`, `createpage`, `editlayers` and
`layers-admin` rights. The existing dedicated benchmark accounts
were preserved, and the owner was given the private login details.

The supported native MediaWiki `createAndPromote` maintenance
operation created exactly the new owner test account and explicit
`sysop` group and the native `Maintenance script` rights-log
performer (ID5) with no explicit groups. The generated password
was supplied to the guest via stdin and written only to the
owner's ACL-restricted local credential file. An initial post-create
strict account count expected just the new owner and stopped when
the core's normal rights logging also created the maintenance
performer and two deferred jobs. Independent read-only inspection
proved both new rows were exactly the expected owner and native
system accounts. The original three account identities/group
assignments matched byte-for-byte by their prior aggregate digest.
The two native rights/recent-changes jobs were run and the queue
drained. Corrected final verification authenticated the new owner,
confirmed actual native sysop/Layers rights, ended the operator-only
verification session and verified the exact unchanged 3,199-file
runtime and original Apache/PHP process, same saved page6 /
revision298 / image2 / legacy-layer-set0 count, queue0 and all
other original wiki identity, configuration and data. The account
count increased3→5 solely from the explicitly authorized owner and
native rights-log system account, and explicit group count3→4.
Actual new account addition is recorded after, and separately
from, all previous immutable performance/revision fixtures and
account proofs. Future benchmarks should witness the expanded
account baseline while preserving the original benchmark actors
and the owner's own subsequent testing content. Use independent
test pages/uploads rather than modifying the fixed benchmark
fixtures needed for repeat qualification. Final account receipt
SHA-256 `2c08b29008eebb13066cd9a360e99191c302a10421f26d968666abe4531ef948`.
[MediaWiki native account maintenance utility](https://www.mediawiki.org/wiki/Manual:CreateAndPromote.php).

## Disposition

| Ordinary Linux 8083 reader condition | Actual image-to-correct-pixel ms | Result |
| --- | ---: | --- |
| Existing unprepared first-origin browser | 711.5 | Miss |
| Current separate profiled first browser | 789.8 | Diagnostic miss |
| First independent browser after explicit native readiness | **235.8** | Pass |
| Five subsequent fresh clients after readiness, median | **214.2** | Pass |
| Genuine 361-second native idle after readiness | **216.6** | Pass |

**PERF-0/2, OPS-4.** The first actual fresh reader after explicit
supported ordinary native readiness and all following fresh/idle
visits now meet the unchanged 300 ms gate. The native readiness
loop's actual first work remains accounted for, and the completely
unprepared first-process origin result remains open. The actual
cold request profile shows CPU-bound initial MediaWiki startup,
core CSS compilation and pack generation under the corrected
Linux-like host. It provides no persuasive evidence for further
second-level opcode, runtime-cache or Layers-specific source
tuning to eliminate the true first-use cost. Apply the explicit
readiness phase in the representative deployment process and
measure readiness and first-user latency separately. No new
runtime dependency, server policy, code change, cache-expiry
override or speculative workaround is retained.

**SEC-2, DATA-1.** All actual diagnostic and qualified reader
source, role, private authorization, request, body and pixel
guards passed. Diagnostic artifacts and temporary runners were
removed, exact original wiki configuration and data verified.
The sole subsequent owner-directed database change is the separate
administrator account and its native rights-log system performer,
verified with prior synthetic accounts and data preserved. All
generated account credentials remain private. The representative
Linux test configuration and 8080 integration are preserved.
