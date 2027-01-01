# Native 8084 expired-startup and fresh-close investigation

December 29, 2026 · **PERF-0/2, OPS-2/4, SEC-2, DATA-1.**

The owner requested that the remaining native reference failures be addressed.
The measured Layers runtime is the exact reviewed `7ac2ad436847892db634ac5638662db8239fb132`
package (3,199 files, SHA-256
`020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`).
The native Windows Apache 2.4.72 / PHP 8.3.38 TS / MediaWiki 1.45.3
reference remains the isolated C-drive development installation at 8084.
The previously qualified five independent and five standard reader visits
remain in [the cold-reader report](COLD_READER_TARGET_QUALIFICATION_2026_12_29.md).
The historical 479.2 ms fresh-browser warm-up and closing-connection
resets are the two additional scopes exercised here. The PERF-2 threshold
remains 300 ms from image load to visible Layers paint.

## Transport isolation

Thirty native requests varied actual encoded or decoded size, framing,
IPv4/IPv6 and fresh closing or socket-reused HTTP/1.1 connection. Four
temporary deterministic, non-executable static fixtures were created in
a unique directory and removed after the matrix. The PHP entry-point
denial, other HTTP guards and route-specific cache admission were preserved.
Native requests used the existing stock ResourceLoader module
`ext.layers.shapeLibrary.data.iso7010-w` and verified the complete response
against the previously qualified decoded digest. The static and dynamic
identity responses declared their respective content lengths. Static
gzip used native Apache compression and complete chunked framing.

| Request scope | Complete / attempted |
| --- | ---: |
| Static fresh-close, 211,279-byte identity | 4/4 |
| Static fresh-close, 772,586-byte identity | 4/4 |
| Static fresh-close, 772,586-byte decoded JS gzip | 4/4 |
| Static persistent (all three cases) | 6/6 |
| Dynamic fresh-close gzip | 4/4 |
| Dynamic persistent gzip and identity | 4/4 |
| Dynamic fresh-close identity | 2/4 |

Both dynamic identity failures stopped at 717,561 of the 772,586 body
bytes, after 18.94 and 18.96 seconds. Including headers, the received wire
offset was 718,080 bytes (11 × 65,280). The native package, cache files,
launch, configuration, original source, saved slots, queues and document
root entries were unchanged after cleanup. No new native error-log entries
were emitted. The full numerical receipt is
`evidence/transport-dec29-synthetic-matrix-r192.json` in the private
reference root. The matched successful static fresh-close responses
and successful dynamic persistent controls narrow the observed failure to
the native dynamic output path. The socket-level observations and prior
failed settings trials remain part of the evidence.

MediaWiki's stock ResourceLoader builds the entire response before printing
it. Its default web output handler sets the body length and optionally
compresses it. Changing PHP output buffering would also change those
handler semantics and require fresh cache admission. The installed Apache
2.4.72 core treats file buckets differently from pending memory output;
its flush threshold defaults to 65,535 bytes. The earlier reset examples
left 15,982 or 55,025 bytes of the declared native response undelivered,
both below that threshold. Apache's supported `FlushMaxThreshold` is a
targeted candidate for testing residual output delivery. See
[the Apache core directive](https://httpd.apache.org/docs/2.4/mod/core.html#flushmaxthreshold)
and [the 2.4.72 core output implementation](https://github.com/apache/httpd/blob/2.4.72/server/core_filters.c).

### Residual-output threshold trial

The local Apache configuration added exactly one directive,
`FlushMaxThreshold 0`, forcing pending output to flush rather than waiting
at the default threshold. The existing isolated Apache operator stopped,
validated and restarted the same service and verified the whole package,
cache inventory, saved fixture and queue state. The candidate passed its
first 14 exact fresh-close dynamic controls. The fifteenth, an IPv4
identity response, stopped at 717,568 of 772,586 body bytes and reset at
18,957.46 ms. The total received wire body plus headers was 718,087 bytes,
seven bytes beyond the earlier 718,080 plateau. Client TCP receive window
remained 65,535 bytes and there were no reported retransmission or timeout
counters. The attempt ended at the first substantive failure; the remaining
planned controls were not run. The native error log had no new entries.
The exact prior configuration SHA-256
`7bc5a8cb745fd2c0a3a59997d9ab67350900bf38b04f1f5250c4dcf6040b337b`
was restored and verified with the original socket and timeout settings.
The cache paths and body hashes, saved state and complete package were
unchanged. Preserve the failed candidate and restored service receipts
`evidence/transport-dec29-flushmax-probes-candidate-first.json` and
`evidence/transport-dec29-flushmax/restore-after-failure-switch.json`.
This trial rejects the threshold as a reliable repair.

### Native server output accounting

The installed Apache core counts bytes reported by APR's socket write
into the `mod_logio` outgoing byte total. This allows a matched comparison
between Apache's submitted byte count and received HTTP framing. APR's
Win32 vector send calls Windows `WSASend`; the examined APR and Apache
paths do not identify a fixed 19-second timer or a 65,280-byte application
segmentation rule. The accounting still measures server-reported socket
output, with client delivery separately verified.

The temporary observer enabled `mod_logio` only for one exact public
ResourceLoader GET with an opaque marker, exact host/route and empty
authorization/cookie/range headers. It recorded the marker and numeric
response/input/output byte counts, duration and worker identifiers with
connection status. Connection-level Apache core trace was excluded because
it can emit unrelated request lines. No core verbosity, cache or runtime
behavior was intentionally changed. [Apache mod_logio](https://httpd.apache.org/docs/2.4/mod/mod_logio.html)
describes the byte accounting.

All 24 balanced fresh-close requests and four matched persistent requests
completed. Server outgoing totals matched the complete client-received
wire totals in all 28 cases, including HTTP headers. Fresh closing gzip
and identity totals were 211,822 and 773,105 bytes respectively; same-socket
persistent totals were 211,858 and 773,141 bytes. The observer recorded
exactly the 28 expected markers. The complete package, cache, saved
fixtures, queues and configuration were stable throughout the matrix,
with zero additional error-log bytes. No reset occurred in this bounded
observer arm, so the byte counters could calibrate successfully completed
requests without identifying the missing bytes on a failed connection.
The earlier reproduced resets remain unresolved; this successful set
cannot establish their elimination.
The exact calibration is recorded in
`evidence/transport-dec29-logio-r192-close-vs-keepalive.json`.

After restoring the exact uninstrumented baseline, a separate fresh-close
contrast again reproduced the reset on its fifth request. The IPv6
identity request stopped after 717,561 of 772,586 bytes at 18,953.96 ms;
the preceding four responses had completed. The unchanged raw response
module, package/cache/runtime configuration, saved source/slots and
queues were independently verified. The corresponding receipt is
`evidence/transport-dec29-flushmax-probes-baseline-after-logio.json`.

### Located transport accounting boundary

The second observer arm first used 12 unmarked fresh-close controls
while the accounting module was loaded. All completed, and the opaque
marker log remained byte-identical, confirming the conditional scope.
The subsequent 24 marked fresh-close requests returned 23 complete
responses and one reproduced IPv6 identity failure. Its exact stock
native ResourceLoader request, framing and decoded body identity matched
the successful controls.

| Matched failed request | Observation |
| --- | ---: |
| Expected full HTTP wire bytes | 773,105 |
| Server `%O` total | 773,105 |
| Received client wire bytes | 718,080 |
| Missing wire/body bytes | 55,025 |
| Apache logged request duration | 17.592 ms |
| Client time to reset | 18,963.85 ms |
| Apache `%X` connection status | normal close (`-`) |

Apache's APR/Windows socket-write accounting reported the complete final
output, while the client received precisely the earlier partial plateau.
The server considered the request complete in under 18 ms and the client
reset roughly 19 seconds later. This identifies the delivery/close
boundary below Apache's reported write completion as the remaining fault
scope. The previous successful complete script digests and matched static
controls remain intact. The precise Windows network component is still
unknown; server accounting alone cannot identify what the remote TCP
receiver actually acknowledged. The observation module also failed to
eliminate the reset. All 24 exact markers were recorded, complete
successful controls calibrated server against client bytes and there were
zero new native error-log bytes. Package, cache, fixtures and queues were
all unchanged. See
`evidence/transport-dec29-flushmax-probes-logio-active-unmarked.json` and
`evidence/transport-dec29-logio-r192-marked-second.json`.

After the observer was removed and the exact baseline server configuration
restored, 16 fresh-close requests compared default client socket receive
buffers (65,536 bytes) with an explicit 1,048,576-byte buffer on otherwise
identical per-request sockets. Both client arms delivered all eight complete
exact responses across both address families and codings. With no reset in
either bounded arm, the larger client buffer supplies no demonstrated
repair. No host-wide or server network setting changed, and all native
state witnesses and error-log bounds remained exact. The receipt is
`evidence/transport-dec29-client-rcvbuf-baseline-r192.json`.

The platform qualification now has an exact minimal fault contrast for
a subsequent Windows/Apache/APR investigation. On the native loopback
reference, issue the stock public ResourceLoader URL
`/load.php?modules=ext.layers.shapeLibrary.data.iso7010-w&only=scripts&lang=en&skin=vector`
with fresh HTTP/1.1 `Connection: close` and identity coding. Expected
complete body length is 772,586 bytes. Interleave complete static
Content-Length controls of the same size and verified same-socket dynamic
controls. Preserve the actual failed response length, server `mod_logio`
outgoing total, marker, duration and TCP state. The full-byte outgoing
counter and subsequent truncated receive distinguish this case from
ResourceLoader source generation or minifier syntax issues. Earlier
socket-buffer, AcceptFilter and output-threshold trials and this observer
all ended with the original native configuration. Further host-level
packet or event tracing requires narrowly scoped platform evidence; the
current extension runtime and its cache/source checks have no demonstrated
transport-code defect to repair.
The exact diagnostic sources and engineering summary are preserved outside
the native document root in
`operator/transport-dec29/synthetic-delivery-isolation/TRANSPORT_DELIVERY_ISOLATION.md`.

## Expired startup origin

The installed MediaWiki `ResourceLoader::respond()` computes a combined
module version and weak ETag before testing `If-None-Match`. The stock
startup module uses a version derived from the built script, including
the registry of every registered module's version, dependencies and
applicable context. Thus even a matching native 304 requires this work.
`FileContentsHasher` keeps content hashes in APCu by file path and mtime,
but still checks file mtime. The current 300-second native HTTP freshness
is separate from PHP's realpath cache. Keep source validation, native
freshness, conditional revalidation and force reload behavior intact.
[ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture)
describes its public startup cache. Apache's cache lock can coalesce
later concurrent refresh requests; the first expired request still performs
native revalidation. [Apache mod_cache](https://httpd.apache.org/docs/2.4/mod/mod_cache.html#cachelock)

A read-only exact C-local PHP CLI microbenchmark measured the filesystem
part of a plausible origin bottleneck. It enumerated 2,452 installed core
resource files and 1,790 installed Layers resource files. With realpath
cache cleared, the core `filemtime()` passes took 629.7–675.1 ms versus
296.1–324.4 ms warm. The corresponding Layers passes took 456.7–491.0 ms
versus 222.4–232.1 ms. Combined, 4,242 paths took 1,090.6–1,094.6 ms
cleared versus 517.5–526.9 ms warm, with 1,214,499 bytes in 4,445 realpath
entries, within the configured 4 MiB. No file stat failed. These CLI
measurements use the same C-local files but a much wider list than the
actual startup request. They establish a plausible path-resolution cost
and were retained as exploratory transcript evidence. The later native
same-worker A/B has durable numerical receipts and provides the direct
SAPI comparison.

PHP documents the realpath cache as per process or thread in a thread-safe
build, with a configurable TTL. The baseline 120-second TTL can expire
before the startup's native 300-second lifetime. A local TTL trial must
measure actual native Apache worker reuse and observe real expired startup
timing. Source-change checks and native HTTP freshness must remain intact.
[PHP realpath cache configuration](https://www.php.net/manual/en/ini.core.php#ini.realpath-cache-ttl)

### Actual naturally expired baseline

The first fresh anonymous Chromium navigation used the exact immutable
page 3/revision 4 benchmark pixel probe with both native startup and core
CSS genuinely expired. The browser-list startup metadata was 26,866.913
seconds old and the separate gzip-only startup metadata was 26,971.274
seconds old. No startup warm-up or clock alteration preceded the browser.
The actual browser startup request reused an HTTP/1.1 connection and
received a complete `REVALIDATE` response with weak ETag `W/"nslt4"`,
native public `max-age=300, s-maxage=300`, and the same 12,284 gzip bytes.

| Browser phase (relative to navigation) | Time |
| --- | ---: |
| Image load | 119.9 ms |
| Core CSS end | 126.8 ms |
| Startup end | 467.1 ms |
| Exact admitted Layers pack end | 491.4 ms |
| Layers read end | 566.1 ms |
| Correct pixel painted | 587.7 ms |
| Image-to-paint (PERF-2) | **467.8 ms** |

Startup headers took 358.022 ms from request send. The separate
gzip-only naturally expired variant, requested after the browser, had
352.48 ms headers/355.39 ms total and a complete `REVALIDATE` body.
Explicit no-store origin requests then returned matching-Etag `304`
(empty body, 195.76 ms total) and unconditional `200` (complete admitted
12,284 gzip bytes, 39,324 decoded bytes, 193.44 ms total). Only the
permitted public startup and CSS metadata were refreshed, with all
30 cache paths/12 body digests and runtime/config/launch/source/slots and
both queues stable. The guarded diagnostic provided one fresh sample and
direct controls, with no score change or hidden retry. Evidence is
`evidence/expired-startup-r192-native-7ac2ad436847.json` and its separate
browser receipt. This independently reproduces the remaining expired
startup miss and shows that a conditional request still pays the native
version computation cost.

### Controlled PHP thread and native filesystem-path expiry

An exact `load.php`-only temporary private observation used a single
opaque request header and recorded only numeric aggregates at PHP entry
and shutdown, joined to the private Apache worker PID/thread, status and
duration. The probe returned immediately for every other request. No body,
cache key, file path, authorization or user data was logged. Native
startup controls used explicit no-store and alternated full `200`,
matching-Etag empty `304` and full `200` responses. They left the existing
admitted shared response files untouched. During the 310-second controlled
delay, 83 small HEAD requests to an existing static asset preserved the
same connection without PHP requests. The observed native Apache thread
remained the same before and after the delay. This deliberately controlled
thread experiment measures cache expiry separately from normal browser
thread scheduling.

With the original 120-second PHP path TTL, the first pre-delay request
after Apache restart took 1,496.85 ms PHP time, including cold process
initialization. The immediate conditional and full native requests took
266.92 and 189.20 ms PHP time. At the first startup after the 310-second
delay, 4,042 of 4,049 path entries and all 2,606 resource entries were
expired on entry. Headers took 396.306 ms and PHP time was 392.915 ms.
Subsequent immediate matching-Etag and full startup headers took 188.776
and 190.431 ms. The path count/expiry observation demonstrates a roughly
200 ms same-thread cold-path penalty while retaining full source-version
checks and exact response bytes. Private receipt
`evidence/native-startup-realpath-7ac2ad436847-ab/arm-a120-310.json`
records the worker, timing, numeric cache metrics and unchanged exact
native fixture and public body inventory.

The candidate changed only native PHP `realpath_cache_ttl` from 120 to
600 seconds. The exact same six origin requests, connection preservation
and 310.001-second delay were repeated after a verified restart. On the
same candidate Apache worker throughout the arm, all 2,629 resource path
entries and all 4,079 total entries were unexpired at the aged request.
The minimum remaining path TTL was 289 seconds and the realpath cache
used 935,880 bytes of its existing 4 MiB. First aged headers took
237.238 ms, with 233.531 ms PHP time. This is 159.068 ms (40.1%) faster
than the aged 120-second control. Immediate matching-Etag and full
response headers took 195.387 and 190.979 ms. All origin responses had the
same correct version and native response semantics as in the baseline.

| Controlled native startup | TTL 120s | TTL 600s |
| --- | ---: | ---: |
| First headers after 310s | 396.306 ms | 237.238 ms |
| First PHP wall time after 310s | 392.915 ms | 233.531 ms |
| Expired resource paths at request entry | 2,606 of 2,606 | 0 of 2,629 |
| Immediate subsequent conditional headers | 188.776 ms | 195.387 ms |
| Immediate subsequent complete headers | 190.431 ms | 190.979 ms |

The exact candidate control is recorded in
`evidence/native-startup-realpath-7ac2ad436847-ab/arm-b600-310.json`.
Both A/B arms verified cache/source/slot/queue preservation, exact
version/body responses and actual same-worker identity. The controlled
result is an origin improvement under an explicitly reused Apache
thread, with substantial remaining version-computation time. The
normal fresh browser test independently exercises worker assignment and
full reader paint.

A separate CLI control used a temporary C-drive file and the actual native
PHP executable with a 600-second path TTL. An external atomic replacement
changed the file's mtime by five seconds and content digest. After PHP
cleared the stat cache without clearing the realpath cache, it read the
new mtime and digest while the realpath entry was still cached for 600
seconds. The temporary file was removed. This checks ordinary same-path
file invalidation without altering installed MediaWiki or Layers source.
The cache may retain old path identity across external symlink or directory
renames until expiry; the exact native package deployment already stops
and restarts the service and verifies actual installed file paths and bytes.

### Candidate naturally expired browser

After the controlled 600-second arm, the same running native process
served a fresh anonymous Chromium browser. No measurement marker or
additional startup warm-up was used. The already expired browser-list
startup entry was revalidated normally; core CSS also naturally expired.
The exact native public freshness, ETag, encoded/decoded body lengths,
source, slots and cache body inventory remained correct.

| Browser phase (relative to navigation) | Baseline TTL 120s | Candidate TTL 600s |
| --- | ---: | ---: |
| Image load | 119.9 ms | 249.9 ms |
| Startup end | 467.1 ms | 582.7 ms |
| Exact admitted Layers pack end | 491.4 ms | 607.9 ms |
| Layers read end | 566.1 ms | 714.9 ms |
| Correct pixel painted | 587.7 ms | 742.4 ms |
| Startup native headers | 358.022 ms | 343.013 ms |
| Image-to-paint (PERF-2) | **467.8 ms** | **492.5 ms** |

The candidate remains above the unchanged 300 ms threshold, despite
the substantial controlled same-thread improvement. The ordinary browser
had a different navigation and API timing profile and startup remained
on its critical path. The fresh-browser trial did not establish a
user-visible latency improvement. The exact failed timing and successful
integrity controls are retained in
`evidence/expired-startup-r192-b600-7ac2ad436847.json` and the associated
browser receipt. No timing was discarded or repeated to seek a pass.

Six further unscored no-store native startup controls used fresh
connections under the candidate. They reached two Apache workers. All
resource paths observed at entry were still valid. The first worker
served the first request in 233.331 ms; the other served five requests
in 192.463, 190.318, 190.938, 188.906 and 191.887 ms (all-six median
191.4125 ms). Exact native startup version, response bytes, cache files,
saved source and slots and both queues stayed unchanged. These controls
could not attribute the preceding unmarked browser's slower startup
to a particular worker or cold path cache. See
`evidence/native-startup-realpath-7ac2ad436847-ab/arm-b600-fresh-six-connections.json`.

Restored the original PHP TTL 120 and removed the active measurement
fragment using the existing verified native stop/start procedure. The
original Apache and PHP configuration digests, exact cache bodies,
existing package, saved fixture and both queues matched after restoration.
The scoped probe and numeric logs remain private, inactive diagnostic
evidence. The trial ended with TTL120 restored because the actual
naturally expired browser still misses the target despite the measured
same-thread origin improvement.
The restoration receipt is
`evidence/native-startup-realpath-7ac2ad436847-ab/restore-switch.json`.

### Native expired revalidation wall time attribution

A final one-shot diagnostic restored the original 120-second PHP TTL and
temporarily re-enabled the exact private startup observer after a recorded
native Apache restart. The fresh browser sent only the opaque measurement
marker; normal startup cache policy and actual natural expiry remained
intact. This is a deliberately cold-process measurement, separate from
the earlier ordinary browser trials and the scored benchmark. No startup
warm-up preceded the browser navigation. The exact result was 898.6 ms
image-to-pixel, with 722.815 ms browser startup response headers.

| Actual marked naturally expired startup phase | Observation |
| --- | ---: |
| Browser native receive-headers phase | 722.815 ms |
| Apache request duration | 725.686 ms |
| PHP request to shutdown | 717.282 ms |
| Native PHP response status | 304 |
| Apache delivered revalidated cached response | 200, 12,284 gzip bytes |
| PHP resource realpath entries on entry / at shutdown | 38 / 2,598 |
| APCu entries on entry / at shutdown | 53 / 2,387 |
| APCu misses on entry / at shutdown (cumulative) | 114 / 2,818 |
| APCu expunges / OPcache cache-full flag | 0 / 0 |

The per-process Apache thread and PHP observations correlated exactly.
The native conditional response accounts for almost the entire browser
startup wait, including cold path and content-hash cache initialization.
The server took only a few additional milliseconds to complete the
revalidated cached response. There was ample configured cache capacity;
the observed cost is the version-validation work on a cold process.
The sampled overhead was 1.245 ms on entry and 6.838 ms at shutdown;
the timing is diagnostic and remains in its distinct cold-process scope.
All cache bodies, source, saved slots, queues and native HTTP policy
remained exact. The observer was removed and original Apache and PHP
configuration restored and verified. The private browser receipt is
`evidence/expired-startup-r192-a120-observed-7ac2ad436847.json` and
its switch/restoration receipt is
`evidence/expired-startup-r192-a120-observed-7ac2ad436847-switch/switch.json`.

## Disposition

- **PERF-0/2, OPS-4:** the prior native fresh-client/warm-origin reader
  and history gates remain qualified in their recorded scope. Both new
  ordinary naturally expired reader visits exceeded the 300 ms target.
  Native weak-Etag computation, path resolution and cold cache fill
  account for the expensive startup origin. There is no demonstrated
  Layers source-level optimization for this remaining native startup scope.
- **OPS-2/4:** the fresh-close failure reproduces after stock MediaWiki
  response generation and after Apache reports completing the socket
  writes. The current precise Windows send/close/delivery component
  remains unidentified. Static and persistent successes and all failed
  dynamic controls are retained. The next platform investigation requires
  focused capture or upstream diagnosis at that delivery boundary.
- **SEC-2, DATA-1:** the latest exact six-route public cache remains
  scoped to admitted URLs, encodings and connection variants, with its
  existing native freshness, invalidation, force-reload, private and
  authorization guards. Every candidate server/PHP setting and observation
  fragment was restored. The installed package, exact source, p3/r4 and
  p4/r192 saved slots and both empty queues remain verified. No Layers
  runtime code or host-wide network or security setting changed.

The private current native root/API/Version and package/cache/fixture
witness is indexed in
`USERPROFILE/LayersReference8084/evidence/release-7ac2ad436847-expiry-transport-r192-witness.json`.
The documentation-only integration keeps 8080 current without changing
the measured native runtime.

The subsequent [Windows transport and startup optimization qualification](NATIVE_WINDOWS_TRANSPORT_STARTUP_QUALIFICATION_2026_12_29.md) records the additional native origin and transport controls.
