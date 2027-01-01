# Native cold-reader target and transport qualification · December 29, 2026

**PERF-0/1/2/5/6, SEC-2, DATA-1, OPS-2/3/4.** The owner asked to meet
300 ms cold reader paint on 8084, investigate intermittent response
resets and first browser history delay, update documentation and keep
8080 current. The existing Layers UI, saved layer sets, exact source
admission, permissions, reader behavior and benchmark gates remain the
applicable criteria. Native Windows Apache settings in this report apply
only to the maintained local reference, with synthetic data on C:.

## Starting witness and remaining bottleneck

The main integration starts at `24acc5416218739275fc180b93a934d586c9b519`.
The exact native measured Layers runtime is
`7ac2ad436847892db634ac5638662db8239fb132`, a 3,199-file package with
SHA-256 `020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`.
The two commits differ only in qualification documentation. The prior
[on-demand viewer qualification](ON_DEMAND_VIEWER_QUALIFICATION_2026_12_29.md)
retained every score. The independent native-reader median is 363.0 ms
(341.0–386.4 ms), the full standard cold sample is 382.9 ms, and all
warm full visits pass. The first history browser interval is 1,337.16 ms
although all five native historical server requests pass. One separate
exact 100-layer historical browser trace took 458 ms. The original
read-only page 3/revision 4 and current benchmark page 4/revision 130
are verified. Native source, slots, search and queues must be preserved.

The existing native public cache admits the two exact startup and core
CSS requests. CSS and startup finish before the image loads. In the
prior five cold-client observations the exact packed script finishes
248.2–282.8 ms after image load, before the authorized read (42.6–48.8 ms)
and visible paint (16.7–20.0 ms further). The on-demand viewer already
removed substantial full-size code. A further independent audit found
only small source reductions in sparse PDF and common snapshot code.
Their isolated gzip sizes (3,598 B, 849 B and 2,868 B for the three files)
do not establish sufficient headroom and their current exact occurrence
admission and renderer behavior require preservation. The previous
ResourceLoader grouping experiment was rejected. Native versioned
ResourceLoader pack caching is the relevant supported origin-side path.
MediaWiki uses versioned module batches for public HTTP caching and
Apache's normal cache handler retains native public/cache-control policy.
[ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture),
[Apache mod_cache](https://httpd.apache.org/docs/2.4/mod/mod_cache.html).

## Fresh transport reproduction and proposed native socket control

The current native configuration originally omitted `AcceptFilter`,
using Apache WinNT's default AcceptEx socket recycling. Prior resets
were reproduced across fresh IPv4 and IPv6 connections. A new balanced
12-transfer baseline had ten exact completions and two reset responses
without cache, fixture, config, process or Apache error-log changes. One
IPv4 gzip transfer stopped at 195,297 of 211,279 body bytes and reset
at 19.017 s. One IPv4 identity response stopped at 717,561 of 772,586
body bytes and reset at 18.955 s. Including HTTP headers, the two received
wire lengths were 195,840 and 718,080, exact multiples of 65,280. The
client's TCP_INFO remained established with receive window available,
zero reordering, retransmit or timeout counters during the plateau, then
reported the reset. This identifies a repeated native transport symptom
independent of content encoding or a single address family. The prior
successful full JS body parses in Node and exact digests remain retained.

Apache documents that WinNT `AcceptFilter http none` uses the ordinary
accept path without recycling accepted sockets, including for systems
with network adapter or filter compatibility issues. An isolated native
reference A/B trial can test this specific mechanism while preserving
both loopback listeners, authorization and cache policies. No global
Windows setting, timeout, security software or production service is
changed. [Apache AcceptFilter documentation](https://httpd.apache.org/docs/2.4/en/mod/core.html#acceptfilter).

The isolated `AcceptFilter http none` arm passed the first eleven fresh
requests, then reproduced the same IPv4 gzip interruption at response
byte 195,297 of 211,279 after 18.988 s. The default configuration was
restored and the native source/slot/queue witnesses matched. Apache's
normal TCP send buffer defaults to the OS setting. Its documented
`SendBufferSize` directive changes only the server's socket buffer. A
second isolated arm used 1,048,576 bytes to test the observed 65,280-byte
wire boundary with the default AcceptFilter preserved. It failed at
the third fresh IPv6 gzip request with the identical partial length
and 18.985 s reset. Both first responses after restart completed. The
second option was also restored, so the native maintained listener
continues with default socket settings. Both trials preserved prior
private cache contents, process identity during each arm, fixture data
and drained queues. No new Apache warning-level error log bytes
appeared during the resets. These documented per-server controls
falsified the two narrow mitigation hypotheses.
[Apache SendBufferSize documentation](https://httpd.apache.org/docs/2.4/mod/mpm_common.html#sendbuffersize).

Native private receipts are `evidence/transport-dec29-baseline.json`,
`evidence/transport-dec29-acceptfilter-none.json`,
`evidence/transport-dec29-sendbuffer-1048576.json` and the exact switch
backups/restore witnesses inside `USERPROFILE/LayersReference8084`.

Four supplementary exact same-socket HTTP/1.1 pairs then completed
(small public startup followed by the formerly interrupted large
gzip/identity script, both IPv4 and IPv6, 34–122 ms for large bodies).
Three of four interleaved fresh-close controls completed. The fourth
IPv4 identity response reset at 717,561 / 772,586 bytes after 18.953 s.
Both native socket settings remain at their original defaults. The
connection lifecycle distinction is established in this small matched
control. The particular Windows or native Apache component remains
undetermined. The exact root cause is unresolved. Use the private
`transport-dec29-persistent-controls.json` and preserved operator
`transport-dec29/TRANSPORT_INVESTIGATION.md` as the starting evidence.

## Actual cold history form diagnosis

The benchmark's first historical view targets a saved 100-layer surface
that exists with changed content in the current owning revision. The
normal authorized Restore control is a native Codex HTMLForm. The
earlier exact r101 historical diagnostic was made after cleanup had
restored the synthetic baseline, so its removed current surface had
no Restore form. A guarded immutable fixture inspection established
that the exact first-save r6 presentation surface still matches current
r130 and can legitimately render the existing Undo-first form through
a GET, with no submitted action. This exercises the same native form
resources without mutating any data.

Two separate guarded, unscored direct visits compared that exact r6
form-bearing route with ordinary r101 100-layer history. The form
route reproduced 1,309.17 ms navigation-to-canvas, 1,295.4 ms nonempty
pixels and DOMContentLoaded at 1,260.1 ms. Native origin document GET
was 94.107 ms. The no-form route took 416.51 ms and its native document
GET was 62.049 ms. Form-specific CSS was an actual public native gzip
response, 17,261 encoded bytes, HTTP 200, Vary Accept-Encoding, no
Set-Cookie and 300-second public freshness. It took 1,105.44 ms until
headers, whereas ordinary cached CSS waited 7.679 ms. Startup already
hit the existing cache. The form's actual versioned public JS pack
was 177,260 encoded bytes, 30-day native public freshness, with the
same header/guard conditions. Chrome used persistent HTTP/1.1 with
`Connection: keep-alive`. The initial editor-transition probe did
not reach the form before its bounded timeout and is retained separately.
Both exact direct visits verified the authorized current slots before
and after without submitting a form or changing content.

The result isolates native form-resource generation as a second major
cold browser bottleneck. Preserve the form, link, restore permission,
existing saved revisions and all benchmark timing scopes. The exact
public queries and numerical browser/origin phases are in
`USERPROFILE/LayersReference8084/evidence/history-transition-form-direct-7ac2ad436847.json`.

## Narrow public native reader and form resource trial

The primary trial uses the existing native Apache HTTP cache framework,
with exact previously observed public startup/core CSS, exact form CSS
and two exact versioned public reader/form script keys. For the two
packs, a narrower browser-persistent request predicate was initially tested in
light of the restored-config fresh-close failures and matched
persistent successes. All other raw queries, private/user URLs, API,
media, arbitrary encodings, Authorization, Range and explicit fresh
close requests for the new resources bypass the new cached entities. The
origin verifies native policy, complete encoded framing, anonymous
and restricted actor decoded SHA equality, exact known reader pack
SHA, and observed form pack size before creating any candidate
entries. No general shared-cache eligibility or native response
headers are modified. The 180 KiB object cap is sufficient for the two
observed public gzip objects. Previous startup and styles still have
64 KiB validation ceilings. Apache's configured 300-second local cap was initially intended
for all routes, subject to actual native freshness verification. See the
versioned-policy correction below.
The previous cache and config are retained. [Apache caching guide](https://httpd.apache.org/docs/2.4/caching.html).

A narrowly filtered private observer captures tagged public GET
ResourceLoader subrequests during the unchanged full benchmark history
visit, with numeric duration/status/bytes/cache state and safe public
module query, excluding personal query parameters, cookies, auth headers
and response bodies. Request-input timeout logging is raised for
`mod_reqtimeout` only to observe future native reset evidence. No request
timeout or protection is weakened. The original scores remain unchanged.

The first preflight was deliberately not admitted. Its persistent reader
pack controls and form CSS gzip controls completed, but the native
form CSS identity response using a fresh-close request reset after
19,971 ms (headers at 1,021 ms, declared content length 153,873) with
no shared cache selection or data/config/fixture change. This failure
shows that the output transport fault is not constrained to the original
large symbol module size. Preserve `public-reader-pack-cache-7ac2ad436847-trial/preflight.json`
and its exact failed draft/helper. A distinct browser-persistent trial
adds the same connection predicate to the form CSS route as well. The
preflight uses verified same-socket HTTP/1.1 requests for these three
new public resources, with actual browser-like persistent headers.
First-request persistent HITs and explicit fresh-close native bypass
remain separate admission controls. The existing native startup/core
CSS cache policies and all private gates are preserved. Neither trial
changes the extension runtime or claims that the fresh-close fault was
fixed.

The distinct browser-persistent preflight passed all 30 origin checks,
with unchanged native fixtures/config/cache. The private draft installed
in the already maintained 8084 process via exact backup and validated
Apache stop/start. The independent installed admission passed all 121
controls. Original reader JavaScript hits were 20.25–34.68 ms, form
CSS hits were 10.20–12.85 ms, and form JavaScript hits were 20.30–25.59 ms.
Actual browser-list and gzip-only variants were complete under anonymous
and restricted sessions. First-request and reused persistent HITs
passed. Explicit fresh-close gzip requests for the new resources
returned native complete bodies without selecting or altering the
shared cache. All nonadmitted query, range, auth, coding, private API
and protected-path controls passed. Both queues, exact current slots,
original source and previous cache inventory matched. The now-qualified
finite cache held 25 files / 791,127 bytes. The prior failed preflight
and two-resource CSS-only namespace were preserved.

A final guard review identified that absent `Connection` on an HTTP/1.0
request could imply closure rather than persistence. Before using the
new cache for scored visits, narrow the three resource requests to
explicit HTTP/1.1 and the actual observed `Connection: keep-alive`
header. Cached public representations, URL keys, native source and
previous guards are identical. The final eligibility predicate is
strictly narrower. Retain the full initial installed admission and
separately verify the exact refinement and HTTP/1.0 bypass.

The first narrowed protocol verification restarted and revalidated the
original startup and core CSS variants. At the first exact versioned
reader pack HIT it measured Age 448 seconds, HTTP 200 and the same
173,866-byte complete gzip response. The native policy remained
`public, max-age=2592000, s-maxage=2592000` even though the local
Apache `CacheMaxExpire` directive was 300. The first validator's blanket
300-second HIT assertion failed, and its exact previous admitted
configuration was restored with the body inventory, source/slots and
queues preserved. The existing unversioned CSS had already revalidated
at its native 300-second lifetime. Preserve this failed refinement
receipt rather than interpreting it as a successful expiry test.

MediaWiki's native versioned ResourceLoader policy deliberately
advertises a long public lifetime because a source version change
produces a new URL. The exact new pack paths contain the observed
version parameters `lqcdp` and `gfjmw`, with decoded bodies verified
against the actual current origin. The revised scope therefore uses
the actual native 30-day public freshness for only these two exact
versioned public URLs, with complete origin/digest parity, explicit
force reload, rejected variant versions and fresh generation on every
runtime or site-module version change. Unversioned startup and both
stylesheet routes retain native 300-second public freshness. The local
Apache directive remains 300. The installed versioned explicit
`s-maxage` behavior is documented rather than incorrectly presented
as an effective 300-second cap. No private data, user-specific script
request or application permission response enters this cache. Native
response cache headers and benchmark targets are preserved.

The corrected native-policy protocol refinement passed all 73 controls
with exact narrowed config SHA-256
`ce95307c3e83965eaa20c6a4d02dfec2dcf30f2012669d90e1e4194cda228c96`.
Both exact public versioned packs HIT with current complete matching
bytes at ages 585–616 seconds and 18.49–21.04 ms. Unversioned form CSS
revalidated in 20.24 and 20.98 ms. All five origins were rechecked
complete under anonymous/restricted conditions and both coding
variants. Explicit-close HTTP/1.1, implicit-close HTTP/1.0 and
no-Connection-header HTTP/1.1 probes all bypassed the newly admitted
routes. Three excluded native requests reset: reader pack explicit
and implicit close at 129,669 of 173,866 body bytes (19,152 / 19,134 ms)
and form pack implicit close at 129,644 of 177,260 (19,145 ms). Their
complete native public headers, absent HIT and byte-identical cache
inventory independently verify bypass. Their incomplete bodies remain
explicit transport failures. No such failure occurred during the
admitted persistent controls. Exact native package/slots/queues and
old cache/body witnesses matched. Retain the prior failed refinement
and the final admission at
`USERPROFILE/LayersReference8084/evidence/public-reader-history-browser-versioned-refinement-7ac2ad436847/verify.json`.

## Scored independent native reader · final refined configuration

The unchanged C-local native runner used the frozen six-file harness,
exact package and verified predecessor r130. It completed without
request-guard or browser errors and preserved both fixture witnesses.
The warm-up was 135.7 ms. All five scored independent cold-client
image-load-to-visible-paint samples were **129.4, 117.1, 117.3, 115.5,
119.2 ms**. Median **117.3 ms**, down 67.7% from the 363.0 ms prior
core-CSS-cache median. Every visit passed the unchanged 300 ms gate.
Measured packed script delivery completed 24.2–42.8 ms after image
load, and the exact authorized read began 58.2–64.5 ms after image
load. This is the native fresh-browser/warm-public-resource reference
scope used by the original unchanged independent benchmark. A completely
empty native shared cache still requires origin generation. Its
separate prior admission MISS measurements remain visible.

The entire new benchmark label and original comparison evidence is in
`USERPROFILE/LayersReference8084/evidence/benchmark-runs/cold-target-reader-history-7ac2ad436847`.

## First full comparator · final browser protocol refinement

The unchanged full benchmark completed its exact synthetic workload,
26 guarded POSTs, 31 expected revisions and exact p4/r161 restored
slots. Search reindex and both native queue drains passed. Layers
transfer remained 89,362 gzip bytes and plain pages remained zero.
All recorded long-task/deferral and native server Save/history checks
passed. The standard cold reader was 332.4 ms, still 32.4 ms above
target, while warm visits were 135.3, 63.7, 63.5 and 59.2 ms. The first
packed response waited 226.65 ms for headers and completed 246.37 ms
after image load, an origin-like delay unlike the independent reader's
20–35 ms complete public pack HIT. Preserve this sample as a genuine
standard cold-reader miss and investigate the actual authenticated
article path before any subsequent scored configuration.

The scored first browser history visit improved from 1,337.16 ms
to **270.26 ms**. All other history visits were 255.95, 182.05,
165.94 and 147.46 ms. The five native historical server scopes were
82.77–93.48 ms, native Save 103.29–144.88 ms, and browser Save
286.67–330.06 ms. All first and later history visits fit the one-second
reference window without removing the native Restore form. The tagged
observer tied actual first Restore view r132 to the exact measured
17,261-byte form CSS HIT (0.802 ms native handler) and a separate
131,267-byte public script subset with 87.062 ms origin time. The
second history had one 93,112-byte public subset from origin
(79.051 ms). Later visits had no matching origin subrequests. The
observational log does not infer a hit when the browser makes no
matching origin request. The actual form delay is addressed by its
validated public stylesheet cache while retaining the existing form
behavior, source and restore authorization.

### Standard authenticated article pack difference

A new guarded, unscored authenticated read of exact p4/r131, the
first standard seeded P1 article containing an image and slide,
captured a distinct public packed request. It adds the native
`mediawiki.page.watch.ajax` module to the otherwise admitted reader
pack and carries the exact version `tsw7o`. The browser received
175,750 gzip bytes, public native `max-age` and `s-maxage` of
2,592,000, Vary Accept-Encoding, no Set-Cookie, explicit keep-alive
and no request Cache-Control or Pragma. Native header wait was
227.441 ms, closely matching the standard first reader's observed
226.65 ms. The oldid page's native unversioned stylesheet is different
from the scored current article and is outside this new admission.
The second diagnostic arm opened current p4 after cleanup (only the
original presentation fixture remained) and its wait for a reader
module timed out. Both original arms and exact before/after data
witnesses are retained. The first exact public query is actionable
independently of that failed harness assumption.

The next narrowly scoped candidate adds only this observed versioned
public authenticated-article key, subject to complete anonymous and
restricted origin equivalence checks and the exact persistent protocol
guard, while preserving all five previously qualified route bodies.
The next full benchmark is a separate comparison of that changed
cache scope, using unchanged canonical scoring and the exact r161
predecessor. The original 332.4 ms standard cold miss remains valid.

A separate positive read-only authenticated current article control at
the original p3/r4 image page confirmed the identical `tsw7o` query,
175,750 gzip bytes and 212.709 ms native header wait with the same
public and keep-alive headers. This excludes an oldid-only artifact.
The same diagnostic revisited the exact r6 native form-bearing history
under the five-route cache. Its navigation-to-canvas interval was
**200.665 ms** compared with the prior 1,309.17 ms no-form-cache
control. The form CSS revalidated in 20.519 ms and the form JS headers
arrived in 8.902 ms on a complete HIT. Existing form presence, exact
source/slots, focusable controls and no mutation/guard/page error
witnesses were retained. Both positive cases are recorded in
`USERPROFILE/LayersReference8084/evidence/authenticated-article-current-form-7ac2ad436847.json`.

## Authenticated public variant admission and final comparison

The exact sixth public URL passed independent anonymous/restricted
origin preflight, then verified installation with the existing five
route bodies and namespace preserved. Its 175,750-byte gzip /
736,257-byte decoded response matched across both gzip encodings and
identity native origin. The incremental admission passed all 49
controls, including complete actual persistent HITs at 18.99–20.78 ms,
explicit protocol bypass, private API and protected markers, native
force reload and existing exact public body hashes. The active final
Apache config SHA-256 is
`7bc5a8cb745fd2c0a3a59997d9ab67350900bf38b04f1f5250c4dcf6040b337b`.
Its finite cache holds 30 files / 1,147,238 bytes (12 body variants).
No unadmitted transport reset occurred during this incremental admission.
All exact fixture/source/queue and previous-cache witnesses matched.
The separately authorized observer records only the exact new public
query's numeric timing/status/bytes/cache state to establish the actual
standard reader request.

The unchanged independent reader comparison `cold-target-authenticated-variant-7ac2ad436847`
retained a warm-up of **479.2 ms**, then five scored fresh-client
intervals **131.8, 130.0, 106.3, 107.5 and 131.6 ms** (median
**130.0 ms**). All five scored visits passed 300 ms without guard
errors. The warm-up's startup response completed +354.0 ms after
image load, consistent with native unversioned startup revalidation
after the earlier generation and admission activity. Subsequent fresh
clients received startup before image load and the packed reader
script fast path. The warm-up is retained and illustrates the
remaining cold-origin/expired-manifest latency. The benchmark's
explicit scoring method continues to distinguish the warm server
from a fresh browser context.

The final unchanged full standard comparison passed every reader paint
interval: **128.0 ms cold, 141.2, 58.3, 60.5 and 58.6 ms warm**.
Initial Layers gzip transfer stayed at 89,362 bytes and the plain page
transferred zero Layers bytes. All offscreen deferral and long-task
controls retained their passing scope. The exact authenticated-pack
observer records the 175,750-byte native response with a complete
HTTP 200 HIT and 1.003 ms handler duration during the first standard
run before its uniquely tagged Save. The earlier preflight/verify
lines in that log remain separate. All five native server Save scopes
were 103.62–187.31 ms and historical server scopes 82.05–102.14 ms.
Browser Saves were 285.82–342.82 ms. Browser history navigation-to-canvas
was **272.49, 274.64, 162.38, 147.36 and 198.54 ms** including the
first cold history visit. All unchanged server deadlines passed.
The guarded benchmark made its expected 26 POSTs and 31 new revisions
with exact baseline restored to p4/r192. Search reindex and both queue
drains passed and the original source, p3/r4 and full p4/r192 slots
remain witnessed. Both the earlier 332.4 ms standard miss and the
initial 479.2 ms final independent warm-up are retained separately.
The cold-client 300 ms gate passes in the unchanged warm-origin
benchmark scope.

The full and independent score reconciliation, exact fixture cleanup
and resource observer receipts are under
`USERPROFILE/LayersReference8084/evidence/benchmark-runs/cold-target-authenticated-variant-7ac2ad436847`.

## Final installed transport qualification

The final native configuration includes informational logging for the
existing request-timeout module while retaining its original protection
and connection settings. A bounded eight-transfer fresh-close
observation after the complete r192 workload passed seven exact
responses. The IPv4 identity control again reset after 18,991.77 ms,
with 717,561 of 772,586 expected body bytes. No corresponding
request-timeout or core error events appeared in the new private
error-log region. All 3,199 package files, cache inventory, process
identity, configuration, slots and both queues remained exact.
This does not support the hypothesis that the configured request-input
timeout explains the native body reset.

A distinct installed native persistent qualification received and
parsed **26/26 script modules**. Each actual HTTP/1.1 request used a
small no-store native startup precursor and verified the same socket
tuple before requesting the module. Every gzip stream and declared
body framing completed, decoded SHA was recorded and Node parsed the
complete installed script without retries or omissions. The previously
interrupted `ext.layers.shapeLibrary.data.iso7010-w` delivered all
211,279 encoded bytes in 52.05 ms with the exact prior decoded hash.
No body, host, log, fixture, queue or runtime/config/cache witness
changed. This establishes browser-like persistent transport in its
qualified scope and independently retains the unresolved closing
connection defect. Both earlier socket tuning changes remain reverted.
The final detailed controls are
`evidence/transport-dec29-reqtimeout-final-r192.json` and
`evidence/transport-dec29-persistent-native-syntax-final-r192.json`
within the private native reference root. No benchmark rescoring was
performed during these diagnostics.

The existing Windows System event metadata was queried only for the
exact reset window (10:27:32.819–10:27:56.062 UTC), with no OS setting
change or broad capture. The classic Tcpip provider returned no matching
System events. The Microsoft-Windows-TCPIP provider did not overlap
that log and its query did not yield evidence. The retained metadata
receipt is `evidence/transport-dec29-tcpip-event-final-r192.json`.
These controls do not assign a particular Windows network component
or rule out host-level causes beyond the observed evidence.

## Natural public form stylesheet expiry

The final cache's exact gzip-only form CSS entry reached 301.001
seconds by natural elapsed time. A verified persistent-socket request
returned complete `REVALIDATE` in 27.51 ms, followed immediately by
complete `HIT` in 11.17 ms at Age 0. Exact decoded and encoded bytes
matched the admitted form CSS digests. Only the selected CSS header
and its own Vary index refreshed. All 30 paths and all 12 public body
hashes, other metadata, active config/launch, exact source/slot
witnesses and both queues remained unchanged. The independently
verified natural unversioned expiry receipt is
`benchmark-runs/cold-target-authenticated-variant-7ac2ad436847/native-form-css-natural-expiry.json`
under the native evidence root. Startup/core CSS expiry is separately
verified in the predecessor evidence. The exact versioned 30-day
public script lifetime follows native response metadata and was
witnessed with Age above 300 seconds and equivalent origin content,
force-reload and rejected-version guards. No artificial time or
cache freshness change and no 30-day wait was performed.

## Disposition and remaining boundaries

PERF-2 passes the unchanged five-visit independent and full standard
reader criteria on the approved native fresh-client/warm-origin
reference. The final standard cold 128.0 ms is down from the prior
382.9 ms baseline, and independent median 130.0 ms is down from 363.0
ms. First standard browser history improved from 1,337.16 ms to
272.49 ms and the exact read-only native form control improved from
1,309.17 to 200.665 ms. All final server Save and historical scopes,
guarded fixture cleanup, deferral and long-task observations pass.

Retain the six exact scoped native public URLs with verified
versioned/unversioned policies and the original socket settings.
The scored success does not establish the deadline for a completely
empty origin cache or the first visit following startup-manifest
expiration. The retained 479.2 ms warm-up is that additional scope.
The native intermittent closing-connection transport remains
reproducible. Both narrow supported socket-setting trials failed,
and request-timeout/event observations did not identify its cause.
Browser-persistent evidence is independently complete for every
installed script module and the scored reader/history cases. A
further source-level change is not justified by the evidence. Keep
public exact-source admission, old failures, native host transport
evidence and unchanged measurements separately visible.

The new qualification and private operator configuration are local
development/test infrastructure. Layers runtime code and its exact
measured package `7ac2ad436847892db634ac5638662db8239fb132` remain
byte-identical. The documentation-only main integration publishes
these findings without changing the measured runtime.

The final native 8084 operator witness independently verified the actual
root, API identity, Special:Version, migrated state, all 3,199 exact
installed package files, original source and p4/r192 raw slots, both
empty queues, active six-route config and all 30 cache files/12 admitted
public bodies. The private index and updated operator continuation are
recorded in `USERPROFILE/LayersReference8084/evidence/release-7ac2ad436847-cold-target-r192-current-operator-witness.json`.

The subsequent [expired-startup and fresh-close qualification](NATIVE_EXPIRED_STARTUP_TRANSPORT_QUALIFICATION_2026_12_29.md) records the additional native origin and transport controls.
