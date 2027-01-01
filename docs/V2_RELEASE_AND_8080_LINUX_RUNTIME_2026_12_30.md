# Layers 2.0 release qualification and 8080 Linux-local runtime

December 30, 2026 · PERF-0/2, OPS-2/3/4, SEC-2/6/7, DATA-1, CARGO-4.

## Storage comparison and owner direction

The owner confirmed Docker remains the development environment and 8083
is the representative performance lane. Its Linux-local storage and
normal Linux cache behavior, with the explicit native deployment
readiness phase, passed the first fresh browser at 235.8 ms and the
361-second idle visit at 216.6 ms. The unprepared cold process
remains a distinct miss. See [the reference qualification](LINUX_COLD_START_READINESS_QUALIFICATION_2026_12_30.md).
The owner now has their own administrator test account on this wiki.

The 8080 database already occupies a Linux-native named Docker volume
on C:. Its Windows-mounted extension sources are a different storage
path. A read-only comparison used an identical 120-public-file,
4,504,757-byte historical JS/CSS sample, verified against the earlier
content digest, with the same PHP CLI image as 8080. Ten alternating
samples produced these medians with no forced cache drop.

| Operation | F: Windows bind | C: Windows bind |
| --- | ---: | ---: |
| File metadata | 213.473 ms | 229.270 ms |
| Content hashing | 696.530 ms | 737.881 ms |

The earlier same-file Linux-local contrast measured file metadata at
0.359 ms versus 276.492 ms through the F: bind and content hashing
0.590 ms versus 273.324 ms. These are filesystem diagnostics, not
browser paint measurements. Simply changing the Windows drive letter
did not improve this workload. Linux-native storage avoids the Windows
shared-filesystem path. Docker also supplies maintained version-specific
and isolated local environments while Layers remains MediaWiki-native.
See [Docker's WSL storage guidance](https://docs.docker.com/desktop/features/wsl/best-practices/).

The owner explicitly approved the Linux-native C:-backed 8080 runtime
with automatic integration updates. The agreed design retains the
editable F: Git repository and C: integration worktree, original
database and uploaded-file mounts, same core, same service and ports,
and compatibility environments. Uncommitted authoring changes require
an explicit integration update to become live. The existing private
Layers diagnostic log stays at its original host location, mounted
outside the served document root.

The exact pre-change backup at 99e3f366fe1acff90e476781ae586e13af31a99c
verified 2,019 runtime files, 7,515 original/archive media files,
all 77 database tables, the current root API and Special:Version,
the migration flag, maintenance record and empty job queue.

## Release gate repair

On the same baseline the PHP coding-standards checker reported 26
errors in ten files. Corrected PHPDoc and formatting only. All ten
files had identical executable PHP token sequences after removing
comments and whitespace. The corrected staged tree was
ffcc33b5c20e87e7e5d0624d267563e11edc9bd7.

| Qualification | Result |
| --- | --- |
| JavaScript full npm test gate | 380 suites, 20,478 tests passed, five pre-existing lint warnings |
| JavaScript coverage | 93.81% statements, 87.37% branches, 94.98% functions, 95.10% lines |
| PHP unit tests | 1,803 tests, 4,581 assertions passed |
| PHP parallel syntax check | 464 files passed |
| MediaWiki PHP coding standards | Zero errors, existing warnings retained |
| Asset, bundle budget and version checks | Passed |
| Executable PHP tokens | Identical in all ten corrected files |
| Linux minus-x on the exact clean staged Git tree | Passed |

The aggregate Windows PHP gate's final minus-x invocation failed
inside the vendor CLI's file MIME detection. The same stock tool on
the exact clean Git tree in an isolated Linux CLI passed. The source,
tool failure and successful Linux run are retained separately. No
Jest worker-shutdown warning appeared in the recorded corrected run.

Independent dependency advisory checks used current lockfiles.
The npm advisory service reported 16 moderate development-tool
advisories, zero high or critical, and zero advisories with
development dependencies omitted. The lockfile was preserved. The
Composer advisory request encountered certificate-issuer validation
errors on both native Windows and the Linux runner. An independent
authenticated HTTPS [OSV batch check](https://google.github.io/osv.dev/post-v1-querybatch/)
returned no advisory IDs for all 66 exact locked Packagist package
versions; all 66 are development dependencies. Composer's own audit
remains unverified. TLS validation remained enabled. This is a dated
dependency snapshot and a code-quality checkpoint, with the broader
source security and final release gates still open.

Private qualification logs and checksums are in the protected local
qualification directory, including the exact token comparison
(488b9258b1452a0a4cb3f65a2105a8ba14efc5cda7c307f65c2759db4810e2c0),
the Linux file mode check
(6ab0d71d2e7d01c6ab9437b2d8876188c1132020d61ebbbe02be5220f0b10f53),
and OSV result
(eb869bce53b498c5d10dca11770360d8f908ccd06b816481565dc2b02e82761a).

## SEC-7 shipped-asset review and reproducible PDF.js build

Mozilla's published advisories [CVE-2024-4367](https://github.com/mozilla/pdf.js/security/advisories/GHSA-wgrm-67xf-hhpq)
and [CVE-2026-16633](https://github.com/advisories/GHSA-hq66-cqwq-w95j)
cover versions through 4.1.392 and versions from 5.6.83 to before 6.2.108,
respectively. Neither range includes the shipped and locked 4.10.38.
The renderer also disables evaluation of untrusted PDFs. The lock
includes PDF.js as a regular dependency, so the npm runtime audit
covers it. Mozilla's current major release requires its own
compatibility and actual worker qualification.

Found a concrete reproducibility and private-path disclosure defect:
webpack embedded the build source's absolute file URL in exactly two
upstream Node-only canvas createRequire arguments. The supported
[webpack DefinePlugin](https://webpack.js.org/plugins/define-plugin/)
substitutes the runtime CommonJS filename. The vendor loader checks the
two exact upstream uses and the asset guard rejects absolute file URLs.
All other emitted API bytes remain identical. The main API now has
SHA-256 8fde8840b42c7fde22d08adc6509edb2dfb7128f0c33b2c2f858ffdf8a80640d;
the worker and upstream license remain byte-exact against the locked
package. Two physically distinct installed sources produced identical
403,503-byte API output. The nine focused Jest tests passed and the
static PDF budget remains 1,778.4 KB of 1,900 KB.

The independent inventory decoded all 106 WOFF2 files and their
internal font version metadata, reviewed 1,385 symbol SVGs and 2,817
emoji SVG strings, and found no scripts, event handlers, foreignObject,
external image references or animation. One ISO symbol contains three
embedded JPEG images. License and pinned asset hashes passed; the font
catalog lacks immutable per-file upstream revisions and the emoji
NOTICE records the original import revision was not retained. Keep
these provenance limitations and the exact installed PDF workflow
in the final SEC-7 review.

## Actual migration and performance result

The approved, one-existing-wiki cutover ultimately passed. The
initial safe staging found bundled version metadata that preserves a
trailing LF and an inactive untracked zero-byte Windows reserved-name
file. The source snapshot retained the exact native identities and
excluded only that unusable inactive file. The verified cutover also
recovered the original configuration and its exact access descriptor
after a Windows atomic replacement altered the ACL, then used an
in-place configuration write while only the read-locked 8080 web
container was stopped. A nonexistent-URL guard produced a false
rollback through MediaWiki's ordinary redirect. The final guard
uses real unique harmless canaries, removed in a checked finally
block, and checks the Apache document-root/alias boundary separately.
Each failed attempt retained its evidence and verified the same
original data and code before retrying.

The successful result (receipt SHA-256
7fc13342f26863196a3792336f097446d266311303e3b88f717ac47023aabb29)
installed the exact stable 99e3f366 package
632cc5463c64a8e4f560b4af408d960c090ad09c624f775c6b7e1e23b41cf069
as 3,210 public files plus three local guard/native identity files.
The complete Linux volume contained 53,615 checked files totaling
516,329,939 bytes across 16 extension roots and local metadata.
The same 18 extension API identities, native MediaWiki 1.45.3,
wiki ID, existing original LAN/loopback bindings, and other service
identities remained verified. No database or upload move was required.
All 7,515 originals/archive files represented the same retained
209,135,559 bytes and original media witness. Saved table witnesses
matched across page (196), revision (3,059), slot (5,845), content
(4,925), layer set (725), image (81), oldimage (6) and filearchive
(97) rows together with the established Cargo counts. The original
F: checkout, old exact backup and private log history are preserved.
The same log is writable by Apache at /var/log/layers.log, outside
the active document root and configured aliases. All six harmless
private/archival path probes returned 403. Native root API and
Special:Version, migration flag, search/maintenance receipt and
zero jobs passed. The edit lock was released.

With the exact stable commit on both sides, the same four ordinary
public gzip ResourceLoader startup GETs at the main root measured:

| Main 8080 startup TTFB | Previous Windows bind | Linux-local volume |
| --- | ---: | ---: |
| First observed request | 6,695.987 ms | 1,234.069 ms |
| Median of three following requests | 6,032.445 ms | 992.553 ms |

The repeat median fell 83.5%, a 6.08x speedup. All four responses in
each run were HTTP 200 JavaScript with the same native public
300-second freshness. The startup representation's ETag changed
during the verified storage relocation (gzip 13,084 to 13,085 bytes).
This is a same-route application response comparison after each
environment's normal verification, with neither a forced cache drop
nor a browser paint measurement. The remaining roughly one-second
startup still merits a main-wiki readiness check. Keep 8083 as the
representative performance lane and its exact reader scores separate.

## Reviewed combined candidate

The combined local release checkpoint is
c1fd4ddb1458e5e7c20e3bbefb30456776d3d728 (Layers 2.0.0-alpha.1), exact
Git tree f5e26c80d226020b397bc73060fe582cf5c4a0ae.
The independently recreated package contains 3,210 files and SHA-256
4de8994c462eb78d63db027a6d32bff7c1f865856e0583a490808f79de44ca64.
The full npm gate, repeated with the additional PDF.js regression,
passed 380 suites and 20,479 tests, with the unchanged 93.81%
statement coverage (87.37% branches, 94.98% functions, 95.10% lines),
zero lint errors and the same five pre-existing warnings. The
recorded run contains no Jest worker-shutdown warning. The PHP
executable code/tokens and qualified PHP tests remain the exact
earlier corrected PHP inputs, and the extra changes are the
deterministic vendor artifact, manifest, build scripts, test and
documentation. The reviewed package and asset gates pass.

The publisher's first live integration qualification exposed concrete
operator defects that the offline checks missed. A rollback-wrapper
name did not match the native swap contract, and the installed
Special:Version implementation caches extension metadata by manifest
path/core revision for 24 hours. Native API and complete source
verification had already seen the correct new version. The guarded
retries restored the exact same original package and saved data;
one retained the edit lock until its explicit exact recovery.
The local publisher now handles its native cache entry narrowly and
tests actual mounted private canaries, verifies both running original
port bindings, and retains the previous package and state witness
through maintenance.
The reviewed combined candidate was successfully published on the
existing Linux volume. Transaction receipt SHA-256
0f353679fa901e8f230890980d07e2fa60d94a40b18bee53dbfdd27fccb42257
confirmed full staged and actual package identity, 12 affected host
runtime files and cleanup only after success. The separate
before-99e3f366-linux-volume backup verified 2,019 source files,
7,515 source media files and 77 database tables, alongside the
preserved original bind backup. Actual schema, links, jobs, search and
final jobs maintenance all succeeded. Its receipt SHA-256 is
089c1fd1b42e7ea7b542ae318b815bb1767287f9e3c08c6de73885584a0da9ca.
Saved page, revision, slot, layer, image and reporting fixture counts
matched afterward. The full root API, native Special:Version, exact
3,213-file package/metadata, 2,019 runtime files, native commit date,
actual private-path denial and both running port bindings matched.
The wiki was unlocked and queue empty.
The live main ResourceLoader syntax verification passed 26/26
registered scripts. Actual public HTTP bodies for the new API
JavaScript and unchanged worker both matched their pinned SHA-256
and expected sizes (403,503 and 1,417,586 bytes), with HTTP 200.

## Maintained 1.44 compatibility lane

The candidate c1fd4ddb public package was independently rebuilt and
verified, then the existing 8082 MediaWiki 1.44.6 image was derived
offline from its exact previously reviewed installation as
sha256:2e6df0d038d8395178d2c6e9f7d71736fa929a3c43ba92def03d15f2fd1b7a9b.
A fresh 62-table SQL backup and retained/deleted media backup
(28 files) passed. The combined Compose override changed only
8082's reviewed candidate image reference, with the new 8080
runtime volume configuration retained. Actual installed bytes/modes,
private HTTP guard, schema update, links, search and drained jobs
passed; the original 1.44.6 wiki, data, settings, account/media
witnesses and other services were verified preserved. The mandatory native suite passed 99 cases and 2,579 assertions,
with zero skips, failures or errors. The independent verifier confirmed
all 97 required Cargo-free cases. Its isolated physical tables and
private guest-local temporary state were removed; corresponding
wiki data and identity witnesses matched.

The installed browser smoke passed the authorized annotated image
pixel and unannotated base, readiness of all three viewer modules,
four full-size viewers and Escape focus restoration, root API/Version
and all three private-path refusals. The dedicated actual PDF
qualification verified the 4.10.38 native worker handshake and 25
worker messages, then deliberately refused only its Worker
construction in an independent browser context. Native module
fallback loaded and produced identical decoded page raster,
overlay dimensions and relevant pixels. Page 2 was 1,600 by 3,200,
page 1 1,600 by 800. Both exact pinned static HTTP asset hashes
matched. The authorized PDF source response preserved HTTP 200,
private/no-store, nosniff, and absent range/validators.
The actual default-minified ResourceLoader check passed all 26
registered script modules on 8082.

The full dynamic, isolated MediaWiki 1.44.6 selection passed all
814 discovered/executed unique case IDs, with 796 passes and 18
skips matching the exact previous optional-Cargo skip inventory.
There were 12,094 assertions, zero failures, errors or warnings.
All 97 required Cargo-free cases were independently verified.
The run took 30 minutes 7.648 seconds in the maintained 8082
development environment. The previously observed host-temp failure
did not recur. All newly created isolated physical tables and
guest-local temporary resources were removed, and the maintained
wiki's saved-content, settings, media and other-service identity
witnesses were preserved.

## Remaining release work

The exact candidate's 8080 publication is local. The final release
still requires the broader source security review, complete native
and browser supported-version coverage, physical devices, final
performance and upgrade/restore qualification and owner acceptance
under the charter. Retain the independent 8084 Windows transport
diagnostic as an environment boundary; the owner selected Docker
and 8083 for representative Linux testing. Do not infer the final
300 ms empty-process or physical-device gate from the startup
comparison. Production and public release are separate.
The updated documentation and version checks also pass on the
integration worktree (301 maintained/policy documents, 53 historical
records; exact mirrors and references). The release-version consistency
check is green for the alpha manifest and its associated version notes.
The branch-specific public release check remains part of the final
release gate. The combined code checkpoint changed no tracked file
mode relative to its predecessor.

## Focused installed MediaWiki 1.45 native regression

The current c1fd4ddb installed 8080 package on MediaWiki 1.45.3,
PHP 8.3.31 and PHPUnit 9.6.36 passed 29 selected tests, 234
assertions, with no failures, skips or errors. This run used
existing exact public test dependencies in its own private
guest-local temporary directory and native isolated physical
MediaWiki tables. No source/core/vendor/settings or public
fixture changes were required.

| Native class | Cases | Assertions |
| --- | ---: | ---: |
| Isolation guard | 2 | 15 |
| LegacyArchivedSourceSuppression | 2 | 17 |
| LegacyDeferredEmbedSecurity | 8 | 90 |
| LegacyPdfExportAuthorization | 4 | 30 |
| LegacyPdfExportCompleteness | 10 | 38 |
| PageOwnedCargoStore selected projection/security cases | 3 | 44 |

Fourteen guarded repository witnesses remained within the exact
private guest directory. Saved page, revision, slot, layer, image
and Cargo counts and high-water marks before and after matched.
All 7,515 original/archive media file content hashes matched the same
inventory digest f89872984b6ff072406f5c8578da3ef2f9d1a479b65288400b7bee625e2f0771.
The full physical table-name list matched the original 86 tables;
the nine preexisting historical unittest Cargo table schema and row
digest witnesses were preserved individually, while all newly
created standard isolation tables and private guest temporary files
were removed. The API rechecked the exact unlocked current commit.
The stock Linux minus-x also passed on the exact installed
public package. This complements the Cargo-absent 1.44 qualification
and advances SEC-2/6, DATA-1/3, CARGO-4 and OPS-3/4.
The focused native receipt is SHA-256
1f448de1c1d2d073469655bce1d02a6484a31fd848cc5dcae44c7128d75a6380
and the actual installed Linux minus-x log is SHA-256
085e877e6b98c9df0c4073a9831a262c0714205755c8f55bc7ece66ae7e42730.

Final 8082 verification passed with the exact reviewed installed
image/bytes/modes, protected HTTP guard, migration, data, accounts,
media/settings, combined Compose configuration and all other
service identities preserved, with an empty job queue. The unique
host-private harmless marker was absent from all six HTTP paths and
every canonical same-origin redirect hop; five canonicalized to
ordinary HTML and one returned direct 404. The host-only private
backup/log placement remained outside the served source and media.
The final retained 8082 witness covers 12 pages, 37 revisions,
three user accounts, zero jobs and zero isolated test tables.
Final receipt SHA-256:
f5df1e7a560be23b8bbeeea07bb222ce4666c3230c4f9a012ea72485b4f78786.
The harmless private-location receipt is
4c03c72296fac4f4c66d4389b4f140ea7db26408a6088cc523fee46d54297c85.
The full JUnit receipt is
e8511f6ef806ac52d3409805a804e8eb497c19fa463aab453de190c9e3de7729
and the PDF worker/fallback receipt is
87857f957b9482604e1154e7aa4c772039454f4ac460f5e002378ff452749828.
The 8082 image remains the exact qualified code checkpoint.
The following documentation-only successor advances 8080 without
requiring an unnecessary 1.44 code rebuild.
