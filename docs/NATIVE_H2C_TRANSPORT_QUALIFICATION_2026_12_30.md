# Native 8084 cleartext HTTP/2 and Linux-local 8083 reader qualification

December 30, 2026 (UTC) · **PERF-0/2, OPS-2/4, SEC-2, DATA-1.**

The [HTTPS/HTTP2 and Early Hints qualification](NATIVE_HTTPS_H2_EARLY_HINTS_QUALIFICATION_2026_12_30.md)
identified TLS certificate substitution by Norton Web/Mail Shield on both
native loopback addresses. The owner initially approved the prepared
focused vendor report, then explicitly declined opening a Norton ticket
because of the expected resolution time. This is the current disposition
of that external support path. The official Norton support portal required
the registered subscription email before offering personalized support.
No email or draft was submitted and no case reference exists. The exact
synthetic support draft and standalone Windows TCP reproduction remain
private records. Read-only attempts to open the local Norton app via
desktop automation were blocked by the applicable product policy. No
protection, exclusion, certificate trust, system or vendor setting changed.

Official Norton guidance describes URL exclusions for website scanning
and a separate HTTPS scanning setting. The published guidance does not
establish a port-specific interception exception or that excluding an
origin preserves the exact original certificate.
[Norton website exclusions](https://support.norton.com/sp/en/gb/norton-360/current/solutions/v20240108181826513)
and [Safe Web settings](https://support.norton.com/sp/en/gb/norton-360/current/solutions/v20240108181736579).
The causal relationship between Norton filtering and the independently
reproduced raw TCP tail/FIN failures remains unverified. A public Norton
community report describes certificate replacement despite Safe Web
exclusions; no vendor confirmation was found. [Community discussion](https://community.norton.com/t/safe-web-exclusions-dont-prevent-tls-interception/528263).

## Scope of the local transport contrast

The maintained native reference remains the isolated C-drive MediaWiki
1.45.3 installation at `localhost:8084`, Apache 2.4.72 Win64/APR 1.7.6,
PHP 8.3.38 TS. Exact reviewed Layers package
`7ac2ad436847892db634ac5638662db8239fb132` (3,199 files, archive SHA-256
`020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`).
The original page 3/revision 4 and benchmark page 4/revision 192 are fixed
synthetic fixtures. The original Apache root and its existing finite
six-route, two-encoding cache remain the baseline. The approved earlier
HTTP2 contrast motivated one temporary cleartext HTTP/2 (`h2c`) direct
prior-knowledge diagnostic on the same existing loopback-only HTTP port.
The comparison is scoped to transport improvements and does not claim an
ordinary browser HTTPS or Early Hints result.

The temporary Apache candidate is limited to the installed `mod_http2`,
`Protocols http/1.1 h2c`, `H2Direct On`, `H2Upgrade Off`, `H2Push Off`
and `H2EarlyHints Off`. An additional HTTP/1.0 or HTTP/1.1 condition on
the existing cache admission ensures newly available h2c requests cannot
implicitly enter any shared cache arm. It preserves the exact original
HTTP/1.x admission. Native HTTP authentication and all source/role guards
continue normally. Neither TLS, private LocalSettings, PHP, Windows
configuration, other lanes, port allocation nor Layers runtime code is
changed. Normal browser HTTP/1.1 remains available. Restore the exact
original Apache configuration after the bounded comparison.

The exact matched controls are the previously witnessed large public
ResourceLoader response and small same-session control, both outside the
finite cache admission. Each response must match its independently
admitted installed-module identity/encoding bytes and JavaScript syntax.
Use direct loopback connections, actual protocol and peer/tuple evidence,
no redirects, retries or hidden prewarming. Compare a fresh HTTP/1.1
closing request, a persistent HTTP/1.1 warm-to-target request, a fresh
h2c target stream with graceful client close after END_STREAM, and a
persistent h2c warm-to-target stream on the same connection. Include both
IP families and the identity and gzip response codings. Preserve short,
reset and otherwise failed cases. The h2c stream lifecycle necessarily
differs from a server HTTP/1.1 Connection: close response, so any passing
transport contrast supports bounded protocol reliability only. The raw
TCP half-close reproduction remains an independent open defect.

Apache documents direct h2c for prior-knowledge non-browser clients and
the practical browser requirement for HTTP/2 over TLS.
[Apache HTTP/2 guide](https://httpd.apache.org/docs/2.4/howto/http2.html)
and [mod_http2 configuration](https://httpd.apache.org/docs/2.4/mod/mod_http2.html).
A successful cleartext connection cannot quantify a browser 103 or
image-to-canvas timing improvement.

### First bounded attempt

The candidate was staged, syntax checked and installed with exact Apache
SHA-256 `10df01c6d29360883ecf81a1296aa3c3a9da67b0a032c7e78a4820dc0b621983`.
Package, configuration, source, saved fixtures, queues and original cache
inventory passed the install guards. The independent driver failed before
any requests because its private `timeout_observation` support import was
absent from the staged Python import path. The attempted run yielded no
transport outcome. Its automatic finally restoration passed and verified
the exact original Apache digest
`7bc5a8cb745fd2c0a3a59997d9ab67350900bf38b04f1f5250c4dcf6040b337b`,
unchanged PHP/private settings, full package and exact whole-trial
witness. Preserve the failed source/log and restoration receipts under
`evidence/native-h2c-transport-7ac2ad436847-trial/`.

### Corrected bounded attempt

The independent driver was corrected to import the two existing reviewed
private helper modules from their original evidence-qualified location.
Both dependency digests were pinned, the staged `--help` and import-only
preflight passed, and the exact Node probe remained unchanged. The
configuration digest, case rows, budget, native source/fixture/cache
guards and restoration mechanism were unchanged. The second trial has
its own `evidence/native-h2c-transport-7ac2ad436847-trial-v2/` receipts.

The corrected probe independently generated the exact installed native
ResourceLoader identity and gzip witnesses, matching the established HTTP
reference (772,586 decoded bytes, 211,279 gzip bytes and 2,226 bytes for
the native warm control). The transport driver recorded each body hash,
decoded hash and gzip integrity, JavaScript syntax, actual loopback
socket tuple, and HTTP/2 remote SETTINGS, stream and connection lifecycle.
All qualified responses bypassed shared storage. No hidden retry,
redirect or body artifact outside the private diagnostic was introduced.

| Mode | Attempted | Exact verified | Failures |
| --- | ---: | ---: | ---: |
| HTTP/1.1 persistent same socket | 4 | 4 | 0 |
| Cleartext HTTP/2 persistent same session | 4 | 4 | 0 |
| HTTP/1.1 fresh-close | 10 | 8 | 2 |
| Cleartext HTTP/2 fresh session | 12 | 12 | 0 |

Thirty of 32 planned rows ran. The predefined two-failure HTTP/1.1
guard stopped further fresh-close cases. Both HTTP/1.1 failures were
IPv4 identity responses, each receiving 717,561 of 772,586 bytes with
the same partial SHA-256
`d32a51ba1db1f243c3ae69437ab052dcb04f9595dccd73b88ef6da27131efb9c`.
The identical 55,025-byte tail was missing before `ECONNRESET` at
18,960.660 and 18,951.783 ms respectively. The immediately interleaved
matching fresh h2c sessions each delivered and verified the complete
772,586 bytes with lawful END_STREAM and orderly session close at
76.604 and 77.466 ms. All 16 HTTP/2 stream/session controls completed,
without stream reset, framing error, erroneous GOAWAY, or server push.
Successful identity h2c delivery was approximately 72–85 ms versus
29–34 ms for successful fresh HTTP/1.1. The gain demonstrated here is
bounded delivery reliability, with the protocol lifecycle caveat.

Both protocols' persistent responses completed. The separate prior
raw WinSock sender establishes that the missing tail is reproducible
below HTTP. The observed HTTP/2 stream behavior may mitigate the
symptom for clients that can negotiate it. It does not establish a
Windows or Norton driver repair. Browser TLS remains blocked by the
earlier certificate substitution and no direct HTTP/2 browser or 103
measurement exists for native 8084.

The corrected wrapper exited 0 and automatically restored the exact
original Apache configuration. The complete original cache inventory,
package and source, fixed fixtures, both queues, PHP and both
LocalSettings file hashes remained exact. No new native Apache error-log
bytes were recorded. Nothing from the h2c configuration was retained.

| Private receipt | SHA-256 |
| --- | --- |
| First attempt `probe-finally.json` | `669be9e4614f2b33e5de282834ab5dd1982a262bfa7b169d0b99f41ebe09ceb0` |
| First attempt `restore-switch.json` | `fbeb42d1fb2d405d1657d5344970105cf5fcb0a965180077809e74c2620b60ef` |
| Corrected `staged.json` | `0ecadd6586b52ce41e3d268aafb77fbd83fda94298595c5e3bbceb75e2b532f2` |
| Corrected `install-switch.json` | `2a428236a4db23a447109440191443d063434809cf352d49ec227f487769595b` |
| Corrected `probe-finally.json` | `4288592fe9668f864f2f889339a2e181b3a5cfdf0153c9242ebc42067533a5f5` |
| Corrected `restore-switch.json` | `1ec1f81c09810470d987540741e313e824ccf196675b9bd52516f4ff46360da8` |
| Corrected `receipt.json` (transport driver) | `7bee22a1bef43a91ebfb010cc34841ffcabb2892ad3b69afe0ad4f30a0636d99` |
| Corrected `h2c-results.json` | `7143d1bd401e2676b5a535a62fe73bf8e6e6948deeb39ef1ed6a71d42217d4f3` |

The first and corrected switch receipts live under
`evidence/native-h2c-transport-7ac2ad436847-trial/` and
`evidence/native-h2c-transport-7ac2ad436847-trial-v2/` respectively. The
corrected transport driver receipts live under
`evidence/transport-h2c-native-h2c-contrast-v2-7ac2ad436847/`.

Native 8084's most recent actual long-idle browser receipt remains the
qualified 983.7 ms miss. Its image loaded at 106.4 ms, with the 300 ms
deadline at 406.4 ms. Native startup completion was about 865.1 ms,
759 ms after image load, before the packed reader and authorized API.
Even hypothetical perfect scheduling at document start cannot recover
the required margin. The earlier 394.8 ms combined PHP natural near-expiry
miss and 130 ms warm-origin median retain their actual scope. No small
supported Layers change has been established to make full origin startup
and exact visible canvas meet 300 ms in this native long-idle condition.

## Independently approved Linux-local reader comparison

The owner approved a separate comparison on the existing maintained
8083 C-drive Linux-local reference, using the same reviewed 7ac runtime
package as 8084. Its previous f1b0e3fd95d2 installation, existing image
and synthetic evidence are historical records. The upgrade is confined
to the existing wiki, named `layers-reference-8083-data` volume and
loopback-published port. The initial reference records identified benchmark
page 4/revision 267. The existing post-benchmark witness and read-only
current check identified its later current revision 298. Preserve that
current revision and its exact prior slot/source history, original page
3/revision 4 and stable page 6/revision 9, with exact source,
PDF, slots, migrations, users and queues. Use its existing reviewed
operator HTTP policy, version-specific test configuration and normal
MediaWiki maintenance after an exact verified backup. 8080 remains the
main integration and 8084 remains the separate native Windows reference.

The approved browser comparison uses one temporary test-only Linux
Playwright runner from the official version-matched browser image. It
shares the existing 8083 container network namespace under Docker's
normal `container:` mode, without a new wiki, extra web port, production
account, Docker socket or mounted wiki data. The browser retains the
canonical `http://localhost:8083` URL and Host. Chromium's scoped host
mapping maps only that origin to the existing port 80 guest loopback.
The transport guard requires actual CDP peer IP and port evidence for
the Linux socket and verifies the API site identity and exact saved
source, page and revision. The original visible-canvas pixel and both
navigation and image-to-paint metrics remain applicable. Each sample
launches a fresh browser context, with no saved browser state or cache.
The first post-upgrade fresh visit, warm-origin fresh visits and a true
extended-idle visit are measured separately with actual response cache
headers and origin state. No startup requests are made during natural
idle. The separate existing Linux-local reference is an independent
qualification of the exact runtime under a production-like path; it
does not replace the native Windows 8084 acceptance gate.

[Official Playwright test images](https://playwright.dev/docs/docker),
[Docker container network-stack sharing](https://docs.docker.com/engine/network)
and [Chromium host mapping rules](https://chromium.googlesource.com/chromium/src/+/main/net/base/host_mapping_rules.h).

### Exact maintained 8083 upgrade and first-process handoff

The initial offline expanded-witness check stopped before any change when
it incorrectly required the immediate predecessor of current benchmark
revision 298 to be revision 267. The existing post-benchmark history
identifies immediate predecessor 297, with the raw restored content at
revision 267 preserved. The corrected check independently compared both
267 and 298 slots and verified their exact equality, and the previous
f1b0 runtime/package file modes, source and PDF. The setup correction
was retained; no prior revision was restored or otherwise mutated.

The exact successor archive and image built, the existing synthetic
volume was consistently backed up and only the existing reference service
was updated. Backup archive 822,894 bytes, SHA-256
`600f6498261223c48f18dac4ac7c39c53594a4c47767f823a3c285e6fb29840b`
passed SQLite integrity. New image
`sha256:fa6168080ba99afdad721b4dde82ae7a158d32892eebb8374ce53852a46c3f92`
contains the exact 3,199-file reviewed archive. Previous image
`sha256:69255c7ddf111f6b2d2644ce6008a50613770dd67c990c1e315c02a1c0ab1385`
remains available. The approved API-close/static Keep-Alive local recipe
SHA-256 `20072ec9e19b0d956c06b65c6298289ab7d74eadf9d9dd1cd07c9ba41f0143d6`
was unchanged, and actual protocol controls passed. Other existing wiki
services were unchanged. Schema update, link refresh, search reindex,
root/API/Special:Version, package file bytes/modes, security markers,
page revision migration and job queue checks passed.

The fixed page 3/revision 4 contains 100 layers and the same generated
image SHA-256 as native 8084,
`e781efc184a7b3bcf547a996d086879054146186f18b6b6fdc5ec5ff9dffaf9e`.
Page 4/revision 298 and retained 267 both exact slots matched. Stable
page 6/revision 9, its image/PDF source and synthetic accounts/groups
remained exact. A final explicit restart of only the same container
and named volume yielded the verified process start at
`2026-12-30T02:36:21.935656222Z`. The last actual HTTP controls before
restart were the identity API and the static MediaWiki SVG protocol
check. No HTTP or startup request followed the restart before the
direct guest benchmark handoff. The only permitted pre-navigation
request for the first actual browser visit was the direct guest
siteinfo identity check.

The installed Linux web-SAPI evidence confirms APCu 96 MB with actual
`APCUBagOStuff`, OPcache 256 MB with 60-second timestamp validation
enabled, and 375 registered native modules with minification enabled.
The earlier pre-restart OPcache report had ample free capacity and no
full-cache state. The CLI-only empty accelerator cache is expected
outside the web SAPI and is not a disabled live web cache. There is no
admitted shared HTTP cache in the maintained 8083 Apache recipe.

Private release receipts under
`testing/layers-reference-8083/release-7ac2ad436847/` include:

| Receipt | SHA-256 |
| --- | --- |
| `backup-receipt.json` | `3cc1a2c70164233bd8e4eac23227204495305531338ecdc8be6e08be5b374515` |
| `expanded-successor-post-witness.json` | `87d51395d58ca058e8d62683c8446199a53577d453fd16dac5b98e9a685859ff` |
| `cold-process-handoff.json` | `cc5f4e34013a13e045939671fb9bd992f7be34bb9d2fc7d097d8a99aa1e6db5a` |

The official pulled Playwright image `mcr.microsoft.com/playwright:v1.58.2-noble`
was pinned to `sha256:6446946a1d9fd62d9ae501312a2d76a43ee688542b21622056a372959b65d63d`,
Linux/amd64 Ubuntu 24.04, with matching Chromium revision 1208 (145.0.7632.6)
and verified local Playwright package lock hashes. The image cache is
approximately 3.38 GB. The browser runner is dedicated transient
development tooling and is separate from the maintained wiki release.

### Direct guest fresh-browser qualification before natural idle

The single non-root Linux browser runner used the exact approved
existing wiki network namespace, with read-only root filesystem and
only its staged review input mounted. No wiki volume, host socket or
additional port was mounted or published. The staged driver preserved
the exact pinned native-reader `observePaint` implementation and
same-origin read-only CDP guard. Additional checks proved actual image
source bytes, exact 100 saved layers, page/revision 3/4, canonical
`localhost:8083` authority and the actual Linux peer socket `127.0.0.1:80`
for document, media, startup, reader script and authorized API responses.
Samples used fresh full Chromium profiles and normal browser caching.
These are independent exact-pixel diagnostic measurements using the
unchanged 300 ms gate. The standard Windows benchmark harness was not
run as a Linux score because the canonical origin requires the test-only
direct socket mapping and separate Node identity request.

The first post-restart process visit measured 1,997.3 ms from image load
to correct visible canvas. All exact source/role/request/paint guards
passed. The source image loaded at 632.1 ms after navigation, but native
startup did not finish until 2,130.8 ms. Its first-request TTFB alone
was 1,505.7 ms. The exact reader pack then finished at 2,486.8 ms and
authorized API at 2,576.6 ms. Correct paint occurred at 2,629.4 ms.
Thus the native cold-process startup alone exceeded the 300 ms
image-relative gate before Layers could initialize its reader. The
first cold-process result remains a substantive miss on the direct
Linux origin as well as Windows.

Five successive entirely fresh browser profiles on the warm process
painted within the unchanged gate, with complete exact parity and zero
guard or page errors:

| Fresh-client warm-origin sample | Image-to-correct-paint |
| --- | ---: |
| 1 | 248.7 ms |
| 2 | 242.5 ms |
| 3 | 245.6 ms |
| 4 | 236.7 ms |
| 5 | 271.6 ms |
| Median | 245.6 ms |

The five warm medians from navigation showed image load at 73.7 ms,
startup complete at 155.4 ms, reader pack complete at 225.9 ms,
authorized API complete at 290.3 ms and actual correct canvas at
321.7 ms. The startup median TTFB was 80.6 ms and initial pack
median TTFB 56 ms. Every direct guest startup response retained the
native public 300-second freshness and 60-second stale-while-revalidate
directive. No shared HTTP cache `Age` or `X-Cache` was observed and
no result came from disk or service-worker cache. Each fresh profile
closed before the next sample, and no request was made during the
subsequent true 361-second quiet period.

### Genuine long-idle direct guest visit

The driver then held a 361.100-second quiet period with no live browser
or HTTP requests. Native startup age was 361.836 seconds before the
fresh site's identity GET. The first actual fresh-browser navigation
after that natural idle period rendered the exact 100-layer visible
canvas in **554.9 ms after image load**. The complete direct socket,
exact source, page/revision, authorization and request guards passed,
and no browser page error occurred. The 300 ms gate was missed by
254.9 ms. All seven independent sample guards passed, with two timing
misses (first cold process and first long-idle visit). The runner
returned the explicit failed overall timing gate rather than altering
the threshold or excluding genuine first visits.

| Direct Linux-local 8083 condition | Actual image-to-paint | 300 ms |
| --- | ---: | --- |
| First fresh browser after process restart | 1,997.3 ms | Fail |
| Five fresh browsers, recently used origin | 236.7–271.6 ms (median 245.6) | All pass |
| First fresh browser after real 361-second idle | 554.9 ms | Fail |

The genuine long-idle miss with an actual Linux socket bypassing Windows
forwarding demonstrates that the Windows transport path cannot fully
explain this latency. Native ResourceLoader origin startup and initial
module generation remain part of the performance investigation.

The idle image loaded at 102.9 ms from navigation, native startup
finished at 362.9 ms (TTFB 263.2), reader pack finished at 540.1 ms
(TTFB 159.9), authorized API at 617.1 ms and correct paint at
657.8 ms. The deadline was 402.9 ms. The reader pack already finished
137.2 ms beyond it, before the authorized read completed. These are
actual measurements of separate native origin stages; the 361-second
idle result is outside the native public freshness and grace period.

The private runner admission SHA-256 is
`ddd5f50c5a6b300e08a2e4c2205c59d22bc7740155e0c78c7c23f667c43f89cc`.
The complete browser comparison receipt SHA-256 is
`6d0ab06069a5310298c72192a656bfe701334b6fd897ea3a62ed7ce6bbefd449`,
with full event stream SHA-256
`66dba770085050973dee26fe882acfb49d73b2e1fe246972cfb9166ca650c1b9`,
under `testing/layers-reference-8083/linux-browser-7ac2ad436847/`.

### Direct Linux guest response and independent TCP controls

After every browser timing sample, the same already-admitted temporary
runner was used for bounded direct guest HTTP/1.1 controls. Its first
offline native reference generation stopped before network requests
because MediaWiki's noninteractive maintenance `eval` input reader
accepts a bounded line, while the reference expression exceeded that
line size. The correction used the exact existing operator's environment
base64/short-eval wrapper, keeping the independent module calculation
unchanged. The failed receipt SHA-256
`e03b692b7188dcffedf1b5147b42e0d0701da6445d739cf4cfa579403ee0f793`
was retained. The corrected CLI reference passed before the Node
HTTP probe began.

The exact guest-installed source produced the prior 772,586-byte
decoded body SHA-256 `ab69b052931ab35a4cd236883e48b9906621711408342845c229fc581383155f`
and 2,226-byte native warm control. The Linux-native gzip entity was
211,279 bytes, SHA-256
`e025bed1ec7bf53fd9acc30c636aefd379f1367b3aac1e030d7dbcf53cb69108`.
This differs in encoded digest from the Windows gzip witness while
matching the independently generated Linux encoding and exact decoded
bytes. Both codings passed gzip integrity where appropriate, JavaScript
syntax, content framing, direct loopback tuple and the same persistent
socket or lawful fresh-close lifecycle. There were no cache hits,
redirects, hidden retries or raw response body artifacts.

| Linux direct HTTP/1.1 | Exact verified | Delivery interval |
| --- | ---: | ---: |
| Persistent identity | 2/2 | 12.645–13.759 ms |
| Persistent gzip | 2/2 | 37.194–53.533 ms |
| Fresh-close identity | 6/6 | 9.736–11.997 ms |
| Fresh-close gzip | 6/6 | 36.348–39.523 ms |

All 16 guest HTTP controls completed and all 12 fresh socket-close
events reported `hadError=false`. Independent native Linux Node TCP
pair controls outside HTTP also completed exact synthetic 211,822-byte
and 773,105-byte single write/half-close exchanges, with client FIN
at 4.410 and 2.376 ms respectively and the same bounded two-second
sender linger. The ephemeral loopback listener closed before data
transfer and no listening socket or extra published port remained.
The Linux controls use the Node socket API; they provide independent
byte/FIN and loopback lifecycle evidence without claiming equivalence
to the earlier Windows SIO_TCP_INFO measurements. IPv6 transport
was outside this guest contrast.

The results are finite evidence of reliable direct Linux guest
delivery for these exact workloads, unlike the independently reproduced
Windows-native fresh-close tail/FIN loss. They do not assign causation
to any Windows or network-security driver. Linux native origin-stage
timing remains separately measured and still exceeds the 300 ms gate
in the two tested cold conditions.

Private direct control evidence under
`tmp/cold-target-20261229/linux-guest-transport-7ac2ad436847-post-browser-v2/`
contains the independent native reference SHA-256
`648a8b7d3fc2f9e3fbb7c1d9236148c6b5c988d7427d6a628afd9edb15d08161`,
guest transport results SHA-256
`25de72338e8ebf62bec78256e3022c08c0fc5205e9d5b9ff7faf2810551bc3de`
and final receipt SHA-256
`8f6403f8244dd02e924b5b9790a6013423d96046d44f04664e4197fa6839f3d6`.
The same exact wiki and runner container IDs, image IDs and network
namespace were verified unchanged before and after the controls.

The exact approved temporary browser runner was then removed and
verified absent. The wiki container, process PID/start, image and
named data volume were unchanged. The exact official browser image
was retained as reviewed test tooling for repeat qualification. The
private `runner-cleanup.json` receipt SHA-256 is
`64897ca3c8ac291c95e15d43d73fe12a736fa3837ae1cb6b0f60395c3f49da4b`.

The independent final read-only verifier passed all ten groups, including
all 3,199 runtime package paths/modes/digests, exact private configuration,
three fixed fixtures and source/PDF, retained benchmark slots, accounts,
root/API/Special:Version, authorized private exact-version read, existing
HTTP denial boundaries, exact public PDFJS asset, API-close and static
Keep-Alive protocol, migration and zero jobs. The same wiki image,
container and process remained active and other local wiki services were
unchanged. No new ResourceLoader startup request, file mutation or
maintenance migration was performed in this final verification. The
private `post-independent-linux-comparison-witness.json` SHA-256
`a6790aa98aff5369fe76f75a2b9f01c9ab1050d95d3fce6f23898e5544a12d35`
is under `testing/layers-reference-8083/release-7ac2ad436847/`.

## Disposition

**OPS-2/4.** The owner declined the Norton support case and no case
was opened. The independent raw-Windows reproduction and observed
TLS substitute remain documented. Native 8084 h2c showed a successful
finite HTTP/2 stream-lifecycle contrast, with contemporaneous fresh
HTTP/1.1 failures. Direct guest Linux HTTP/1.1 and two independent raw
TCP controls passed all exact checks. The Windows raw transport defect
and exact direct browser TLS remain unresolved. The original 8084 HTTP
service, package and cache, fixtures, settings and queues were restored
and independently verified. The final private native witness
`USERPROFILE/LayersReference8084/evidence/release-7ac2ad436847-h2c-transport-r192-witness.json`
SHA-256 `dc036a42a284a40eacf1ea5aa715a8c069e8bc2c8532f3582e8467449745e359`
indexes the two switches, driver results and owner's support disposition.

**PERF-0/2.** The independent Linux path meets the unchanged threshold
on all five recently used origin visits, but both genuine cold conditions
miss it. Native startup and packed script origin generation are the
measured bottlenecks before Layers completes its authorized read. The
native 8084 gate also remains open. A supported PHP second-level opcode
file cache may reduce same-release restart cost with normal timestamp and
checksum validation and a private exact-build cache, following ordinary
recorded traffic that populates it. This is a distinct restart-condition
candidate and would need separate owner approval, source/cache checks and
measurement. It cannot establish the empty-file-cache first-deployment
result or the already running, genuinely idle origin result by itself.
[PHP OPcache file cache documentation](https://www.php.net/manual/en/opcache.configuration.php).

**SEC-2, DATA-1.** The maintained 8083 exact successor remains current
with its verified original fixtures and scoped HTTP policy. The only
temporary browser runner was removed, with its reviewed image retained
for repeat qualification. The main 8080 integration update is
documentation-only and preserves the exact runtime, active acceptance
fixtures and prior saved data. No protection setting, TLS verification,
source validation, scoring threshold, or user-facing Layers feature was
relaxed in either comparison.

The [Linux opcode disk-cache qualification](LINUX_OPCODE_DISK_CACHE_QUALIFICATION_2026_12_30.md) records the owner-approved reversible same-release restart comparison.
