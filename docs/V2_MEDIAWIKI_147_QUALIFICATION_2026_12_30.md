# Layers 2.0 qualification on MediaWiki 1.47 LTS

The later [complex expansion and supported-version upgrade qualification](V2_TEMPLATE_EXPANSION_AND_SUPPORTED_UPGRADE_2026_12_31.md) records the current tested candidate and the added supported 1.46 lane. This earlier document retains its original checkpoint evidence.

## December 30 · Owner-approved parser continuity

8080 uses the documented temporary legacy article parser on its existing
MediaWiki 1.47.2 installation. The compatibility run restored the established
gallery presentation and passed 176 core checks. The independent default
Parsoid release gate includes exact per-occurrence source admission,
edited media option serialization and the remaining owner journeys.
[Current installation and qualification](NATIVE_PARSOID_QUALIFICATION_2026_12_30.md).

December 30, 2026 · SEC-2/3/4/6/7, HIST-6/8, DATA-1–3, PERF-2/7, OPS-1–4.

The owner approved applying the two remaining safeguards in the
[security review](V2_SECURITY_REVIEW_2026_12_30.md) and qualifying the
current main development wiki on MediaWiki 1.47 LTS and patched PHP.
The scope is the existing 8080 service and its saved content.

## Approved availability safeguards

Historical reader, restore entry and page-owned editor initialization use
the existing information quota once per valid direct request, before
preparing the viewer or editor. This covers the current and exact editor
routes and the bound PDF page entry. Exhaustion returns HTTP 429 with
the existing localized message and no editor configuration. The existing
Save and render budgets remain separate. Native cases cover normal quota
use, exhausted requests, and independence of the other budgets.

New inline PNG, JPEG, GIF and WebP data are checked before image decode or
publication. Each raster is limited to a 4,096-pixel edge and 16,777,216
pixels of work. Animated rasters count each frame at the logical canvas
size. The layer-set budget totals 67,108,864 pixels across embedded
rasters, including those in custom shape SVG. Browser preparation and
server rendering share these limits. Existing encoded size and format
rules still apply. Unavailable historical images use the existing
placeholder and can be replaced. Stored snapshots and layer bytes are
preserved. No data migration is required for the limits. Whole-set Import
and publication reject inadmissible new data without a partial update.

Header and SVG inspection add 0.4 KiB of source-byte allowance to the
editor and 13.4 KiB to the shared render module. The measured module
sizes were 2,347.4 and 514.3 KiB. The bounds apply to decoded raster work,
with the existing MediaWiki file repository and its normal image/PDF
handler contracts continuing to serve wiki sources. Small ordinary and
animated raster fixtures exercise both individual and aggregate rules.
All 1,385 bundled Shape Library SVGs passed metadata admission.

## MediaWiki compatibility corrections

MediaWiki 1.47 removed the old ParserOutput text methods and the
SpecialPage constructor arguments that set listing and access defaults.
Layers now uses the supported parser-output accessors while retaining
the compatibility path for null metadata-only output on 1.44. Six
special pages use the native constructor and existing listing or `read`
policy through the supported methods. Tests exercise metadata-only
output, existing legacy reader markup and listing and restriction values.
[MediaWiki 1.47 release notes](https://www.mediawiki.org/wiki/Release_notes/1.47#Breaking_changes_in_1.47).

## Main wiki upgrade procedure

The candidate image uses the official MediaWiki 1.47.2 Apache image
with PHP 8.3.38 as its pinned base. The local image retains the existing
short URLs and installs the normal PDF and SVG native tools. A new
C:-backed extension code volume holds the official bundled extensions
and the unchanged existing local third-party extensions. The old image
and extension volume are retained for recovery. The original database
container, uploads, settings mount, runtime ports and integration
publisher continue to serve the existing wiki.
[Official image](https://hub.docker.com/_/mediawiki) · [PHP security release](https://www.php.net/news/2026-10-21-2/php-8-3-36-released).

Before starting native schema maintenance, verify the live build, the
isolated bootstrap on the new image, a full scoped SQL and media backup,
the exact runtime package and the configurations and identities of the
other services. Hold the native edit lock through the core schema update
and the saved-data comparison. Never automate a schema downgrade after
native migration. After verifying saved pages, revisions, slots and
accounts, release the lock and run normal link refresh, search reindex
and job draining. Verify the actual root API and Special:Version, web PHP
version, ResourceLoader, complete package, denied private paths, ports
and completed migration before calling 8080 current.
[Official upgrade instructions](https://www.mediawiki.org/wiki/Manual:Upgrading).

## Local evidence

The JavaScript run passed 381 suites and 20,487 tests. The standalone PHP
run passed 1,811 tests and 4,625 assertions. The first JavaScript run
found old placeholder strings in three groups of decode tests. The tests
now use valid tiny images so they exercise the intended decoder stubs.
The browser-only classic-script smoke check passed with resource order
read from the extension manifest. The verified asset and bundle checks
include the new shared raster module.

### Actual 8080 runtime

The qualified Layers code checkpoint is `1d1d0c9007b7e1dc2061878231585f2ef4f745a6`. Its
3,222-file public package has SHA-256
`0d11f8f231437770fbb3e0b5f10dbc0f59556b855f88c5318b1b0823e6cf5a71`.
The official base image digest is
`sha256:6d864b91c32430983e5fd0f3167f35615f437fb7ccef8a525bc22ef566256de0`.
The running local image uses digest `sha256:79673d6f4efe5534fed5e6972a88293b472dc96b9d7974ce1abe93b6851758e8`.
The actual site returned MediaWiki 1.47.2 and the Special:Version page
verified PHP 8.3.38 under Apache. The root API, exact package and
deployment metadata, Special:Version, private-path denial, original
port bindings, completed migration, search reindex and empty job queue
all passed. The normal publisher continues to verify the new core and
web PHP on subsequent integration updates.

The first publisher backup caught two files while the repairs were
being edited. It was preserved before taking a fresh, matching backup.
During core qualification the web edit lock also applied to the initial
schema command. A private CLI-only configuration let the native updater
finish while the web lock remained active. MediaWiki 1.47 removes the
obsolete `rev_sha1` field. The retained revision fields were verified
against the sealed pre-upgrade dump, and all slot and content hashes
matched. The page, legacy layer, upload, account and group witnesses,
settings checksum and all 7,515 original and archived
media files matched. The verified pre-core backup was retained. The
original 8081 and 8082 compatibility services and 8083 reference service
matched their prior container, image and start-time witnesses.

All 26 installed default-minified ResourceLoader JavaScript modules
passed. The actual root Chromium suite passed all six selected reader
and viewer cases with zero skipped, unexpected or flaky results. Its
report SHA-256 is `30a4568a5d247b0ea24fa7d477385d297149b5de71a2818b7af6908e3caec897`.

### Article parser compatibility on 1.47

MediaWiki 1.47 makes Parsoid the default for article rendering and
derived link updates. The default-parser native run missed Layers’
public gallery source markers. Layers’ existing native hooks also serve
ordinary file embeds and page-owned rendering. Parsoid builds media and
gallery HTML through its own extension interfaces. These paths need
native Parsoid integration before the project can qualify that default.

8080 retains the default Parsoid reader. The expanded 176-case run
identified two gallery regressions and four outdated PDF REST test
expectations. The latter were corrected and rerun separately. The
documented legacy-parser bridge requires approval for the live change.
The core, patched PHP, and focused security fixtures are qualified, with
default-reader integration still open.
[MediaWiki parser configuration](https://www.mediawiki.org/wiki/Manual:%24wgUseParsoidParser).

### Native 1.47 qualification

All 77 focused native checks passed with 1,462 assertions and
zero failures, errors or skips. The final independent selection included the information quotas,
native special-page registrations, parser cache and slot rendering, and
the MediaWiki 1.47 PDF REST privacy fixtures.
The main saved-data witness, the table inventory, all nine historical
test-table witnesses and original media digests matched after running
the suite. Private guest fixtures were removed. The JUnit receipt SHA-256
is `0df8bd29ea6af0c857aad32ea025c9f4108687a95559615b56b7830f88fec0b8`.

The installed runs exposed outdated parser fixture setters and MediaWiki
1.47 REST fixture contracts for initialization, preflight and absent POST
bodies. The corrected fixtures ran privately against the same installed
Layers runtime. Their six checked hashes match the exact fixture files in
the integration handoff. The checks still require the documented native
response, private cache headers and exact authorized PDF body. The native
run left the live package unchanged.

The verified PHPUnit 9.6.39 PHAR was used with the official 1.47
configuration generator and the public TestingAccessWrapper package in
private guest storage. Composer registry certificate validation failed
in Windows and Docker. The official PHAR signature provided a verified
alternative without replacing the live application dependencies.
[PHPUnit release verification](https://phpunit.de/verify.html).

Stable v2.0 still requires native default-Parsoid qualification, the full
fixture-dependent browser and owner acceptance, physical device evidence,
and the release gates tracked in the
[release evidence matrix](V2_RELEASE_EVIDENCE_MATRIX.md). The 8082
compatibility environment retains its separately verified earlier build.
