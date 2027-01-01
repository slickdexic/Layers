# Native 8084 IPv4 adaptive execution and reader qualification

December 29, 2026 · **PERF-0/2, OPS-2/4, SEC-2, DATA-1.**

The owner approved one reversible IPv4-only loopback execution-mode
trial following the [large-MTU and combined reader qualification](NATIVE_IPV4_MTU_READER_QUALIFICATION_2026_12_29.md).
The maintained native reference is MediaWiki 1.45.3 on `localhost:8084`,
Apache 2.4.72, APR 1.7.6 and PHP 8.3.38 TS. The exact Layers runtime package
is `7ac2ad436847892db634ac5638662db8239fb132` (3,199 files, archive SHA-256
`020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`).
The original synthetic page 3/revision 4 and current benchmark page
4/revision 192 remain the fixed reference. The six admitted public
ResourceLoader routes and 12 exact bodies remain in the existing cache.

## One temporary Windows adaptive execution-mode contrast

The prior normal-MSS trial reproduced an independent Windows loopback
TCP loss/reset after a successful complete send. Microsoft exposes an
alternate loopback execution mode and advises retaining normal defaults
on general-purpose Windows computers.
[Microsoft TCP loopback guidance](https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/tcpip-performance-known-issues#tcp-loopback-performance).
The new owner approval covered only active IPv4 execution changing
temporarily from `inline` to `adaptive`, with a 120-second bounded
restoration deadline. Both IP families kept Large MTU enabled, four
workers and their existing persistent settings. Probes ran as the normal
user and used synthetic raw sockets plus exact native fresh-close HTTP
controls. No production endpoint or data was involved.

The contemporaneous inline baseline completed nine of 13 attempts.
Four IPv4 resets occurred, two independent 773,105-byte raw single sends
and one each of the exact native identity and gzip response cases. Both
attempted IPv6 controls completed. The helper was admitted only by the
exact prior full configuration digest
`25f1583b372588dd150ef0efa1aad40ca45e4f1eb70cc1ce25347e63cebae765`
and ordinary Windows UAC consent. It changed only the active IPv4
execution mode using `netsh interface ipv4 set global loopbackexecutionmode=adaptive store=active`.
The candidate matched the precomputed one-field digest
`81f05a80ff079d41508756c248611076e2da47e9f9bd59aa56ba353a535edd79`.
The other 27 active IPv4 fields, all 28 active IPv6 fields, both 28-field
persistent maps and all 14 TCP globals matched exactly. The negotiated
MSS remained 65,495, as expected for the still-enabled Large MTU.

The first candidate raw 211,822-byte send and exact native gzip HTTP
response completed. The third candidate, an independent IPv4 773,105-byte
single send, failed. The probe stopped immediately and requested
restoration, independently bounded by the helper deadline.

| Failed adaptive candidate | Observation |
| --- | ---: |
| Server reported complete send | 773,105 bytes |
| Client received | 719,370 bytes |
| Missing data | 53,735 bytes |
| Server state before close | FIN_WAIT_1 |
| Bytes in flight | 53,736 (data plus FIN) |
| Server retransmission bytes | 107,470 (twice the missing data) |
| Server timeout episodes | 1 |
| Client receive window | 131,070 bytes |
| Client reset | 18.949 seconds |

The client reported no retransmission, reorder, or timeout episodes.
Adaptive mode does not repair the reproduced independent failure. The
specific per-packet inline/worker scheduling decision and the defective
Windows or network-filter component remain unverified. The evidence
establishes the symptom below HTTP, Apache, PHP, MediaWiki and Layers.
The candidate ran for 25.692 seconds, with restoration independently
verified 26.130 seconds after the set began. All 126 configuration fields
and the full original configuration digest matched. The original
active mode is `inline` and the current reference maintains its original
configuration. No persistent or IPv6 modification was made.

Private receipts in the native root are indexed by SHA-256.

| `evidence/transport-windows-ipv4-execution-one-adaptive-r192/` | SHA-256 |
| --- | --- |
| `baseline-probes.json` | `02f579cb06c2af6960f6bd44124f3d285d687e5ff43564109ed7cd4e040149a2` |
| `candidate-probes.json` | `5e1d16004564d30c31e29262a762890a88ed631f3bbefdcd15a9ee38c75cfb41` |
| `privileged-ready.json` | `32131db8c56ba21ab071cbf17954adb3aab70cd10242b442f0677cdb52d96c5e` |
| `privileged-receipt.json` | `327dd13c3813b90726be0b9280092f40c8ca5dff440f06dd716d84cc0f4884ba` |

The existing private standalone reproducer and Windows diagnostic guide
give a platform support investigation a minimal independent witness.
The two failed active-store settings and unsuccessful Apache socket
contrasts do not justify additional unmeasured host tuning. No external
support case was submitted. In particular, the two limited passing IPv6
controls do not qualify an IPv6-only workaround or the host generally.

## The remaining first expired reader bottleneck

The native 300 ms image-to-correct-visible-canvas target is unchanged.
The earlier five independent warm-origin/fresh-client measurements
were 131.8, 130.0, 106.3, 107.5 and 131.6 ms. All five standard warm-origin
fresh-client results also passed. Those remain scoped to their actual
origin state. The combined PHP path and opcode cache candidate missed
both natural-expiry conditions (977.7 ms first cold process, 394.8 ms
same process after 301 seconds). The original 120-second realpath TTL,
60-second opcode validation frequency and enabled timestamp validation
were restored. This host transport contrast is unscored for browser paint.

The native ResourceLoader startup path resolves installed module
versions and source dependencies before returning a conditional 304.
A stale-cache request in Apache 2.4.72 performs synchronous origin
validation. `CacheLock` only helps subsequent concurrent requests while
the first is refreshing. MediaWiki already emits 300 seconds public
freshness and 60 seconds stale-while-revalidate. A general-purpose public
cache with asynchronous revalidation could help within that native grace
period. That cannot guarantee the first visit after prolonged inactivity
when the existing freshness and grace have elapsed. Preserve source
validation, explicit bypass, exact URL, body, encoding and authorization
boundaries. [MediaWiki ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture)
and [Apache cache lock behavior](https://httpd.apache.org/docs/2.4/mod/mod_cache.html#cachelock).

Offline review also examined parallelizing the authorized bound-slide
read through MediaWiki's normal `OutputPage::addLink` resource hint.
The candidate would issue a same-document `rel=preload` fetch for the
exact current `layersread` request, using the displayed page/revision and
canonical binding(s). The existing API admission would remain decisive,
and the private API cache policy would still apply. It would need proof
of exactly one physical request across roles and supported browsers,
exact CORS/credentials/query/header matching, no unwanted reads for
disabled scripting, preview, diff, history or removed hosts, and the
current viewport deferral, controls, reading order and render behavior.
It would be unsafe to emit a speculative protected request from an
unverified parser occurrence. This option remains unimplemented.

The measured near-expiry navigation loaded the underlying image at
343.8 ms, completed startup at 578.049 ms, completed the reader pack at
628.313 ms and did not paint the correct canvas until 738.6 ms. The
unchanged 300 ms deadline was therefore about 643.8 ms into navigation.
Even eliminating the entire observed API interval and associated delay
leaves the 18.7 ms post-read paint beyond that deadline. In the extended
idle case, startup alone extended beyond the deadline. The preload alone
cannot establish the required target, and its effects on request counts
and authorized deferred readers require a separate behavior brief.
[Resource preload matching and credentials](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/preload).

### Production protocol qualification candidate

Apache's normal HTTP/2 `H2EarlyHints` and `H2EarlyHint` directives support
103 interim responses before final page generation. An exact public
startup script hint can let a browser start that same native ResourceLoader
request concurrently with the article document. This is a credible
production delivery optimization for near-expiry visitors. The current
plain HTTP/1.1 native browser reference cannot qualify that path. A true
HTTPS/HTTP/2 control and candidate need a separately approved local test
configuration and a trusted isolated browser test profile. An untrusted
certificate that disables browser caching invalidates this comparison.
[Apache HTTP/2 configuration](https://httpd.apache.org/docs/2.4/howto/http2.html),
[Apache mod_http2](https://httpd.apache.org/docs/2.4/mod/mod_http2.html)
and [browser Early Hints guidance](https://developer.chrome.com/docs/web-platform/early-hints).

Scope would be the existing synthetic reference with exact current
public English/Vector startup only and server push disabled. Preserve
native 300-second freshness and 60-second grace, private/API/media
cache bypass, full role and permission processing, browser force reload,
canonical URL and version matching. The browser must actually negotiate
HTTP/2 and process a 103. Measure an ordinary HTTPS/HTTP/2 control without
the hint as well as the candidate, exact naturally aged startup after
300 seconds and after 360 seconds, actual image-to-correct-visible-canvas
and complete navigation timings, full response/style/API and render
parity, duplicate requests, failures and accessible controls. Record
full-navigation change as well as the unchanged paint interval to exclude
merely shifting visible work. The original loopback reference and
operator configuration must be restorable. No new wiki, host-wide trust
change, production service, cache extension beyond native grace, direct
core source patch or bypass of ResourceLoader is included. This is a
qualification candidate, not evidence of the 300 ms result.

## Current disposition and release evidence

**OPS-2/4.** Adaptive execution and normal MSS are both insufficient to
repair the reproducible host TCP tail loss. All original Windows settings
were restored exactly. An OS/network-filter support investigation has
an independent synthetic reproducer and both-end TCP witnesses.

**PERF-0/2.** The first true expired startup remains outside the target.
The current Layers reader depends on the supported ResourceLoader
startup pipeline. Preserve the qualified warm-origin result and the
recorded failed cold measurements. The offline review identified a
production protocol candidate with an explicit comparison and gates,
but no verified local performance or runtime code improvement in this
follow-up.

**SEC-2, DATA-1.** The current native trial evidence confirms the exact
configuration, package, cache, launch and saved fixtures remained stable
across both transport arms. The final independent native root/API/Version,
package/cache/fixture witness is indexed at
`USERPROFILE/LayersReference8084/evidence/release-7ac2ad436847-ipv4-adaptive-reader-r192-witness.json`.
The integration update is documentation-only and retains the existing
8080 runtime and saved wiki state.

The subsequent [HTTPS/HTTP2 and Early Hints qualification](NATIVE_HTTPS_H2_EARLY_HINTS_QUALIFICATION_2026_12_30.md) records the owner-approved reversible HTTPS protocol comparison.
