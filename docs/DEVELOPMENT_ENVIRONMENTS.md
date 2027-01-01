# Maintained development wikis

The project owner's October 25, 2026 direction is **one test wiki per target
MediaWiki version**. This organization advances Milestone 1 / OPS-2 / OPS-3.
It describes the local development setup, not an extension runtime requirement.

## Maintained supported 1.46 compatibility lane · owner direction December 31

**OPS-1–4, DATA-1/3, SEC-2/6, CARGO-4.** The owner approved one additional maintained synthetic compatibility wiki, [localhost:8085](http://localhost:8085/). It uses stock MediaWiki 1.46.6, PHP 8.3.38, MySQL 8.4.6, normal native Apache/PDF/SVG tools and the reviewed Layers candidate in a Linux-local immutable image. The wiki publishes only IPv4 loopback port 8085 and the database has no published port. All runtime and data volumes are Docker Linux-local C:-backed storage. Operator files and protected receipts are under `LOCAL_MEDIAWIKI_ROOT/testing/layers-compat-8085/`. `compose.yml` uses its own `layers-compat-8085` project, `image.env` records the reviewed image, and the four dedicated volumes retain database, configuration, images and database secrets. Fresh synthetic credentials remain in protected configuration storage. Preserve all volumes and earlier upgrade evidence. Start or stop this maintained lane through its own combined Compose configuration and exact project name. Deploy a later reviewed package only after its backup/update/verification procedure. Its native compatibility test tables and repository remain isolated from the installed fixture. The existing 8080, 8081, 8082, 8083 and 8084 roles and data are preserved. See the [supported upgrade qualification](V2_TEMPLATE_EXPANSION_AND_SUPPORTED_UPGRADE_2026_12_31.md).

## Native C-drive reference lane · owner direction December 29

**PERF-0/2/5, OPS-2/4.** The owner approved a native Windows reference
environment without Docker at [localhost:8084](http://localhost:8084/).
Its separate maintained local root is
`USERPROFILE/LayersReference8084`; the native Apache, PHP, source
files, SQLite database, cache and logs are all on C:. Preserve the
main 8080 integration; 8081 and 8082 keep their current compatibility
roles and the existing 8083 remains a retained comparison installation.

The native service uses Apache 2.4.72 Win64, PHP 8.3.38 TS, APCu 5.2.0,
OPcache and SQLite 3.54.1, with verified signed MediaWiki 1.45.3 for the
same-core comparison and an exact reviewed Layers package. Start and
stop the isolated hidden-console Apache with its local operator
tools in the reference root. The native launch checks exact process
ownership of both loopback listeners at port 8084. This is local
development infrastructure, independent of Layers runtime architecture.
No global web server, PHP configuration, security setting or other wiki
service is modified. The validated native-only public ResourceLoader
cache is finite, exact and private to this native process. Its existing
`lang=en` and `skin=vector` startup script and shared Vector/VisualEditor
core stylesheet retain the original admission. The cold-reader target
qualification adds the exact form-bearing history stylesheet and three
exact versioned reader/form/authenticated-watch JavaScript batches
after separate native anonymous/restricted origin parity and protocol admission. The four
new keys require explicit HTTP/1.1 `Connection: keep-alive`. Other raw
queries, private/API/media, authorization/range and explicit or implicit
closing requests bypass them. The raw URL and two admitted gzip
encodings must match. Preserve native public freshness: the three
unversioned startup/stylesheet routes use 300 seconds. The three exact
versioned script URLs advertise the native 30-day public lifetime. The
actual HIT age above 300 confirmed that the local Apache 300-second
directive does not override those explicit native response headers.
The observed three public
packs fit the reviewed 180 KiB object ceiling, and prior startup/core
stylesheet checks retain their 64 KiB ceiling. Exact admitted body,
cache inventory, fixture and natural expiry witnesses live in the private
native evidence directory. Rotate cache generation and independently
re-admit the exact URLs and origin content after a runtime/site-module
version change. Preserve previous namespaces and failed trial receipts.
The native Apache socket settings remain at their original defaults.
Two isolated settings failed to eliminate fresh-close resets and were
restored. The native history observer logs only tagged public module
requests and the reader observer logs numeric timing of the exact
authenticated public pack. Additional `mod_reqtimeout` verbosity is
observational.
See the [native cold-reader target qualification](COLD_READER_TARGET_QUALIFICATION_2026_12_29.md)
and the earlier [on-demand viewer qualification](ON_DEMAND_VIEWER_QUALIFICATION_2026_12_29.md).
The [expired-startup and fresh-close follow-up](NATIVE_EXPIRED_STARTUP_TRANSPORT_QUALIFICATION_2026_12_29.md)
adds true natural startup expiry measurements and scoped native transport
and PHP path-cache controls. Preserve the original 120-second PHP path TTL
and Apache socket/flush settings after the deliberately failed candidate
browser and transport trials. The private aggregate instrumentation was
removed from active configuration. Apache byte accounting matched complete
responses and exposed a failed client-delivery boundary; it remains
diagnostic evidence. Keep all package, cache, configuration and fixture
witnesses with the exact native operator guide. The 300 ms threshold on
the first naturally expired startup visit and native fresh-close reliability
remain open.
The [Windows TCP and startup optimization qualification](NATIVE_WINDOWS_TRANSPORT_STARTUP_QUALIFICATION_2026_12_29.md)
independently reproduced the native close failure with connected synthetic
loopback sockets and measured both-end TCP retransmission/close state.
No Layers runtime change is justified by the transport evidence. The
native CDB and PHP OPcache validation experiments preserved exact source
version and prior public cache policies; the PHP settings and temporary
observer configurations were restored. The first naturally expired
startup visit remains above the 300 ms reader target. Preserve the
private operator support reproduction and all failed trial evidence.
The [IPv4 MTU and combined native reader qualification](NATIVE_IPV4_MTU_READER_QUALIFICATION_2026_12_29.md)
records the owner-approved one-shot active-only MTU test and exact
restoration. A normal negotiated MSS still reproduced the independent
Windows TCP tail/FIN loss. Do not treat the failed MTU candidate as a
standing host configuration change. The combined local PHP frequency
and path-TTL candidate missed the actual natural-expiry reader target;
the original 120-second path and 60-second opcode-validation settings
were restored, with the exact public cache admission intact. The focused
Packet Monitor guard preserved the prior trace/filter state and no packet
capture or audit configuration was changed.
The [IPv4 adaptive execution and reader qualification](NATIVE_IPV4_ADAPTIVE_READER_QUALIFICATION_2026_12_29.md)
records the owner-approved active-only execution-mode contrast, the
reproduced independent Windows TCP failure and full restoration of the
original inline configuration. Preserve the independent reproducer and
the private native receipts. The original Apache/PHP and finite public
cache configuration remains current. The first naturally expired
reader remains above its target. A production HTTP/2 Early Hints
comparison requires its own trusted local protocol qualification and
explicit approval before changing the existing HTTP reference.
The [HTTPS/HTTP2 and Early Hints qualification](NATIVE_HTTPS_H2_EARLY_HINTS_QUALIFICATION_2026_12_30.md)
records the owner-approved temporary origin-only configuration and
direct loopback TLS certificate substitution by Norton Web/Mail Shield.
The exact CA rejected that peer on both address families, stopping
HTTPS cache and timing admission. All original native HTTP/PHP/settings,
cache, fixtures and queues were verified restored. Profile-local trust
and generated keys were cleaned up, and protections and system trust
remained unchanged. The corrected post-restore long-idle reader measured
983.7 ms. Preserve the focused private vendor support and diagnostic
evidence. Any future direct HTTPS trial requires genuine exact-server
certificate validation and the existing unmodified performance gates.
The [cleartext HTTP/2 and Linux-local reader qualification](NATIVE_H2C_TRANSPORT_QUALIFICATION_2026_12_30.md)
records the later owner direction declining a Norton case. The exact
temporary h2c transport contrast completed 12/12 fresh H2 sessions while
fresh HTTP/1.1 repeated two identical missing-tail resets. Preserve the
existing normal HTTP/1.x Apache and finite public cache configuration,
verified restored. No Norton or Windows security setting changed and
native 8084 browser TLS and true long-idle reader gates remain open.
Start/stop through the exact native operator scripts. Use file-backed
subprocess output when invoking the Windows launcher so the native
Apache descendants cannot keep a caller's capture pipe open. Keep
source archives, settings, data, sessions, logs, temporary files,
private fixture credentials, receipts and local launcher tools outside
the served `www` tree.

The native benchmark reads the exact original synthetic page 3/revision
4 and uses a separate restricted-actor current synthetic owner page 4.
Admit the exact native `layers_reference_8084` identity and verified
package/content receipt, with empty script path and native migration.
The maintained native reader admission is explicitly read-only, and the
writable benchmark requires its independent reference flag, exact
localhost base, package, synthetic owner, parent and complete saved
slots. The retained 8083 guard remains independent. Preserve every
timing and cold-origin/fresh-client distinction at the unchanged
charter thresholds. Restricted actor credentials and operator artefacts
are local and must stay in the native root outside `www`.

For installation, data, measured results, exact runtime and open
qualification boundaries, see the
[native C-drive reference report](NATIVE_C_REFERENCE_QUALIFICATION_2026_12_29.md).

## Main wiki Linux-native runtime · owner direction December 30

**PERF-0/2, OPS-2/4, SEC-2, DATA-1.** Keep Docker and use 8083 as the
representative Linux performance reference. The main 8080 extension
runtime occupies the C:-backed Linux named volume
`mediawiki_layers_8080_extensions_c`. The owner approved this workflow
after the matched Windows-bind trial. The F: editable Git checkout and
C: integration worktree remain the development source. The existing core
1.45.3, site data, images, base URL, port bindings and separate version
services remain in place. The pre-existing diagnostic log is mounted
outside the served root.

- Work in the designated integration worktree on
  `codex/v2-cargo-optional`; keep the F: checkout on
  `codex/8080-current` and preserve unrelated local changes.
  Commit reviewed changes to trigger the existing local integration
  hooks. Uncommitted edits require integration before they become live.
- Retain the existing combined Compose configuration. The 8080
  volume is external and explicitly labeled for the main wiki.
  Do not swap it for a different volume or restore the older Windows
  source mount for a routine test. The 8082 candidate installation
  remains an image-based compatibility lane.
- The private publisher verifies the exact active volume, site and
  commit. It builds and independently checks a complete reviewed public
  package, native version metadata and local HTTP guard, stages it
  inside the approved volume, uses the existing wiki edit lock, briefly
  stops only the exact 8080 web container and switches its complete
  Layers package. The F: integration branch advances only after actual
  native package and identity verification. It then performs its
  existing schema, link, search and job maintenance, verifies the root
  API and version page, confirms private-path denial, and retains the
  checked receipts. The other extension roots are a verified local
  snapshot; any future change to them needs a separately reviewed
  update.
- Preserve the original F: files and backups. The publisher's
  Linux-runtime backup generation uses the distinct
  `before-<source8>-linux-volume` suffix. The private previous package
  is retained through maintenance. If interrupted, inspect the
  publisher's exact transaction receipt, edit-lock state and
  `linux-volume-pending.json` before retrying. A same-SHA retry can
  complete verified pending maintenance and cleanup. Review a retained
  pre-maintenance edit lock and exact rollback receipt before removing
  it. Never restore a database dump over newer user data or prune the
  volume.
- Verify actual private-path denial using uniquely named temporary harmless files.
  Immediately remove the canaries and recheck the exact package. The served
  package contains no development Git tree, private
  acceptance output or private log. Retain the existing F: guards as
  well. The deployed `gitinfo.json` is the native MediaWiki version
  source and is checked against the integration commit and date.

See [the release and runtime qualification](V2_RELEASE_AND_8080_LINUX_RUNTIME_2026_12_30.md)
for the measured comparison, migration and actual publication results.

## Main wiki supported core and PHP · December 30

**SEC-6/7, DATA-1–3, OPS-1–4.** Owner-approved 8080 now uses the official
MediaWiki 1.47.2 LTS Apache base with PHP 8.3.38. The existing Compose
main service retains its original database, uploads, settings and ports.
The owner approved restoring MediaWiki's default native Parsoid article
parser on December 31. The verified temporary compatibility override was
removed, the main service alone restarted and standard schema, links,
search and jobs maintenance passed. Default articles now render using
Parsoid 0.24.3.0 with existing source and layer controls. The activation
preserved all saved data and 7,515 media files. See the [activation and
complex-context qualification](V2_PARSOID_COMPLEX_CONTEXTS_AND_NATIVE_ACTIVATION_2026_12_31.md) for current evidence and remaining
release gates. Use explicit legacy parser selection only in isolated
compatibility tests.
The publisher verifies the supported version, web SAPI and the new
C:-backed `mediawiki_layers_8080_extensions_c_147` extension code volume.
Keep the old image, old extension volume and pre-core backup for recovery.
The 8081, 8082, 8083 and 8084 lanes retain their original roles.
The [qualification record](V2_MEDIAWIKI_147_QUALIFICATION_2026_12_30.md) gives the exact install evidence.

## Main wiki Page Forms dependency · December 30

**SEC-2/6, DATA-1, OPS-1–4.** The owner-approved 8080 dependency is
Page Forms 6.2.1. Its verified native Linux package replaces the incompatible
6.0.3 tree on the existing extension volume. The original dependency, database
and media are backed up. The root API, named form GET, Special:Version,
main Layers package, maintenance and data inventories passed verification.
See [the installation record](V2_PAGEFORMS_621_8080_INSTALLATION_2026_12_30.md). The optional dependency update
uses the existing local deployment protection and requires no Layers runtime
backend or core source change.

## Main wiki update check

**December 16, 2026 · OPS-1/2/3/4.** The owner tests the latest Layers
build at [the main wiki](http://localhost:8080/). A test under a separate
path can pass while that wiki still serves older files. Always check the
root site. Preserve other test versions, private guards and owner edits.

1. Identify the full commit of the active integration build. The current
   development source is `codex/v2-cargo-optional`. Verify the release
   package for that commit. Keep the editable F: checkout on its dedicated
   local branch `codex/8080-current` and verify the exact published Linux-local
   runtime. A change of branch or worktree needs an explicit publisher handoff.
2. In the owner's configured integration worktree, local post-commit
   and post-merge hooks invoke the private publisher. Its scripts live
   in `testing/layers-8080` under the local MediaWiki project, outside
   the extension. They are test tools only. From that project directory
   run `python testing/layers-8080/update.py` to retry. Git can finish
   a commit even when its hook fails. Check the result independently.
3. Preserve backups before deployment. Run MediaWiki's schema updater,
   refresh links, drain jobs, run the Layers search reindex and drain
   jobs again. Check each exit status. A completed page-history migration
   stays complete. Do not repeat a content migration as routine maintenance.
   If the flag is absent, follow [the upgrade guide](UPGRADING.md) first.
4. Run `python testing/layers-8080/verify.py`. Require zero mismatches
   against the commit inside the running wiki, matching full Git and API
   IDs, matching [Special:Version](http://localhost:8080/index.php?title=Special:Version),
   a completed maintenance record and an empty queue. The manifest version
   alone can be shared by multiple builds.
   From the Layers checkout, run `python scripts/verify-resourceloader-syntax.py`
   against the live root as well. This checks the default-minified JavaScript response for every
   registered script module with Node, catching defects introduced by the
   installed MediaWiki minifier. A source-only lint or debug-mode check does
   not exercise that path.
   For changed reader or editor modules, exercise the actual installed
   ResourceLoader initialization and affected entry point in a guarded
   browser. Check module readiness, expected rendering and page errors;
   retain the browser execution receipt with the maintenance evidence.
5. If any check fails, keep the logs, investigate and retry. Do not
   overwrite unrelated edits, mark a failed run current or switch the
   main wiki back to older code after testing.

The project owner approved the four existing synthetic Layers reporting
templates on the main 8080 test wiki remaining in place after backup.
Their shared results may become stale or empty. This exception is local
to that fixture. The [shared report hold](SHARED_REPORT_UPGRADE.md) still
applies elsewhere. Ordinary Cargo fields and galleries remain supported.

## 8080 local PHP cache capacity · December 28

**PERF-0/2, OPS-2/4.** An aggregate Apache web-SAPI probe showed that the stock
128 MiB OPcache was full, the interned-string buffer was exhausted and APCu
was experiencing evictions. A verified host-only operator ini adds cache
capacity to the existing 8080 service alone: OPcache 256 MiB, 32 MiB interned
strings, 16,000 accelerated files and APCu 96 MiB. It preserves PHP timestamp
validation, MediaWiki settings, database-backed session storage, core version,
source and media mounts. Use the normal combined Compose configuration.
The restore copy of the prior override, backup and timing receipts are in
`testing/layers-8080/cache-tuning-20261228/` outside the extension's served
paths. Keep these local operator files out of Layers release packages.
The larger capacity is effective in the running web SAPI. Warm ResourceLoader
startup still exhibits the host-mounted source version-hash cost. See the
[December 28 startup and accessibility review](STARTUP_ACCESSIBILITY_REVIEW_2026_12_28.md)
for measurements, scope and remaining gates.

## Approved local NVMe reference lane · December 28

**PERF-0/2, OPS-2/4.** After controlled same-file tests separated the host-mount
metadata overhead from native storage access, the owner approved one
maintained loopback `localhost:8083`, C:-backed reference MediaWiki 1.45.3 wiki, with
synthetic data only. Use ordinary MediaWiki mechanisms and production-like
caching on Linux-local source and data, a reviewed exact package and the
same guarded native 100-layer fixture contract. Verify actual disk placement
and exact file/data identities before recording a reference result. Keep the
main direct-mounted 8080 and the two existing compatibility/legacy wikis
intact. No full database clone, production account or real user content is
admitted into this test installation. Docker serves exclusively as the local
test environment. The final root identity, package and timing receipts belong
in the [startup review](STARTUP_ACCESSIBILITY_REVIEW_2026_12_28.md).

**December 30 · PERF-0/2, OPS-2/4, SEC-2, DATA-1.** The owner approved an
independent Linux-local browser comparison using the existing 8083 wiki,
named data volume and loopback port. It uses the same reviewed exact
Layers runtime `7ac2ad436847892db634ac5638662db8239fb132` as the native
Windows reference (3,199 files, archive SHA-256
`020576f0ba1a50d59d4111cc1013a37d11cba37d2f8c7e35b975573d3569453a`).
The maintained successor image `layers-dev/mediawiki:1.45.3-reference-7ac2ad436847`
has SHA-256
`fa6168080ba99afdad721b4dde82ae7a158d32892eebb8374ce53852a46c3f92`.
The existing approved local API-close and static Keep-Alive policy is
retained. Preserve current synthetic benchmark page 4/revision 298
(its restored slot content corresponds to the earlier revision 267),
original page 3/revision 4 and stable page 6/revision 9 and their
source/slots/PDF. The separate temporary Linux Playwright runner is
test-only tooling sharing the existing container's network namespace,
without a new wiki, port, runtime dependency or wiki data mount.
The direct guest original reader p3/r4 diagnostic verified actual
127.0.0.1:80 socket and localhost:8083 Host and exact paint in all
seven visits. Five warm-origin fresh browsers met 300 ms, median
245.6 ms; first post-restart origin measured 1,997.3 ms and first
genuine 361-second idle visit 554.9 ms, both misses. Preserve both
conditions and the private exact receipts. The native Windows
8084 300 ms gate remains independently open.
All 16 direct guest HTTP/1.1 controls and both independent raw TCP
half-close checks passed. Exact post-comparison package, configuration,
fixtures, root/API/Version, HTTP guards and queues were verified. The
temporary runner was removed, and the pinned official Playwright image
remains available as local test tooling.
The [Linux opcode disk-cache qualification](LINUX_OPCODE_DISK_CACHE_QUALIFICATION_2026_12_30.md)
records a temporary exact-generation private second-level OPcache
experiment with normal timestamp/checksum validation and the existing
8083 source, volume, package and policy. The actual empty-cache visit
measured 1,835.2 ms and its retained-cache first restart 825.4 ms;
five warm-origin fresh profiles passed (median 255.4 ms). Preserve the
independent first natural idle 771.6 ms timing miss and all eight exact
guards. Actual web SAPI confirmed candidate settings, timestamp/checksum
validation and active 120s realpath TTL. The temporary private directory,
INI and sequential runners were removed and the original exact 8083
configuration, package, fixtures, queues and policy verified restored.

December 30 owner-approved guarded [combined cache qualification](LINUX_COMBINED_CACHE_QUALIFICATION_2026_12_30.md):
same exact 8083 7ac image, named data volume and package, with the
private PHP opcode disk cache, six independently qualified exact public
ResourceLoader routes (two encoding variants) and immutable-source
TTL600 realpath setting. All native version/freshness, authorization,
timestamp60 and checksum guards remained active. The separate origin,
role, 12-body physical cache, 97 bypass and 18 force-reload controls
passed. New private measured generations yielded 820.5 ms empty A,
126.6 ms retained-valid B, five warm fresh visits median111.5 ms, and
1,401.5 ms after genuine 361-second idle. Startup native revalidation
TTFB1,268.8 ms remained the bottleneck; exact versioned pack was a
2.7 ms HIT. All eight actual correctness guards passed. The candidate
was removed and original Apache/PHP module/INI/configuration, package,
source, accounts, fixtures, HTTP guard/protocol and migration/queue state
verified restored. The scored cold-reader gate and separate native 8084
transport defect remain open. No change to other wiki lanes.

December 30 owner-directed [Linux-like reference and startup qualification](STARTUP_REVALIDATION_TRANSPORT_QUALIFICATION_2026_12_30.md):
the desired environment is a conventional modern Linux Apache/MediaWiki
server. Verified WSL default cache eviction occurred twice during actual
idle. The owner approved the minimal user-profile `.wslconfig` setting
`[experimental] autoMemoryReclaim=disabled`, VM restart and retention
conditional on improved measured performance and verification. All six
running services and three previously stopped container identities,
images, mounts and states, 8080 current runtime/data and other wiki
identities/policies passed post-restart. WSL boot changed and new idle
window contained zero cache-drop events or counter increments. The
identical combined same-process actual idle browser improved from
366.9 to 173.5 ms (300 ms pass), with a median of 117.45 ms across six
warm visits and an initially empty visit at 806.4 ms. Temporary
Apache/PHP settings and artifacts were removed and the exact original
reference restored. The retained WSL setting improves Linux test fidelity.
The ordinary first fresh visit missed at 711.5 ms, five warm visits
passed (214.6 ms median), and genuine native expiry passed at
**208.5 ms** without temporary response or opcode caching. The no-Docker
8084 expired result of 558.3 ms and warm median of 234.0 ms, plus the
independent Windows TCP fault, remain separately documented. Qualify
representative Linux performance on 8083, retaining
8080 current integration and 8084 as an independent Windows reference.
Record first-process, fresh-client warm-origin and genuine native-expiry
conditions distinctly. WSL settings are local development infrastructure.

December 30 [Linux cold-origin and deployment readiness qualification](LINUX_COLD_START_READINESS_QUALIFICATION_2026_12_30.md):
retained Linux-local 8083 normal Apache/PHP settings and no WSL
cache purge. The unprepared first-origin reader remains a timing
miss (711.5 ms prior ordinary, 789.8 ms separate instrumented).
Native cold CSS generation consumed 668.5 ms CPU and the reader
pack 335.7 ms CPU with zero opcode misses. All profiled requests
had zero block inputs and major faults. The original settings and
exact source/fixture/role checks passed after diagnostic removal.
Use the existing native deployment readiness procedure to validate
the current exact public startup, representative core stylesheet and
versioned reader pack once and repeat once before a distinct
first-ready fresh-browser qualification. Derive current public
versions rather than hardcode a previous release's tokens. Record
the real first native generation and full readiness time, never
prime a browser or private data. The measured native public loop
was 1.78 seconds, and first-ready fresh reader235.8 ms and five
following fresh clients214.2 ms median passed, plus genuine idle
216.6 ms. All seven actual browser timing and correctness gates passed.
Preserve the unprepared process score separately. No new runtime or
cache configuration retained. Owner authorized a separate owner-test
administrator/Layers edit/admin account after all measurements;
identity and login verified, prior synthetic benchmark identities and
data preserved, native rights-log performer created and queue drained.
Keep the owner's private credential outside the served checkout,
and use the new account baseline in future qualifications while
preserving the previous benchmark actors and the owner's own content.

The preceding December 29 reference was installed as
`layers-dev/mediawiki:1.45.3-reference-28dd1ea33a62`, image SHA-256
`03eee5ee46c5bd57fdfd3e6d6226cb60fd5f0233b1be0c0aa1b36c7a914fc756`.
Its exact 3,191-file Layers package has SHA-256
`f852aeb2ecf74228f55a79881e3775083c9deb14a41c5674464045e840d2b5e6`.
The scoped local reference Apache recipe supports persistent connections for
static/core routes and closes only API responses, using the native directive
`SetEnvIf Request_URI "^/api\.php$" nokeepalive` in the existing private
operator configuration. The verified final image bakes this exact candidate
recipe (`20072ec9e19b0d956c06b65c6298289ab7d74eadf9d9dd1cd07c9ba41f0143d6`).
Exact native HTTP/1.1 API `Connection: close` and static `Connection: Keep-Alive`
controls were independently verified before and after final full/native
benchmarks. The verified candidate recipe is retained in the existing local operator
configuration with its original exact-byte backup and final persistence
receipt. The normal exact-final image is preserved as a prepared local
rollback; its package and volume admission remain identical. This is a
specific development-host transport mitigation for the maintained 8083 lane;
production Apache/MediaWiki deployment guidance and Layers runtime use the
supported MediaWiki architecture.
Both the code filesystem and persistent `layers-reference-8083-data` volume
reside in the existing Linux Docker data VHD on C:. The service listens only
on `127.0.0.1:8083`. It uses native SQLite, APCu, OPcache, bundled Vector and
the same native core version as 8080. The reference wiki initially contained
three pages, four revisions, one generated image and two test/core users.
The broader December 28 qualification adds a
separate synthetic benchmark owner and actor and a stable reader/media
owner with an image, slide, and generated three-page PDF. The original
page 3/revision 4 fixture remains independently verified. See the
[screen-reader and broader workload qualification](SCREEN_READER_PERFORMANCE_QUALIFICATION_2026_12_28.md).
The reference configuration and database reside in `/data`, outside the
web document root. The separate private Compose definition and verification
receipts are under `testing/layers-reference-8083/`, with individual
release-specific evidence directories.
The d037 and 8df67 measured performance and package receipts remain in their own
release directories. The 8df67 native 100-layer image reference passed
all five 300 ms scored visits (238.0 ms median); d037 previously achieved
266.6 ms. Both measurements used the exact native fixture and unchanged
shipped benchmark. The preceding 9a9fff exact native reference again passed
all five scored visits (241.5 ms median), and the broader full native
workload passed PERF-1–6 with PERF-7's existing Beta limitation. The preceding
71464f exact native reference passed all five scored contexts (242.1 ms median).
The final broader workload passes PERF-1/3/4/6 and matched native PERF-5;
its 329 ms first image paint fails the all-run PERF-2 threshold. All four
warm image visits pass. The earlier exact 28dd1ea reference with the scoped
local operator policy passed all five broad image visits (50.9–273.7 ms),
all five fresh original reader contexts (235.1 ms median) and actual browser
Save (263.51–274.34 ms). All native origin times meet PERF-5; repeated
pre-origin delays were absent in two narrow policy benchmarks. The rejected
renderer-group cold miss, global connection-close reader regressions and
unresolved physical connection mechanism remain recorded. The December 29 follow-up localized the reproduced normal-policy stall to
an incomplete guest TCP handshake across the Windows Docker published-port
connection, before Apache receives the first HTTP request. No recorded
listener overflow or specific supported vendor-version repair was found;
the narrow local API policy remains in place. The
separate diagnostic transport outlier and phase timing evidence are in the
[broader qualification report](SCREEN_READER_PERFORMANCE_QUALIFICATION_2026_12_28.md).

For subsequent approved reference updates, build an independently verified
local image from the current integration package, make and check a synthetic
data backup, recreate only the reference service with its existing named
volume and loopback port, then run native schema, links, search and job
maintenance. Verify package bytes and modes, fixture identity, root API,
Special:Version, HTTP guards and empty queues. Run the maintained native
reader benchmark serially in fresh browser contexts with its exact fixture
and an idle host. Record first-visit and warm results separately, together
with the installed package and the actual cache settings.

The full writable performance workload uses the designated synthetic
`Layers browser acceptance` owner only. Preserve the original native image
and stable media owners. Before each run, verify the installed package from
its local operator receipt, make a consistent backup of the synthetic
reference, and read the exact current benchmark parent and both slots. Use
the restricted synthetic benchmark actor, an explicit `reference8083`
configuration, the verified site ID, owner, page ID, current revision ID,
full source commit, package SHA-256 and Layers manifest version. Keep this
private configuration outside the served extension. The relevant keys are
`reference8083`, `base`, `wikiId`, `owner`, `pageId`, `revisionId`, `commit`,
`packageSha256`, `layersVersion` and the private synthetic actor login.
Set `LAYERS_ORIGIN_TIMING_TAG` only for a separately instrumented native
origin-duration capture. The test must check
the actual site identity and migration before login, and the expected
owner and complete slots before any publication. Re-read the exact restored
baseline and the independent original/stable fixture witnesses on completion.
Record native origin Save/history durations separately from browser timings.

## Native ResourceLoader deployment readiness · December 29

On the retained representative 8083 Linux reference, the
[December 30 native readiness qualification](LINUX_COLD_START_READINESS_QUALIFICATION_2026_12_30.md)
uses only three current exact anonymous public ResourceLoader routes
actually requested by a representative reader: the unversioned
startup manifest, representative core stylesheet and its versioned
reader script pack. Derive the current routes and versions from the
reviewed installed MediaWiki release and actual representative
browser profile. Make one ordinary native GET to each in that order,
then exactly one repeat and validate current status, representation,
normal public expiry, source/version consistency and script/style
content. Record the first response costs and total readiness time.
Begin the separate fresh-client qualification only after readiness
passes. The first browser must be a new independent profile with no
private request or artificial browser cache preparation. Keep first
genuinely empty origin and actual native expiry scores independently
recorded. The existing all-module live syntax verifier remains a
release verification step outside the scoped first-ready benchmark.

## Version layout

| Purpose | Local URL | Core version currently installed | Layers source |
| --- | --- | --- | --- |
| Primary development and owner testing | <http://localhost:8080> | 1.47.2 LTS | The C:-backed Linux-native runtime, published from the active Layers integration build; original database and uploads retained. |
| Local synthetic performance reference | <http://localhost:8083> | 1.45.3 | Verified installed integration package on C:-backed Linux-local storage. |
| Compatibility and release-installation testing | <http://localhost:8082> | 1.44.6 | A reviewed public candidate installed on the service's local filesystem; no working-checkout mount. |
| Older-build testing | <http://localhost:8081> | 1.43.6 | The existing separate legacy extension checkout. |

The 8080 lane follows the latest target version through deliberate core updates;
the table records the installed version, not an assertion about the newest
upstream release. The page-history candidate requires MediaWiki 1.44 or newer.
The 1.43 wiki remains available for older Layers builds. The 1.44 test wiki
also enables its bundled Minerva skin for `useskin=minerva` checks; default
Vector remains. [Phone viewer results](PHONE_VIEWER_ACCEPTANCE.md) distinguish
passed checks from the remaining physical-device acceptance.

The existing local Compose project manages the version services. Each wiki keeps
its own settings and uploads outside the Layers repository. The retained 1.44
wiki reuses its existing database and upload data; consolidation does not create
another fresh wiki. Main-wiki settings and the 1.43 setup stay in place.

The owner approved the installed-candidate arrangement on October 27, 2026.
It retains the same 1.44 wiki, database, uploads, accounts, URL and port. Only its
web service was recreated from the same core/base with the public candidate
installed. General catch-all developer logging is disabled for release testing;
explicit channel/error configuration is preserved. The 8080 and 8081 services and
both existing database services were not restarted or replaced.

The local Compose release override keeps this arrangement persistent. Use the
normal combined Compose configuration; passing only the base file explicitly
would bypass the override and restore the earlier working-folder mount. Keep
the private override/settings out of the public extension package. The same
generic [HTTP guard](DEVELOPMENT_HTTP_GUARD.htaccess) protects the test image;
the extension itself acquires no Docker dependency.

The November 23 application checkpoint on the maintained 1.44.6 wiki
qualifies `8a962fe0`. All 2,975 package files matched the installed bytes and
permissions. The HTTP guard and prior images are retained.
See the [1.8 acceptance record](RELEASE_1_8_ACCEPTANCE.md).

On December 27, 2026, the owner approved installing the reviewed local
Layers 2.0 candidate on this maintained 1.44.6 lane for compatibility
qualification. The observed prior image is `layers-dev/mediawiki:1.44.6-layers-0c2c6b0e`.
Verify the public-file archive from the selected commit, record backups and a
before-receipt, install it in the existing image's filesystem, then use the
combined Compose configuration to recreate only `mediawiki-144`. Preserve its
database, original uploads, accounts, settings, local HTTP guard and other
service identities. Compare the installation to the exact archive with hashes
and run native Cargo-free checks. The installed candidate's qualification
receipt identifies the integration commit, since the public-file archive has
no Git history. The separate 8080 publisher continues its normal verification.

## Work on the maintained wikis

- Use the appropriate version URL and record which version a result covers.
  Verify the main runtime after each integration build. The 8082 lane remains on its installed candidate: rebuild and install
  a reviewed public-only candidate before claiming changed code passed on 1.44.
  A saved copy in a task directory is not the active extension. Candidate inputs
  must exclude private settings, data, credentials, captures and private Git history;
  pre-publication test candidates must use an explicitly reviewed file allowlist.
- Use the version's existing test accounts and configuration. Keep credentials,
  uploaded files, database exports, logs and local browser captures off GitHub
  and out of release artifacts. Never copy the main wiki's live settings into a
  test packet to make a test run.
- Run [native regressions](NATIVE_REGRESSION_TESTING.md) through MediaWiki's
  isolated test tables and dedicated temporary repositories/logs. Regular
  synthetic fixtures do not need another installed wiki, container or port.
  Avoid concurrent runs against the same test resources.
- Ask the owner before an exceptional test needs another complete installation,
  database clone or web port. Upgrade/destructive tests require an explicit
  recovery plan; do not change the owner's shared test content silently.
- Reuse the maintained services for HTTP/browser acceptance and bounded cache or
  restart checks. Coordinate any interruption of a wiki the owner is using.

## Browser acceptance configuration

`tests/e2e/fixtures.js` reads the file named by `LAYERS_ACCEPTANCE_CONFIG`.
This is a private operator file, not a file supplied by the extension. Keep one
configuration per maintained wiki, outside served checkouts and version control.
The maintained Windows primary-wiki location is
`%LOCALAPPDATA%\Layers\acceptance\mediawiki-145.json`. Other environments may use
any private path supplied through the environment variable.

The file has this shape; the account and password below are placeholders:

```json
{
  "base": "http://localhost:8080",
  "username": "dedicated-test-editor",
  "password": "store-the-real-password-only-in-this-private-file"
}
```

Use the wiki's dedicated test editor and only the rights required by the selected
synthetic fixtures. Do not put credentials in commands, reports or packages.
For example, PowerShell can select the existing configuration and list tests
without editing wiki content:

```powershell
$env:LAYERS_ACCEPTANCE_CONFIG = Join-Path $env:LOCALAPPDATA 'Layers\acceptance\mediawiki-145.json'
npx playwright test --list
```

Individual native browser suites require explicitly provisioned synthetic owners
and may need additional fixture variables documented in their headers. Review
that scope before running them; ordinary saved pages are not write-test fixtures.
The legacy `%TEMP%\layers-original-session.json` lookup is a fallback, not the
maintained configuration location. Keep 8080 primary tests and 8082 installed
compatibility tests identified separately.

## Private working material and HTTP access

The owner approved private-LAN access to the existing primary wiki on November
20 for physical phone/tablet testing. Its operator configuration retains the
localhost binding and adds the private interface only. Request hosts are
allowlisted so MediaWiki generates URLs for the origin being used; unknown hosts
are refused. Existing media-handler tools were preserved when only the web
service was recreated. Reader/editor and harmless private-path checks pass on
both origins, and the checked page revisions and slot hashes are unchanged.
This local configuration and any private environment checkpoint image are not
extension artifacts or deployment dependencies. Keep credentials and settings
outside public packages; preserve the existing HTTP guard when recreating the
test service. A successful check from this PC still needs a real device check.

A checkout mounted into a web server is a served directory, even when its files
are ignored by Git. Wiki read permissions do not automatically protect static
logs, local Markdown documents or development artifacts in that directory.
Production should use a clean extension package, with private settings, logs,
uploads and captures outside served source paths.

The original F: development checkout retains its **local-only root `.htaccess`**
guard, based on the [generic Apache example](DEVELOPMENT_HTTP_GUARD.htaccess).
It permits `resources/` and maintained synthetic `tests/fixtures/assets/`; other
checkout URLs are refused. ResourceLoader, wiki pages, APIs and REST delivery
remain core entry points outside this directory. No application help links
depend on the raw local documentation URLs. Read guides on GitHub or locally.

The example is opt-in development configuration, not a Layers runtime dependency
or an automatic deployment step. Check Apache `mod_rewrite`, override support
and required asset URLs before copying it to a checkout root. Without that
module the example fails closed. Other servers need their own equivalent
access policy; merely copying `.htaccess` to a server that ignores it protects
nothing. Never replace an existing operator configuration blindly.

The local guard is ignored through this repository's local Git exclude file,
with its existing contents preserved. It is not included in the published
extension. **Preserve the root guard**, along with the existing denial files
in `tmp/`, `acceptance/` and `.git/`, during cleanup. The installed 8080 Linux volume and reviewed 8082 image each retain their
verified root guard. The 8080 active diagnostic log remains at its original
host location, mounted outside the served document root after the December 30
relocation. Archived settings and historical evidence remain private.

Validate access with generated harmless canaries only. Do not download real
logs, settings, private documents or archives as a test. The recorded check
proves before/after denial on both supported-version ports, while viewer code,
stylesheet, font, PDF worker and synthetic image assets remain available.
All generated canaries and the temporary flat-file fixture are removed afterward.
This creates no additional wiki, database clone, container or web port.

## Opt-in PC editor accessibility checks

`tests/e2e/editor-accessibility.spec.js` uses the existing private
`LAYERS_ACCEPTANCE_CONFIG`. Also set `LAYERS_ACCESSIBILITY_OWNER` to an already
provisioned synthetic owning page beginning `Layers_`, and
`LAYERS_ACCESSIBILITY_SURFACE` to its exact saved surface ID. Optional
`LAYERS_ACCESSIBILITY_SKIN` accepts `vector-2022` (default) or `vector`.
Run the spec through the maintained Playwright CLI with `--project=chromium
--workers=1` and an output directory outside the served checkout.

After authentication its browser admits same-origin GET traffic only. It checks
keyboard traversal, dialogs, layer controls, rename cancellation and Undo/Redo;
PDFs additionally exercise all counter states and a deliberate contrast failure.
The slide journey tests Cancel/Discard of its own isolated local edits and
reopens the saved copy. It never invokes Save and compares every saved slot and
revision before/after. Preserve the JSON receipts/screenshots with private test
evidence. This is automated qualification, not a manual screen-reader pass.
The existing disposable CI editor job supplies its generated `MW_SERVER`/
`MW_USERNAME`/`MW_PASSWORD` environment instead of a private acceptance file and
runs both themes against `Layers_accessibility_ci`, separate from its other
editor fixture. Never run the CI seeder against a maintained wiki; it verifies
the expected disposable site identity before writing.

## Retired environments

The former task-specific wiki containers are retired. Their unique test data and
logs are retained locally outside the extension, and existing host evidence,
database volumes and images are preserved. They are historical records, not
additional maintained test targets. Do not restart old setup recipes as the
default way to continue a packet.

Removing every old local artifact is separate from keeping the active setup
small. Review retention and data ownership before deleting archives or volumes;
do not recreate the fleet while cleaning up its records. No private configuration
or test archive belongs in the published extension.
