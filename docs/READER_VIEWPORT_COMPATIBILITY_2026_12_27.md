# Reader viewport admission and supported-version qualification · December 27, 2026

**PERF-1/2/6, UI-3/8/10, SEC-2, CARGO-4, OPS-1/2/3/4.** The owner approved
the [viewport behavior and native article print limitation](LEGACY_READER_VIEWPORT_BEHAVIOUR_BRIEF.md)
and approved installing the reviewed local candidate on the maintained
MediaWiki 1.44.6 compatibility wiki. The preceding integration checkpoint
is `72f429022311146920eab4464f26c805fe9850ba`. It already removed redundant
legacy modules from owner-only pages and preserved their live full-size controls.

## Reader performance investigation

The [previous guarded 8080 replay](READER_MODULE_QUALIFICATION_2026_12_27.md)
found a median image-to-layer paint of 8,069.7 ms on the existing 100-layer
synthetic fixture. The browser waited principally for server responses.
The viewport repair targets a separate source of unnecessary work,
namely admitted legacy-layer requests for media that has yet to enter the
viewport. Authorization and exact-source delivery remain on their existing
server paths.

## Approved viewport implementation

The ordinary witnessed reader tracks each thumbnail and uses one shared
IntersectionObserver. A viewport event, media focus or deliberate pointer
interaction admits the exact selection, with a user-priority queue entry
where applicable. The manager and API fallback now use the same scheduler,
including nested marked media links. The File-page opening path remains
immediate and browser platforms without a usable observer retain eager
admission. Only gallery-opted cards are eligible during gallery-only
activation. No shared cached payload is substituted for server admission.

Content rescans release removed or changed records, retain admitted viewers,
and avoid repeated in-flight requests. Pending pre-refresh results cannot
paint after modal-close invalidation. Previously admitted and already-started
records receive a fresh recheck, while untouched offscreen records remain
deferred. Pagehide releases registrations, viewer state and queued requests;
back-forward restoration schedules fresh admission. The temporary media tab
stop transfers focus to the positioned viewer host when appropriate and
preserves author-provided tabindex. The existing `noedit`, named creation,
subset, selected-page, source-witness and refusal behavior stays protected.

In the controlled Chromium 20-card test, three cards were initially visible.
The baseline requested and painted all 20 cards. The repaired reader made
three initial requests and painted three canvases, with zero offscreen reads
and the expected pixel `[216,52,52,255]`. After scrolling to card 20 there
were five total requests and canvases, and the selected card painted. The
initial peak was three requests; no task exceeded 50 ms in either phase.
The measurement used the actual candidate viewer modules, synthetic private
responses of 30 ms, 100 rectangles per card and a 940 × 480 viewport.

Desktop keyboard and 360-pixel emulated touch replays used the actual viewer
and controls. Offscreen keyboard focus admitted its card, moved focus to the
positioned host and retained `noedit`. Tab and Enter opened full size;
touch scroll and tap also succeeded. Fresh full-size and Print reads used
the exact source witness and selected set. The hidden print document decoded
an actual 240 × 150 PNG with the expected RGBA pixel. The final system print
dialog was stubbed for this controlled test. Escape restored focus without
page errors. Evidence is retained privately at
`tmp/viewport-compat-20261227/deferred-reader-performance.json`,
`deferred-controls-browser.json`, `deferred-desktop-fullsize.png` and
`deferred-phone-fullsize.png`.

The three focused JavaScript suites passed 335 tests, including no-observer
fallback, nested links, offscreen API fallback, modal-close pending reads,
source/DOM replacement, back-forward cache, missing/denied data, gallery
scope, keyboard retry, `noedit` and print request priority. Source ESLint
passes. The native whole-article print limitation remains as approved:
browser print preview may use original media before pending layer reads
complete. Full-size Print prepares the verified media and selected layers.

The isolated MediaWiki 1.45.3 native candidate process requalified the
deferred-embed authorization, mixed-module named selection and gallery
semantics with Cargo available. All 67 tests and 2,074 assertions passed.
The standalone PHP replay passed 1,803 tests and 4,581 assertions. The
installed 1.45.3 minifier accepted all 249 registered JavaScript sources,
and Node parsed the minified output. TypeScript, i18n, compatibility,
class-reference, atomicity, parallel lists, state-key, filename,
rate-limit, shipped-asset and reviewed source/module budgets passed.

The complete candidate JavaScript replay passed 20,324 tests in 376 suites.
Coverage was 93.78% statements, 87.28% branches, 94.93% functions and 95.06%
lines. Grunt ESLint, stylelint and localization checks passed with the same
five pre-existing lint warnings. The source package includes only the
reviewed tracked files; synthetic test fixtures and browser captures stay
in the existing private test directories.

A sequential read-only HTTP profile of the maintained 8080 site showed
median first-byte times of 9.5 ms for a static asset, 586 ms for the root
siteinfo API, 1,941 ms for a blank core Special page, 517 ms for the small
core `mediawiki.util` module, 5,223 ms for ResourceLoader startup, and
682 ms for the standalone Layers history module. A separate initial startup
request took 16,439 ms. The complete Layers-only owner closure transferred
102,321 gzip script bytes plus 5,406 gzip style bytes. The legacy reader
closure transferred 99,548 plus 5,740, and the mixed closure transferred
122,680 plus 6,639. Each is within the charter's 150 KB transferred-layer-code
target in this measured scope. The combined core and skin requests are a
separate measure. The final exact candidate needs a repeat check.

ResourceLoader's standard version-hash mechanism includes the module
manifest and the files contributing to each module. Its content-hash cache
still needs accurate change detection. Local-disk source, normal production
caching and unchanged security admission are part of the charter's reference
configuration. [MediaWiki ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture)
· [MediaWiki object cache](https://www.mediawiki.org/wiki/Manual:Object_cache)

An isolated process profiled the actual installed 1.45.3 ResourceLoader's
version-hash path over 434 eligible modules, with its native APCu file-content
cache. The first pass spent 14,423 ms in the hash/module loop, of which
3,179 ms was Layers and 8,969 ms VisualEditor. A separate warm context in
the same process took 3,900 ms, including 853 ms Layers and 2,577 ms
VisualEditor. The warm Layers render module took 321 ms, the editor 270 ms
and the page-owned editor 113 ms. Native hashing still reads each file's
modification time so changed source invalidates the appropriate module.
The installed core uses overlay filesystem storage, while Layers and
VisualEditor source directories use the development host's v9fs mount.
This evidence explains a substantial part of the measured startup delay.

The live 8080 configuration uses `CACHE_NONE` for the main cache, the
default cache choices for parser, messages and sessions, and APCu locally.
Apache's PHP runtime has opcode caching enabled. MediaWiki recommends
APCu for the local server cache, and a single-server wiki may also use it
for main caching with database-backed sessions and parser output.
[MediaWiki performance tuning](https://www.mediawiki.org/wiki/Manual:Performance_tuning)

A separate maintenance process loaded the existing test configuration with
`MainCacheType=CACHE_ACCEL`, `ParserCacheType=CACHE_DB` and
`SessionCacheType=CACHE_DB` for that process only. The first pass again took
14,423 ms; its warm pass took 3,779 ms including 839 ms for Layers. Relative
to the baseline warm pass, the loop difference is approximately 121 ms and
the Layers difference 14 ms, without a cold-startup improvement. These
process-only results do not support changing live settings to claim a
300 ms reader result. The temporary process wrapper was removed. Existing
configuration and native content-hash invalidation remain intact.

The local evidence is `tmp/viewport-compat-20261227/reader-server-http-profile.txt`,
`reader-layer-gzip-profile.txt`, `reader-module-hashes-warm.jsonl` and
`reader-cache-tuned-process.jsonl`. The installed 1.44 image comparison uses
the existing local-disk extension tree and the retained wiki, with its own
cache configuration and fixture. It provides independent compatibility and
performance evidence. Establish the charter's complete reference conditions
before final performance acceptance.

## Compatibility scope

The maintained 8082 wiki runs MediaWiki 1.44.6, with its existing test-only
database, profiles, uploaded media and combined Compose override. Qualify the
reviewed exact public-file candidate through the owner-approved installed
image arrangement, and preserve its database content, original media bytes,
accounts and other services. Native PHP qualification uses MediaWiki's
isolated test tables and temporary repositories. The scope excludes production
deployment and additional installed test wikis.

The stable 8082 image before installation was Layers 1.8.0 at `0c2c6b0e`,
on MediaWiki 1.44.6. It served the root and Special:Version using the existing
test account. Its page-history migration was complete, Cargo absent, and the
shared-report preflight found no current or historical report use. The current
fixture inventory was 12 pages, 37 revisions and three uploaded originals.
The stable 8082 source tree is local image overlay filesystem storage; uploads
and cache remain on the development data mount. The CLI configuration reports
database-based main, parser and session caches, no general debug logging,
and ordinary ResourceLoader minification. The installed CLI's local cache
class was `EmptyBagOStuff`; web-SAPI cache statistics are a separate question.

The guarded stable-image benchmark used the existing image owner `J120A
Independent`, page 6, revision 13. The original pixel was `[228,241,250,255]`
and the painted opaque layer pixel was `[17,34,51,255]`. Chromium 145.0.7632.6
recorded a 300.0 ms warm-up and scored 288.4, 314.8, 309.9, 301.9 and
293.4 ms. Three visits exceeded the unchanged 300 ms target. All six exact
revision, pixel and network-admission checks succeeded. The preceding attempt
also missed the first scored sample (301.6 ms); the full JSON-reporter replay
retains all six timings. The installed candidate will be evaluated on the
same fixture and settings.

## Installed ResourceLoader regression and correction

The first integration checkpoint, `d8647e135a66f875fea36e80643ac9b05921835b`,
passed all 2,018 runtime hashes, the schema/link/search/job maintenance sequence,
root API and Special:Version, and 25/25 default-minified module syntax checks.
The subsequent actual installed Chromium execution exposed a classic
ResourceLoader dependency-resolution failure in `ViewerManager`. ResourceLoader
passes `module.exports` and a module-name `require` into classic scripts. The
CommonJS detection attempted a relative-file require, preventing `ext.layers`
from initializing. The standalone browser control had used script tags and
could not exercise this wrapper. The correction uses the browser's registered
class and confines relative resolution to genuine CommonJS. The regression is
covered by a classic ResourceLoader wrapper test. Release qualification needs
successful execution through the actual installed module in addition to source
and minifier syntax checks.

The first 8080 update was backed up and completed with all recorded content
counts unchanged (196 pages, 3,058 revisions, 5,843 slots, 725 legacy layer
records, 81 uploads, four surfaces, five layer rows and two field rows).
Maintenance receipt `run-d8647e135a66-1798430153507043100` records the complete
sequence. Its 3,180-file candidate archive had SHA-256
`850a56dae292ab726c023bae2243d4b346f5962720866c83590ce0e9f82f764b`.
The same package was initially installed on 8082 via the existing combined
Compose arrangement. All 3,180 installed byte/mode checks and maintenance
passed. It was an intermediate checkpoint before the corrected package.
The 47 previously queued jobs were drained; watchlist notification timestamps
changed on three of 20 rows. A private backup comparison established that all
watchlist memberships, accounts, titles and namespaces were preserved. The
other content, settings, account and media witnesses matched exactly.

The focused corrected replay passed 259 tests, including the classic script
wrapper and standalone CommonJS dependency paths. The reviewed comments add
two lines to ViewerManager; the source total is 124,243 within the 124,260
line budget. Its raw reader module is 156.8 KB within the 285 KB budget.

## Corrected local 8080 verification

The exact corrected integration commit is
`d7284db01ee46657efb1fadb040eee7a83e15f3a` (Layers 2.0.0-alpha.1).
The independently built public-file archive contains 3,181 files, SHA-256
`61021e841516a3ac412e5ccb9429052c104966a676545cda00975f1e3e28068a`.
The publisher made a fresh verified backup of 2,018 source files, 7,515
media files and all 77 main-wiki database tables. It installed the one changed
runtime file on the existing 1.45.3 wiki and completed schema update, link
refresh, queued jobs, Layers search reindex and the final job drain. Receipt
`run-d7284db01ee4-1798430708662217600` records the same before/after counts as
the first checkpoint. All 2,018 runtime file hashes, the mounted checkout,
root siteinfo API and Special:Version match the corrected integration commit.
Migration is complete, editing is enabled and the job queue is empty.

The corrected full JavaScript replay passed 20,326 tests in 377 suites
(93.78% statement, 87.28% branch, 94.93% function and 95.06% line coverage).
The PHP code is unchanged from the 1,803-test/4,581-assertion standalone replay
and the 67-test/2,074-assertion affected native 1.45 Cargo-enabled replay.
The classic script regression has an isolated Chromium negative control and
corrected execution result in `viewer-classic-loader-browser.json`.

The actual installed Chromium ResourceLoader replay loaded `ext.layers` to
`ready` from the existing 8080 root. The DOM-only fixture with 20 witnessed
cards, 100 rectangles per card and synthetic authorized 30 ms API replies
began with three visible, three requested and three painted. The correct
RGBA pixel was `[216,52,52,255]`. Keyboard focus admitted an offscreen fourth
card without scrolling. Scrolling admitted the next three, for seven total.
Native `beforeprint` admitted all 20; all finished painting. Two repeated
content hooks caused no duplicate reads, peak concurrency was five, and
there were no long tasks or browser errors. This is an execution and
scheduling proof with controlled backend responses; the native reader
performance and network timing have their own measurements and gates.
See `installed-viewport-results.json` and `installed-viewport-initial.png`
in the private task evidence directory.

The final root ResourceLoader gzip scopes are:

| Layers-only closure | Scripts | Styles | Total | 150 KiB gate |
| --- | ---: | ---: | ---: | --- |
| Page-owned reader | 102,321 | 5,406 | 107,727 | Pass |
| Legacy reader | 100,277 | 5,740 | 106,017 | Pass |
| Mixed | 124,072 | 6,639 | 130,711 | Pass |

The added legacy viewport logic increases the measured closure by 729 bytes
and the mixed closure by 1,392 bytes relative to the preceding checkpoint.
The page-owned reader's transfer size is identical. Each result remains within
the charter target. The live site was under qualification load; the final
size profile is usable for transfer bytes, and its first-byte durations
are not used as isolated latency measurements.

All 25 corrected live default-minified JavaScript modules passed syntax
validation. Harmless generated markers under `tmp/`, `acceptance/` and `.git/`
returned HTTP 403, and all three markers were removed. The runtime and
maintenance receipt are independent of the controlled browser fixture.

## Corrected local 8082 installation and browser verification

The reviewed 3,181-file candidate at
`d7284db01ee46657efb1fadb040eee7a83e15f3a` was verified independently against
its Git blobs and file modes, within the new image build and again after
installing the image on the existing MediaWiki 1.44.6 service. Its image is
`layers-dev/mediawiki:1.44.6-layers-d7284db01ee4`, image SHA-256
`d4eeef566ecd0062ce0047bffa7c61deca8287457c1eb4c9f6a9a69335fd78dd`.
Only the image reference in the retained combined Compose override changed.
The existing `mediawiki-144` service alone was recreated. Both preceding
images and separate host-only backups are retained. Each backup contains all
62 current database tables and the verified media/deleted inventory, including
three original uploaded files. No private settings enter the package.

The 8082 schema update, link refresh, reindex of 12 pages and job drain passed.
The corrected installation's persistent data witnesses match the immediately
preceding installation, including 12 pages, 37 revisions, three user accounts,
20 watchlist memberships, three original uploads and their actual hashes.
The original live prefix, configuration, completed migration and other
service identities are unchanged. The initial 47 old jobs were handled during
the first installation, with the three derived notification timestamps
recorded separately above.

Authenticated Chromium at the existing root and Special:Version verified
core 1.44.6, Layers 2.0.0-alpha.1 and real ready states for `ext.layers`,
`ext.layers.viewer.core` and `ext.layers.render`. The original and layer
pixels at page 6/revision 13 were exact. On existing combined fixture page 5,
revision 12, two image occurrences, a PDF and a slide each presented their
full-size controls and opened with nonempty exact-size canvases. PDF navigation
turned from 2/2 to 1/2. Escape closed all four views. All 25 default-minified
registered JavaScript modules passed syntax validation, three harmless private
path requests returned HTTP 403 and the guarded reader had no browser errors.
The private host-only receipt `reader-smoke.json` and screenshots are retained
alongside the independent package and maintenance evidence under the
version-specific compatibility qualification directory.

The first full native run used temporary `unittest_` tables and passed its
seven-assertion isolation guard. Stock MySQL refused core `RestrictionStore`'s
UNION query that reopens the same temporary `unittest_page_restrictions`
table (`Error 1137`). It stopped at test 128/814 and 689 assertions. The
teardown check found no persistent test tables or changed original-data
witnesses. The controlled retry uses MediaWiki's supported normal isolated
`unittest_` test table mechanism, with the physical test prefix and private
settings guarded before proceeding. Inspection of the installed core confirms
that the flag changes temporary versus physical cloning, and that the test
harness changes all database connections to the test prefix and drops only its
cloned prefix during teardown. The normal application remains on the original
empty prefix. No new wiki, database clone, account or original-data mutation
is needed for the retry.

The normal isolated retry proved all nine guard assertions and an independent
application-process check saw its original empty prefix while the test process
held 62 physical `unittest_` tables. It eliminated the temporary-table query
error. At test 311/814 (2,357 assertions, four skips), the public-reader
creation-control fixture expected anonymous preview controls at line 348 of
`CreationOverlayControlsTest.php`. The private native settings had inherited
the 8082 wiki's anonymous-read denial, so the extension correctly withheld
those controls. The application permission stays private; the public-reader
fixture must run with ordinary public read semantics in its isolated test
configuration. The prior run left zero test tables and every original data
witness matched. Both failed harness runs are retained as qualification
evidence, rather than counted as passing tests.

The focused public-reader fixture retry passed three tests and 34 assertions,
including ten isolation assertions and the exact previously failing test's
23 assertions. The live application's anonymous-read permission remained
false and the original empty database prefix and all content witnesses matched.
A second settled reader smoke confirmed that Escape restores focus to the
original opener for all four image/PDF/slide viewers. The corrected full native
selection and mandatory Cargo-free cases use that guarded test configuration.

## Installed reader timing comparison (PERF-2)

The maintained 8082 compatibility lane evaluated the same existing synthetic
owner, page 6/revision 13, exact native image and opaque probe pixel using
Chromium 145.0.7632.6. The guarded browser issued only admitted same-origin GET
requests after authentication, took six fresh browser contexts, and recorded a
warm-up separately from five scored visits. Each visit verified the native
revision and exact RGBA probe. Both runs retained the same live settings,
account and fixture. The candidate's warm-up was 292.1 ms versus the stable
image's 300.0 ms.

| Warm-server fresh-browser paint (ms) | Stable Layers 1.8.0 | Corrected Layers 2.0.0-alpha.1 |
| --- | ---: | ---: |
| Visit 1 | 288.4 | 289.1 |
| Visit 2 | 314.8 | 285.9 |
| Visit 3 | 309.9 | 292.2 |
| Visit 4 | 301.9 | 294.0 |
| Visit 5 | 293.4 | 291.1 |
| Median | 301.9 | 291.1 |
| Visits at or under 300 ms | 2/5 | 5/5 |

All five candidate visits passed the unchanged PERF-2 threshold on this
maintained installed development lane, with a 10.8 ms median reduction (3.6%).
No pixel, revision, browser or network-admission errors occurred. The
native-code-on-local-image comparison evaluates the entire 1.8.0-to-2.0.0-alpha.1
candidate, and the two versions share the same 1.44.6 fixture and settings.
This result does not isolate viewport deferral as the cause of the elapsed-time
change. The controlled 20-card test independently measures the viewport
admission savings. Physical reference-machine qualification and the mounted
8080 server/startup delay remain open. The pre-existing 8080 owner benchmark
used 100 layers; the 8082 image fixture has a different saved layer set, so
cross-lane timings describe different conditions. The full stable and corrected
JSON reports are retained under the host-only 8082 compatibility evidence.

The corrected 8082 package passed all 97 mandatory Cargo-free native cases
verified by the maintained case-inventory checker. The filtered run included
99 cases and 2,578 assertions, with zero failures, errors or skipped cases,
including the isolation guard and coverage check. MediaWiki teardown left
zero isolated test tables, and the live application content, settings, media
and other service identities matched before and after. The complete 814-case
native CI selection is a separate qualification run using the same isolated
configuration. Its result is recorded below when complete.

The broader run under the corrected public-reader test permissions executed
656 of 814 selected cases, with 8,085 assertions, 17 skips and zero errors.
It stopped on one fixture assertion at `PdfPageRoutingTest.php:96`: the test
uses `TMPDIR` ahead of the MediaWiki `TmpDirectory` configuration, and the
inherited process variable named the live container temp root while the test
correctly created its repository under the private isolated temp root. The
run left zero test tables, an empty queue and unchanged original application
data/settings/media/services. Align `TMPDIR` with the already isolated native
test directory for the focused retry and remaining discovered cases. Retain
and reconcile the per-case results from each run, including all skip reasons.

The continuation aligned both the process `TMPDIR` and the PHP test config
with a fresh local test-only directory owned by the native `www-data` process.
It passed the realpath, ownership, writability, no-symlink, database/prefix
and private-settings guards. A separate live-process receipt while all 62
isolated physical tables existed confirmed that the live temp and upload
paths, original empty database prefix and anonymous-read denial were
unchanged. Seven remaining classes ran all 161 cases, including the 159
outstanding case/dataset identities and two repeated harness checks, for
4,033 assertions, one Cargo-only skip and zero failures or errors. The test
teardown left zero isolated tables and removed its dedicated temp root.

The full installed native selection was reconciled against the exact fresh
PHPUnit discovery inventory: **814 unique cases, 796 passed, 18 Cargo-only
skips, 12,096 assertions, zero unresolved failures or errors, and all 97
mandatory Cargo-free cases verified**. This is a composite of the first
full run and the successful continuation, with the one failed case replaced
by its verified successful retry. The earlier temporary table, public-reader
permission and temporary-path harness attempts remain retained. This
qualification establishes complete selected case coverage with expected
Cargo skips; it was not an uninterrupted full-suite green run.

The 18 expected Cargo-only skips were reviewed against their source guards:
four in `PageOwnedCargoStoreTest`, twelve in `GalleryLayerSetOccurrenceTest`,
one in `ShownPdfMetadataProducerTest` and one in `PdfPageRoutingTest`.
Cargo is intentionally absent from this supported-version lane. The
independent mandatory inventory verifier found all 97 required cases in the
composite report. The complete private evidence is in the host-only
`testing/qualification-8082/compatibility-20261227-d7284db01ee4/` directory
of the local MediaWiki test project, including `native-composite.xml`,
`native-composite-summary.json`, `native-skip-review.json`,
`native-ci-normal-public-required.xml`, `native-local-temp-cleanup.json`,
`stable-performance-report.json`, `candidate-performance-report.json`,
`reader-smoke-settled.json`, `resource-loader-syntax.log`, `backup-receipt.json`
and `after-final.json`.

Final independent 8082 verification matched all 3,181 package bytes and modes,
private HTTP guard, original database prefix, completed migration, 12 pages,
37 revisions, three accounts, 20 watchlist memberships, three original uploaded
files, four settings files and all four other services. Both the native test-table
count and the job queue were zero. The authenticated root serves MediaWiki
1.44.6 and Layers 2.0.0-alpha.1 in the exact corrected image. The subsequent
independent 8080 verification again matched all 2,018 runtime files, full Git
commit and root API, Special:Version and completed maintenance, with migration
true, editing enabled and zero jobs. These are the two current local development
builds. The public release remains unchanged; the reference performance,
manual accessibility/device and wider release gates retain their documented
scope.
