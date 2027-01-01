# Native 8084 Windows transport lifecycle and startup optimization

December 29, 2026 · **PERF-0/2, OPS-2/4, SEC-2, DATA-1.**

The owner requested a focused continuation of the
[expired startup and fresh-close qualification](NATIVE_EXPIRED_STARTUP_TRANSPORT_QUALIFICATION_2026_12_29.md).
The maintained loopback-only native C-drive reference still serves signed
MediaWiki 1.45.3, native Apache 2.4.72 and PHP 8.3.38 TS with the exact
Layers runtime package `7ac2ad436847892db634ac5638662db8239fb132`
(3,199 files, package SHA-256
`020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`).
The original public cache has six admitted ResourceLoader URLs with
12 exact encoded bodies, unchanged fixture page 3/revision 4 and saved
benchmark page 4/revision 192. The two earlier naturally expired fresh
browser visits (467.8 and 492.5 ms) exceeded the PERF-2 300 ms layer-paint
deadline. The prior independent and standard fresh-client/warm-origin
scores are preserved in their original scope.

## Windows transport diagnostics

The preceding qualification established that a failed fresh-close stock
ResourceLoader response was fully counted by Apache/APR (773,105 wire
bytes, normal close in 17.592 ms). The client received 718,080 bytes and
reset after 18,963.85 ms. Complete static and persistent responses and
the unsuccessful reversible server setting trials provide the baseline
for the focused Windows lifecycle investigation.

The actual Windows host metadata reported Windows 26H2 build
26300.10253, Apache 2.4.72, APR 1.7.6 and PHP 8.3.38. The local
`tcpip.sys`, `afd.sys` and `netio.sys` file versions were respectively
10.0.26100.10068, 10.0.26100.8036 and 10.0.26100.10248. The observed
native transport behavior is scoped to this exact environment.
The official Apache project release list identifies 2.4.72 as the current
stable release. The Microsoft servicing table lists build 26300.10253
as the December 11 Windows 26H2 out-of-band release (KB5143899).
The reviewed release information did not identify a specific published
repair for the measured loopback tail-delivery failure.
[Apache release information](https://httpd.apache.org/download.cgi) and
[Windows release information](https://learn.microsoft.com/en-us/windows/release-health/windows11-release-information).

The Windows Packet Monitor executable is installed. Read-only status and
filter queries returned driver access denied under the available Windows
token, including the reviewed elevated-sandbox attempt. Windows administrator
privileges are distinct from sandbox permission. The available token can
query ETW session metadata but lacks the TCP/IP publisher event schema
access required to establish a safe exact-port capture. No existing
capture session, filter, security setting or host network configuration
was modified. Windows IP Helper's documented `GetExtendedTcpTable` is
available to the diagnostic process without administrator credentials.
The focused investigation retains only matching local and remote tuple,
owner PID and TCP state for the isolated port 8084 test socket.
[Microsoft GetExtendedTcpTable documentation](https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-getextendedtcptable)
and [Packet Monitor documentation](https://learn.microsoft.com/en-us/windows-server/networking/technologies/pktmon/pktmon).

### Exact TCP connection states during the reset

The scoped Apache numeric output observer was temporarily enabled again,
and IP Helper polled only the exact loopback client/server tuple. The
owner-PID field returned by the IP Helper TCP table identifies the Apache
parent that bound the listener, while the request log identifies the
verified Apache child that handled the request. The first receipt was
retained when a strict owner comparison rejected a valid persistent
control. The corrected observation verified both independently and
calibrated the persistent input byte-accounting difference separately.

The corrected native run received all six static and all four actual
same-socket dynamic controls in full. Six of seven dynamic fresh-close
controls completed. The failed IPv4 identity request reported HTTP 200,
exact 257 request bytes and all 773,105 response wire bytes at Apache,
normal close and 16.831 ms request duration. The client received 718,080
of 773,105 wire bytes and eventually reset at 18.940 seconds.

| Exact paired socket state | Client | Server |
| --- | --- | --- |
| Failed request, 2.411 ms | ESTABLISHED | ESTABLISHED |
| Failed request, 26.190 ms | ESTABLISHED | FIN_WAIT_1 |
| Failed request, through 18,943.866 ms | ESTABLISHED | FIN_WAIT_1 |
| Failed request, 18,958.13 ms | tuple absent | tuple absent |
| Matched successful closing identity, by 34.75 ms | CLOSE_WAIT | FIN_WAIT_2 |

The client's receive window remained 65,535 bytes with no client-reported
reorder, retransmission or timeout episodes. Unlike the successful
closing response, the failing server entered `FIN_WAIT_1` and the client
remained `ESTABLISHED` until the reset. The server's FIN was pending
acknowledgement and never reached the observed successful-close state.
This locates the remaining issue at the Windows TCP tail-delivery/close
boundary after the Apache application reported successful output. The
observer was restored to the exact original configuration afterward;
native package, cache, fixture and queues remained unchanged. See the
private `evidence/transport-windows-tuple-r192-corrected.json` receipt.

### Windows event-filter feasibility

The installed TCP/IP publisher metadata exposes connection summary event
1477 version 1 with scalar local port and loopback fields, byte and
retransmission counters and TCP connection state. The older version 0
lacks the scalar port. The Windows SDK successfully constructed a
pre-collection event-ID and payload-filter combination for version 1,
`LocalPort == 8084` and `IsLoopback == 1`, with an explicit contradictory
version-0 predicate. The aggregate filter was 540 bytes. The diagnostic
used one newly named transient real-time session with no raw ETL file or
packet payload. Its callback separately checked exact schema, port,
loopback addresses and registered synthetic tuples before retaining any
numeric summary.

The trace session started, but the strict callback rejected an
unexpected event/schema or scope condition before emitting any summary.
The helper stopped its own session immediately and verified that it had
been removed. No accepted event, raw payload or unmatched tuple was
retained. This is a failed scope qualification of the ETW path; the
constructed filter is insufficient evidence that the actual provider
collection meets the required scope. No broader capture was started.
The exact IP Helper/Apache correlation remains the reliable transport
evidence. [Microsoft event payload filters](https://learn.microsoft.com/en-us/windows/win32/api/tdh/nf-tdh-tdhcreatepayloadfilter)
and [EnableTraceEx2](https://learn.microsoft.com/en-us/windows/win32/api/evntrace/nf-evntrace-enabletraceex2).

### Independent Windows TCP reproduction

An isolated Python Windows `socket.socketpair(AF_INET, SOCK_STREAM)`
control created two connected loopback TCP sockets. The standard-library
temporary raw listener closed before the pair was returned. This test
used synthetic deterministic bytes with no HTTP server, wiki, additional
web port, PHP or Layers code. It read both ends' supported per-socket
`SIO_TCP_INFO` counters and retained only the test tuples, numerical
state and byte/hash evidence. Both address families passed tiny send-only
half-close tests, complete 773,105-byte persistent transfers and
773,105-byte transfers using 8,192-byte send chunks.

The seventh control, a single 211,822-byte IPv4 send followed by
graceful `SHUT_WR` and a two-second bounded receive linger, reproduced
the earlier plateau exactly. Windows returned the complete send length
at 3.313 ms. The peer received 195,840 bytes (three times 65,280), then
raised `ConnectionResetError`/WSA 10054 at 18.929 seconds. No server
software or Apache/PHP output filter was present.

| Independent TCP socket measurement | Exact failed case |
| --- | ---: |
| Server send reported complete | 211,822 bytes |
| Client data received | 195,840 bytes |
| Missing data | 15,982 bytes |
| Server state after shutdown | FIN_WAIT_1 |
| Server bytes in flight after shutdown | 15,983 (data plus FIN) |
| Server bytes retransmitted before close | 31,964 (twice the missing data) |
| Server timeout episodes | 1 |
| Client receive window and buffer | 262,140 bytes each |
| Client retransmit/reorder/timeout counters | 0 |
| Client time to reset | 18.929 seconds |

The server's socket reported that the outstanding tail and FIN remained
unacknowledged, including after retransmission. The large client receive
window establishes that the observed incomplete transfer was not simply
a full receive buffer. The exact plateau and reset interval match the
earlier failed Apache output. This is now independently reproduced in
the host Windows TCP delivery path, outside the native web stack. The
precise operating-system or installed network-filter component responsible
remains unverified. Both-end counters, controls and the bounded independent
reproduction are recorded in
`evidence/transport-windows-socketpair-r192-independent.json`.
[Microsoft SIO_TCP_INFO](https://learn.microsoft.com/en-us/windows/win32/winsock/sio-tcp-info)
and [TCP_INFO_v0](https://learn.microsoft.com/en-us/windows/win32/api/mstcpip/ns-mstcpip-tcp_info_v0).

The independent reproduction and private engineering summary are preserved
in the native operator directory
`operator/transport-dec29/windows-native-isolation/WINDOWS_TRANSPORT_DIAGNOSTICS.md`.
Its standalone `windows_loopback_reproducer.py` requires no wiki or
administrator packet-capture privileges and retains only synthetic test
byte hashes and both-end socket counters. The reproducible platform
failure can be supplied to Windows support without requiring project
content or credentials.

Microsoft documents separate IPv4 and IPv6 Windows loopback execution
mode, worker count and large MTU configuration. Read-only `netsh` queries
verified both families currently have large MTU enabled, worker count
four and inline execution. The 65,280-byte receive plateau, high loopback
MSS and independent tail-retransmission evidence make the large-MTU path
a narrow platform hypothesis. Microsoft recommends preserving defaults
on general-purpose Windows computers. A temporary IPv4 loopback MTU
contrast would affect local IPv4 communication outside the 8084 reference
and requires specific owner approval and actual administrator permission.
[Microsoft TCP loopback performance guidance](https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/tcpip-performance-known-issues#tcp-loopback-performance).

## Native ResourceLoader origin optimization

The exact MediaWiki ResourceLoader architecture computes resource version
hashes to invalidate JavaScript, styles, dependencies and interface
messages. Its standard startup manifest has a five-minute public freshness
window. Apache `mod_cache` performs conditional origin revalidation for
the first stale request. Enabling a cache lock allows concurrent later
requests to use a stale entry during refresh, while the initial request
still waits. Another cache provider or static file cache cannot eliminate
the installed core's version validation for that first request. The native
startup response also advertises a bounded 60-second stale-while-revalidate
window. An asynchronous revalidating proxy could serve an already stored
representation within that grace interval, but all three previously
observed natural-expiry browser ages (487, 911 and 26,867 seconds) exceeded
the 360-second combined native freshness/grace bound. An additional
service, cache policy modification or independent background regeneration
would need separate owner and cache-admission decisions.
[MediaWiki ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture),
[Apache mod_cache](https://httpd.apache.org/docs/2.4/mod/mod_cache.html#cachelock),
and [Varnish conditional requests](https://docs.varnish-software.com/book/http/conditional-requests/).

The current 375-module registry includes 31 Layers modules. The prior
ordinary baseline's startup response ended about 347 ms after the image
loaded, before the authorized Layers read and renderer could finish. The
candidate 600-second path TTL browser startup ended about 333 ms after
image load. Even eliminating the remaining post-startup Layers work
would leave these two otherwise normal naturally expired visits above
300 ms. Broad-article client work remains an independent workload concern.
MediaWiki's file-content cache already uses APCu with exact path and mtime
keys. The installed runtime has local CDB localization cache, APCu object
cache, PHP OPcache and native database-backed session/parser/message caches.
The measured startup cost has to be reduced without disabling correct
source invalidation or widening public/private cache admission.
[MediaWiki object cache](https://www.mediawiki.org/wiki/Manual:Object_cache).

The installed core's `noscript` ResourceLoader group omits a module from
the startup registry and wraps its HTML stylesheet link inside a
`noscript` element. The three Layers style-only modules without
JavaScript dependency references are ordinary page-controls, shared-history
and slides styles used by JavaScript-enabled readers and editors. Their
styles must remain visible. Assigning that group would remove existing
appearance and affect only three of the 375 registrations. Existing
history and viewer styles are also JavaScript dependencies. The registry
therefore retains its correct existing module definitions.

### Native CDB driver candidate

The shipped PHP `php_dba.dll` is present in the verified PHP distribution,
but the existing native PHP configuration does not load it. A read-only
CLI test with this exact PHP build and `extension=dba` reported native
`cdb` and `cdb_make` support. The installed MediaWiki `LCStoreCDB` uses
`Cdb\Reader::open`, which selects the native DBA reader when both handlers
exist and otherwise uses the library's pure-PHP reader. The existing local
English localization cache is 1,761,673 bytes. Enabling the supported
bundled native driver can be evaluated without changing the MediaWiki
localization store, raw database representation, source validation or
HTTP freshness. Test read parity, scoped server initialization and actual
browser latency before retaining it.
[CDB library documentation](https://packagist.org/packages/wikimedia/cdb)
and [PHP DBA drivers](https://www.php.net/manual/en/dba.installation.php).

The standalone native CLI control read all 10,792 existing localization
keys with both the pure-PHP reader and the native DBA reader. Every raw
value matched exactly, with no missing entries, identical original CDB
file SHA and unchanged modification time. The median complete raw scan
took 206.927 ms with the PHP reader and 179.962 ms with DBA. The 1,111
distinct Layers module message-key reads took 21.830 versus 20.071 ms, and
the four startup localization metadata lookups took 0.363 versus 0.349 ms.
This confirms an optional native CDB improvement on the broad read
workload, with only a small measured gain on the startup-relevant subset.
The actual ResourceLoader already holds warm message blobs in APCu, so
these component timings cannot establish the 100–170 ms improvement
needed for the expired reader. Source and numeric receipt are retained
in the protected local test evidence.

The full native CLI ResourceLoader phase experiment used the installed
MediaWiki service with an explicit English/Vector startup request, separate
CLI APCu and CLI OPcache disabled. Each driver's first fresh native service
produced startup version `nslt4`, matching the admitted native startup
ETag, and the same 375 registered module-name digest. The subsequent
same-process service-factory iterations produced `1kam3` for both drivers,
which failed the required exact first-versus-repeated version parity gate.
Retain the failed diagnostic and treat its warm phases as exploratory
timing only. The configured installed CDB, all 30 shared HTTP cache paths
and 12 bodies, source/slots/queues and native launch/config remained exact.

| Exploratory CLI timing | PHP CDB reader | Native DBA reader |
| --- | ---: | ---: |
| First native service startup, incl. cold CLI cache | 1,241.15 ms | 893.94 ms |
| Repeated service factory startup | 159.98 ms | 164.66 ms |
| Warm visible module-version iteration | 148.85 ms | 149.92 ms |
| Warm Layers module group | 14.82 ms | 15.68 ms |
| Warm 116-message-blob batch | about 2.3 ms | about 2.3 ms |

The first-service attempts occurred sequentially and include cold CLI
cache and system file-warmth differences. The driver cannot be assigned
the entire first-service timing difference. The repeated phase version
map for 373 eligible modules matched across the exploratory runs, with
about 15 ms total for all 31 Layers modules and about 130 ms across core,
other extensions and skins. The native DBA driver therefore offers no
demonstrated solution to the dominant warm startup version-resolution
cost. No web configuration trial was initiated for this small component
gain. The exact CLI numeric receipt remains in the private evidence index.

Layers' installed module definitions contain 269 declared static JavaScript
and CSS file references, 268 unique, and 1,194 message declarations with
1,111 unique keys. The sole duplicate file reference is used by existing
editor/history modules. Registration or bundling churn would deliver a
small theoretical startup reduction while risking existing approved lazy
loading and module behavior. The measurements support optimizing the
native origin and deployment infrastructure rather than shrinking the
required editor or shape library inventory.

### PHP opcode timestamp validation isolation

PHP OPcache's supported `opcache.revalidate_freq` controls how often it
validates the timestamps of already compiled PHP scripts. It is separate
from the exact JavaScript/CSS content-mtime checks performed by MediaWiki
ResourceLoader. The native baseline has PHP timestamp validation enabled
with a 60-second revalidation interval. The earlier 120-second realpath
TTL was unchanged throughout this experiment. A scoped numeric
startup-only observer recorded counts of cached PHP scripts whose
revalidation deadline had expired along with resource realpath entry
counts, request time and exact Apache worker identity. No script paths,
response bytes, cache keys, user data or authorization were logged.
[PHP OPcache runtime configuration](https://www.php.net/manual/en/opcache.configuration.php).

Both arms used the same exact native 200/304/200 initial request sequence
and 70-second controlled delay with small static HEAD requests to keep
one Apache worker/socket active without PHP warming. The first request
after the delay was a native no-store matching-Etag 304. Realpath TTL120
was still valid, so the 70-second contrast isolates opcode timestamp
validation from the previously measured 310-second path expiration.
The candidate changed only PHP `opcache.revalidate_freq` from 60 to 600
seconds, with timestamp validation still enabled. Both arms validated
unchanged exact complete startup bytes and ETag, empty conditional body,
saved fixtures/source, public HTTP cache and queues.

| Same-worker native startup after 70 seconds | PHP freq60 | PHP freq600 |
| --- | ---: | ---: |
| Aged native 304 headers | 246.088 ms | 210.359 ms |
| Aged PHP request wall time | 237.753 ms | 201.528 ms |
| Expired cached native PHP script validation deadlines | 1,202 | 0 |
| Expired resource realpath entries | 0 of 2,629 | 0 of 2,629 |
| Subsequent warm complete headers | 198.883 ms | 202.804 ms |
| Subsequent warm conditional headers | 199.252 ms | 198.647 ms |

The candidate reduced the aged conditional origin headers by 35.729 ms
and PHP wall time by 36.225 ms. At the baseline aged entry, all 1,202
cached native wiki scripts had validation due and the request refreshed
all except 24 unused scripts. The candidate had zero due and minimum
remaining validation deadline of 528 seconds. Both versions had no
OPcache misses/restarts during the aged control and all resource realpaths
were valid. This establishes a small real PHP metadata-validation cost,
independent of the prior path-resolution result. Immediate warm timings
were nearly identical. To reach the unchanged 300 ms reader gate, the
first expired startup would need approximately 150–190 ms, given the
observed reader work after it. The candidate's 210 ms even in this
controlled warm-path condition leaves insufficient margin. A validation
interval of 600 seconds would also extend detection of live PHP code
changes. The trial ended with exact original settings restored because
the measured improvement cannot establish the required browser
improvement. No new browser score was generated under the extended
validation setting.

The exact original and candidate receipts are
`evidence/native-startup-opcache-7ac2ad436847-ab/arm-a60-70.json` and
`evidence/native-startup-opcache-7ac2ad436847-ab/arm-b600-70.json`.
The verified original configuration restoration is recorded in
`evidence/native-startup-opcache-7ac2ad436847-ab/restore-switch.json`.

## Current acceptance and platform handoff

- **OPS-2/4:** Native fresh-close transport remains a Windows host
  reliability defect. The paired server/client state observation and
  standalone Winsock reproduction establish the delivery boundary and
  repeatable tail retransmission. Determining the exact Windows component
  or validating a temporary host-level mitigation requires the scoped
  endpoint evidence and administrator permission described above. The
  existing 8084 application and native PHP/Apache configuration remain
  intact. All existing persistent and static controls and failed
  fresh-close cases remain in the evidence.
- **PERF-0/2, OPS-4:** The earlier independent and standard native
  warm-origin/fresh-client reader results remain qualified. True naturally
  expired startup is still above the unchanged 300 ms deadline. The
  complete CLI profile and direct native A/B tests found a small
  validated opcode metadata check cost and no demonstrated warm CDB
  or Layers-specific saving sufficient for the target. The installed
  MediaWiki core performs the mandatory version computation before its
  conditional response. Changes that would weaken that computation or
  extend PHP source validation without achieving the user-visible target
  offer no justified retained benefit in this reference.
- **SEC-2, DATA-1:** Native PHP and Apache trial settings were restored.
  The exact installed package, original source, saved current slots,
  public ResourceLoader bodies and both queues remained verified. The
  existing exact public URL/coding/connection admission, HTTP freshness,
  force-reload/private/authorization behavior and main integration
  remain intact. All private diagnostics stay outside the document root
  or in the protected workspace temporary directory.

The current independent native root/API/Version, full package/cache and
fixture witness is
`USERPROFILE/LayersReference8084/evidence/release-7ac2ad436847-windows-transport-startup-r192-witness.json`.
Documentation-only integration records the qualification and keeps 8080
current without a change to the measured Layers runtime.

The subsequent [IPv4 loopback and combined reader qualification](NATIVE_IPV4_MTU_READER_QUALIFICATION_2026_12_29.md) records the additional native origin and transport controls.
