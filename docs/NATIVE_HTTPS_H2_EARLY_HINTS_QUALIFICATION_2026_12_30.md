# Native 8084 HTTPS/HTTP2 and Early Hints qualification

December 30, 2026 (UTC) · **PERF-0/2, OPS-2/4, SEC-2, DATA-1.**

The owner approved a reversible production-style HTTPS/HTTP2 and 103 Early
Hints trial on the existing isolated `localhost:8084` reference following
the [IPv4 adaptive execution qualification](NATIVE_IPV4_ADAPTIVE_READER_QUALIFICATION_2026_12_29.md).
The requested goals were the 300 ms correct-visible-canvas reader gate
after true ResourceLoader startup expiry and reliable native delivery.
The trial stopped at a newly identified certificate substitution on the
local transport path. The original HTTP service was restored before the
follow-up reader and root checks. The naturally expired reader remains
outside the target.

The exact reference is MediaWiki 1.45.3, Apache 2.4.72 Win64/APR 1.7.6,
PHP 8.3.38 TS and the reviewed Layers runtime
`7ac2ad436847892db634ac5638662db8239fb132` (3,199 files, archive SHA-256
`020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`).
The synthetic original page 3/revision 4 and benchmark page 4/revision
192, exact saved sources and both empty queues stayed in scope.

## Trial preparation and matched ordinary HTTP observation

The exact installed Chromium 145.0.7632.6 browser was selected in a new
disposable full browser profile. The diagnostic reused the pinned native
pixel-probe method and normal same-origin, read-only browser guard with
the same 1,920 × 1,080 viewport. It recorded image load, actual matching
canvas pixel and complete navigation timings, ResourceLoader request
timings, and individual network failures. The browser had no existing
site cookies or cache. A separate site identity GET was the only
pre-navigation HTTP request. No warmup request to startup was made.

The pre-switch ordinary HTTP navigation was naturally long idle, with
browser-coding startup metadata aged 19,405.705 seconds. The correct
pixel appeared 1,990.6 ms after the image (image 130.2 ms, paint 2,120.8 ms
from navigation). Startup was a real native `REVALIDATE`. The diagnostic
failed its newly added document-classification assertion because it
recognized only `/index.php?title=…` and did not classify MediaWiki's
canonical redirected `/index.php/Layers_NVMe_reference_performance`.
The actual observed paint, network rows and fixture/cache witnesses were
retained. The failed guard prevents treating that sample as a qualified
comparison. The separate corrected driver validated the API-advertised
article path and pinned page/revision, preserving the original scoring
interval and request admission.

### Certificate and exact server staging

The native installed OpenSSL generated a temporary RSA CA and a five-day
server leaf with TLS server-authentication EKU and exact `localhost`,
`127.0.0.1` and `::1` SANs. Offline signature, hostname and IP verification
passed. The exact public DER fingerprints were:

| Certificate | SHA-256 |
| --- | --- |
| Temporary CA | `0bf9e52fa2d2adc22bf2dbc76ac6e3f277536158bc79ab8fcf1f40a4082a0cf4` |
| Configured server leaf | `040b7ec5aab3198b67bdd46ba5d3572c8ae9ceb09ad1d136329073f9ff41688c` |

The owner-approved profile-local trust boundary was established using
Chromium's actual Certificate Manager, with a native file chooser and
the Installed by you / Trusted Certificates interface. One exact CA DER
row with trusted metadata was independently verified in the closed
profile's `Default/ServerCertificate` database. The template contained
zero HTTP history rows and zero cookies. The exact CA was absent from
both Windows CurrentUser and LocalMachine root stores before and after
import. The fresh clone contained the same certificate database and no
browser history/cookies. No system trust store or existing browser profile
was modified. [Chrome certificate management and trust documentation](https://chromium.googlesource.com/chromium/src/+/main/net/data/ssl/chrome_root_store/faq.md).

Three native Apache configurations passed `httpd -t` before live use:

| Staged configuration | SHA-256 |
| --- | --- |
| HTTPS origin-only, all ResourceLoader responses no-store | `7d54b0666eeb5b55df97f7800a873cd1542dd597b1246292329fa386ac8bb5d7` |
| HTTPS finite HTTP/2 cache, hints off | `d3e82ed55ff5235eae77282cb115930b04e3ba9d57bb4fb6d3a87681b9d7b3d2` |
| Same finite HTTP/2 cache, exact canonical 103 hint | `2998593db70e7e80a153bb1bab5e6668b1b946a55390caf8acfb3bd60b1c2ba3` |

The private native `data/LocalSettings.php` candidate changed only the two
server URL values to HTTPS. Its digest was
`ba14bc5dfd30c1cbf45ecde73fddde22d5f0c72b8b25d269896e0b5c381f0e4b`.
The public `www/LocalSettings.php` stub was unchanged. Native CLI
ResourceLoader resolution with that exact candidate derived the three
new HTTPS versioned pack query hashes `19qoi` (reader), `1g604` (form),
and `1834h` (authenticated reader). The existing HTTP hashes cannot be
assumed reusable when site configuration includes the server URL.
The six finite routes and two exact encoding variants would use a new
private cache namespace, with original public 300-second freshness and
30-day versioned lifetimes, full authorization processing and private,
API, media, wrong-query, explicit bypass and authorization guards.
These were staged, without admitting any origin responses.

The hint candidate disabled server push and scoped the exact public
English/Vector startup script to the known canonical synthetic GET,
empty query, localhost:8084, HTTPS/HTTP2 and no cookie or authorization.
The off/on arms were designed to measure both genuine extended-idle
startup and a first 301-second naturally expired visit, fresh isolated
profiles, unchanged canvas and navigation timings and a genuine single
startup prefetch before final document headers. Actual HTTPS scheme,
protocol, authorization, response parity and trusted certificate checks
were prerequisites. [Apache mod_http2](https://httpd.apache.org/docs/2.4/mod/mod_http2.html),
[browser Early Hints guidance](https://developer.chrome.com/docs/web-platform/early-hints).

## Native TLS admission failed at the host filtering boundary

Only the HTTPS **origin-only** configuration was installed. The exact
Layers package, source, slots, fixture state, queues and original HTTP
cache were independently checked. The proposed HTTPS cache directory
was empty and all origin ResourceLoader responses had no-store admission.
The negative empty Chromium profile correctly rejected the TLS connection.
The positive profile containing the correct CA also received
`ERR_CERT_AUTHORITY_INVALID`, before a real HTTP response. Both test
profiles closed. The existing restricted synthetic actor HTTPS role
preflight then stopped at its identity/login connection (`URLError`),
with zero public route requests and no new admitted cache entries.

The independent direct native OpenSSL diagnostic used the exact temporary
CA, localhost hostname verification, TLS certificate verification and
ALPN `h2`, with explicit IPv4 and IPv6 loopback endpoints. Both produced
the same different peer certificate. The client-facing connection
negotiated TLS 1.3 and ALPN `h2`, then reported verification code 20,
unable to get local issuer certificate, and exit 1. No HTTP request was
sent by either handshake.

| Direct loopback endpoint | Presented leaf SHA-256 (DER) | Verify result |
| --- | --- | --- |
| `127.0.0.1:8084` | `93fe3011dfd0d981086a355493945437315e1e143f3854cb057fb69d8cb8e037` | Code 20, fail |
| `[::1]:8084` | `93fe3011dfd0d981086a355493945437315e1e143f3854cb057fb69d8cb8e037` | Code 20, fail |

The presented certificate subject was `CN=localhost`. Its issuer was
`OU=generated by Norton Antivirus for untrusted server certificates,
O=Norton Web/Mail Shield, CN=Norton Web/Mail Shield Untrusted Root`.
Independent Node HTTP2 identity verification using the exact CA failed
`UNABLE_TO_VERIFY_LEAF_SIGNATURE`. The presented leaf differs from the
independently verified configured server leaf. The client-side ALPN
observation therefore cannot establish direct browser-to-origin HTTP/2.
The same mismatch accounts for the failed browser-local CA trust check.

This is direct evidence of TLS interception by the installed host
filtering path. Read-only vendor inventory found Norton 360
26.11.11250.2785, NortonSvc/NortonUI 26.11.11250.0, running Gen Digital
network security driver `nllNetHub.sys` 26.12.1051.0, stream filter
`nllStm.sys` 26.11.1040.0, and WFP redirect driver `nllRdr2.sys`
26.12.1051.0 (service `nllRdr`). Norton documents HTTPS inspection and
the use of a locally trusted issuer for encrypted traffic.
[Norton Safe Web certificate guidance](https://support.norton.com/sp/en/us/home/current/solutions/v2025030513084015).

The independently reproduced raw Windows TCP data-tail/FIN reset is a
separate established transport defect. The current TLS interception
identifies a concrete host filter to investigate. Causation between
that filter and the raw reset has yet to be established. Norton documents
website scan exclusions and a separate HTTPS scanning control, but the
published wording does not establish scheme+host+port scope or a guarantee
that certificate replacement is avoided for an excluded origin.
[Website exclusions](https://support.norton.com/sp/en/gb/norton-360/current/solutions/v20240108181826513)
and [Safe Web settings](https://support.norton.com/sp/en/gb/norton-360/current/solutions/v20240108181736579).

The approved reversible trial stopped at this admission failure. No
Norton product, protection or trust setting was changed, no untrusted
certificate was accepted, and no raw data or credentials were sent to an
external service. The proposed cache off/on variants were never installed;
the HTTPS cache remained empty. No 103 client timing, qualified HTTPS
reader paint or matched HTTP2 transport reliability result exists. A
different browser with another isolated certificate store would still be
presented with the substituted certificate. No additional browser was
downloaded or installed.

## Exact original reference restoration and follow-up reader

The original Apache/PHP and private MediaWiki settings were restored:

| Restored file | SHA-256 |
| --- | --- |
| Native Apache `httpd.conf` | `7bc5a8cb745fd2c0a3a59997d9ab67350900bf38b04f1f5250c4dcf6040b337b` |
| Native PHP `php.ini` | `69df201f4644cff58c1d394ac4d853cd60c079d80f7761d07b5c4d6312227d06` |
| Private native `data/LocalSettings.php` | `b22603098e29bdcd9de8c6c43c4bb5bbe7b1d47d880bfb0ecddb8195547c5121` |
| Public `www/LocalSettings.php` stub | `6d3638e867c2b5e73046c4cf54455c5962094ae9193410c5f9868148d11ebdc8` |

The first restored ordinary HTTP root/API check reached the correct root
and API, then reproduced the existing fresh-close TCP reset while reading
Special:Version (`WinError 10054`). This failed control is retained.
The separately identified HTTP/1.1 persistent gzip verification returned
the correct root redirect, canonical root, API and Special:Version with
completed page history migration. The original cache had its existing
30 paths and 12 admitted bodies; the separate HTTPS cache was empty.
The complete native package and fixed source/slots/fixtures and both
queues passed the restoration guards.

The corrected full-Chromium diagnostic then measured the first ordinary
HTTP visit after extended idle on the restored process. It used a unique
empty profile and the same exact synthetic pixel target and normal cache
policy. The browser-coding startup metadata was genuinely 915.987 seconds
old (616.502 seconds after stored expiry). The existing startup response
was `REVALIDATE`, `W/"nslt4"`, HTTP/1.1 status 200 with the exact 12,284-byte
gzip content and native `public, max-age=300, s-maxage=300,
stale-while-revalidate=60` policy. It was neither a browser disk-cache
result nor a service worker response. The complete pinned reader and
single startup and authorized reader API counts passed, no page or request
guard errors occurred, the existing Layer actions / View full size control
and one authored reader text group were present, inline module ready and
on-demand full viewer still deferred. The correctly painted canvas was
983.7 ms after image load (image 106.4 ms, correct paint 1,090.1 ms from
navigation). The 300 ms gate remains missed by 683.7 ms.

| Existing ordinary HTTP diagnostic | Image-to-paint | Acceptance |
| --- | ---: | --- |
| Full-Chromium long-idle baseline before TLS switch | 1,990.6 ms | Document-classifier guard failed, observed timing retained |
| Corrected long-idle visit after restored HTTP service | 983.7 ms | Exact guards passed, 300 ms target failed |
| Earlier combined PHP trial, first natural 301-second expiry | 394.8 ms | Target failed, candidate settings restored |
| Earlier fresh-client/warm-origin independent median | 130 ms | Qualified only in that origin state |

The ordinary HTTP observations have different process and origin-cache
conditions. They cannot establish a benefit from the blocked HTTPS or
Early Hints candidate. The existing reader benchmark and actual visible
paint deadline remain applicable.

## Evidence, disposition and support follow-up

Private diagnostic receipts under the isolated native operator root
`USERPROFILE/LayersReference8084/operator/https-h2-trial-20261229/`
include:

| Receipt | SHA-256 |
| --- | --- |
| `staged-config.json` | `8d52b28f8813bdd14c893cd460c47a95336470775cace8926c8a8ceff24f3d0c` |
| `certificate-receipt.json` | `6b95ffdbdbe2ae22203d3ea9937b6524f49f967a9e0167da9803a5a2f258a812` |
| `direct-openssl-handshake-diagnostic.json` | `66588a54b8489248d2b828d745523d3fee76167bf60b1de7be08334ba1a61ec8` |
| `https-h2-origin-preflight.json` | `67ffd6bb649a03fbfb78dcbc220baa62ab10ab984731df11272a12cc45d518df` |
| `restore-switch.json` | `27cab9dfe896018b8742d52b289114dc0152092ecbe1563502f21da5b5f38bdc` |
| `http-restored-root-check.json` | `ab13f01f9538df0a14ab5d135224cc5fd780863113fc1010a7c1101b883194de` |
| `disposable-profile-cleanup.json` | `2bc51d96bc2285519c4ad5cb8f09d78c7b4ec902692bf891bc1d5a1477008799` |

The private native `evidence/` directory holds both original HTTP browser
and witness pairs, including `https-h2-reader-http-baseline-long-idle-witness.json`
SHA-256 `07b05a522b32f10c44a954e1e89925c3e9cdf3a338bff5a5b36b45cde7f5bd1e`
and `https-h2-reader-http-restored-long-idle-witness.json`
SHA-256 `039809c8cfdcaf868072959a5253c16c5379f8d662fd74f02220058876c095ca`.
The attempted HTTPS browser trust, independent Node TLS rejection,
fresh-close restore failure and public certificate receipts are retained.

**OPS-2/4.** The Norton filtering observation is ready for a focused
vendor-supported local TLS and native socket investigation. A private
support request draft in `operator/https-h2-trial-20261229/NORTON_LOOPBACK_SUPPORT_DRAFT.md`
describes the exact installed versions, synthetic certificate and raw TCP
reproduction, and requests a supported, exact-origin solution and network
driver diagnostic. The responsible next action is a minimal technical
support case through [Norton Support](https://support.norton.com/sp/en/us/norton-360/1.0/solutions/v71088540),
subject to the owner's external-submission approval and any necessary
access. Do not launch the vendor automatic log-upload tool or supply
private settings, user data or private certificate keys. At the time of
this report, submission is pending; no case reference exists.

**PERF-0/2 and OPS-4.** No direct trusted-browser HTTPS comparison could
be qualified on this host. The original HTTP reference has a confirmed
cold-reader miss and independent fresh-close failure. The supported
MediaWiki and native cache authorization boundaries remain in force.
Continue the exact HTTPS/HTTP2 comparison when its genuine trust boundary
can be met. No adjusted scoring threshold or alternate unverified cache
policy is admitted.

**SEC-2, DATA-1.** Exact native package, original cache and saved fixtures
were verified restored. The six identified disposable profiles and two
generated private TLS key files were removed after verifying closed
processes, exact paths and the original HTTP restoration. Public certificates,
CSR and receipts were preserved. The trial CA was still absent from both
Windows root stores. The final independent native root/cache/source and
fixture evidence index is
`USERPROFILE/LayersReference8084/evidence/release-7ac2ad436847-https-h2-reader-r192-witness.json`.
The integration update is documentation-only, retaining the existing
main 8080 runtime and saved wiki contents.

The [cleartext HTTP/2 and Linux-local reader qualification](NATIVE_H2C_TRANSPORT_QUALIFICATION_2026_12_30.md) records the later owner direction declining Norton submission and the local comparisons.
