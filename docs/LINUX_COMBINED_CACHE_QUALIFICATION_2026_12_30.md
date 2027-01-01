# Guarded Linux-local 8083 combined cache qualification
December 30, 2026 (UTC) · **PERF-0/2, OPS-2/4, SEC-2, DATA-1.**

The owner approved one further reversible production-style cache stack
on the existing Linux-local 8083 reference after the
[PHP opcode disk-cache qualification](LINUX_OPCODE_DISK_CACHE_QUALIFICATION_2026_12_30.md).
The measured separate opcode candidate improved its first same-release
restart result from 1,835.2 to 825.4 ms, but missed 300 ms, with the
native startup and first reader pack TTFB at 286.9 and 378.4 ms. Its
first fresh browser after real 361-second idle reached the correct
pixel in 771.6 ms, with startup TTFB 275.8 and pack TTFB 366.8 ms.
All exact correctness/authorization guards passed. That candidate was
removed and the exact prior PHP/Apache configuration verified restored.
The independent no-file-cache Linux baseline first-process and
true-idle misses were 1,997.3 and 554.9 ms respectively, with all five
warm-origin fresh clients passing (median 245.6 ms). Native 8084's
separate actual long-idle miss and raw Windows/HTTPS interception
findings remain open.

## Candidate and acceptance conditions

The combination uses three supported deployment-level mechanisms on
the same exact reviewed synthetic MediaWiki reference:

- The ordinary private PHP 8.3 second-level opcode file cache with
  shared-memory OPcache enabled, source timestamp validation at the
  original 60-second frequency, file-cache checksums enabled, JIT
  and CLI cache disabled as before. Each measured exact-build
  generation starts with a new empty private directory and is
  organically populated by the recorded normal visit.
- A guarded finite Apache `mod_cache` disk policy for exactly six
  independently qualified public ResourceLoader routes, two observed
  content-encoding request variants each. Native public unversioned
  startup and stylesheet freshness remains 300 seconds with native
  60-second stale-while-revalidate where emitted; native explicit
  versioned pack freshness remains 30 days. Source version/ETag and
  authorization checks do not change. Preserve normal HTTP processing,
  no-store and force-reload decisions, no private/API/media caching,
  and no caching arbitrary queries, versions, protocols or encodings.
- The PHP realpath cache TTL of 600 seconds for this immutable exact
  image generation. The preceding isolated web-SAPI observer confirmed
  the active 120-second baseline, capacity 4 MiB and nonzero realpath
  entries, with no `open_basedir` constraint. Preserve the actual path
  cache capacity and normal PHP source timestamp validation, all
  MediaWiki ResourceLoader version/source checks and original file
  resolution semantics. Any release/source path change requires the
  normal reviewed image activation and new exact cache namespace.

All temporary cache directories are outside the document root and media
aliases, within the existing Linux-local container overlay, with dedicated
private ownership and verified absolute paths. Compiled PHP artifacts can
contain private literals; record only count, byte total and file-type/
ownership metadata, never compiled contents. Public ResourceLoader
body hashes are permissible only for the independently qualified exact
nonpersonalized routes. No production settings, system trust, Norton
setting, host-wide network configuration, wiki runtime code, data volume
or additional web port is involved. Preserve the exact original
Apache API-close and static Keep-Alive recipe, full runtime/config/
fixture checks and mandatory rollback after the trial.

The exact maintained wiki is MediaWiki 1.45.3 and reviewed Layers
`7ac2ad436847892db634ac5638662db8239fb132` (3,199 files, archive
SHA-256 `020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`),
image `sha256:fa6168080ba99afdad721b4dde82ae7a158d32892eebb8374ce53852a46c3f92`.
Retain the named original 8083 `/data` volume, page 3/revision 4
100-layer generated source, current benchmark page 4/revision 298 and
retained r267 exact slots, stable page 6/revision 9 and saved PDF,
synthetic accounts, completed migration and empty queues.

[PHP OPcache configuration](https://www.php.net/manual/en/opcache.configuration.php),
[PHP realpath cache TTL](https://www.php.net/manual/en/ini.core.php#ini.realpath-cache-ttl),
[MediaWiki ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture)
and [Apache mod_cache](https://httpd.apache.org/docs/2.4/mod/mod_cache.html).

### Secure admission and separate measured generation

Before a scored run, identify six exact native 8083 loader queries
using the actual site module versions and the original canonical
English/Vector flows. Site-dependent version tokens from 8084 cannot
be assumed reusable. Use a private, separate no-store origin preflight
with direct origin response status, body, ETag, Cache-Control, encoding,
Vary and Set-Cookie absence verified for anonymous and the existing
restricted synthetic actor, including gzip-only, the observed browser
coding order and identity as a nonadmitted control. No protected data
or credentials are logged or cached. The query/role/encoding admission
must be based on independently exact response parity and actual native
public policy. Validate authorization, source and private routes before
enabling shared storage. Reject ambiguous or unverified entries.

Use a separate exact limited qualification cache directory for measured
role-order HIT/byte parity, native force-reload, identity, explicit or
implicit fresh-close where excluded, alternative protocol, range,
wrong or reordered query/version/host/method/coding, Authorization and
Proxy-Authorization, private/API/media/guard bypass controls, with
expected native response semantics and aggregate inventory stability.
Keep normal Apache processing (`CacheQuickHandler Off`) and native
source checks in place. The approved public-only admission must never
select unrelated requests; the unversioned cache expiry must remain
bounded to the native window and the versioned entries to their
verified native explicit lifetime. No authorization bypass, stale-on-error
extension, manually fabricated Age or disabled timestamp validation.

Only after those preconditions pass, activate the same admitted policy
with a new empty measured public-cache namespace and new empty opcode
generation, and restart the same existing container. No qualification
HTTP request or cache body is carried into the measured generation.
Both types of temporary cache only populate through the disclosed
ordinary fresh-profile measurement series. Verify aggregate inventory
and exact configuration before first browser admission.

The direct Linux browser runner repeats the validated pinned
Playwright 1.58.2/Chromium 145.0.7632.6 image
`sha256:6446946a1d9fd62d9ae501312a2d76a43ee688542b21622056a372959b65d63d`,
one temporary non-root runner at a time in the same existing container
network namespace, canonical `localhost:8083` URL/Host and actual
direct guest socket `127.0.0.1:80`. The original native reader exact
source/100 layers and visible pixel, page/revision, author controls,
same-origin read-only guards and image-relative 300 ms deadline remain
unchanged. The separate siteinfo identity GET is the only pre-navigation
request as in the preceding reference comparison. No port is added or
published. Full navigation through paint and actual native request
timings/cache-state/age accompany every observed result.

The three primary process/cache conditions are:

1. A first ordinary actual fresh-profile visit after restart with both
   newly empty measured generations, with only that actual workload
   and identity request generating the relevant public and opcode files.
2. A same-release restart retaining exactly the ordinary A-generated
   files while the native startup/stylesheet freshness is still valid,
   followed by first fresh-profile B visit and five warm-origin fresh
   visits. Record actual cache HIT/MISS/revalidation and native Age and
   body parity. Retained fresh startup and versioned public pack HITs
   are a real restart delivery condition, separate from cold-origin
   generation.
3. A genuine at-least-361-second idle period with no intervening HTTP
   or open browser after the last measured warm visit, followed by a
   fresh browser on the same process. Startup and any expired unversioned
   stylesheet must revalidate or reach the current origin, retaining
   exact native headers and source. Versioned public packs may be HITs
   within their actual native lifetime. Record the timing even if any
   cache state or measured deadline fails.

Perform post-score actual web-SAPI, body/cache, package/source/role/
fixture/queue/HTTP-guard and process checks. Remove all exact candidate
overrides, directories and temporary runners, restart and verify the
original maintained 8083 configuration and exact retained data. Native
8084 and 8080 runtime architecture remain unchanged.

## Exact origin admission

The initial read-only server gate passed on the original 8083 process
with file caching disabled and realpath TTL120. Baseline receipt
SHA-256 `28b017375397afa0573e1187dd64f72c91e83611c967b52da57eff21de876a1d`
records original module, package, fixture, account and queue state.

The first origin preflight stopped before browser route capture at a
fixture hash comparison. Its implementation compared raw slot content
with the earlier full-slot JSON object digest. The failed receipt
SHA-256 `b523d9fc32a9c82d0a885fdca3e42ae95ae76dca015bdee0a3cf9c95554aa170`
is retained. The corrected preflight uses the original Python
`json.dumps(sort_keys=True)` serialization for exact saved slots and
independently hashes each native serialized slot at the fixed revision
before and after the qualification. This preserved the previous
fixture gate and added the raw native comparison. No cache was active
in either origin preflight.

Corrected origin receipt SHA-256
`4761dbe8e47653de486c8105bf8fcd438cd9b8359a873437e9702590b29c32a7`
passed all 36 direct no-store role/coding controls, with exact SHA-256,
gzip integrity, native status, ETag and script/style content checks.
All six native browser/module queries were independently derived on
8083. The actual native startup and core style versions are `xt07k`
and `170dt`; the public reader pack is `1xwc6`; the form style and
pack versions are `12t4p` and `l509i`; the authenticated-flow pack is
`138h6`. Anonymous and restricted actor responses matched for each
exact query and coding, with `Vary: Accept-Encoding`, no `Set-Cookie`,
the original verified public 300- or 2,592,000-second native freshness
policy and applicable 60-second revalidation window. The largest
gzip body was 177,242 bytes, below the 184,320-byte admission limit.
The restricted exact-source and authorized read checks, role-dependent
Edit control, original saved revision/slot hashes and unchanged
native raw slot hashes also passed. The original reference image,
configuration, process and data remained intact during admission.

## Temporary public cache security and storage qualification

The first configuration preflight rejected the assembled nested Apache
sections before the candidate activated. Automatic restoration of the
original configuration, private directory cleanup and exact package,
data, HTTP guards and queue checks passed (restore receipt SHA-256
`a0c85190b28cfb353b18e28386e435378cba4c3fc0f4037d3306e7b09bb9387d`).
The corrected preflight parses the identical complete candidate bytes
from a uniquely named private pending regular file, atomically activates
that file and verifies actual normal Apache syntax before restart.
The immutable configuration SHA-256 was
`bd485e2ad5bb571818570b35997ed3205a5a30a3473c15397789d7fc68ab2f39`.
The new qualification directory started empty, mode0700, owned by the
web account. Native PHP settings remained the original TTL120 and
disabled second-level cache for admission. Exact restart handoff
SHA-256 `12f8dc384a503ed389e5e3556251f5d9fdc8543b416f47e631c7c601277621d6`.

The installed cache passed the full independent qualification
(receipt SHA-256
`7ac11310f1e0ac30f4cbc9cc40679e52633851560b9f4dfecded297210dedc9f`):

- 36 positive controls, including 12 exact initial MISSes and 24
  role-crossing HITs. The observed HIT header intervals were
  0.425–5.087 ms with the same exact native public representations.
- All 97 negative requests had no `X-Cache` and left the admitted
  physical inventory byte-identical. These included unapproved raw
  queries, coding, connection or protocol, Host, authentication
  headers, method, Range, private/API/media and protected marker
  controls. The exact native request processing and authorization
  remained intact.
- All 18 force reload/Pragma controls produced MISS with exact
  native body parity. No source validation or freshness control was
  bypassed.
- The final admission generation held exactly 12 admitted encoded
  body variants, 30 files and 1,144,718 bytes. Inventory SHA-256
  `1f38fcdcb3d28bf84d27efe1c6dd5796f73c6a0c1e34e49401ed5e29bca8f64c`.
  Independently inspected metadata contained no Cookie, Set-Cookie,
  Authorization, Proxy-Authorization, Referer or Origin headers.
  No private raw metadata or payloads were written into the evidence.
- The authorized native private read, anonymous/restricted edit
  distinction, exact saved100-layer source, canonical and raw saved
  revision slots, original containers and candidate configuration
  remained verified. The exact qualification runner was stopped and
  removed (receipt SHA-256
  `fad287166ab8990abbafb23b64f9bfa544534d41419014b5a77118f075f5f5b3`).

The independent post-admission guest filesystem proof again matched
all 12 encoded entities and 30 files, their exact query/coding,
encoded body hashes and native headers and absence of private request
metadata. Package, source, original PHP configuration and queues
remained exact. Its receipt SHA-256 is
`f0f1aa3709a5540548b8bb8cad4200bed2f72d2f4bd711bc5fcd39d01f352f14`.

This finite cache policy is a controlled test of the actual six
observed exact public routes on this immutable synthetic site and
configuration. Admission evidence does not establish the safety of
arbitrary ResourceLoader requests or future site/module versions.

## Timed actual reader visits

Both new measured private cache namespaces were verified empty after
the same-container restart at 03:47:08.129997645 UTC (PID44260,
handoff SHA-256
`7824f368533115db68fa7699b94cdfebf18b766b3c625f1d9c0b4ae3140d496e`).
The qualification directory remained separate from the measured cache
root. Actual syntax, original settings apart from the approved cache
and TTL changes, exact source/fixtures and zero queues passed before
the first normal browser. This is a fresh process and empty measured
cache generation on an already running host following admission;
the Linux operating-system filesystem cache was not flushed.

### A · Empty measured generations

The single ordinary fresh-profile reader rendered the correct pixel
and all exact source, role, request and cache guards passed. The
image-to-correct-pixel interval was **820.5 ms**, a timing miss.
Full navigation to the final observer result was 1,211.4 ms.
All three observed public startup/core stylesheet/reader-pack routes
had actual cache MISS with no Age, matching exact admitted native
headers and decoded bytes. Encoded body sizes were 12,282, 8,908
and 173,848 bytes respectively. Direct guest peer and canonical Host
and the authorized exact 100-layer saved source were verified, with
zero page errors. No qualification entry was loaded by this visit.

| Event (navigation-relative) | A ms |
| --- | ---: |
| Document headers / end | 352.2 / 355.2 |
| Image loaded | 376.0 |
| Startup request / headers / end | 368.1 / 646.9 / 650.3 |
| Reader pack request / headers / end | 660.9 / 993.0 / 997.2 |
| Authorized read request / headers / end | 1,106.7 / 1,164.1 / 1,167.3 |
| Correct visible pixel | 1,196.5 |
| Reader paint after image | **820.5** |

Startup TTFB was 278.8 ms, reader-pack TTFB 332.1 ms, and authorized
layer read TTFB 57.4 ms. The actual A receipt SHA-256 is
`b1e58a635baa320d093cb7b6cba4ac6d0788ef02ba19ec787b26536491386506`.
The temporary runner was stopped and verified removed (cleanup
SHA-256 `e5e3c9e2330c0f76cb2511f98ea4192d4d98873e6972f15b0a673e384f6dc83c`).
The startup response finished at 03:47:51.561 UTC, the basis for the
native-freshness handoff to B.

### B · Same-release restart retaining only the measured A generation

The ordinary A traffic generated 1,567 private opcode files in
343 directories (39,039,504 bytes) and three exact public HTTP
entities in nine files and 15 directories (199,177 bytes). Only the
actual browser coding for the observed startup, core stylesheet and
versioned reader pack was generated. Aggregate compiled-cache
metadata and exact public body/metadata digests remained identical
through the same-container restart and read-only CLI checks.
No other HTTP request occurred. The fresh B process started at
03:48:43.944227241 UTC (PID45547), with the startup/core-style age
verified inside the original native 300-second freshness window.
The retained-cache handoff SHA-256 is
`f214a257d9a3ee1b65d75d376b40321a896d8b8f6199d91c61a12680a48a6a77`.

The first actual fresh-profile browser after that restart reached the
correct visible reader pixel in **126.6 ms**, meeting 300 ms with
all guards passing. Actual startup, core stylesheet and versioned
reader pack were exact verified HITs at native Age86 seconds.
The direct guest peer, canonical Host, native response headers and
exact decoded body hashes and encoded sizes all passed. The result
is an improvement of 84.7% over the previous standalone opcode
retained-cache 825.4 ms result. This is a legitimate retained-fresh
public delivery condition, with cache files generated by the ordinary
measured A visit and no separate synthetic warming.

Five further fresh-profile warm-origin visits all passed the same
actual source, pixel and cache-state guards, with native HIT age
87–92 seconds for the three exact public routes.

| Fresh browser after B restart | Image-to-correct-pixel ms |
| --- | ---: |
| B first visit | **126.6** |
| Warm 1 | 111.5 |
| Warm 2 | 120.1 |
| Warm 3 | 116.8 |
| Warm 4 | 108.5 |
| Warm 5 | 109.7 |
| Warm median | **111.5** |

The warm median is 56.3% below the preceding standalone opcode
median of 255.4 ms. These visits used a valid retained native
startup/style generation and an independently verified versioned
reader pack. They do not establish the result once the unversioned
startup and style entries actually expire.

| Event (navigation-relative) | B first ms | Warm median ms |
| --- | ---: | ---: |
| Document headers / end | 120.5 / 123.6 | 52.5 / 56.0 |
| Image loaded | 167.9 | 106.1 |
| Startup request / headers / end | 136.2 / 138.6 / 145.1 | 74.3 / 77.1 / 81.2 |
| Core CSS request / headers / end | 135.9 / 136.4 / 143.9 | 70.4 / 71.2 / 79.8 |
| Reader pack request / headers / end | 186.2 / 186.7 / 193.1 | 119.3 / 119.8 / 124.4 |
| Authorized read request / headers / end | 231.1 / 268.7 / 270.5 | 166.1 / 187.5 / 189.2 |
| Correct visible pixel | 294.5 | 217.7 |
| Reader paint after image | **126.6** | **111.5** |
| Full observer interval | 337.7 | 229.2 |

The startup and reader-pack TTFB were 2.4 ms and 0.5 ms on B;
the same public delivery medians were 2.4 and 0.4 ms among warm
visits. The authorized layer read still completed via its current
native origin (B TTFB37.6 ms, warm median21.7 ms), with no caching
of the private API.

### C · Genuine idle beyond native startup expiry

After the last warm browser closed, the measurement runner remained
quiet for 361.049 seconds with no open browser or intervening source,
startup, API or cache diagnostic request. The new fresh visit had
361.757 seconds since the last measured startup response and the
original A generation was approximately 455 seconds old. The actual
startup and core stylesheet returned newly dated native HTTP 200
`REVALIDATE` responses on the direct guest path at 03:55:26 UTC,
without stale Age. The versioned reader pack remained an exact
native-fresh HIT at Age455 seconds. All actual body hashes, encoded
sizes, headers, canonical Host, direct peer, intact authorization,
exact saved source/100 layers and pixel checks passed. There were
zero page errors. The existing separate VisualEditor public pack
`z106z` remained outside the six-route policy, with no `X-Cache` or
Age and its native 30-day HTTP200 response. It was not on the
Layers critical path. There was exactly one authorized layer read
and no other-origin or unapproved-method request.

| Event (navigation-relative) | C ms |
| --- | ---: |
| Document headers / end | 71.4 / 73.4 |
| Image loaded | 90.9 |
| Startup request / headers / end | 86.3 / 1,355.1 / 1,357.1 |
| Core CSS request / headers / end | 85.9 / 129.3 / 134.6 |
| Reader pack request / headers / end | 1,367.0 / 1,369.7 / 1,373.8 |
| Authorized read request / headers / end | 1,413.0 / 1,441.4 / 1,443.6 |
| Correct visible pixel | 1,492.4 |
| Reader paint after image | **1,401.5** |
| Full observer interval | 1,501.1 |

The unchanged 300 ms gate failed by 1,101.5 ms. Native startup
revalidation TTFB was 1,268.8 ms. It finished 1,266.2 ms after
image load, before the cached reader pack could be requested. The
stylesheet revalidation TTFB was 43.4 ms, versioned reader pack HIT
TTFB 2.7 ms, and authorized layer read TTFB 28.4 ms. The resulting
1,401.5 ms paint is 81.6% slower than the separate standalone opcode
idle result of 771.6 ms and 152.6% slower than the previous unchanged
Linux idle result of 554.9 ms. The combined trial shows that the
startup revalidation path remains the critical bottleneck even when
the reader pack is immediately available. A single idle comparison
with three configuration changes does not identify the cause of the
slower native startup or quantify an independent path-TTL effect.

The B/warm/C actual browser receipt SHA-256 is
`c0711bfed6562d27a051992643800e1feb0505d4ba3cdcc21dc44438c1279a4f`.
The exact B/C browser runner was stopped and verified removed
(cleanup SHA-256
`501215bff1dd2fc11b36569ed56b6887c701449eb3590c3ab536ef10281915d0`).
The pinned reviewed image remains available for repeat qualification.

## Deferred live verification and exact restoration

The post-score guarded diagnostic confirmed actual web-SAPI PHP
8.3.31 `apache2handler`, the exact private second-level cache path,
checksum and timestamp validation enabled with the original 60-second
frequency, JIT and CLI cache disabled, APCu active and 1,565 scripts
in shared-memory OPcache. The actual realpath TTL was 600 seconds,
capacity 4,194,304 bytes and no `open_basedir` restriction. The
isolated final observer worker used 1,576 bytes and 19 path-cache
entries. These are post-score settings and isolated worker values,
not a sample of the expired startup request's internal profile.

The private generated opcode cache had 1,568 binary files in 343
directories, 39,049,264 aggregate bytes. The exact public measured
cache retained three body entities, nine files, 15 directories and
199,229 bytes. Inspection matched the original A native startup and
core stylesheet body hashes and body modification times, with their
headers refreshed on C at Unix timestamps 1798602927 and 1798602926.
The versioned reader-pack header timestamp remained the A value
1798602471. Its Age455 response was therefore within the verified
native 30-day lifetime. No private request metadata was present.
No compiled file contents were inspected or recorded.

Actual post-score anonymous and restricted API requests both
returned the exact authorized saved 100-layer source with native
private cache policy and no `X-Cache`. Edit control was correctly
absent/present by role. All three fixed raw saved revision slot
hashes matched the independent origin preflight before and after
these checks. The post-score diagnostic and private requests left
the exact public cache inventory unchanged.

Mandatory rollback restored the original Apache module inventory,
Apache policy and PHP INIs/settings, with file caching disabled and
the original TTL120. All three exact private temporary cache
directories and candidate overrides were removed after the original
same-container process restart at 03:56:25.08250614 UTC (PID48097).
No temporary configuration or browser runner remains. All 3,199
package paths/modes/digests, exact private settings, fixed saved
fixtures and raw retained slots, source/PDF, synthetic accounts,
root/API/Special:Version, explicit HTTP denial boundaries, original
API-close and static Keep-Alive protocol, migration and empty queue
passed the final actual verification. The same original image,
container and named data volume remained in use.

The final combined trial restoration/verification receipt is
`testing/layers-reference-8083/release-7ac2ad436847/combined8083-cache-trial-20261230/restore-e1cd84a983a14836b03585a4e7373328.json`,
SHA-256 `4b45e74a5026cbb19a100608e4314fd5df30f7d9b93f0451dbd903f8a5eb4713`.
All candidate and original runtime correctness checks recorded no
failures.

## Disposition

**PERF-0/2, OPS-4.** The guarded exact public cache and private
opcode/realpath combination establishes the 300 ms gate in the
retained-valid same-release restart (126.6 ms) and five fresh warm
visits (111.5 ms median). The initially empty cache (820.5 ms) and
genuine expired-startup (1,401.5 ms) both miss the same gate. The
trial's independent actual cache delivery, integrity and security
conditions passed. This is meaningful evidence for ordinary
legitimate fresh public cache delivery. The unchanged universal
reader criterion remains open. The candidate was expressly
reversible and its exact original configuration has been restored.

The versioned pack is no longer the critical cost on the expired
visit. Native MediaWiki startup revalidation must complete before
the reader module is requested. Its measured 1,268.8 ms TTFB was
the dominant delay. The current evidence does not distinguish
conditional origin generation, Apache/PHP worker state, filesystem
metadata, shared-memory or other origin variation as the cause of
the regression. Treat these separate exact observations as bounded
reference results rather than an isolated causal A/B of any one
setting.

One concrete difference between the two measured idle conditions
is that A generated native startup on the earlier Apache process,
then B restarted the container retaining the ordinary HTTP and
opcode cache files. B and all five warm clients received startup
HITs, so those visits did not run the native startup/version walk
on the new process. C may therefore be the first use of its native
startup-specific origin state in that PHP generation. The previous
standalone opcode trial actually visited the native startup origin
on each warm visit. Persistent opcode files preserve compiled PHP,
while ResourceLoader module versions and worker path/shared-memory
state are distinct. TTL600 cannot preserve worker path entries
that have never been populated in that generation. This is a
plausible explanation grounded in the actual cache sequence. The
C PHP worker's internal execution remains unprofiled. Installed native source
shows ResourceLoader computing current version information before
answering a conditional request. The installed core's
`FileContentsHasher` directly constructs an `APCUBagOStuff` or empty
cache, caching file-content hashes by path and `filemtime`; the
opcode file cache does not preserve APCu across Apache restart.
Changing MediaWiki's main object cache would not replace that
directly selected hasher. A targeted instrumented comparison of
first startup-origin use and repeated origin use could record
native startup PHP wall/CPU and per-worker path cache, OPcache and
APCu aggregates before/after, with matched current ETag and body
parity. This would quantify the first-origin-use hypothesis without
weakening freshness checks or warming a scored visit.
[Apache cache revalidation](https://httpd.apache.org/docs/2.4/mod/mod_cache.html),
[MediaWiki startup architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture).

No source-validation checks, freshness windows or authorization
gates should be weakened to make this visit pass. Proactive public
cache population might improve normal operated environments, but
that would be a separately defined workload, and could never
substitute for this actual empty-cache or genuine idle score.

**SEC-2, DATA-1.** Exact admission and all eight scored correctness
guards passed with unchanged source, role, private HTTP behavior and
actual native expiry. All candidate settings and generated cache
artifacts were removed. The maintained exact synthetic wiki and its
saved data, including PDF and established history fixtures, are
verified intact.

**OPS-2/4.** Native Windows 8084's fresh-close raw TCP and direct
TLS transport findings remain independently open. The earlier
exact source/version, socket and direct guest contrast evidence
is retained in the [native HTTP/2 transport qualification](NATIVE_H2C_TRANSPORT_QUALIFICATION_2026_12_30.md).
The owner declined the Norton support submission. No vendor
case, Windows protection, system trust, network or native 8084
configuration was changed by this trial. The demonstrated reliable
Linux reference HTTP transport remains available for controlled
qualification. The 8080 integration is a documentation-only update
with its actual runtime and existing saved data preserved.

The [Startup revalidation and transport qualification](STARTUP_REVALIDATION_TRANSPORT_QUALIFICATION_2026_12_30.md) records the subsequent startup revalidation profiling and Windows transport controls.
