# Native 8084 IPv4 loopback MTU and combined reader qualification

December 29, 2026 · **PERF-0/2, OPS-2/4, SEC-2, DATA-1.**

The owner explicitly approved one reversible IPv4-only active-store
loopback large-MTU contrast, after the
[Windows transport and startup optimization qualification](NATIVE_WINDOWS_TRANSPORT_STARTUP_QUALIFICATION_2026_12_29.md).
The latest native request also prioritizes the 300 ms Layers reader
paint deadline. The maintained reference is the isolated C-drive native
MediaWiki 1.45.3 at localhost:8084, Apache 2.4.72, APR 1.7.6 and PHP
8.3.38 TS. The exact Layers runtime package remains
`7ac2ad436847892db634ac5638662db8239fb132` (3,199 files, reviewed archive
SHA-256 `020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`).
The established six public ResourceLoader routes, 12 exact cache bodies,
original page 3/revision 4 and benchmark page 4/revision 192 remain the
initial scope. The earlier independent and standard fresh-client/warm-
origin reader/history benchmark results retain their recorded acceptance
scope; actual naturally expired startup was still above 300 ms.

## Approved temporary Windows IPv4 loopback large MTU trial

The preceding native investigations independently reproduced the missing
tail/reset with a standalone Winsock loopback TCP pair, in addition to the
8084 Apache fresh-close response. Both active IP families used Large MTU
enabled, four loopback workers and inline execution. Both persistent
Large MTU settings were `default`. The owner approved a single reversible
active IPv4-only diagnostic change; neither a persistent setting change
nor an IPv6 change was authorized. Microsoft documents this option and
the preference to retain default settings on general-purpose Windows PCs.
[Microsoft TCP loopback guidance](https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/tcpip-performance-known-issues#tcp-loopback-performance).

The normal-user baseline reproduced four independent raw IPv4 reset cases
within the 13 attempted controls (one 211,822-byte and three 773,105-byte
single sends). The other nine cases completed, including six exact native
HTTP responses and the two IPv6 controls. The native package, cache,
configuration, launch, fixtures and queues plus the complete Windows
configuration maps were unchanged. The baseline was contemporaneous with
the authorized candidate and all unsuccessful cases were retained.

Ordinary Windows UAC consent permitted the exact reviewed elevated
helper. It admitted only the exact baseline configuration digest
`25f1583b372588dd150ef0efa1aad40ca45e4f1eb70cc1ce25347e63cebae765`
and used `netsh interface ipv4 set global loopbacklargemtu=disabled store=active`.
The resulting candidate matched the predicted one-field configuration
digest `eeddb6745f336c5a9df1b772319221f816a7522e75a92cd4329210aac6faae3d`.
All other active IPv4 fields, all 28 active IPv6 fields, both persistent
maps and all 14 TCP global fields matched the baseline. No normal-user
probe was elevated. The actual negotiated maximum segment size changed
from 65,495 bytes to 1,460 bytes on both raw endpoints and the native
IPv4 ResourceLoader gzip client. This confirms a real path-level contrast.

The first two candidate cases passed, including one exact native HTTP
gzip response. The third, an independent IPv4 773,105-byte single send,
reproduced the host failure even with the normal segment size. The driver
stopped at the first substantive candidate IPv4 failure and signalled
immediate restoration. The elevated helper also had an independent
bounded restoration deadline.

| Failed candidate at normal MSS | Observation |
| --- | ---: |
| Server reported complete send | 773,105 bytes |
| Client received | 772,340 bytes |
| Missing data | 765 bytes |
| Server state before close | FIN_WAIT_1 |
| Bytes in flight | 766 (765 data plus FIN) |
| Server retransmission bytes | 1,530 (twice the missing data) |
| Timeout episodes | 1 |
| Client receive window | 262,140 bytes |
| Client reset | 19.014 seconds |

The candidate changes the size of the lost tail but retains the same
unacknowledged data/FIN, retransmission and reset pattern. Large MTU
is therefore insufficient to explain or repair the underlying Windows
loopback delivery defect. The previously observed 65,280-byte-multiple
plateau is the large-segment manifestation of a failure that also occurs
at normal MSS. The 772,340 bytes received at normal MSS equal exactly
529 complete 1,460-byte segments. The unreceived 765 bytes are the final
partial segment, matching the outstanding tail-plus-FIN counter.
The independent raw socket reproduction again excludes
MediaWiki/Layers application code from the actual failing request path.

The helper ended active candidate testing after 26.532 seconds, restored
original active IPv4 Large MTU enabled and verified restoration after
27.046 seconds. All 126 configuration fields matched the exact baseline,
including unchanged IPv6 and both persistent maps. No setting remained
changed, and the exact native package, public cache, source, current
saved slots and empty queues were verified. The authoritative receipts
are the normal-user baseline/candidate and privileged restoration in
`evidence/transport-windows-ipv4-mtu-one-active-r192` within the private
native reference root (`baseline-probes.json`, `candidate-probes.json`
and `privileged-receipt.json`). The approved experiment provided a decisive
negative result and the precise platform delivery component remains open.

### Focused Packet Monitor follow-up

Following the verified MTU restoration and combined reader qualification,
the independent synthetic Windows socketpair probe prepared six exact
IPv4-connected pairs. The proposed single temporary Packet Monitor session
would capture metadata only (flags `0x00D`, excluding the raw-packet
flag `0x010`) with a filter matching both local ephemeral tuple ports,
IPv4/TCP and the loopback address. The privileged operator verified exact
paired sockets and normal-user process ownership, and required the
existing Packet Monitor session to be idle with an explicitly empty
filter list before any filter or packet collection could begin.

Ordinary Windows administrator consent succeeded, but the elevated
read-only initial guard reported an idle session and could not establish
an empty filter list. The operator failed closed before adding any
filter or starting a capture. No synthetic payload was sent. The exact
prebound connections were closed by the normal-user probe, and no
existing filter/session or Windows network setting was changed. The
private receipt is
`evidence/transport-windows-pktmon-independent-r192/privileged-receipt.json`
with the corresponding `probe-receipt.json`. Preserving the existing
Packet Monitor state takes precedence over attempting a broad or
unverified capture. A separate read-only administrator inspection
verified exactly the same idle session and unchanged filter-list hash.
The output contained no recognized numbered filter rows, but could not
be classified as explicit empty using its verified format. Existing
Windows Filtering Platform Packet Drop and Connection failure auditing
both reported `No Auditing`. No Security event search or auditing change
was needed. No previously installed Wireshark dumpcap/tshark or Npcap
loopback capture service was available. The independent read-only
receipt is `readonly-inspector.json` in the same private diagnostic
directory. The Packet Monitor and WFP guard results explain the
remaining exact-component attribution blocker. The previously captured
both-end TCP counters and application-independent failure remain valid.
[Microsoft Packet Monitor capture flags](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/pktmon-start)
and [exact filter syntax](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/pktmon-filter-add).

## Combined native startup candidate

The previous separate controlled same-worker native experiments measured
a roughly 159 ms path-expiration cost using a 120-second PHP realpath TTL
and a 36 ms opcode timestamp-validation cost at a 60-second validation
interval. The 600-second path TTL alone improved the artificial
same-thread origin control but the ordinary first expired browser stayed
above the unchanged 300 ms target. The 600-second opcode interval alone
also left insufficient margin and both experiments ended in restoration.
Their combined effect is a plausible, bounded native performance
candidate for an immutable release process with populated path and
opcode caches. A true expiry 301 seconds after a prior ordinary browser
in the same running process tests that condition directly. It is distinct
from a first visit after a long idle exceeding the PHP cache lifetimes or
the first request after a process restart.

The temporary native PHP configuration changes only `realpath_cache_ttl`
from 120 to 600 seconds and `opcache.revalidate_freq` from 60 to 600
seconds, with `opcache.validate_timestamps=1`. The exact six-route Apache
HTTP public cache, native freshness, source-version verification and all
authorization/admission guards remain unchanged. A longer PHP validation
interval delays detection of in-place PHP edits. A longer realpath TTL
can delay externally changed path-identity resolution. The candidate
is therefore limited to the immutable installed reference package and
its verified restart-on-deployment contract. It requires a measured
ordinary reader benefit and exact source/body parity for retention,
with longer-idle and process-cold limits recorded separately. No global
PHP setting or 8080 runtime configuration is changed.
[PHP realpath cache settings](https://www.php.net/manual/en/ini.core.php#ini.realpath-cache-ttl)
and [OPcache configuration](https://www.php.net/manual/en/opcache.configuration.php#ini.opcache.revalidate-freq).

The candidate `php.ini` SHA-256 is
`cc26768defb24c83490c8d3e85aa15b4bc8d3bb3552f337ad2d0c542b06a849c`.
The six-route Apache configuration remains byte-identical. The private
operator verified all 3,199 installed archive paths/digests, exact native
configuration and source hashes, the existing 30 cache paths and 12
encoded body hashes, saved slots and both queues before and after the
initial candidate install. Before any public cache revalidation or browser
trial, 48 exact installed controls passed, including the six resources
with anonymous and restricted actors and browser-list gzip, gzip-only
and identity variants. Exact no-store origin response bodies, hashes,
headers and versions matched, including the first native startup response.
The six bypass controls, exact private 100-layer source/revision read with
correct role-specific edit authorization, and harmless HTTP-denial
controls also passed. All cache paths, body hashes and metadata timestamps
were unchanged. This confirmed candidate integrity without warming the
shared startup cache. The exact private preflight receipt is
`evidence/native-combined600-candidate-preflight-7ac2ad436847.json`.
The identical candidate was then restarted to clear process-local cache
state for the actual cold-process browser trial. Preflight traffic occurred
in the prior PHP process; filesystem cache warmth is a separate condition.

Other supported PHP configuration candidates were reviewed for the aged
origin bottleneck. OPcache's second-level file cache is intended to help
when opcode shared memory is unavailable or a server restarts. The
previous actual aged native request already had about 1,204 cached PHP
scripts, no opcode misses or restarts, and sufficient capacity. File
cache cannot eliminate MediaWiki checking JavaScript/CSS modification
times and version state. PHP preloading is unavailable on Windows and
WinCache requires the IIS FastCGI configuration, separate from the
approved Apache TS reference. The installed MediaWiki startup computation
iterates its registered resource versions before a matching conditional
304. These observations support the bounded combined trial and retain
the existing source-validation behavior without an additional unsupported
runtime or cache layer.
[PHP OPcache configuration](https://www.php.net/manual/en/opcache.configuration.php),
[PHP preloading](https://www.php.net/opcache.preloading),
[WinCache requirements](https://www.php.net/manual/extensions/wincache.requirements.php),
and [ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture).

### Ordinary fresh browser after candidate process restart

The first fresh anonymous Chromium visit used the unchanged canonical
page 3/revision 4 pixel gate, with the actual startup entity 4,088.645
seconds old (3,789.624 seconds beyond its stored expiry). The native
startup was truly expired and returned the exact admitted 12,284 gzip
bytes, ETag `W/"nslt4"` and native 300-second freshness after
`REVALIDATE`. Startup native headers took 835.829 ms. The correct
layer-set pixel appeared 977.7 ms after the image loaded. The fresh
process therefore missed the unchanged 300 ms target. This visit was
retained as the ordinary first use of the candidate process; it also
establishes the actual prior native cache entity for the next genuinely
expired fresh-browser visit. No extra standalone HTTP warm-ups or
score replacement are used between those normal visits.

### Actual first natural expiry in the same candidate process

The next independent fresh Chromium browser arrived after genuine native
startup cache age 301.024 seconds, 1.324 seconds beyond the stored expiry.
The ordinary core stylesheet also expired (301.821 seconds). No
intervening HTTP traffic or standalone warming occurred after the first
ordinary candidate browser. The same running Apache/PHP process served
the page, exact startup ETag, admitted encoded/decoded body, unchanged
native public freshness and correct read/paint. Startup native headers
took 305.761 ms and the image-to-correct-pixel measurement was 394.8 ms.

| Actual combined-candidate reader sample | Image-to-paint | Startup native headers |
| --- | ---: | ---: |
| Fresh browser, cold process, natural long expiry | 977.7 ms | 835.829 ms |
| Fresh browser, same process, natural 301s expiry | 394.8 ms | 305.761 ms |

The near-expiry result is 73.0 ms below the earlier ordinary long-idle
120/60 baseline of 467.8 ms, but remains 94.8 ms above the 300 ms target.
The earlier and candidate browser samples also differ in actual cache
age and process history, so the timing difference cannot be assigned
entirely to these settings. The combined candidate thus failed its
actual first-expired-reader performance criterion. All public cache body,
source, authorization, saved fixture and queue guards passed. The
candidate trial ended after the prescribed near-expiry miss. No third
sample was taken to seek a passing result. The private pair receipt is
`evidence/native-combined600-candidate-browsers-7ac2ad436847.json`.

On the near-expiry visit, the image load was 343.8 ms after navigation,
startup ended at 578.049 ms, the admitted reader pack ended at 628.313 ms,
the authorized Layers read ran from 656.846 to 719.855 ms and the visible
canvas pixel appeared at 738.6 ms. Even hypothetical perfect overlap of
the read dispatch and response would leave about 306 ms on this individual
visit. The older truly long-expired baseline had startup itself extending
more than 300 ms after image load. A separate early standalone rendering
or server-rendered overlay architecture would have to preserve the exact
source/revision and authorization binding, viewport deferral, CSP,
ResourceLoader dependency and version coherence, rendering shape/text
equivalence, localized accessible transcript, links, controls and
occurrence/intent cancellation. It is a new behavior scope and requires
owner-approved design and qualification. No small renderer timing edit
has demonstrated the 300 ms target across these native conditions.

The original PHP.ini digest
`69df201f4644cff58c1d394ac4d853cd60c079d80f7761d07b5c4d6312227d06`
with realpath TTL120, opcode frequency60 and timestamp validation enabled
was restored by the verified native operator. The existing Apache
configuration digest remained unchanged throughout. The complete package,
configuration/source hashes, exact source and saved fixtures, both queues
and cache inventory passed verification. The candidate's observed
insufficient improvement and longer PHP source-change detection bound
do not justify retaining it in the maintained native reference. See
`evidence/native-startup-combined-7ac2ad436847-trial/install-switch.json`,
`restart-candidate-switch.json` and `restore-switch.json` in the private
reference root.

## Remaining startup qualification scope

The earlier standard warm-origin/fresh-browser independent results are
still in their qualified scope. The actual first naturally expired
startup requires the installed MediaWiki core to compute current module
versions and dependency/message state before responding 304. The
near-expiry combined trial demonstrated a miss even with the longer
native PHP validation/cache lifetimes and exact source parity. The
same-process result is a bounded consumer timing, independent from
the cold-process result. No threshold or measurement procedure changed.

A production HTTP cache with asynchronous conditional revalidation can
respond during MediaWiki's native 60-second stale-while-revalidate grace
while an exact public manifest refreshes in the background. The current
Apache cache cannot asynchronously revalidate the first stale visitor;
its cache lock handles concurrent requests during refresh. A new native
service or port requires owner approval and exact public/private cache
admission qualification. Requests beyond native 300-second freshness
and 60-second grace must validate with the origin. Therefore that
deployment arrangement could help the first near-expiry visit, but
does not guarantee the hard 300 ms deadline after extended inactivity.
The existing reader controls and viewport deferral rely on the supported
ResourceLoader pipeline. A separate independent rendering architecture
requires a larger owner-approved behavior and implementation brief, exact
renderer equivalence and new security/performance/browser qualification.
[MediaWiki ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture)
and [Apache cache lock behavior](https://httpd.apache.org/docs/2.4/mod/mod_cache.html#cachelock).

## Disposition and bounded platform follow-up

**OPS-2/4:** The owner-approved reversible IPv4 large-MTU trial genuinely
altered the negotiated MSS and independently reproduced the same Windows
final-partial-segment and pending-FIN loss. The original active and
persistent configuration was restored exactly. The fault is still within
host loopback delivery outside the Layers runtime, and the precise OS or
network-filter component remains unverified. The private independent
reproducer and current controlled results support a Windows platform
investigation. As the active IPv4 mode is `inline`, Microsoft's supported
alternate `adaptive` loopback processing mode is a possible separate
diagnostic of the processing path. The large-MTU trial approval applies
only to that completed test. A separate temporary execution-mode change
requires specific owner approval and administrator consent, preserving
all other settings and restoring original inline mode.

**PERF-0/2, OPS-4:** The complete combined native tuning trial preserved
exact response and security behavior but both actual browser conditions
missed the 300 ms target. The original PHP tuning and Apache configuration
remain current. A reliable hard deadline for the first long-idle native
startup is still open. Retaining longer PHP revalidation semantics after
the unsuccessful real browser qualification has no demonstrated basis.
The earlier five independent and five standard warm-origin reader gates
remain qualified in their recorded scope.

**SEC-2, DATA-1:** All active trial settings, exact native source files
and role/response/cache guards, saved fixtures and both queues were
verified. The maintained reference's independent current root/API/Version,
package/cache/fixture evidence is indexed privately at
`USERPROFILE/LayersReference8084/evidence/release-7ac2ad436847-ipv4-mtu-reader-r192-witness.json`.
Documentation-only integration preserves the measured Layers runtime and
keeps 8080 current.

The subsequent [IPv4 adaptive execution and reader qualification](NATIVE_IPV4_ADAPTIVE_READER_QUALIFICATION_2026_12_29.md) records the completed adaptive path contrast and remaining reader constraints.
