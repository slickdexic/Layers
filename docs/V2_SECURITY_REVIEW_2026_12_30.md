# Layers 2.0 candidate security review

## Owner-approved follow-up · December 30

The reader/editor information quota and decoded raster limits below
were approved and implemented. The supported 8080 transition preserves
its data and the independent compatibility and reference lanes. See the
[current 1.47 LTS qualification](V2_MEDIAWIKI_147_QUALIFICATION_2026_12_30.md) for the tested checkpoint,
exact patched PHP version and any remaining acceptance work.

December 30, 2026 · SEC-1–7, DATA-1–3, HIST-6/8, CARGO-4, OPS-1–4.

The reviewed starting checkpoint is a62db17ff1556ee460e0fefd5a42f63930267872
(identical PHP, JS, schema and extension manifest to c1fd4ddb). This review
uses the [OWASP Top Ten 2025](https://top10.owasp.org/2025/),
[MediaWiki's security guidance](https://www.mediawiki.org/wiki/Security_for_developers/en)
and [extension best practices](https://www.mediawiki.org/wiki/Best_practices_for_extensions/en).
Source review traces public Action and REST entry points, special pages,
hooks, editor and reader rendering, publication, migrations, caches,
search/optional reporting, validation, rate limiting and dependency
boundaries. Findings distinguish demonstrated access/integrity paths,
configuration-dependent risks, and missing release evidence. Test writes
use native isolated tables or strictly private synthetic fixtures.

## Starting candidate and host security boundary

The prior [release qualification](V2_RELEASE_AND_8080_LINUX_RUNTIME_2026_12_30.md)
verified the main Linux-local runtime and independently installed reviewed
1.44.6 package, including 20,479 Jest cases, 1,803 standalone PHPUnit
cases, 29 focused native 1.45 cases and the complete selected 1.44
suite (814 cases, including 18 expected Cargo skips), plus installed
browser PDF worker and worker fallback. Those exact-code results are
the baseline for this review.

A fresh official upstream [MediaWiki lifecycle check](https://www.mediawiki.org/wiki/Version_lifecycle/en)
identifies 1.44 as obsolete (end-of-life July 31, 2026), 1.45 at
end-of-life December 31, 2026, 1.46 supported until July 2027, and
1.47 LTS supported until November 2029. The [1.45 release notes](https://www.mediawiki.org/wiki/Release_notes/1.45)
list patch 1.45.10 and intervening security fixes affecting revision
visibility, API page properties and REST private-wiki reads including
CVE-2026-102970, CVE-2026-132706 and CVE-2026-132736. These are upstream
core trust-boundary findings. The older 8080/8082 installations provide
compatibility evidence. The production release gate requires
qualification with currently supported patched MediaWiki. Preserve
the owner's defined compatibility/reference environments.

## Dependency and package checks

Fresh npm audit with Node's standard OS trust store (certificate
validation enabled) returned zero runtime vulnerabilities and 16
moderate development-tool entries, zero high, critical or low. The
default CA-chain failure remains an environmental observation. The
three advisory IDs in the full graph are GHSA-3g3m-2fjr-6pw4,
GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4. The Jest/glob and
ESLint/minimatch development paths are distinct from the shipped
browser package. Preserve the lock pending compatibility-qualified
toolchain updates. The previous exact OSV check remains evidence for
the 66 development Packagist packages. The automated approval reviewer
blocked a fresh submission of the local Composer dependency resolution
because it could contain private dependency metadata. An earlier request
to the official Composer advisory service failed TLS verification.

## Confirmed findings and corrective work

### SR-01 · Optional legacy audit null edit can overwrite a newer File-page revision

Medium integrity risk, DATA-1/2, SEC-6 (A08/A10). With the optional
experimental LayersTrackChangesInRecentChanges setting enabled, the
legacy audit trait read WikiPage content before PageUpdater captured
its primary parent. A concurrent File-page edit could place newer
content in that captured parent while the stale text was presented as
a new edit. Installed MediaWiki's `DerivedPageDataUpdater::grabCurrentRevision`
uses READ_LATEST and the PageUpdater guards that captured parent only,
so the stale-content ordering was an exploitable data-integrity race,
conditional on enabled legacy audit behavior and a competing edit.

Capture the exact updater parent first, read only its public main slot,
and use the same updater to attempt the existing null edit. A missing
or hidden parent produces no audit write. Core conflict handling
continues to protect intervening writes. Existing optional setting,
null-edit tag and actual user operation remain. The new native
LegacyAuditTrailParentTest case selection checks captured content,
and refusal for missing or hidden parents. Existing native PageRevisionWriter
concurrency tests provide the separate real core compare-and-swap
evidence.

### SR-02 · Exact reader authorization after native media preparation

High privacy impact under an access change during rendition preparation,
SEC-2/6 (A01/A10). Read admission for the initial owner, revision and
selected exact upload occurs before native rendition generation, which
may run hooks or overlap a visibility change. The default binding read
that does not request editor controls previously returned its prepared
bundles without the post-rendition check used elsewhere.

After the actual native transform completes, recheck the same native
owner and revision, exact snapshot and selected file authorization.
Whole read requests fail using the existing unavailable-revision
response. A binding request retains unrelated independently admitted
surfaces. No second rendition is performed. Six native regression
cases in SourceRenditionsTest exercise unchanged admission and a
simulated admission change after preparation for whole/bound reads,
including the actual no-controls Action API route.

The review also examined complete owner snapshots used by working-copy
and PDF creation operations. Complete target snapshots are necessary
for exact saved-base comparison and preserving unrelated layers.
Independently readable owner-slot data inherits native revision
visibility. No additional source-byte disclosure was established from
that snapshot alone. Source-only minimization remains design work, and
the native raw revision visibility contract still applies.

### SR-03 · Migration Undo binds destructive action to the reviewed revision chain

Medium-high data-integrity impact, operator-only, DATA-1/2, HIST-8,
OPS-1, SEC-6 (A08/A10). For a page created during migration, the
previous Undo path called native deletion after planning without
binding the exact reviewed current revision. Newer edits or a
replacement page could be lost in a concurrent operation. The existing
Undo policy already requires refusing newer edits.

The primary native page/revision/tag witnesses are now checked in a
cancelable atomic section covering immediate native deletion. The
reviewed migration-only chain must start at the original creation and
fit a single native delete batch. Missing predecessor, changed owner
or revision, unreviewed history and unsafe batch completion refuse
instead of deleting. Native deletion status, absence and archive
count are verified prior to completion. Existing nondelete Undo
behavior is independently reviewed for hidden predecessors.

### SR-04 · Reader and editor initialization work must respect shared quotas

Medium availability risk, SEC-4/6 (A01/A06). Native historical viewer
and editor special-page initialization can perform substantial
rendition/field work independently of the existing API information
budget. Proposed behavior aligns the two routes with the existing
localized information-quota refusal, preserves the separate Save
budget and avoids indiscriminate double-charging. Owner behavior
approval and native retest are pending.

### SR-05 · Embedded raster resource bounds

Medium-high availability risk, SEC-3/4/6 (A05/A06/A10). Current encoded
byte and MIME checks do not enforce decoded image dimensions for
ordinary embedded image layers or rasters within custom shape SVG.
Compressed images can greatly exceed the intended decoding budget.
The review established admission of oversized embedded raster
metadata without decoding. The proposed defensive change bounds
header-derived dimensions and cumulative render work, preserves
historical layer bytes, and uses the existing unavailable-image
presentation for unsafe stored sources so they remain replaceable.
Owner behavior approval and end-to-end native/browser retest remain
pending.

### SR-06 · Hidden legacy author metadata

Privacy, SEC-2/6 (A01). Legacy list and information APIs used account
IDs to enrich row names before returning metadata without the
current native hidden-account rule. The existing shared-history UI
already suppresses these accounts. Align both API response paths:
use current primary account visibility, return the existing
unknown-author fallback and redact hidden account IDs in response
metadata, retain the original authorship records, and avoid shared
caching. Legitimately visible actor metadata and layer-set data
remain unchanged. The native historical visibility cases cover both
ordinary and hidden metadata.

### SR-07 · Migration predecessor visibility and canonical historical names

Privacy and integrity, OPS-1, SEC-2/3/6 (A01/A05/A08).
Recovery must not republish a previous revision whose text is
hidden after migration. The nondelete Undo path now requires the
actual prior revision's current text visibility and retains the
primary visibility witness through publication. The unshown-slide
migration also validates each retained layer-set name against the
existing canonical naming policy before generating owner content.
An invalid retained name refuses that migration target, retains the
source rows and prevents a false global completion record. The
upgrade guide documents these exact refusal conditions.

### SR-08 · Release and acceptance tooling safeguards

SEC-6/7 (A02/A03/A07/A08), OPS-3. CI workflows now use the maintained
Node 24 toolchain and lockfile installs for read-only lint jobs.
Read-only GitHub jobs constrain token permissions and credential
persistence. The explicit wiki publishing workflow retains its
required permission. The Composer audit records its full advisory
report and enforces the configured high/critical/retrieval gate.
Authentication configuration for the existing browser harness
binds each complete credential pair to its intended normalized
wiki base, requires an explicit complete override, uses normal TLS
validation and refuses credential redirects. New offline tests
exercise the resolver with synthetic values only. The shipped
test-only PDF concurrency helper now requires CLI before processing
arguments. No supported HTTP include/write vulnerability was
demonstrated in the prior CGI control.

Current locally tracked workflow audit also identifies mutable
third-party action refs and the end-of-life PHP 8.2 CI branch
as release maintenance items. Use verified immutable action
versions and supported test runtimes when qualifying the next
public release.

### SR-09 · Direct File-page editor resolved-source admission

SEC-2/6 (A01), HIST-6. The legacy editor action may resolve a File
redirect to a different native file from the requested title.
Authorize both the requested File page and the actual resolved
File title, require a visible retained upload, and recheck the same
current source after an expensive preparation step before exposing
editor configuration. Keep ordinary authorized redirects and the
existing verifiable foreign-source behavior. The current protected
API/native test covers an authorized direct redirect and the
ordinary refusal when the actual destination becomes unreadable.

## Upstream interpreter security and supported test lanes

The actual read-only installed interpreter/module inventory shows
8080 PHP 8.3.31, 8081 8.3.29, 8082 8.3.33 and 8083 8.3.31, each
using the Apache PHP module. Official
[PHP advisories](https://www.php.net/archive/2026.php#2026-10-21-5)
and [CVE-2026-109618](https://github.com/php/php-src/security/advisories/GHSA-w8hw-w9fx-j79w)
and [CVE-2026-109619](https://github.com/php/php-src/security/advisories/GHSA-6wmf-4rv5-p3rp)
identify critical interpreter vulnerabilities fixed in PHP 8.3.36
and later updates. These versions fall below that upstream fixed
range absent separately verified vendor backports. This issue
precedes Layers application code. No attack was performed on any
existing wiki. The owner has been informed and approval requested
for the guarded patched-runtime and supported-core qualification,
preserving wiki data, existing ports, accounts and compatibility
roles. Until that transition is verified, the affected local
environments establish extension compatibility, and release
security acceptance remains open.

## OWASP and charter coverage

| OWASP 2025 area | Current review and remaining qualification |
| --- | --- |
| A01 Access control | Native owner/source/revision admission, legacy metadata privacy, redirected source admission, and hidden migration recovery reviewed. Changed paths require exact native retest. Preserve independent owner-slot visibility and existing optional-report hold. |
| A02 Configuration | Existing private runtime guard and nonserved log placement verified. Browser test authentication now binds its target. Supported patched upstream core/PHP remains a release prerequisite. |
| A03 Supply chain | Fresh npm runtime advisory check passed. Current dev advisories, blocked fresh Composer resolution check, pinned asset review and new CI qualification safeguards remain explicitly tracked. |
| A04 Cryptographic failures | Exact source and package hashes establish identity. Native MediaWiki permission checks still establish access. Prior private PDF delivery tests and package reproducibility evidence retained. Upstream TLS and backup protection are operator boundaries. |
| A05 Injection | Native link validation, whitelist, safe filter-only wikitext and literal text paths reviewed. Historical migration names are validated. Embedded raster bounds remain an open approved-behavior decision. |
| A06 Insecure design | Existing rate-limiter, snapshot size and render admission reviewed. Direct special-page quota and decoded raster bounds require the described repair and qualification. |
| A07 Authentication | Action writes retain native POST/token/ordinary edit checks. Test login now requires a complete credential pair bound to its intended private wiki and normal TLS. Existing native role tests remain part of final qualification. |
| A08 Integrity | Captured revision parent and guarded migration Undo protect concurrent edits. Source package, private fixture and backup witnesses remain required. |
| A09 Logging and alerting | Native rate refusals use user IDs and established logger. Private logs and local historical evidence remain outside served runtime. Full production alert delivery and operator redaction policy still need independent verification. |
| A10 Exceptional conditions | Missing or hidden sources/predecessors, invalid retained names and changed reviewed migration state refuse without silently losing data. Native and browser regressions cover only their executed cases. |

## Remaining release qualification inventory

Current browser discovery reports 251 unique Chromium case IDs in
47 specification files. The 22 exact offline cases passed with no
skips, flakiness or unexpected outcomes. This run requires no wiki,
account, stored fixture or TLS override. A separately guarded
six-case actual root qualification covers registered ResourceLoader
modules and DOM-only image/slide/PDF viewer controls without wiki
writes. Broader full browser acceptance requires the exact approved
synthetic fixture configurations and version-specific test accounts.

Earlier full browser reports cover older candidates and 247 IDs.
The current suite contains pre-migration, template, Cargo/Page Forms
matrix, copy, scoped owner, history, editing and migration journeys
that require specific independent fixture identities. Retired
disposable wiki paths must not be reconstructed or bypassed. Some
remaining ordinary editor keyboard/viewport read checks can use a
proven synthetic test owner and explicit private credentials after
before/after revision/slot verification. Physical device
qualification and final owner S1–S7 acceptance remain separate.

## Exact installed checkpoint and local gates

The locally reviewed code is 26ffcb7a927d2f599d05b787ddfcf6ac43609002.
The exact reviewed package contains 3,214 public files and has SHA-256
694e8620a0ea98f1a58c5ebaff6faad9fac9faf00d866c52726caf833f289eb3.
The 8080 automatic publisher verified the source, full database/media
backup, exact installed Linux-volume package and 2,020 runtime files.
Core 1.45.3, original ports, database, media and all saved counts
matched. Actual root API, Special:Version, native migration, schema,
link refresh, reindex, drained queue and unique harmless private-path
denial passed. 8080 was unlocked with zero jobs. All 26 installed
default-minified ResourceLoader JavaScript modules passed.

The combined exact code passed npm test (380 suites, 20,479 tests,
93.81% statements, 87.37% branches, 94.98% functions, 95.10% lines),
1,803 standalone PHP unit tests and 4,581 assertions, 466 PHP syntax
checks, MediaWiki PHP coding standards with its existing warnings,
all 24 offline release safeguards, five isolated test-login
controls, locked asset checks and documentation/version checks.
The first standalone run exposed a test compatibility issue in
unneeded label localization for selected-only responses. That was
corrected while continuing to recheck authorized IDs, and the full
standalone suite passed. The offline browser report SHA-256 is
be79629397770d49f1bc66077bccc60832efd3b0bf85e17d41f542b1abc195cf.

The installed Chromium qualification passed all six selected cases
on 26ffcb7a, with zero skips, unexpected results or flakes (one worker,
zero retries). It exercised actual ResourceLoader and synthetic
DOM/canvas viewer interaction without login or wiki writes. The
installed browser report SHA-256 is
d4af512138eb07771942e2de261751cc7a4694605f46d012d047ea2b3d14d2eb.
The initial browser executable discovery and host-loopback attempts
were environment failures before assertions. The existing Chromium
and approved host-loopback access resolved those failures without
disabling TLS checks.

The native qualification successor is
cface357d6e49e76ff02b9e32ddce4205595b952, 3,214 public files, package
SHA-256 ef086c0b63a15874fb69db1343287e08b885ec3193c266c5f9dc3933908a1034.
Native testing first exposed stale test payload and redirect-cache
assumptions. It also confirmed that the guarded Undo's tag is emitted
by the native after-commit event. The maintenance command now drains
that event before reporting the completed Undo, and the test checks
the original tag and idempotent plan after native deferred work.
The exact final 8080 native run passed 72 tests and 646 assertions,
including all 16 newly required exact IDs (113 required in the
expanded Cargo-free CI selection). There were zero failures,
errors or skips. Verified tested cases included unchanged and
revoked media admission, captured audit parent, hidden-account
metadata, File redirect admission, exact guard and continued
successful Undo, invalid orphan slide prevention and unchanged
legacy write/refusal controls.

Native qualification used existing isolated physical tables and
private guest temporary media. Exact saved row counts, entire
physical table list, original/archive media inventory (7,515 files)
and all nine preexisting historical test-table schema/content
witnesses matched afterward. Newly created test resources were
removed. The installed Linux file-mode check passed. The native
receipt SHA-256 is
4b7ee65d7f1da0c425f0286c8ed1d3e3d07da4ed45500e04ff2f148f6a66612d
and its JUnit SHA-256 is
dd640f0f6832fd45a2b164dc9185bdc6b3d78843f18096722c9f8ea1b06145d5.

## Exact compatibility qualification on 8082

The existing 8082 service installed the same `cface357d` source and
3,214-file package using its maintained Compose release override.
The exact active image had SHA-256
64b9467967c3c289372c2dca0ced65114fe900686cfbcde5658caaf19571ac10.
MediaWiki 1.44.6 and PHP 8.3.33 remained in place. Native maintenance,
search reindex, migration completion, the private API boundary, exact
package bytes and modes, and the drained job queue were verified.

All 31 native checks passed with 255 assertions, including 26 selected
behavior cases and five inherited test-declaration checks. There were
zero errors, failures or skips. Saved pages, revisions, media, accounts
and settings matched their pre-install witnesses. Isolated test tables
were cleaned up and other service identities matched. The exact XML
SHA-256 is a614757dc8d6af53aece83cc1acf8fdffc7b45d71dc05d601c5dd7f9bb99f8c3.
The final local receipt SHA-256 is
a5c7441706dbf0fc1fe1101ad555ce09b3401295795432f22020bd5d0d1a8450.
The previous broader 1.44.6 suite and installed browser PDF results
remain evidence for their earlier checkpoint. Current 1.44.6 evidence
covers the exact package, maintenance and the focused native selection.
