# Native MediaWiki startup revalidation and Windows transport qualification

December 30, 2026 (UTC) · **PERF-0/2, OPS-2/4, SEC-2, DATA-1.**

The owner requested further profiling and optimization of the native
MediaWiki startup path and remaining 8084 fresh-close transport fault.
The [previous guarded Linux combined-cache trial](LINUX_COMBINED_CACHE_QUALIFICATION_2026_12_30.md)
verified legitimate retained-valid reader paint in 126.6 ms and all
five warm fresh clients (111.5 ms median), but the actual empty-cache
first visit (820.5 ms) and genuine 361-second idle visit (1,401.5 ms)
missed the 300 ms deadline. The latter measured native startup
revalidation TTFB of 1,268.8 ms, with an exact fresh versioned reader
pack HIT at 2.7 ms. The original 8083 Apache and PHP configuration
was restored, and the independently reproduced native Windows TCP
tail/FIN fault and direct TLS interception on 8084 remained open.

Both maintained reference lanes use MediaWiki 1.45.3 and the exact
reviewed Layers `7ac2ad436847892db634ac5638662db8239fb132`
runtime (3,199 files, archive SHA-256
`020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`).
Each retains its independent original synthetic source, saved
fixtures, accounts and storage. These are local development
qualifications within the existing wiki and port allocations. The
main 8080 wiki is kept on the current integration, with the original
fixture, migrations, search and drained queue verified. No host-wide
network, system trust or protection changes, new wiki or production
configuration are part of the work.

### Storage and workload distinction

The original USB-backed Windows bind-mount 8080 development setup
had previously measured fresh reader paint in the multi-second
range. Its role remains the directly mounted integration wiki.
The maintained 8083 comparison is Docker's Linux-local image and
named data volume on C:-backed storage, without that Windows code
bind mount. Native 8084 uses Windows Apache/PHP/SQLite and C:-drive
files without Docker. The improvement after moving off USB is
measured. The remaining startup sensitivity occurs after native
HTTP cache expiry and process/worker changes, even on C:. Native
8084's earlier 130 ms warm-origin median, 394.8 ms near-expiry and
most recent 983.7 ms actual long-idle miss are distinct from the
Linux-local measurements. Its separate Windows fresh-close transport
fault must remain independent from any Docker hypothesis.
[Native HTTP/2 and reference qualification](NATIVE_H2C_TRANSPORT_QUALIFICATION_2026_12_30.md),
[initial reader qualification](READER_MODULE_QUALIFICATION_2026_12_27.md).

Read-only host configuration metadata confirms Docker Desktop's
WSL2 engine setting enabled, installed WSL binary version 3.0.5.0
and no custom `.wslconfig` file. Microsoft's current documentation
identifies immediate filesystem cache reclamation as the default
`autoMemoryReclaim` mode; the feature releases Linux cache memory
when WSL detects idle CPU. That is a concrete plausible contributor
to the observed post-idle block I/O in 8083 even on C:-backed NVMe.
An actual VM cache-reclaim event and per-request causality require
separate observation; a quiet browser/HTTP interval alone does not
prove whole-VM CPU idle. The native 8084 no-Docker reference's
independent long-idle misses exclude this as a universal explanation.
The setting is global across WSL2 distributions, so no WSL setting
or VM lifecycle change was introduced.
[Microsoft WSL configuration](https://learn.microsoft.com/en-us/windows/wsl/wsl-config#experimental-settings),
[Docker WSL engine guidance](https://docs.docker.com/desktop/features/wsl/),
[Docker Resource Saver behavior](https://docs.docker.com/desktop/use-desktop/resource-saver/).

## Native ResourceLoader source and supported optimization review

MediaWiki's installed startup module has to deliver the current
module manifest. The native `ResourceLoaderEntryPoint` builds the
context and invokes `ResourceLoader::respond()`. The response method
preloads indirect dependencies/messages and computes the combined
version before deciding whether the conditional `If-None-Match`
request can receive HTTP304. It uses the native versioned-module
mechanism, preserving current file contents, dependency and message
versions before replying. The stable unversioned startup URL is
short-cacheable; its native five-minute public lifetime and versioned
pack's 30-day lifetime serve current-version propagation and normal
browser and edge cache reuse.

The installed core `FileContentsHasher` uses a directly selected
APCu local server cache (or empty cache when unavailable) keyed by
the exact path and modification time. Each version lookup still
checks the current file modification time. This behavior makes
normal shared-memory OPcache and APCu distinct. Persistent opcode
files cannot retain the native local file-content hash cache across
Apache restart. The native local server object cache selection is
automatic and independent of the configured main object cache.
The installed `ResourceLoader` has no separately supported persistent
startup-response file-cache implementation; `UseFileCache` applies
to ordinary article HTML in the installed version. Extending native
freshness would change its version-propagation window. Direct
prepopulation of internal cache keys would bypass the supported
native versioning/invalidation interface. PHP preloading requires a
restart to refresh preloaded classes and is unavailable on Windows.

The prior native 375-module registry profile measured approximately
15 ms across all 31 Layers modules out of an approximately 149 ms
warm version walk. It established limited Layers-specific potential
in this origin computation. Current reader ResourceLoader routing
already defers the full-size page-owned viewer and preserves the
existing inline source and controls. We therefore focus request
profiling on the remaining native startup state and distinguish it
from client rendering, cache delivery and Windows TCP close.

The upstream [ResourceLoader dependency-store work](https://phabricator.wikimedia.org/T343492)
documents the registry's source hashes and indirect dependencies, and
the replacement of the old SQL module dependency store by native
MainStash. Installed 1.45.3 already uses the supported dependency-store
mechanism. The earlier [startup generation investigation](https://phabricator.wikimedia.org/T223260)
also describes in-process reuse of registry generation for version and
response body computation.

[MediaWiki ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture),
[MediaWiki object cache](https://www.mediawiki.org/wiki/Manual:Object_cache),
[MediaWiki performance tuning](https://www.mediawiki.org/wiki/Manual:Performance_tuning),
[MediaWiki native profiling](https://www.mediawiki.org/wiki/Manual:Profiling),
[PHP OPcache preloading](https://www.php.net/opcache.preloading).

## Native Windows small-send-buffer and transport-state comparison

December 30, 2026 · **OPS-2/4, PERF-0/2.** The established independent
Windows TCP tail/FIN non-delivery and WSA 10054 reset had survived the
earlier native Apache 1 MiB send-buffer, AcceptFilter and output threshold
trials and IPv4 loopback MTU and execution-mode trials. A smaller sender
buffer is a distinct supported per-socket setting. Test that hypothesis
outside HTTP before considering a native 8084 configuration candidate.

The bounded standalone experiment derived its socketpair authentication,
deterministic body/hash, timed send, graceful `SHUT_WR`, two-second drain,
peer receive and `SIO_TCP_INFO` instrumentation from the existing verified
native reproduction. The previous standalone source SHA-256 was
`5368d890799dd91db202bdc10f312ec45a63b76b3908919bffb1c2daee147d81`.
The new script's SHA-256 is
`bad73dc20d66cf178030af3d0bf7f7560b3a29e0e1e64773fcd474236031c352`.
The sole candidate socket option is a requested and independently read
back `SO_SNDBUF=8192` on the fresh authenticated synthetic server socket.
The default readback was 65,536. Python 3.13.5 native WinSock timeout-mode
calls were observed for actual return bytes and duration, and numeric
sender/recipient state snapshots were collected. No live web request,
web service restart, real wiki payload, configuration or host network
setting was involved. The ephemeral socketpair listener closes before
transmission and both connected endpoints and worker threads are closed
on case completion. The plan alternated default and small-buffer arms
within two fixed rounds over both IP families and both body sizes. The
small-buffer arm stopped after its first genuine failure. The optional
bounded transport-state-wait arm ran only after default failure.

| Condition | Attempted | Exact pass | Result |
| --- | ---: | ---: | --- |
| Default buffer, 211,822 bytes (2 IPv4, 2 IPv6) | 4 | 4 | Exact body and EOF |
| Default buffer, 773,105 bytes (2 IPv4, 2 IPv6) | 4 | 0 | All reset with incomplete body |
| 8,192-byte buffer, 211,822 bytes IPv4 | 1 | 0 | First case reset, stop candidate |
| Bounded pre-half-close TCP_INFO wait (IPv4 and IPv6) | 2 | 2 | Exact body and EOF, weak observation |

All eleven sends reported the full requested count in one actual
timeout-mode call, including the candidate with effective 8,192-byte
send buffer. The small buffer therefore did not create the intended
application backpressure or segment this send. The candidate returned
from its send call after 1.450 ms at 7.777 ms relative to the test start.
Its post-send TCP_INFO initially reported 65,280 bytes out and zero
in flight. After graceful write shutdown at 8.000 ms, the server was
FIN_WAIT_1 with 15,983 bytes in flight, remaining in that state through
the drain timeout. The client had received 195,840/211,822 bytes at
27.911 ms and its receive window remained 262,140 bytes before reset.
Before server close the reported 31,964 retransmitted bytes equalled
twice the missing 15,982 data bytes and one timeout episode. The client
reported WSA 10054 after about 18.955 seconds. This reproduces the exact
earlier 65,280-byte receive plateau despite the much smaller socket send
buffer and excludes this setting as a reliable remedy.

All four large default-buffer sends failed on the same transport tail
boundary. Each had a reported complete send, server FIN_WAIT_1 through
the drain timeout, one timeout episode and WSA 10054 at the client.

| Default case | Received / requested | Outstanding tail + FIN | Retransmitted | End-to-end |
| --- | ---: | ---: | ---: | ---: |
| IPv6 round 1 | 718,860 / 773,105 | 54,246 | 108,490 | 18,966.168 ms |
| IPv4 round 1 | 719,370 / 773,105 | 53,736 | 107,470 | 18,970.906 ms |
| IPv6 round 2 | 719,250 / 773,105 | 53,856 | 107,710 | 18,953.632 ms |
| IPv4 round 2 | 719,370 / 773,105 | 53,736 | 107,470 | 18,979.491 ms |

The actual negotiated maximum segment sizes were 65,495 for IPv4 and
65,475 for IPv6. The matching retransmission counts (twice each missing
data length) and full client receive windows support the earlier
transport retransmission evidence. Exact same-length payloads and
expected EOF passed on the four small default-buffer cases, with zero
server retransmits or timeout episodes.

The optional diagnostic attempted to wait up to 300 ms before initiating
the FIN, polling for `BytesOut` delta at least the payload length and
`BytesInFlight=0`. It completed two of the planned four cases before the
105-second case-start budget was reached. The IPv4 211,822-byte and IPv6
773,105-byte cases both passed exact body digest and EOF, and both
already satisfied the numeric predicate on the first observation. The
wait itself ended only 0.156 ms and 0.052 ms after send completion.
This is **insufficient proof of actual peer acknowledgement**: three
of the four failed default large sends also reported the necessary
numeric values in their immediate post-send snapshot, including
`BytesOut` values 784,128, 997,120 and 784,384 for 773,105 requested
bytes. The later missing-tail state and retransmissions contradicted
that initial snapshot as an exact peer-delivery confirmation. The
numeric observation therefore does not validate a reliable pre-FIN
delivery mechanism. The earlier independent persistent synthetic
mode's explicit peer application acknowledgement already supplied a
separate exact full-body positive contrast.

The experiment ran for 106.960 seconds, from 04:07:15 to 04:09:02 UTC.
All socket closure/worker-join guards passed and the process exited 0.
The complete exact private receipt and per-case event file are under
the protected workspace `tmp/cold-target-20261229/transport-buffer-20261230/`:

- `receipt.json`: SHA-256 `81bf0e574bbb284e5234df689f92d8f544a8fcaa2efbec8f20f1b0e8e51f7662`.
- `receipt.jsonl`: SHA-256 `6c343573aedf3cb29ee08d7a1195bf4ddceb157ae66cb0c860d8bf5e75f8c77e`.

The exact existing native 8084 Apache, PHP and launch receipt hashes
were read before/after and matched the restored baseline. The final
private/public LocalSettings hashes also matched their established
restored baseline. The previous complete native package, fixture,
source and queue witness remains the same file, SHA-256
`dc036a42a284a40eacf1ea5aa715a8c069e8bc2c8532f3582e8467449745e359`.
No new 8084 HTTP sample was needed to reproduce this underlying TCP
failure. No candidate web-service setting was applied or rollback needed.

HTTP/1.1 already uses ordinary persistent connections by default in
the maintained reference. Explicit close still requires initiating
closure after the final response, and the normal staged TCP half-close
exists to avoid losing unread input. A server cannot use a peer
application acknowledgment that ordinary HTTP clients do not send.
Apache's `KeepAliveTimeout` concerns idle persistent requests. Its
supported WinNT directives expose send/receive-buffer and accept-filter
settings but no verified peer-delivery gate before half-close. The
official output buffer filter repacks response buckets, and its bandwidth
limiting filter sleeps between write bursts. Neither establishes peer
delivery, and throttling is counterproductive for the 300 ms reader
target. Microsoft's loopback fast path explicitly falls back to the
ordinary path where WFP security callouts require inspection, preserving
security filtering. These mechanisms offer no evidenced server-only
repair. The prior h2c direct-control success remains a finite
non-browser contrast, and the exact direct trusted HTTPS/HTTP2 browser
path remains blocked by the certificate substitution already observed.
The owner declined a Norton support submission and no vendor case,
protection, trust or system transport configuration was changed.

The native transport defect and its precise Windows/filter component
attribution remain open. A host-level component repair or a supported
trusted browser transport requires evidence beyond the current
server-local controls. Further synthetic replay or an Apache setting
change cannot justify calling the defect resolved.

[RFC 9112 §9.6](https://www.rfc-editor.org/rfc/rfc9112.html#section-9.6),
[Apache KeepAlive](https://httpd.apache.org/docs/2.4/mod/core.html#keepalive),
[Apache WinNT MPM](https://httpd.apache.org/docs/2.4/mod/mpm_winnt.html),
[Apache SendBufferSize](https://httpd.apache.org/docs/2.4/mod/mpm_common.html#sendbuffersize),
[Apache output buffering](https://httpd.apache.org/docs/2.4/mod/mod_buffer.html),
[Apache rate limiting](https://httpd.apache.org/docs/current/mod/mod_ratelimit.html),
[Microsoft socket options](https://learn.microsoft.com/en-us/windows/win32/winsock/sol-socket-socket-options),
[Microsoft loopback fast-path security behavior](https://learn.microsoft.com/en-us/windows/win32/winsock/sio-loopback-fast-path).

## Direct Linux-local native startup request profile

The existing 8083 baseline has no Apache shared ResourceLoader cache.
The private diagnostic applies a temporary Apache `auto_prepend_file`
observer to the exact native startup request on the synthetic reference.
It requires the exact anonymous canonical loopback Host, method,
query and private marker, emits no response output and retains only
numeric aggregate counters in private web-account-writable storage
outside the served roots. All native request processing, ETag,
freshness, content/version checks, authorization and PHP revalidation
settings remain active. The direct Linux guest client verifies actual
IPv4 loopback HTTP/1.1 peer and persistent socket, authorized expected
gzip and decoded body digests, native HTTP status/ETag/headers and
the observer's exact matching marker. No additional wiki, web port,
browser runner, new package or scored browser warmup is involved.

The native wall and CPU deltas exclude the initial and final
snapshot collection. Startup-phase OPcache script counts and due
validation deadlines, APCu aggregate hits/misses/entry/expunge counts,
FileContentsHasher-only aggregate counts/hits/bytes and process-local
realpath aggregate counts are numeric observations; private cache
keys, raw values, paths and credentials are not retained.
All actual requests included native no-cache/no-store without cookies
or authorization, the exact current `W/"xt07k"` ETag and direct
canonical peer/Host. HTTP304 replies were exactly empty and each
full HTTP200 response matched the independently admitted 12,282-byte
gzip and 39,324-byte decoded content hashes. The original realpath
TTL120 and PHP timestamp validation60 remained in effect.

### First native-origin use after restart and matched repeat requests

The single direct persistent socket and Apache worker PID17 delivered
the exact conditional304, conditional304, full200 and conditional304
sequence with native body/ETag/freshness parity. The first native
request is a conditional request using the previously independently
established current ETag. It must still compute the current manifest
version before issuing its empty body reply.

| Exact native response | Client header wait ms | Native PHP wall ms | PHP CPU ms |
| --- | ---: | ---: | ---: |
| First conditional304 | 1,672.038 | 1,645.952 | 910.614 |
| Repeated conditional304 | 79.483 | 58.306 | 58.312 |
| Matched full200 | 85.702 | 75.758 | 71.504 |
| Further conditional304 | 91.154 | 59.403 | 59.409 |

The first native conditional populated FileContentsHasher APCu entries
from 0 to 2,234, with the total APCu entry count rising from 0 to
2,490 and 2,864 APCu misses. The worker's realpath entries rose
from 4 to 2,838. OPcache cached scripts increased from 1 to 1,199
with 1,198 misses. Its CPU was 556.582 ms user and 354.032 ms system,
with 2,694 voluntary context switches, 55,448 block inputs, 12,656
minor faults and no major faults. The immediate warm conditional
responses required 58–59 ms native PHP, with zero block I/O or
opcode misses, two APCu misses and 2,496 additional filehash hits
while the hash entry count stayed constant. Initial snapshots took
at most 0.802 ms on the first cold request and 9.635–9.845 ms on
the warm requests; final snapshots took 10.046–12.643 ms.

This directly establishes the substantial first-native-origin-use
cost and initial native file hash and opcode population within one
Apache worker. The first native conditional alone takes significantly
longer than the complete 300 ms reader deadline. Separate snapshot
metrics do not identify the individual latency share of file hashing,
script compilation or filesystem wait. The earlier combined cache
restart served startup HITs until the expired visit, so its newly
restarted backend did not execute this ordinary native startup path
through those warm browser visits. That makes a large first-use
delay on subsequent revalidation plausible and supports a distinct
same-process natural expiry test.

First-phase exact receipt SHA-256
`6d3517276585c17410c1e94a7189df6c27e92afe9550c394939549b4eecfc1db`.

### Genuine idle profile acceptance conditions

After the last first-phase native request, the direct client and
operator remain quiet for at least 361 seconds. A fresh direct
conditional request then tests the existing backend cache state
after the native public freshness window and its revalidation grace.
The measured native origin condition is separate from a shared
HTTP cache or browser score. The actual worker PID, native body/ETag
parity, CPU, per-worker path expiry, APCu entries/hits and OPcache
timing aggregates distinguish durable native hash state from new
worker paths and source revalidation cost. Further matching full
and conditional requests establish the immediate repeat behavior.
The original PHP/Apache configuration and package/source/fixture/
role/queue/HTTP guards are verified after private observer
removal and rollback. An independent native CLI stage profile,
where supported, is a separate diagnostic and cannot substitute
for the actual web-SAPI measurements.

### Measured aged origin and restoration

The actual direct guest aged visit followed a 361,100.149 ms host
and 362,642.491 ms guest-observed quiet interval. It used the same
Apache process generation, but received a different actual Apache
worker, PID18. The full native matched status/body/ETag and response
headers remained verified.

| Exact native response | Client header wait ms | Native PHP wall ms | PHP CPU ms |
| --- | ---: | ---: | ---: |
| First aged conditional304 | 721.197 | 690.946 | 168.269 |
| Repeat aged conditional304 | 83.253 | 64.187 | 64.195 |
| Matched full200 | 72.275 | 62.746 | 62.752 |
| Further conditional304 | 87.962 | 59.514 | 59.506 |

The aged native hash cache retained all of its 2,234 file-content
entries. The first conditional added 2,496 filehash hits and only
five total APCu misses. OPcache retained all 1,203 shared scripts
with no opcode misses, but 1,202 native timestamp validation
deadlines were due on entry, with 24 remaining due afterward. The
new worker had four realpath entries on entry and 287 afterward.
The first aged conditional consumed 54.774 ms user and 113.495 ms
system CPU, 806 voluntary context switches and 20,632 block inputs,
while the immediate warm requests had no block input. This is direct
evidence of an aged-origin penalty independent of repopulating the
native file-content hash or compiling missing PHP scripts. Due source
timestamp checks, worker-local path state and physical I/O were
observed alongside the wall-time delay. The separate costs and
causality of those native stages are not individually measured.

The aged native conditional exceeded the complete 300 ms reader
deadline by itself. The ordinary warm native startup path is much
faster, and persisted local hash state is necessary but insufficient
for reliable expired-startup latency. The existing HTTP cache and
realpath trial should therefore qualify actual same-generation
browser expiry separately from the earlier retained-cache restart.

Actual aged receipt SHA-256
`d05d5451ade54e65cff6fe32f993893479984b03d2d0c01fdec6a8df9476ca89`;
complete comparison SHA-256
`4b0cdcd3aa241d2353c2b25b8d1a14de60a72a52ca9ce94f589cf2f0267da6aa`.
An unmarked native control matched the exact body, with no observer
row. The temporary private diagnostic and Apache configuration
were removed. Original Apache/PHP, all exact runtime package
paths/modes/digests, fixed synthetic fixtures/slots/source/role,
root/API/Special:Version, denial/protocol guards and drained queue
passed the final original configuration verification. Private
restoration receipt
`testing/layers-reference-8083/release-7ac2ad436847/startup-origin-profile-20261230/restore-a0c11775f168476db8821b5fdbd47327.json`,
SHA-256 `284accee2aaa0dbe7110b70e21d6bcea580cd3f015b0624d42bd387df7bc7fe5`.

### Separate CLI native phase probe

After actual original-configuration restoration, a separate native
CLI-only service diagnostic used transient CLI APCu and disabled
CLI OPcache, leaving the web process, content, configuration and
previous measurements unchanged. Its first isolated service context
matched native startup version `xt07k` and the exact 39,324-byte
decoded full response. Initial bootstrap was 83.327 ms, service
construction 4.427 ms, startup preload 10.239 ms, version generation
539.409 ms and body construction 10.446 ms. Embedded cold observations
included a 116-message-blob read of 181,795 bytes in 97.004 ms,
375-entity dependency read covering 250 paths in 2.192 ms and the
native file-hash entry count growing from zero to 2,234.

The repeated fresh CLI service contexts returned a different stable
version `1du65` and 39,293-byte body, instead of the exact native
web-observed version and body. The full CLI comparison therefore
failed its exact parity gate. Subsequent repeated-context timings and
group results are exploratory and are excluded from native performance
qualification. The immutable failed receipt is
`startup-origin-profile-20261230/cli-service-phases.json`, SHA-256
`f12d7863b7b5939d9f925e22f59bfb95236f9a139c2f5ac141d13a1ba3eab746`.
The accurately matched first context provides a bounded cold
sub-observation. The actual web profile remains the primary evidence
for both first-origin and aged request cost.

Configuration possibilities include the installed native main WAN
object cache for persistent message blobs, or the supported but
experimental static-array localisation cache with OPcache. The
measured cold blob read is a small subset of the first native web
delay; the aged native request already shows warm file hashes and
very few APCu misses. There is no demonstrated native cache miss or
localisation-read cost that warrants changing all main-cache users or
replacing the active CDB localisation store for this task. Further
source validation weakening or JIT/preloading churn would require a
separate evidence-based performance and compatibility qualification.
[MediaWiki localisation cache configuration](https://www.mediawiki.org/wiki/Manual:$wgLocalisationCacheConf).

## Same-process natural-expiry combined-cache qualification

The legitimate first-origin-use profile directly supports one further
measured comparison within the owner's prior approved reversible
combined cache scope. The former combined trial restarted Apache
between its A and B ordinary visits; B and all five post-restart warm
visits got valid native startup cache HITs, so C was the first
native startup origin use on that new generation. For this independent
comparison retain the identical finite six-raw-query, two-coding
public cache policy, private opcode cache with checksum and timestamp
validation60 and immutable image realpath TTL600. Qualify its exact
safe public representations again in a separate directory, activate
new empty measured cache generations, and restart only for the
initial A state. Its first ordinary fresh browser must populate both
measured caches from native origin. Six fresh-profile warm visits
follow with native freshness intact, matching the previous retained
B-plus-five client count. Then after a genuine at-least-361-second
period with no browser or HTTP request, C verifies actual aged native
startup/style revalidation and the still-valid versioned reader pack.
The Apache process generation remains the same from A through C.
Do not force worker assignment or warm the native origin outside the
actual ordinary scored workload. The exact original source, pixel,
role, private API, body, peer, native version and freshness gates,
unchanged 300 ms image-to-correct-visible-pixel threshold and
mandatory final independent verification/rollback all apply.

The verified current original baseline receipt SHA-256 is
`84f81bcd3ca878e7f9bcd53e50c11f43c9ea5e8be4f4e4ca9ec75a63df1bcd58`.
The original configuration and prior exact package/source/fixtures/
account/empty queue checks passed, and all former candidate paths
were absent. Fresh native 36 role/coding parity controls passed
with exact prior native six-route tokens, representation and header
hashes, role behavior and raw saved slot hashes unchanged.
Origin receipt SHA-256
`170015b24f063bd0a9c8810860eb916ac9649e98b1bca95144bae7e5ba4981df`.
The origin runner was removed. The exact byte-identical approved
admission configuration (`bd485e2ad5bb571818570b35997ed3205a5a30a3473c15397789d7fc68ab2f39`)
was activated on fresh empty private admission storage with original
PHP settings and the same container/image/volume. Handoff SHA-256
`a39a13c1b818b03e275522f6205884ac86c0a0f67b255810994968302786e683`.

The actual fresh installed qualification passed all 36 positive
controls (12 exact initial MISS and 24 cross-role HIT, 0.326–5.004 ms
HIT header intervals), all 97 bypass controls with byte-identical
inventory, and all 18 force-reload MISS with the same exact native
bodies. Native raw revision slots and role/authorization behavior
remained unchanged. The independent qualification receipt SHA-256
is `b5ca9353cbed4b20c6d9a114bd3e5118d568c6caed5dfcd1c72776b232e1e13f`.
The final cache inventory contained the exact 12 approved body
variants, 30 files and 1,144,718 bytes, SHA-256
`2efc5b75f212cd6a482dc784282aa392fb2ba87fa455fe7cf51c92b041fc0202`.
The 97-bypass inventory SHA-256 was unchanged at
`28750f35cbb91260a5bee22f4d5df97f7a918189cb2ab7bfbdf7cf4c9d2c977b`.
The exact fresh origin and admission runners were removed with
verified absence (cleanup SHA-256
`92b5ed4980ba650175f21aa7bee041daf2d6169a14170ce7d31b5851921d34d4`
and `5aea0305e6ddd1b3c8797b25200d58ea499013dd7bf1ec17335c6ac7746db9fd`).

The independent physical admitted inventory again passed exact
query/coding/body digest, native header and private metadata checks
(receipt SHA-256
`7770250090db2d81d3767c62673c285e0cd8e316ff18bb0af6e0cddf81790433`).
The unchanged previously verified configuration and approved PHP
settings were activated with separate private measured public and
compiled-code directories. Both were independently confirmed empty
after actual restart on the same exact container at
04:21:17.737128696 UTC (PID55350). Fixture and original stored data
checks passed. The measured handoff SHA-256 is
`f435a0cde474904ea3b0510185113e8e8623104b64e2e2c8367ab40aec8af099`.
The pinned reviewed browser runner then uses a single uninterrupted
sequence with no operator cache inspection, HTTP or CLI calls
between A and C.

### Empty measured-generation A and six fresh warm visits

The first actual ordinary browser reached the exact correct visible
reader pixel **746.4 ms** after its image load, a timing miss with
all actual source, pixel, owner/revision, direct peer, role, native
HTTP freshness, body and exact cache guards passing. All three
observed public startup/core stylesheet/versioned reader-pack routes
were actual native MISS with no retained qualification entries.
Their matching decoded byte lengths were 39,324, 42,818 and
729,108; encoded byte lengths 12,282, 8,908 and 173,848.

The six following fresh-profile warm-origin visits all delivered
exact verified native HITs for the three public routes at Age1–6
seconds. Every actual browser reached the 300 ms deadline: 103.8,
95.7, 103.0, 109.7, 104.9 and 95.1 ms, median **103.4 ms**.

| Navigation-relative event | A ms | Warm median ms |
| --- | ---: | ---: |
| Document headers / end | 299.8 / 302.3 | 42.25 / 44.1 |
| Image loaded | 320.8 | 87.15 |
| Startup request / headers / end | 314.6 / 556.4 / 559.2 | 57.75 / 59.55 / 62.95 |
| Core CSS request / headers / end | 314.1 / 945.6 / 948.6 | 56.5 / 56.85 / 62.0 |
| Reader pack request / headers / end | 568.4 / 885.4 / 890.2 | 99.05 / 99.5 / 104.35 |
| Authorized read request / headers / end | 988.5 / 1,045.0 / 1,046.7 | 143.55 / 160.95 / 163.25 |
| Correct visible pixel | 1,067.2 | 189.7 |
| Reader paint after image | **746.4** | **103.4** |
| Full observer interval | 1,075.9 | 200.7 |

Warm phase medians are calculated independently per field. Actual
A startup/core stylesheet/reader pack TTFB were 241.8/631.5/317.0
ms; the same native public HIT warm medians were 1.5/0.55/0.4 ms.
The authorized read remained at its actual native origin (A TTFB
56.5 ms, warm median17.7 ms). Native stylesheet and reader-pack
origin generation add to the initially empty reader delay in A.
The last startup response finished at 04:21:54.546 UTC. The quiet
period began after the final browser closed at 04:21:55.254 UTC,
with the earliest accepted C request at 04:27:56.254 UTC.

### Same-process expired C

The actual idle interval ended at 04:27:56.262 UTC, 361,008 ms after
the last warm browser closed and 361,716 ms after its last startup
response. The same Apache process generation was retained from
the ordinary A and all warm visits through C. No origin request,
operator warming or cache manipulation took place during quiet.

The first fresh browser after native expiry reached the correct
reader pixel in **366.9 ms**, missing 300 ms by 66.9 ms. All actual
source, pixel, version, body, authorization, cache and request guards
passed, with zero page errors and no duplicate read. Native startup
and core stylesheet returned actual HTTP200 REVALIDATE, no stale
Age and exact current ETags `xt07k` and `170dt`, newly dated
04:27:57 UTC with native expiry04:32:57. The exact unversioned
native 300-second freshness and 60-second revalidation guidance
remained intact. Their matching encoded and decoded content sizes
were 12,282/39,324 and 8,908/42,818 bytes. The versioned reader pack
returned actual HTTP200 HIT Age369, exact ETag `1xwc6`, matching
173,848/729,108 encoded/decoded bytes and original native 30-day
expiry (January 29, 04:21:48 UTC). The exact 800×600 original
saved100-layer source, permitted Edit/View controls, deferred
full-size viewer, reader text, private authorized API and canonical
direct 127.0.0.1:80 peer were all verified.

| Navigation-relative event | C ms |
| --- | ---: |
| Document headers / end | 75.6 / 77.6 |
| Image loaded | 94.5 |
| Startup request / headers / end | 89.5 / 342.4 / 345.2 |
| Core CSS request / headers / end | 89.1 / 121.9 / 124.1 |
| Reader pack request / headers / end | 355.5 / 358.1 / 363.2 |
| Authorized read request / headers / end | 400.8 / 430.7 / 433.4 |
| Correct visible pixel | 461.4 |
| Reader paint after image | **366.9** |
| Full observer interval | 474.3 |

Startup TTFB252.9 ms remained the critical path, finishing
250.7 ms after image load. Core CSS revalidation TTFB32.8 ms,
reader pack HIT TTFB2.6 ms and authorized read TTFB29.9 ms
all passed the exact request checks. Compared with the earlier
combined retained-cache-restart-then-idle 1,401.5 ms result, the
same-process actual idle paint is 73.8% quicker. Startup completion
251 ms after image load leaves too little of the image-relative
300 ms window for client/module scheduling, authorized data and
correct paint. The startup/header and paint timings demonstrate
progress in an ordinary long-idle condition without changing
native freshness or warming the origin outside scored visits. A
genuine process-first-origin cost and an aged per-worker/validation
path remain open. The prior cross-restart receipt and current
same-process receipt represent different conditions rather than
isolating a single setting's causal effect.

The complete same-process actual browser comparison SHA-256 is
`a11eef1b9ba5d832f19a5558940499ca88a6a335bd6cdaebf6eca0e7bb868057`;
event file SHA-256
`981684ad84c4ba24ce6d48cd441cc18ff06d5ee0a73afa13ed27e964ca5e3a56`.
The exact temporary browser runner was removed and its absence
verified (cleanup SHA-256
`929cdb64444d757bf790f059dde493fa8c4575f434e6cd30573f622d6e3c1806`).

### Same-process final verification and restoration

The independent postscore check verified the process from A through
C (04:21:17.737128696 UTC, PID55350), binding the exact browser
receipt, 361,008 ms quiet interval and runner-cleanup receipt. The
actual web SAPI PHP8.3.31 apache2handler had the exact private
second-level cache path, checksum and timestamps enabled, original
frequency60, CLI cache and JIT disabled, APCu active, TTL600 and
4 MiB realpath capacity. There were 1,568 shared scripts with cache
capacity available. The isolated post-score observer had eight
realpath entries, 717 bytes, a distinct diagnostic worker snapshot
from C's actual reader request.

The private opcode aggregate was 1,568 binary files in 343
directories, 39,049,264 bytes (no compiled contents inspected).
The actual measured public cache contained three exact encoded
entities, nine files, 15 directories and 199,229 bytes; inventory
SHA-256 `5168a69d1cf63457eaefe3807c005dae586348d1ba605fbd4ce830d56ea33104`.
The startup and core CSS body timestamps remained the ordinary A
value1798604508 while their headers refreshed on C1798604877.
The versioned reader pack header remained unchanged from A, all
three exact body and native cache policy checks passed and the
metadata contained no private headers. Postscore anonymous and
restricted API role/source and raw-slot checks all passed, with no
public-cache inventory change from diagnostic or private reads.

The temporary cache directories and candidate configuration were
removed and original Apache module/configuration and PHP INIs/settings
restored. Same container/image/data volume restarted baseline at
04:28:52.023758754 UTC PID58096. The exact 3,199-file runtime,
fixed source/PDF/history slots and accounts, root/API/Special:Version,
explicit denial boundaries, original API/static transport and empty
queue all passed. Final same-process trial receipt has no failures:
`testing/layers-reference-8083/release-7ac2ad436847/combined8083-cache-sameprocess-trial-20261230/restore-1c27657a079b4660b64bea6a670dcef5.json`,
SHA-256 `a7d70b604729625ef61d8035f8ae6b1679f2ea195297c4970c0137b6bcde61e4`.

## WSL filesystem cache reclaim observed during both idle periods

After the same-process C score and complete original 8083 restoration,
a strictly read-only diagnostic queried the existing WSL kernel ring
through the existing Docker Desktop distribution. It filtered for
exact `MemoryReclaim` `drop_caches:3` events within the two actual
recorded quiet intervals (two-second timestamp tolerance) inside
the guest and returned only numerical timestamps/counts/coverage.
The guest and host clocks matched within tolerance and all 1,734
timestamped ring rows spanned both complete quiet windows. The read
did not require administrator changes, broader log output, new
container, system configuration or VM shutdown.

| Actual quiet condition | Quiet start UTC | MemoryReclaim `drop_caches:3` UTC | Quiet end UTC | Seconds after start |
| --- | --- | --- | --- | ---: |
| Private native startup profile | 04:11:37.951 | 04:13:26.382 | 04:17:40.593 | 108.431 |
| Same-process combined browser | 04:21:55.254 | 04:23:56.879 | 04:27:56.262 | 121.625 |

Both measured idle intervals therefore included actual WSL automatic
filesystem-cache eviction before the first expired startup request.
Linux `drop_caches=3` releases clean page cache and reclaimable slab
objects, including dentry/inode caches. Recreating these objects
can take substantial CPU and I/O even on fast backing storage.
This is real environment-level cache-cold evidence consistent with
the native profile's 20,632 block inputs and large wall/CPU gap.
The measured WSL events establish the occurrence of cache eviction;
the precise share of subsequent startup latency attributable to it
has not been isolated by a controlled reclaim-policy comparison.
The independent no-Docker 8084 startup/transport evidence remains
separate. The read-only witness exited successfully, stderr empty,
and no host setting changed. Private numerical receipt
`tmp/cold-target-20261229/wsl-memory-reclaim-events-20261230.json`,
SHA-256 `97a818dc601176ec6bef285cf66db0e4427ab440e56aa37e7398ffea7880c383`.
[Linux kernel drop_caches documentation](https://docs.kernel.org/6.18/admin-guide/sysctl/vm.html#drop-caches),
[Microsoft WSL configuration](https://learn.microsoft.com/en-us/windows/wsl/wsl-config#experimental-settings).

## Current no-Docker native Windows browser comparison

The owner asked whether Docker explains the remaining failures. To
maintain an independent current native C:-drive comparison, the
original 8084 native Apache/PHP/cache/configuration and exact launch
were retained without a process restart or settings change. The
actual benchmark uses its established synthetic p3/r4 fixture and
exact native origin before fresh-profile navigation, preserving the
300 ms gate and the existing public/private cache, authorization,
source and version checks.

The first actual browser visit after long idle did reach the correct
pixel at 1,595.1 ms. The newly strengthened diagnostic peer predicate
then rejected Chromium CDP's literal bracketed IPv6 address `[::1]`
because the predicate admitted the unbracketed loopback `::1` and
IPv4 loopback only. The actual article, startup, stylesheet, pack,
source and authorized read all used the canonical IPv6 loopback
peer at port8084, HTTP1.1, without network/page errors or disk/
service-worker response. Startup and CSS were native revalidated,
versioned reader pack was a still-valid HIT Age65142. The diagnostic
stopped before every source/body parity guard finished, so the
observed timing is retained as unqualified. Exact postscore package,
source, cache bodies, fixture and queues, launch and configuration
checks passed; the temporary profile was removed. The immutable
failed diagnostic receipt SHA-256 is
`a701fbd73739378ba31c2f1230342263473768df87ba8781946c42cb55e5958c`.
The corrected predicate admits only canonical literal IPv4 or IPv6
loopback forms, including the actual CDP bracket spelling, and
requires a new actual quiet interval beyond native startup expiry
before a new fresh-browser score.

The corrected unique measurement preserved the first receipt and
observed over 362 seconds without native wiki HTTP activity before
the actual first fresh profile. On arrival the startup and core
stylesheet cache entries were aged 428.541 and 429.886 seconds,
128.592 and 130.592 beyond their native expiry. The versioned reader
pack was aged 65,570.781 seconds, still natively valid. Exact current
native token/representation/private-source and role guards passed,
actual direct canonical `[::1]:8084` HTTP1.1 peer, no request/page
errors or duplicate reads, correct 100-layer source and controls.

| Navigation-relative event | Native cold ms |
| --- | ---: |
| Image loaded | 139.3 |
| Startup request / headers / end | 129.6 / 503.0 / 503.6 |
| Reader pack request / headers / end | 513.8 / 517.5 / 531.5 |
| Authorized read request / headers / end | 563.2 / 610.5 / 611.1 |
| Correct visible pixel | 697.6 |
| Reader paint after image | **558.3** |
| Full observer interval | 724.5 |

Actual native startup TTFB373.528 ms, CSS TTFB18.620 ms,
versioned reader pack HIT TTFB3.833 ms Age65572, authorized read
TTFB47.484 ms. The complete actual expired native reader passed
all correctness guards and missed the 300 ms gate by258.3 ms.
Five fresh warm browser profiles then produced 246.6, 234.0,
226.6, 219.6 and 241.0 ms, all passing with median **234.0 ms**.
These actual native startup, stylesheet and reader pack HITs
retained native original freshness, startup/style Age2–10.
Warm TTFB medians were 7.745/6.855/4.817 ms respectively and
44.720 ms for the private authorized layer read. All six new
isolated profiles were removed. The exact existing native package
(3,199 files), original cache bodies, current saved fixtures/slots,
role/source, queues, configuration and launch/process all passed
unchanged. No native setting was altered.

The certified comparison SHA-256 is
`90c7bbc2db0d99ea0adc89336966081bbd7e52f343323cb1511eacedcaf61296`;
independent proof SHA-256
`a7d4b43c8f6d28d55e385401f303b96169090316802d718b48793ee6bf7337da`
under the native private `evidence/native-reader-wsl-contrast-20261230-v2/`.
The native Windows no-Docker reference demonstrates the remaining
MediaWiki startup expiry delay independently of WSL. It passed the
warm client conditions, while the separately measured Linux
filesystem eviction shows a concrete development-environment issue
to remove for representative Linux testing.

## Owner-approved Linux-like WSL development configuration

The owner stated the desired reference is a conventional modern
Linux server hosting Apache, MediaWiki and Layers, and reported
very fast perceived performance from Layers 1.8.5 on the remote
production Linux wiki. That owner observation is valuable context
and has a distinct release/site/workload from the synthetic exact
development benchmark. The owner explicitly approved a controlled
global WSL trial disabling automatic idle cache reclamation, the
required WSL/Docker restart and retention if performance improves
and all verification gates pass. This changes the local test
environment only, preserving normal Linux memory management under
pressure and all MediaWiki source/authorization semantics. No
production or native 8084 setting change is involved.

The user profile originally had no `.wslconfig`. The approved
minimal new file is:

```ini
[experimental]
autoMemoryReclaim=disabled
```

Its exact SHA-256 is
`a5dad583c39936ee21de5d582590c98ffb5dcf28d107a9735b7b39ccb2f8fe4f`.
The original profile/path and absent file were independently
verified. The only running WSL distribution was `docker-desktop`.
There were nine original Docker containers, six running wiki and
database containers and three already stopped historic containers.
The initial read-only preflight found optional Docker health
metadata absent on a container and the protected 8082 anonymous API
correctly returning `readapidenied`. The corrected inventory reads
optional health safely and records the exact existing 8082 HTTP200
denial policy. No configuration change had occurred in the failed
preflight attempts. The final exact pre-restart witness SHA-256
`a7254b6614ddbe398411277fcf37e7df202d316551016e457770c7d4ed901a1a`
established all original container identities, images, mount hashes,
states and restart policies, 8080 current build `c84f5f19` with
2,019/2,019 runtime files, saved wiki/DB state, empty queue, root/API/
Special:Version/migration/maintenance, 8081's existing 1.43.6
Layers1.5.62 identity, the protected 8082 policy and the exact 8083
1.45.3 site identity. The unrelated stopped containers remained
stopped throughout. Existing 8080 code/media/database backup was
verified earlier in the task.

The six running containers were stopped gracefully in the explicit
frontend-before-database order. Docker Desktop then stopped
normally, the WSL VM was shut down and no distribution remained
running. Docker Desktop restarted with the approved file, the
original database and frontend containers were started according to
their existing restart policies and previous running state, with
no recreation, new container or mount change. Normal database
startup was preserved. The changed kernel boot ID verified the
actual WSL VM restart. The independent post-restart witness
passed all original container/image/mount/status/restart-policy and
site identity comparisons, exact 8080 runtime2,019/2,019, root/API/
Special:Version/migration/maintenance, queue zero and identical
saved page/revision/slot/layer/upload state. Native 8084's Apache,
PHP and launch receipt digests remained identical. The existing
8083 baseline process after WSL startup was 04:45:24.316853563 UTC,
PID1118, same original container/image/volume. The exact successful
host restart witness is `tmp/startup-revalidation-20261230/wsl-disabled-restart.json`,
SHA-256 `ae6167c03675f58592083657ffe357a085b32e38f2b6173b8334729b737f206d`.

At the original pre-restart snapshot the 31.93 GiB host had about
12.31 GiB free RAM; after verification about 10.12 GiB remained.
The guest had about 15.58 GiB total in both snapshots, with about
12.85 GiB available before and 13.53 GiB available after restart.
Guest file `Cached` rose from 843,804 to 1,877,516 KiB, and guest
swap was entirely free in both snapshots. These are descriptive
snapshots taken around restart and service verification; they are
not an isolated memory or performance comparison.

[Microsoft WSL global configuration and automatic memory reclamation](https://learn.microsoft.com/en-us/windows/wsl/wsl-config#experimental-settings),
[Microsoft WSL restart commands](https://learn.microsoft.com/en-us/windows/wsl/basic-commands),
[Docker Desktop CLI](https://docs.docker.com/desktop/features/desktop-cli/).

### Identical combined-cache repeat under no automatic WSL reclaim

A controlled comparison repeats the exact preceding approved
same-process cache workload and reversible candidate settings on
the now Linux-like WSL cache management configuration. The prior
restored 8083 baseline and new verified host restart witness are
bound to the new independent receipts. All code/image/source and
role/native freshness rules, exact cache admission policy, PHP
normal timestamp validation60 and realpath TTL600 and first-image
correct-pixel observer remain identical. Fresh separate admission
and measured cache roots are used, the ordinary A visit generates
both measured caches through actual native requests, six further
fresh-browser warm visits run, and C waits at least 361 seconds
with no request or browser open, same Apache generation. No native
source or transport change is introduced to change the score.
The exact original Apache/PHP candidate settings will again be
restored after postscore verification. The WSL infrastructure
change is separately evaluated for retention by the owner's
approved performance/verification condition.

Full original reference baseline after the WSL restart passed
SHA-256 `9e6a604965efe5b38ffe16c2b28bef3fc789aa5bc1b05eb83a1b4348607f801b`.
The exact same original 3,199-file runtime, settings, content,
accounts, raw revision slots and empty queue passed, all unrelated
candidate paths absent. A fresh 36-role/coding native-origin
qualification after the restart again matched the exact preceding
route/body/native header and source/raw-slot hashes. No native
process/configuration change occurred during it and the exact
temporary runner was removed. Origin receipt SHA-256
`6498d4b9b192dceec792fcac05126f16865094c68d90eb5e79ab31b79b577f23`.

The byte-identical approved finite public cache was enabled in a
fresh empty admission namespace, with original PHP settings and
unchanged source/fixtures. Its exact handoff SHA-256 is
`16ed6766671dc3410253a488d5cb464ec5404dda8e3fcb5c83d6ad7cef1f3348`.
Fresh installed qualification passed all 36 positive, 97 negative
bypass and 18 exact force-reload controls, exact 12 public body
entities and 30 files, role/body/native headers and raw-slot
parity. The exact temporary qualifier runner was removed. Admission
receipt SHA-256 `5e7e7ef1d63d87acf030cc6cff7b5190826335792d42fd7570ee7678e1ffa670`.
Actual 12 initial MISS and 24 cross-role HIT responses matched
the exact admitted native bodies, HIT header intervals0.369–4.759 ms.
The 97 bypasses retained byte-identical inventory SHA-256
`7d751e1862698f272f28ff4d2c0bc9d4280561c4ac2ab0972a380869a4ae7c4d`;
all 18 force-reload responses were MISS with exact body parity.
Final 12-body inventory had 30 files and 1,144,718 bytes, SHA-256
`bc113315f93fb00cf599624ad149b2b671dd903eddba7ab0b88bc08d0f1cb932`.
The independent exact origin and admission runner cleanup receipts
are SHA-256
`98aa55bf39ee93dedd55fb11ba6bdf25b749de3c1f76fe1f4799f5001dcc5af8`
and `32de9681db3b3129f27e413d6e876178c0e30ee741308595cfca58421fa98595`.

Independent physical admission inventory passed exact body/query/
coding/native header/private metadata checks (SHA-256
`6b55374cb6cf170561c783c1e4fa24e5c1dcdf4e69860aa7f965993afee87b38`).
Both new measured private cache roots verified zero files,
directories and bytes after the exact candidate activation and
same-container startup 04:50:04.437673239 UTC PID4501. The previous
exact candidate Apache/INI bytes, native source version/timestamp
validation60, checksums and TTL600, host setting and original
package/data state all matched. The verified empty measured handoff
SHA-256 is `e93c0bfe55b9ab8edd0acf1dcc32f7f76a602ab4b14205cdb9823ede20502c65`.
The actual browser Node measurement driver SHA-256 remained
`96ef61e2` prefix, the byte-identical driver of the earlier
same-process comparison; all eight correctness and cache guards,
timing observer and quiet-sequence logic are identical.

The actual first empty-generation A browser passed all correctness
guards with all three public routes exact native MISS, reaching
the correct pixel at **806.4 ms**, a timing miss. The six independent
fresh warm browsers passed the 300 ms gate at 96.8, 150.1, 109.7,
125.2, 106.0 and 126.4 ms (median **117.45 ms**) with all three
exact native public route HITs, Age1–6. These empty/warm observed
times are somewhat slower than the preceding reclaim-enabled
same-process comparison, so they do not establish an improvement
in those conditions. The same measured native generation remains
active. After the last startup response finished at04:50:43.854
UTC and final browser closed at04:50:44.552 UTC, the earliest
actual accepted C visit is04:56:45.552 UTC.

| Navigation-relative event | No-reclaim A ms | Warm median ms |
| --- | ---: | ---: |
| Document headers / end | 308.8 / 311.7 | 43.9 / 45.55 |
| Image loaded | 330.9 | 77.45 |
| Startup request / headers / end | 326.0 / 582.1 / 585.3 | 59.15 / 59.6 / 64.5 |
| Core CSS request / headers / end | 325.1 / 1,010.9 / 1,013.6 | 58.4 / 58.8 / 63.6 |
| Reader pack request / headers / end | 595.8 / 942.1 / 946.8 | 98.1 / 98.5 / 104.45 |
| Authorized read request / headers / end | 1,054.7 / 1,113.2 / 1,115.0 | 144.95 / 165.55 / 168.2 |
| Correct visible pixel | 1,137.3 | 197.1 |
| Reader paint after image | **806.4** | **117.45** |
| Full observer interval | 1,149.5 | 207.9 |

The actual A native startup/CSS/pack TTFB256.1/685.8/346.3 ms
contrast with the valid public warm HIT medians0.55/0.55/0.4 ms.
The authorized read A/warm median TTFB was58.5/19.45 ms. All
startup/CSS/pack decoded lengths39,324/42,818/729,108 bytes and
encoded lengths12,282/8,908/173,848 matched exact approved native
bodies. Warm medians are independently computed per field.

### Actual no-reclaim genuine idle C

The real quiet interval ended at04:56:45.608 UTC, 361,055 ms after
the final browser closed and 361,753 ms after its last startup
response, on the exact same native process used by ordinary A and
the six warm visits. The first actual fresh client after natural
expiry reached the exact correct visible reader pixel in **173.5 ms**,
meeting the unchanged 300 ms gate by126.5 ms. Every source, cache,
role/authorization, native response and rendering guard passed.

The native unversioned startup and core CSS returned newly dated
actual HTTP200 REVALIDATE, exact ETags `xt07k` and `170dt`, normal
300-second freshness and 60-second revalidation guidance, no stale
Age. The still-valid versioned reader pack returned HTTP200 HIT
Age368, ETag `1xwc6`, retaining original native 30-day expiry
January29 at04:50:37 UTC. All admitted decoded/encoded body hashes
and lengths matched. The exact 800×600 original source and saved
100 layers, inline reader controls, deferred full-size viewer,
authorized private source read, actual direct canonical loopback
peer and zero page/guard errors were independently verified.

| Navigation-relative event | No-reclaim C ms |
| --- | ---: |
| Document headers / end | 48.1 / 50.2 |
| Image loaded | 68.0 |
| Startup request / headers / end | 61.4 / 135.6 / 137.5 |
| Core CSS request / headers / end | 61.1 / 67.5 / 69.6 |
| Reader pack request / headers / end | 148.5 / 148.8 / 153.0 |
| Authorized read request / headers / end | 191.5 / 211.1 / 213.2 |
| Correct visible pixel | 241.5 |
| Reader paint after image | **173.5** |
| Full observer interval | 252.2 |

Startup TTFB74.2 ms, compared with the preceding reclaim-enabled
same-process revalidation252.9 ms. Core CSS revalidation TTFB6.4 ms,
reader pack HIT TTFB0.3 ms and private authorized read TTFB19.6 ms.
Startup completed 69.5 ms after image load, rather than 250.7 ms
in the exact prior combined same-process condition. The actual idle
paint reduction is **52.7%** (366.9→173.5 ms), and the native
startup revalidation header wait fell70.7%. This is a controlled
repeat of the same browser workload and exact runtime/cache policy
with the owner-approved host cache-eviction change, after a global
VM restart. It establishes a representative observed Linux-like
idle pass with unchanged source validation, freshness and
authorization, rather than proving all possible idle/restart
conditions meet the target. The initially empty A still missed
and all six warm fresh visits passed.

The complete no-reclaim browser comparison SHA-256
`a9b87647a926aa290e8188cee9270e1ded42889802681161e602281c59ee7312`;
event file SHA-256
`9ab51141f395781da47255d55b86452fdbc6b28d2ce0e5772ee1bec951bc9d38`.
Exact temporary browser runner stopped and absence confirmed
(cleanup SHA-256
`36ae777131cf9014f2a236c20c70f289abefa6122c396c205bbe08bc61d7873d`).

### No-reclaim combined final verification and restoration

The independent actual verification bound the same measured process
from A to C (04:50:04.437673239 UTC PID4501) and genuine361,055 ms
quiet to the exact browser/cleanup receipts and approved host
restart witness. Actual web PHP8.3.31 apache2handler matched
TTL600/4 MiB, private second-level cache, checksums1/timestamps1,
normal frequency60, CLI/JIT off, APCu active with 1,568 shared
scripts and capacity remaining. Its isolated post-score realpath
observer had 179 entries/25,497 bytes; this is a separate
diagnostic worker observation from the measured C request.

The private opcode aggregate was 1,568 binary files, 343 directories,
39,049,264 bytes. No compiled contents were accessed or recorded.
The public cache had the exact three ordinary measured bodies,
nine files, 15 directories and 199,229 bytes, inventory SHA-256
`ac340d7b9dbf57324d5534af450327a617eb8e426c20866d7a135c24fc208a0c`.
Original A body times1798606237 remained unchanged, startup/core CSS
headers refreshed on C1798606605 and the exact reader-pack header
remained A's value. All native body/header/cache and private metadata
checks passed. Actual postscore private role/source/raw saved slots
matched the original authorized fixture and no diagnostic/private
request altered the exact public cache inventory.

The separate temporary candidate Apache/PHP config and private
directories were all removed, restoring the original Apache/PHP
modules, INIs and policies on the same exact existing 8083 image,
container and volume at 04:57:37.873042697 UTC PID7217. All 3,199
runtime files, source/PDF/history/role/accounts, root/API/Version,
HTTP denial and original API/static protocol, migration and empty
queue passed. The owner-approved global WSL setting remains a
separate infrastructure change. Final candidate/rollback receipt
has no failures:
`testing/layers-reference-8083/release-7ac2ad436847/combined8083-cache-no-reclaim-trial-20261230/restore-9a90392719eb4321af82d5f4d3bcc8e9.json`,
SHA-256 `d51d2d386a1868477126c7233e75f1535815b831cce8c31a22ec7762df98cbe6`.

### No-reclaim WSL event witness and retained configuration decision

After measurement and exact candidate rollback, a single scoped
read-only numerical guest kernel ring/clock/memory query and host
memory query confirmed the exact approved configuration file,
root restart witness and new kernel boot ID. The actual no-reclaim
quiet window was 04:50:44.552–04:56:45.608 UTC. The retained
556 timestamped kernel ring rows covered the whole window and
the new kernel boot at04:44:57 UTC. The last timestamped row was
04:57:37.350 UTC before the numerical diagnostic. **Zero
MemoryReclaim drop events** occurred within the actual quiet
window and the kernel's numeric `drop_pagecache` and `drop_slab`
counters were both zero since boot. `pgsteal_kswapd`,
`pgsteal_direct` and `workingset_refault_file` were also zero.
This directly contrasts the two earlier measured WSL drop
events within the reclaim-enabled idle intervals.

The local WSL guest after verification had 2,546,580 KiB of file
`Cached`, 74,924 KiB `SReclaimable`, 14,155,048 KiB memory
available and all 4,194,304 KiB swap free. Windows reported
9,834,996 KiB free of 33,478,620 KiB overall. The original
reclaim-enabled restart witness had 843,804 KiB guest file
cache and 12,912,632 KiB Windows free. These are separate
descriptive snapshots across the real workloads rather than a
standalone memory pressure experiment. Current memory remains
available on both guest and host.

The exact postscore witness is
`tmp/cold-target-20261229/wsl-no-reclaim-events-20261230.json`,
SHA-256 `9ceb5291976abfdc1f1aa77514e2e78db733aa26c4e50d1e3fc163d5c1e4d528`.
No host settings changed during the diagnostic. The only intended
host configuration change is the explicitly approved minimal
`.wslconfig`. The actual expired-reader result improved from
366.9 to173.5 ms with every integrity/security gate passed,
and the artificial cache eviction was independently verified
absent. This meets the owner's stated condition to retain
`autoMemoryReclaim=disabled` on this test machine. The conventional
Linux page-cache behavior is now the maintained 8083 test-environment
policy; ordinary Linux memory reclaim under pressure remains active.
The setting is outside the Layers checkout and supported deployment
architecture. All prior temporary Apache/PHP candidate artifacts
have been removed and the original 8083 wiki configuration remains
verified. An ordinary restored-baseline reader comparison can
separately establish performance from the maintained configuration
without the reversible public and opcode cache trial settings.

## Maintained ordinary Linux-reference reader on the retained setting

The owner wants the testing arrangement to approximate a conventional
Linux Apache/MediaWiki server, without unnecessary Layers-specific
environment workarounds. The combined cache qualification above
shows an actual representative idle pass in a tightly guarded
production-style cache condition. To verify the maintained ordinary
reference separately, repeat the earlier independent baseline
browser probe with the original Apache/PHP settings restored:
no temporary Apache shared ResourceLoader response cache, no PHP
second-level opcode file cache and original realpath TTL120 and
shared-memory OPcache/timestamp validation. The only retained
environment change is the explicitly approved WSL idle cache
reclamation setting. Use the prior reviewed pinned official browser
image and identical existing baseline archive/Node driver and
source/pixel/peer/authorization/reader controls. One first fresh
visit after exact original same-container restart, five warm-origin
fresh-profile visits and actual >361-second idle C, without
intervening operator HTTP/CLI. No candidate setting or cache
population is applied to this ordinary reference.

The exact original config current reference process started at
04:59:32.806844213 UTC PID8260, on the same original image/container/
volume, with original PHP diskcache disabled, TTL120 and no shared
Apache response cache. Exact package/data/fixtures/queue and
host config verified, handoff SHA-256
`7e8fe8df8a0a416d3af7bc147ce26d340236a17a4d0afde09defa56e3b0179ca`.
The earlier verified baseline archive's 552 files and Node source
were reused byte-for-byte. Because the first fresh process follows
the preceding real cache trial and restoration on a running host,
the ordinary operating-system filesystem cache is not forced empty.

First ordinary fresh-profile reader A painted in **711.5 ms**,
missed the target with all source/peer/security/pixel guards passed.
Five warm-origin fresh-profile visits painted in 206.7, 214.6,
232.4, 214.6 and 206.3 ms (median **214.6 ms**), all passed the
unchanged 300 ms gate and native correctness guards. The final
startup response ended at05:00:03.430 UTC, final browser closed
and quiet began05:00:04.097 UTC. Earliest qualified actual idle
visit05:06:05.097 UTC.

| Navigation-relative event | Ordinary A ms | Warm median ms |
| --- | ---: | ---: |
| Document headers / end | 210.3 / 212.3 | 41.6 / 43.2 |
| Image loaded | 234.0 | 59.8 |
| Startup request / headers / end | 230.5 / 476.0 / 477.7 | 56.0 / 124.6 / 126.3 |
| Core CSS request / headers / end | 228.8 / 846.5 / 848.2 | 55.7 / 68.6 / 70.4 |
| Reader pack request / headers / end | 486.9 / 805.0 / 808.5 | 135.6 / 185.4 / 189.4 |
| Authorized read request / headers / end | 886.9 / 925.8 / 927.4 | 223.7 / 240.0 / 241.6 |
| Correct visible pixel | 945.5 | 272.6 |
| Reader paint after image | **711.5** | **214.6** |
| Full observer interval | 954.2 | 280.0 |

The native public responses had no shared-cache status or Age,
with exact native ETags `xt07k`, `170dt`, `1xwc6`, original
native freshness headers and encoded sizes. The identical original
baseline browser probe checks exact authorized saved source,
private API, correct visible pixel, actual direct peer and public
freshness/header behavior. It does not independently hash all
already-fetched public module bodies as the later combined probe
does; the ordinary baseline result preserves the earlier baseline
qualification scope. Per-field warm medians are independent.

### Actual ordinary idle C and final reference verification

The genuine no-request/no-browser quiet interval ended05:06:05.167
UTC, 361,069 ms after the last browser closed and 361,736 ms after
the last native startup response. The same original Apache process
and native PHP settings remained active through A, five warm and
C. The actual first fresh ordinary browser after genuine inactivity
reached the exact correct reader pixel in **208.5 ms**, meeting
the unchanged 300 ms gate by91.5 ms. All seven actual ordinary
baseline correctness, source/role, rendering and request guards
passed with zero page errors. No temporary Apache response cache,
PHP second-level cache or TTL override was used.

| Navigation-relative event | Ordinary C ms |
| --- | ---: |
| Document headers / end | 41.0 / 43.1 |
| Image loaded | 57.6 |
| Startup request / headers / end | 54.2 / 120.8 / 123.0 |
| Core CSS request / headers / end | 53.8 / 65.2 / 67.1 |
| Reader pack request / headers / end | 132.8 / 182.7 / 186.5 |
| Authorized read request / headers / end | 220.9 / 238.4 / 240.3 |
| Correct visible pixel | 266.1 |
| Reader paint after image | **208.5** |
| Full observer interval | 275.3 |

The ordinary native startup TTFB was66.6 ms, stylesheet11.4 ms,
reader pack49.9 ms and private authorized read17.5 ms. All three
public requests were actual native HTTP200, with no `X-Cache`
or Age, exact ETags `xt07k`, `170dt`, `1xwc6`, newly produced
Date05:06:05 UTC, native startup/styles expiry05:11:05 and
versioned pack native January29 expiry. The original native
freshness, matching encoded sizes12,282/8,908/173,848 and decoded
39,324/42,818/729,108 all passed. The native private layer read
retained private/must-revalidate/max-age0 policy, authorized
page/revision/binding and exact original 800×600 saved100-layer
source, reader text, Layer actions, inline readiness and deferred
full-size View. Actual direct canonical `127.0.0.1:80` guest
socket and Host were verified with no extra data read. The
original baseline probe scope is maintained as described above.

Compared with the earlier independent ordinary Linux baseline
genuine idle554.9 ms, this actual maintained-reference idle
result is **62.4% lower**. Five warm visits passed, first fresh
process711.5 ms missed. The no-reclaim baseline confirms the
previous combined cache proof is not needed to meet the 300 ms
deadline in this genuine idle ordinary native-origin condition.

Browser comparison SHA-256
`1762830bc126c70c5d7c0ecdcd300f707cc85e496ccd56f97435a8901ff97008`,
event file `79de22ba9e07d3340afcd5fc60289e62affa1538809dbc2bafb22ee01a207dbe`,
and exact runner cleanup with absence verified
`9ddfb3b8774149d6e297679f9d6efcb936478e341fa0150cdc871ccaeedff4cc`,
under the independent private
`no-reclaim-linux-baseline-7ac2ad436847-browser/` evidence root.
Final original 8083 configuration verification SHA-256
`e563d33eac285160d37d4313ad077dceebbefc7edff6a3ccebc19cc9fedee5f4`
confirmed the original no-candidate Apache/PHP state, same process
04:59:32.806844213 UTC PID8260, all 3,199 runtime files and modes,
original saved source/PDF/raw slots, synthetic accounts and
role-specific Edit controls, root/API/Special:Version, private
HTTP denial/protocol guards, migration and empty queue. There were
no verification failures and no temporary runner or candidate cache
left on the maintained reference.

The final ordinary WSL numerical witness independently verified
the same exact boot ID and approved disabled configuration. The
quiet interval was 05:00:04.097–05:06:05.167 UTC, actual numerical
read afterward, with 569 retained timestamped rows from the new
boot04:44:57 UTC. The last kernel message at04:59:32.288 preceded
the quiet interval; a silent kernel log does not invalidate the
observed current boot or counter evidence. **Zero** MemoryReclaim
drop events in that interval and `drop_pagecache=0`, `drop_slab=0`
since boot. `pgpgin=2,737,861` and `pgmajfault=6,564` remained
unchanged from the preceding postscore witness, and page steal/
file-refault counters remained zero. Guest cached memory was
2,558,328 KiB, MemAvailable14,113,064 KiB, SReclaimable75,044 KiB
and entire swap free4,194,304 KiB. Windows free memory was
9,688,984 KiB / total33,478,620 KiB. These remain descriptive
aggregate snapshots, not an isolated measurement of guest-wide
physical I/O. The scope was a one-guest/one-host numeric read, no
setting change. Exact final witness
`tmp/cold-target-20261229/wsl-no-reclaim-ordinary-events-20261230.json`,
SHA-256 `5f2505982df5895aae8b85eb56078450f222009058006d7b9ffdbb68002f9d0d`.

## Disposition and maintained environment

| Actual reference/workload | First fresh / empty ms | Warm fresh median ms | Genuine native idle ms |
| --- | ---: | ---: | ---: |
| Earlier ordinary Linux8083, default WSL reclamation | 1,997.3 | 245.6 | 554.9 |
| Guarded combined8083 same process, default WSL reclaim | 746.4 | 103.4 | 366.9 |
| Same guarded combined8083, disabled WSL reclaim | 806.4 | 117.45 | **173.5** |
| Ordinary maintained8083, disabled WSL reclaim | 711.5 | **214.6** | **208.5** |
| Native Windows8084 current no-Docker comparison | — | **234.0** | 558.3 |

**PERF-0/2, OPS-4.** The owner's production-like Linux reference
goal is now supported by verified removal of an artificial WSL
filesystem cache purge, a genuine idle pass under the guarded
production-style trial and a genuine idle pass on the maintained
ordinary Linux-local native caching configuration. The prior
measured first-origin startup profile and actual 8084 comparison
show the remaining native MediaWiki startup dependency on process,
worker and version/file metadata. All freshly visited warm and
long-idle conditions in the ordinary retained Linux configuration
passed. The initially empty process still misses the 300 ms gate
and the full criterion remains open. Report process freshness,
actual origin expiry, native caching and user-visible paint
separately in future performance results. A native operational
deployment readiness/warm-up workload would be a separate condition
from the first-empty-process score.

The owner-approved minimal WSL setting is retained after actual
improvement and exact verification. The original Apache/PHP
configuration on 8083 remains verified and free of temporary trial
settings. Use this C:-backed Linux-local guest as the representative
Linux production-like reference. Preserve 8084 as an independent
native Windows diagnostic, 8080 as the current direct-mounted
integration and 8081/8082 as their existing compatibility lanes.
No Layers runtime code or supported deployment dependency changed.

**SEC-2, DATA-1.** All actual qualified source/role/pixel/cache
checks and independent restoration checks passed. The two explicitly
documented diagnostic setup/parity failures remain preserved; they
were excluded from qualified measurements. Existing main and
reference data, original compatibility site identities, authorization
and freshness semantics, native source validation, package/settings,
original test-volume and HTTP guard state remained verified. No
host security, trust, source validation or native HTTP expiry was
weakened. The current integration update is documentation only.

**OPS-2/4.** Native Windows fresh-close TCP tail/FIN/reset remains
reproduced independently of Apache, PHP, MediaWiki and Layers.
The local small send-buffer and numerical pre-FIN hypothesis did
not establish a supported transport fix, and the previous direct
TLS interception remains open. The Linux-local browser uses the
verified direct guest socket and avoids that Windows transport
boundary for representative Linux qualification. The owner declined
vendor support previously, and no Norton, firewall, system trust
or Windows network policy was modified. No evidence-backed
Layers runtime repair for the raw Windows behavior was identified.

The [Linux cold-start and deployment readiness qualification](LINUX_COLD_START_READINESS_QUALIFICATION_2026_12_30.md) records the subsequent cold-origin profiling and deployment readiness qualification.
