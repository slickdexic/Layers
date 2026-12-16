# M4 browser qualification

**December 15, 2026 · OPS-1/2/3/4, DATA-1, HIST-4/5/6/8, TYPES-2/3/4, SRCH-1/2 and CARGO-1/3.**
Use the local synthetic fixtures in [Release checks](RELEASE_CHECKS.md#local-browser-fixtures).
Never point missing configuration at the shared wiki or production.

## PDF history regression

**December 16, 2026 · HIST-1/2/4, FEAT-9, OPS-3/4, CARGO-4.**
Use `tests/e2e/page-owned-media-fields.spec.js` on a disposable
localhost:8080 fixture with neither optional extension installed.
Select the case beginning `history identifies equally named sets`.

1. Create layer set A on two images and on both pages of one PDF.
   Save the two PDF pages together. Reopen the PDF from the article,
   add a second linked layer to each page and save both again. Finally
   save A on the two slides. Expect six distinct edits.
2. Match each API revision ID to its exact automatic comment. Five
   should say **Added layer set “A”**. The second PDF Save should say
   **Edited layer set “A” on PDF pages 1–2** once. Open history and
   check that both actions name the correct parent. First Saves must
   use the first-edit Undo action. The second PDF Undo must point to
   the preceding PDF revision with the same set.
3. An in-memory duplicate first PDF comment passed the old substring
   check and failed the revised comparison. Keep this as a negative
   control when changing history expectations.

The revised case and two related field and visual history cases passed
on MediaWiki 1.45.3 with SQLite, using all 1,979 runtime files from
`98ff56b2`. There were no skips or retries. A separate SQL check
confirmed the six revisions, their parents, comments and tags.

Fresh discovery before strengthening this case reconciled the 247 IDs
below. Those reports represent the earlier runtime at `97b28f45`.
Repeat the matrix on the release build before claiming full coverage.

## Catalogue candidate browser results

**December 16, 2026.** Fresh discovery reconciled all **247 distinct
Chromium cases in 45 files** on the working build. The three complete
reports used one worker and zero retries. No unexpected or flaky
case appeared. Every skip had a passing execution elsewhere.

| Run | Passed | Skipped | Seconds |
| --- | ---: | ---: | ---: |
| General · `m44-general-56ae` | 231 | 16 | 852 |
| Cargo and Page Forms · `m44-cases-56ad/rateCombined` | 41 | 206 | 594 |
| Both removed · `m44-cases-56ad/nativeFinal` | 37 | 210 | 370 |

All 17 installations matched 1,979 runtime files. See
`tmp/m44-cases-56ad/verified.json` for identities, report hashes,
case mapping and the process-only localhost overrides. The field
checks covered the same retained revision 123. Re-enabling Cargo
restored its values on warmed, fresh and historical reads. Final
readback found one archived upload, no hidden flag and no owner
access override. The earlier fixture's archive count does not apply.
The independent [SOP checks](OPTIONAL_CARGO_ACCEPTANCE.md#sop-and-upgrade-controls-after-the-catalogue-repair)
include Page Forms alone. Keep the owner screen decision separate.

**M4.4 · OPS-3/4, HIST-8, FEAT-9, SEC-2, CARGO-4.** The working
copy builds on `9231514f` with the shared history and catalogue changes.
Check the runtime and test hashes before reusing these results.
Use [the release procedure](RELEASE_CHECKS.md#reconcile-browser-cases)
to reconcile complete reports. Individual suites explicitly skip
unavailable configurations.

The independent readback verified 37 original slot pairs and their
revision chains, five Copy chains, three search or report chains,
the legacy set, five migrated copies, both plain controls and nine
original scoped slot pairs. Of 17 visual comparisons, the largest
valid difference was 2.19%. The deliberate invalid name containing
a space produced 98.99% separately. The general run included the
pre-migration accessibility case. The migrated accessibility check
ran separately. All 31 disposable sites across accepted and
excluded attempts were removed. The shared site's metadata matched.

Use `tmp/m44-general-56ae/README.md` and `chains.json`. The frozen
manifest is `tmp/m44-general-56ac/checksums.json`. It predates the
runs and covers all 65 browser inputs. The later benchmark edits
are under `tests/perf` and have their own identity record.

### Excluded attempts

The original general run had 230 passes and a closed local connection
on a scoped owner read. With both extensions installed, the first
attempt passed 39. A historical page timed out at 20 seconds waiting
for the load event after the equal-pressure reorder. A different case
timed out at 10 seconds waiting for the PDF draft dialog. The page
reported that page 1 could not open. The 498 matching local access
records showed no HTTP 429 or other 4xx or 5xx. An API failure in a
200 response remains possible. The two optional databases had
independent rate counters. Preserve `tmp/m44-cases-56ac/rateCombined`
and `site-http-summary.json`. These attempts do not count toward
qualification.

Repeat whole suites sequentially from clean fixtures. Require the
original test timeouts and zero retries. Check that the IPv4-only
test launch preserves every project, title, path and timeout. The
local [transport comparison](#local-browser-timing-after-the-catalogue-repair)
does not establish the cause of either interruption.

## Large slide catalogue on the local candidate

**HIST-8, TYPES-4, SEC-2, PERF-5, OPS-1/3.** The published base is
`9231514f`. Both measured builds contain the local shared history
implementation. Only `src/Migration/SharedHistoryCatalog.php` changed
between them. The synthetic MySQL fixture ran on localhost:8080 using
MediaWiki 1.45.3 without Cargo or Page Forms.

Migration can display the two sets of `Deck` as `Deck (intro)` and
`Deck (outro)`. Neither display label is the original slide name.
The lookup now includes the text before the first space in the same
indexed name query. Legacy slide names cannot contain spaces. Matching
the original save ID and destination page ID against the copied ID
still decides which rows belong. A decoy called `Deck (intro)` did
not appear. Existing migrations need no index rebuild or conversion.

### What changed

Each cell gives **median / p95 milliseconds** for a complete anonymous
HTTP response, including a new IPv4 connection. Each route had one
warm-up and 21 measured reads in each condition. The 252 samples
exclude browser painting. The original Windows address-selection
probe spent about two seconds connecting and is separate.

| Route | Before, 8 rows | Before, 100,008 | After, 8 rows | After, 100,008 |
| --- | ---: | ---: | ---: | ---: |
| Owner revision history | 153 / 164 | 514 / 576 | 163 / 183 | 160 / 182 |
| Owner shared versions | 115 / 119 | 476 / 509 | 122 / 133 | 116 / 130 |
| Standalone shared versions | 103 / 109 | 106 / 128 | 111 / 121 | 108 / 119 |

A separate SQLite probe used 100,000 distinct unrelated slides.
Ten timed lookups of the two named sets went from 201 fallback
queries and a median 211.37 ms to zero fallback queries and 1.10 ms.
Direct lookup of one set issued zero fallback queries on both builds.
These are local regression measurements. The separate
[100-layer benchmark](PAGE_HISTORY_PERFORMANCE.md#catalogue-candidate-benchmark)
covers the server portion of Save and historical viewing for PERF-5.

### Repeat before release

1. Use a disposable local fixture. Save two versions of each set and
   two standalone versions. Include a same-label decoy. Place the
   target rows after 100 slides with 1,000 synthetic retained versions
   each. Verify both owners, the migration tag and the saved IDs.
2. Compare each build with only the eight control rows and with all
   100,008 rows. Keep the target IDs and owner revision fixed. Use
   the same route order, host and address family. Check every body.
   In Chromium open the four owner and two standalone versions.
   Verify text, no decoy, no standalone Restore and unchanged slots.
3. Check the direct and named-set paths against the distinct-name
   fixture. Investigate any fallback batches on standard generated
   labels. Keep the verified ID fallback for customized labels that
   put the source elsewhere. That exceptional path can still scan
   the catalogue in batches of 500. Never hide the originals to
   satisfy a timing target.
4. Preserve the runtime hashes, query counts, timings, original-row
   checks and fixture cleanup. See `tmp/shared-s7-catalog/README.md`,
   `verification.json` and `99-cleanup.json`. The separate native
   measurements are in `tmp/m4-catalogue-lead/{before,after}.json`.

## Local browser timing after the catalogue repair

**OPS-3/4, PERF-0, PERF-2.** The original [transport question](#local-timing-follow-up)
concerned two waits of about 26 seconds before PHP. On the quiet
localhost fixture, the same anonymous template page was loaded in
12 matched pairs per condition after a warm-up. Each pair used one
fresh and one reused browser context. These are medians in ms.
All 48 requests reached the intended PHP page without redirects.

| Resolution and context | Request start | PHP entry | PHP through shutdown | Full load |
| --- | ---: | ---: | ---: | ---: |
| Default, fresh | 311.8 | 314.1 | 77.5 | 2,531.5 |
| Default, reused | 0.8 | 4.1 | 30.3 | 1,167 |
| IPv4, fresh | 1.6 | 4.4 | 79.9 | 1,914 |
| IPv4, reused | 0.8 | 3.4 | 32.0 | 1,090 |

The browser reused an actual connection for seven default and nine
IPv4 navigations in the reused contexts. A 500 ms delay completing
the request headers produced an Apache request timestamp at about
1 ms and entry into PHP at 502–503 ms. The temporary timing code
was removed and the fixture entry point matched its initial hash
after each test. See `tmp/m4-catalogue-lead/quiet-joined.json` and
`ipvfour-joined.json`.

A separate socket check found that the local IPv6 listener refused
the connection after 2,037 ms. IPv4 connected in 1 ms. This explains
a repeatable startup cost. Neither the quiet pairs nor the earlier
busy pairs reproduced a 26-second delay. Its cause remains unknown.
Do not extrapolate these times to readers on another wiki.

For this host only, keep `http://localhost:8080` and select IPv4
using Node's `--dns-result-order=ipv4first` and Chromium's
`--host-resolver-rules=MAP localhost 127.0.0.1` in the test processes.
Compare project names, paths, case IDs and timeouts against ordinary
discovery before running. Make sure the skin's logo returns the file
on the disposable site. A request for a missing asset can redirect to
the main wiki and delay full page load long after the layer appears.

## Earlier shared versions on the local candidate

**December 15 · HIST-2/4/8, OPS-1, DATA-1, SEC-2, UI-3, TYPES-4.**
The [latest S7 results](UPGRADE_PATH_ACCEPTANCE.md#five-pages-after-the-catalogue-repair)
cover the fresh upgrade and an existing migration, each with 24 Views
and eight comparisons. Restore, Undo and the refusal cases are recorded
separately. Review `tmp/shared-s7-56ac/Review.html`. The working tree also
passed all 19,387 Jest tests across 344 suites. These focused browser
runs supplement the complete three-report inventory above. Hosted CI
on the new checkpoint is pending.

## Local qualification on 9231514f

**December 15 · FEAT-9, UI-3, HIST-6/8, CARGO-1/2/3/4, SEC-2,
OPS-1/3/4, TYPES-2/4.** The installed code matched the published
commit on all 1,974 runtime paths. The browser tests included two
local corrections for Save and textbox verification. These tests
postdate the hosted runs. Check the exact test hashes in
`tmp/m44-general-923c/checksums.json`.

Fresh discovery matched **247 distinct Chromium cases in 45 files**.
The verifier accepted three unfiltered reports with one worker, zero
retries, zero failures and zero flaky results. Each skip had a pass in
another configuration. See `tmp/m44-cases-9231/verified.json` for the
case IDs, paths, test and report hashes and the archive readback.

| Run | Passed | Skipped |
| --- | ---: | ---: |
| General, `m44-general-923c` | 231 | 16 |
| Both extensions, `rateVerified` | 41 | 206 |
| Both removed, `nativeFinal` | 37 | 210 |

Ten field cases passed on both field installations. Five needed
the combined setup. One used retained revision 770 after removal.
All four archived uploads had clear visibility flags at final read.
The migrated accessibility check passed independently.

The final general run matched the original 37 owner slot pairs and
revision chains, five Copy chains and three search or report chains.
Both plain migration controls and all five intended copies matched.
Of 17 comparisons the largest valid change was 2.19%. The deliberate
invalid spaced slide name accounted for the separate 98.99% result.
All nine additional scoped originals retained their slot contents.
The final 17 disposable sites were removed after verification.

### Excluded attempts and test repairs

* **PDF Save.** The combined run stopped at the first prerequisite
  response, which had no error code. The captured page then contained
  the correct Save refusal. The transaction checks each new page
  before publishing. The first response alone cannot prove which
  check failed. The revised test records all reads through the notice,
  allows one or two, validates any earlier success and requires a final
  `ratelimited` response. No extra reads or publication may occur
  during the 61-second wait. Verify both field references after one
  manual Save. A real first-check refusal passed. A separate control
  replayed a valid first response from the same fixture and got a real
  second refusal. The simulated case counts only as a diagnostic.
* **Formatted textbox.** Revision 80 stored the top of the box at
  y = 8.97 with 8 px padding. The fixed sample starting at y = 40
  missed the entire line. On both independent fixtures at that revision the article, viewer
  and diff each showed 642 ink pixels including 82 red ones inside the
  saved box. Use its padded bounds, require both red and other ink,
  and retain the rich text and font assertions. The separate full
  tools journey passed after the fixture quiet interval. Keep
  `tmp/m44-general-9231/textbox-ink.json` with the three captures.
* **Standalone image.** A localhost API connection closed while
  reading the owner revision before the rotated editing assertions.
  Keep the report as an interruption. Repeat on a fresh scoped owner
  with the retained gallery revision. No timeouts or limits were raised.

The PDF and textbox controls passed independently before inclusion
in the full local inventory. Never replace a failed report with
selected passing cases.

### Local timing follow-up

The optional Cargo access run passed. Two supplemental variants stopped
at separate 14-second navigation timeouts. Across 37 instrumented
navigations, one signed-in redirect waited about 26.2 seconds before
PHP began. An anonymous direct request without a redirect waited
26.8 seconds before PHP, even before a visibility change. The PHP
steps in those samples took 16–45 ms each. No explicit client retry
was observed. This does not establish a cause for the connection loss.

See `tmp/m44-timing-9231/README.md`. Compare reused and fresh browser
contexts on a quiet localhost fixture. Record browser request start,
web-server acceptance and PHP entry. Do not infer production latency
from these simultaneous test runs or change release timeouts to hide
a failed navigation.

### Gallery recording boundary

One combined attempt included both 12 bar and 8 bar while checking
the second page. The screen showed only 8 bar and 34 psi. In 18
turns on the same synthetic article, every paint matched both the
page indicator and canvas orientation. The recorder caught a wide
page 1 repaint 20 ms **before** Next received the click. Both values
of the new portrait page were then correct. See
`tmp/m44-cases-9231/gallery-trace.json`.

Use a one-shot capture listener on the actual navigation button to
clear the recorder at the click. Keep every subsequent paint in the
comparison. A separate focused run of this test refinement passed
both gallery orders, historical tokens, viewer navigation, editor
destinations and exports. It is separate from the three complete
reports. No viewer code or wait time changed.

## PDF Save check on 9231514f

**December 15 · FEAT-9, UI-3, TYPES-2/4, HIST-6, CARGO-4.**
See the [candidate record](IMPLEMENTATION_HANDOFF_PLAN.md#pdf-save-checkpoint-on-9231514f).
On the local wiki use the ordinary editor separately from the archive
test. Do not reduce any limits. With `LAYERS_TEST_PDF_TURN_LIMIT=1`
run the existing PDF creation limit case on a clean site. At the
refused page turn press Save while the same limit is active. Check
the API error code, visible message above the editor and assertive
live region. Compare the layer content, image, active page, selection,
Undo timeline and owner revision. Wait 61 seconds. Confirm zero
publication requests, then turn and save manually. Require one publish
and both pages' linked values. Keep `turn-limit.png`, `notice.png`
and `save-limit.png`.

The separate recovered textbox run used the same real allowance,
including the earlier archive and editing steps. Its readback is
in `tmp/m44-save-9231514f/readback.json`. The editor preserved the draft
through refusal and cooldown. There was no automatic retry. The new
helper reports a refused prerequisite immediately. A failed or delayed
publish still needs the existing saved-page check.

All 16 M4.4 browser cases passed across 19 targeted executions on
the four optional extension configurations. The retained SOP at
revision 180 kept native readings and displayed saved tokens after
removal. Re-enabling Cargo restored 51 psi on the image and 34 psi
in the full-size PDF. History kept `{{reading}}`. See
`tmp/m44-save-9231514f/field-coverage.json` for case IDs. The
[full local rerun](M4_BROWSER_QUALIFICATION.md#local-qualification-on-9231514f)
is recorded separately.

## Combined qualification on efa3da5d

**December 15 · OPS-1/2/3/4, UI-3, FEAT-9, HIST-4/5/6/8, TYPES-2/4,
SEC-2, SRCH-1/2, CARGO-1/2/3/4.** See the [combined handoff](IMPLEMENTATION_HANDOFF_PLAN.md#combined-qualification-on-efa3da5d).
The [field matrix](#m44-local-follow-up) adds 16 cases to the
previous 231. Never count filtered passes alone as release coverage.

### Repeat the local workflows

1. Verify a clean checkout and run discovery with one Chromium worker.
   Use the [normal fixtures](RELEASE_CHECKS.md#local-browser-fixtures)
   and separate scoped owners per run. Seed every accessibility owner
   before starting the ten-minute wait. Compare the time of the last
   edit on each fixture, including the additional migrated accessibility
   page. Migration timestamps alone do not establish readiness.
2. Repeat unfiltered with the field variables, M44Sop, Page Forms and
   the archive operator. Check the real editing limit with a fresh
   editor. Preserve the retained revision receipt. Remove the optional
   extensions only from this disposable site, then repeat with the
   retained revision, a separate ordinary editor, no archive operator
   variables and another quiet scoped fixture. Check the field
   values after re-enabling Cargo independently. Do not supply an
   ordinary pilot account as a fallback for an absent fixture.
3. Use [the report verifier](RELEASE_CHECKS.md#reconcile-browser-cases).
   Check the raw JSON, deployment identities, owner revision chains,
   browser screenshots and cleanup separately. Never combine incompatible
   IDs, obsolete results or failed runs into a passing report.

### Additional controls and investigation

The previous CC SOP driver expected no native source preview. That
expectation predates [the approved repair](NATIVE_SOURCE_PREVIEW_BEHAVIOUR_BRIEF.md).
On the same saved revision the updated replay required two pressure
values, two slide notes, a PDF canvas, no backup overlay and no editing
controls in the preview. It passed both with and without Cargo.
Use UTF-8 to compare all six saved definitions including the middle dot.

The first general run refused an accessibility owner aged 8.7 minutes.
A separate field run lost the archive readback connection and lacked a
scoped fixture. The exact old upload was restored independently and the
current upload rechecked. An interrupted archive check must always end
with an independent visibility read before retiring the disposable site.
Two targeted field attempts timed out during concurrent runs. Both
groups passed in fresh attempts with unchanged timeouts. Keep all
initial reports outside the final coverage calculation.


### Reconciled inventory

Fresh discovery matched **247 distinct Chromium cases in 45 files**.
The verifier accepted all three unfiltered JSON reports, one worker
and zero retries. Each skip had a pass in another configuration.
The local `tmp/m44-efa3-all/verified.json` contains each case ID,
its passing installations, the report paths and SHA-256 hashes.

| Report | Passed | Skipped | Failed or flaky |
| --- | ---: | ---: | ---: |
| General fixtures, `m4-replay-efa3da5d` | 231 | 16 | 0 |
| Cargo 3.8.5 and Page Forms 6.0.3, `ratePair` | 41 | 206 | 0 |
| Neither optional extension, `nativeEditor` | 37 | 210 | 0 |

The 16 additions comprise eleven media cases, four optional field cases
and one archive case. Ten ran on both field installations, five required
the combined run's fixtures and the retained gallery check ran after
removal on the same owner, revision 267. Separate targeted runs under
`tmp/m44-field-qual/` covered individual extensions, reactivation and
both thumbnail modes. Static and on-demand checks each recorded a
complete 100 px backup on the warm read and after restoration, plus
three HTTP 200 thumbnail responses. Inspect those logs separately from
the full inventories.

Independent checks matched the original slot contents and parent chains
of 37 pages plus five Copy and three search or report chains. The two
plain migration controls were preserved and all five intended copies
matched. Of 17 comparisons the largest valid change was 2.19%. The
98.99% difference belonged to the deliberately invalid spaced slide
name and its creation control. The extra migrated accessibility run
passed after the quiet period.

The general runs used 17 and 13 disposable sites. The four additional
field and scope installations included three independent scoped seeds.
All candidate runtimes matched 1,974 files. A separate v1.84 report
publisher stayed on its original build. Cleanup followed verification
of all nine scoped owners, eight restored archived uploads on the
combined field site and the shared wiki baseline.

### PDF recovery and the editing limit

Three standalone runs (`standalone`, `nativeRepeat`, `nativeAlone`)
stopped in the same PDF textbox recovery case. All three owners retained
only the seed. The helper waited 20 seconds for a publication response.
An isolated replay succeeded, including a publish response in about
100 ms. Repeating the preceding archive test with the same editor
reproduced the failure even with no concurrent run. Instrumentation
showed an HTTP 200 response with Action API error `ratelimited` on
`layerspdfcreationread` before any `layerspublish` request. This is
the editing allowance, separate from the saved PDF viewer limit.

Use a fresh editor for the ordinary standalone pass. Do not supply
archive credentials in that pass. Run the archive and rate scenarios
on their own fixtures as well. Keep the configured limits and real
refusal checks. The four-case `proof` diagnostic captured a raw error
label, unchanged work and one successful manual Save after 62 seconds.
See the [Save behaviour brief](PDF_CREATION_SAVE_BEHAVIOUR_BRIEF.md).
The failed inventories and separate diagnostics are excluded from
the three accepted reports.

### Supplemental page timing

- All four supplementary archive and owner combinations passed their
  content checks. In the Cargo-only follow-up two 14-second waits
  expired. With a diagnostic 45-second navigation allowance the
  anonymous page took 28.72 s, then 29.009 s on a separate replay.
  The timed article requests reached PHP after about 27.75 s. PHP ran
  for 10.9 and 12.7 ms. Page Forms alone took 1.151 s and the pair
  took 1.003 s end to end. The simple idle Main Page control was fast.
  See `tmp/m44-field-qual/timings/README.md` for the later checks,
  including the two combinations still listed as outstanding in the
  earlier targeted ledger.
- Keep the navigation and Save timings separate. The PDF refusal was an explicit
  API result. The navigation delay before PHP remains unexplained. Recheck on the local test wiki before
  release using one worker, no parallel jobs and the same timeout.
  Compare browser request and response events to the server start
  time, including any redirects. Record whether the wiki accepted a
  revision. Do not increase global waits or silently resend a Save.
  These tests give no production latency estimate.

## M4.4 local follow-up

**December 15 · FEAT-9, DATA-1, HIST-6, SEC-2, TYPES-2/4, UI-3.** The
[preview and export checks](IMPLEMENTATION_HANDOFF_PLAN.md#draft-previews-and-export-access)
postdate the combined run below. Use `tests/e2e/page-owned-media-fields.spec.js`
on a fresh, disposable native installation. Set `LAYERS_E2E_DISPOSABLE=1`,
`LAYERS_FIELD_TEST_SERVER` to its localhost:8080/layers_m44_... base URL and
supply its synthetic editor through `LAYERS_FIELD_TEST_USER` and
`LAYERS_FIELD_TEST_PASSWORD`. Never print credentials. Use one worker.

Run four passes on separate synthetic accounts or let the counters
cool down between passes. All eleven cases passed locally without either optional extension.

1. Use `--grep-invert "whole-page source preview|PDF creation limit|rotated sentences|history identifies"`
   for the original five cases. Check equal pressures, image and PDF
   navigation, mixed recovery, changed rows and visual history.
2. Use `--grep "whole-page source preview"` for the native case.
   Check the read-only preview, both PDF page turns, Cancel, a stale
   base, Save and history. Keep `source-preview.png`, `slide.png`
   and `stale-base.png`. Repeat with Cargo alone.
3. Set `LAYERS_TEST_PDF_TURN_LIMIT=1` and select only
   `--grep "PDF creation limit"`.
   Require real turn and Save refusals, then a manual retry after
   61 seconds. Retain `notice.png`, `turn-limit.png` and `save-limit.png`. Never
   reduce the configured limits to make the test pass.
4. Use `--grep "rotated sentences|history identifies"`. Confirm both
   pressures at 85% and 125% zoom in text, a textbox and a callout on
   a slide, image and saved PDF. Check the zoom again after typing.
   Reload immediately while editing.
   Do not force persistence or wait for autosave before reloading.
   Verify a same-editor copy, a rejected cross-owner paste, a mid-edit
   reload and the unchanged owner text. Inspect all three export regions.
   Require one View Layers and one Undo action for each of two photos,
   one PDF and two template slides sharing a label. Compare the suffixes
   with the exact parents and verify the link targets. Keep `history.png`,
   `edited-*.png`, `slide.pdf` and `slide.png`. See the
   [verification record](IMPLEMENTATION_HANDOFF_PLAN.md#rotated-fields-and-history-labels).

The earlier full run covers only its recorded build.

### Optional fields on a disposable SOP

Use the same localhost-only guard and account variables as the native
test. Run `tests/e2e/page-owned-optional-fields.spec.js` with one worker.
Use a fresh local editor for each case. Set only the flags for installed
extensions. A skipped case gives no evidence.

1. With Cargo alone, create `Template:M44Sop` with the following source
   and use Cargo's **Create data table** on that template. Use an empty
   fixture table. Do not enable either Layers report writer.

   ```wikitext
   <noinclude>{{#cargo_declare:_table=M44Sop|Batch=String|Photo=File|layerset=String|Reading=String}}</noinclude><includeonly>{{#cargo_store:_table=M44Sop|Batch={{{Batch}}}|Photo={{{Photo}}}|layerset={{{layerset}}}|Reading={{{Reading}}}}}</includeonly>
   ```

2. Set `LAYERS_TEST_CARGO=1` and select `--grep "Cargo gallery"`.
   The template receives a scalar query result per saved surface. The
   same layer set contains a separate native field placed in the editor.
   Expect A, B, Guide, Manual in ascending order and the reverse in
   descending order. Check both page turns and each editor's owner,
   revision and surface. The anonymous historical test is separate from
   this signed-in gallery case. Keep the three card captures and six PDFs.
   Check the actual export canvas text by page orientation. The source
   PDF uses single glyphs for its original title. The fixture's field
   labels are whole strings. Print checks the print frame before spooling.
3. Install Page Forms too. Repeat the gallery case. Set `LAYERS_TEST_FORMS=1` and select
   `--grep "Page Forms reorders"`. The step template's store must stay
   inside `<includeonly>` so the template itself never contributes a
   placeholder row. Check form order, both PDF pages, anonymous reads,
   Cancel, Save, exact saved layer content and history. Expect two rows
   even after layer-only edits. Remove Inlet in a draft. Require a dash on PDF page 1
   and 23 bar on Outlet. Check plain media with no base and a stale
   base after a real layer-only Save. Keep `form.png`.
4. Record the second gallery case's `retained-revision` attachment.
   Disable Cargo on the fixture, run the normal updater and leave the
   warmed SOP intact. Remove `LAYERS_TEST_CARGO` and repeat step
   3 with Page Forms alone. Disable Page Forms and rerun the native
   controls. Disabling a plugin tests removal. A clean install without
   either extension is a separate requirement.
5. **Retained owner.** On the same site set
   `LAYERS_TEST_RETAINED_REVISION` to the captured owner revision.
   Select `--grep "retained gallery owner"` on a freshly warmed case
   after disabling Cargo. The anonymous test checks two normal reads,
   purges only that synthetic SOP, checks a fresh read and opens its
   parent. Do not purge before the first two reads. Also check both
   PDF export pages on the first visit and in history, then turn Cargo
   back on without changing the SOP. Compare the first restored result
   with a fresh parse. The token follows the [approved display](OPTIONAL_FIELD_FALLBACK_BEHAVIOUR_BRIEF.md).
   A successful check of a newly created native SOP cannot replace this
   test of the retained one.

### Archived PDF and owner access

**SEC-2, HIST-6, SRCH-1/2, FEAT-9, CARGO-2/4.** Use the isolated
localhost fixture and the synthetic editor variables above. The
additional test `page-owned-archive-fields.spec.js` needs a separate
synthetic operator on that site with `reupload` and `deleterevision`.
Provide that operator only through `LAYERS_TEST_ARCHIVE_USER` and
`LAYERS_TEST_ARCHIVE_PASSWORD`. The editor and anonymous reader must
remain ordinary readers of the archive. Never use real accounts.

1. Run the spec with one worker. It creates the image and both PDF
   pages, publishes fields and replaces that unique upload. It checks
   the original SHA-1 and timestamp against the pin. The archive ID
   comes from MediaWiki's archive name. Do not derive it from the pin.
2. Stop the first Print read until the operator has hidden only the
   archived file content. Require the final read to refuse the export.
   Keep the print frame intercept active to avoid real printing. Check
   the warm article before a purge, then check the two current-file
   thumbnails on a fresh parse. Inspect `hidden.png`. The photo's edit
   control stays. The hidden PDF receives no Layers controls or canvas.
3. Restore the same archive entry even on failure. Verify the new file
   is still current, both original PDF pages print from the same tab
   and both saved slots match. Check `restored-thumbnails.json` for the
   first responses. Do not purge after restore. A failed restore is a fixture
   failure. Keep the disposable site isolated until resolved.

   **Repeat with on-demand thumbnails.** Serve MediaWiki's own
   `thumb.php` with the same isolated configuration as `index.php`.
   Use `$wgThumbnailScriptPath = $wgScriptPath . '/thumb.php';` and
   `$wgGenerateThumbnailOnParse = false;` only in this disposable
   fixture. Run the same spec again.
   Require a successful first anonymous reload after restoration
   without a purge. The annotated PDF must paint 12 bar on a canvas.
   The ordinary backup stays an image. Compare the saved thumbnail
   responses between runs. Keep any failed captures.
4. In a separate test of owner access, open the PDF and apply a
   temporary per-title MediaWiki read denial to the synthetic SOP
   during Download. Retain the unmodified independent SOP. Revisit
   the article, PDF editor and full-size views as reader and editor.
   Check both the saved owner and the control using distinctive words
   found only in their layers. Record title matches separately from
   snippets in Special:Search and native list search. Restore access
   and repeat without changing the document.
5. Repeat with all four extension combinations. In the preview change
   12 and 8 bar to 19 and 23. When only the PDF is unavailable, the
   image still shows 19. Inspect both PDF page IDs in the preview
   map. Check native source preview without Page Forms and the form
   otherwise. Compare the two ordinary SOP rows where Cargo is present.
   Never enable shared reporting. Use `--grep "a removed Cargo row"`
   in the optional spec for a separate fresh-parse default and blank
   check. Keep the [results](IMPLEMENTATION_HANDOFF_PLAN.md#archived-pdf-and-owner-access)
   separate from full candidate qualification.


## Combined qualification on f8aeb96a

**December 15 · OPS-1/2/3/4, CARGO-1/2/3/4, HIST-4/6/8, TYPES-2/4,
DATA-1, SEC-2, SRCH-1/2, FEAT-9, UI-3.** The tested commit is
[`f8aeb96a`](https://github.com/slickdexic/Layers/commit/f8aeb96ab3cbb0bfaf214709d98755dfe33d3499)
on `codex/v2-cargo-optional`. Both hosted jobs checked out that SHA.
[General CI](https://github.com/slickdexic/Layers/actions/runs/49473782195)
passed 19,312 JavaScript tests, 1,716 PHPUnit tests, 13 benchmark
controls, two growth controls and 22 release checks. The
[native job](https://github.com/slickdexic/Layers/actions/runs/49473782147)
ran 589 tests with 18 expected skips. Both complete local
[native inventories](NATIVE_REGRESSION_TESTING.md) matched, including
the paired Cargo and MySQL results. Hosted and local verification of the
3,024-file archive produced SHA-256
`81d81b169463710080790aa1bae8f4c4de53e45c798ac86195cc16adf4d135bc`.

Use `tmp/m4-qual-f8aeb96a/Review.html` for the local owner comparison.
It links to eight additional Page Forms captures. Keep raw results and
private inventory records outside published packages.

### Optional Cargo and Page Forms

- The same CC form with repeated images, slide notes, an annotated PDF
  and a plain backup ran before and after enabling stock Cargo 3.8.5.
  The draft Outlet read 19 bar while Inlet kept 15 bar. A reordered
  draft used 23 bar. Cancel and stale previews did not publish either.
  The final SOP and ordinary table agreed at 15 and 9 bar. The separate
  card updated without re-saving the card. All 23 saved revisions and
  six form or template definitions matched independent reads. An initial
  copied driver had the wrong relative helper path. It resumed before
  the first layer edit from the verified first form revision.
- On the fresh mixed page the ordinary row survived Save, edit, two
  rebuilds, replacement population and history Restore at revision 9.
  SQL and anonymous active-table queries agreed. SQL showed zero surface
  and layer rows in active and replacement tables after population and
  Restore. Both generations were present in the inventory. Each store
  mode alone and both together showed exactly one warning on Preview.
  Ordinary previews and both anonymous article reads had none.
- The [old-wiki inventory](SHARED_REPORT_UPGRADE.md) held the v1.84
  publisher even after history confirmation. Both calls left the four
  surface, five layer and one SOP rows unchanged. An offline restore
  matched 3,006 files and 15 selected tables with SQLite integrity
  checks. Compare files before opening SQLite readers, which can change
  shared-memory files. The first comparison opened a reader after
  hashing. The clean copy and separate restore matched in that order.
- A second v1.84 fixture used only an ordinary SOP table and query.
  Initial review was required. After verifying the synthetic history it
  passed inventory before and after switching code. The rendered report
  and anonymous API both retained the same value. The branch still
  advertises 1.8.3 against v1.84's 1.8.4. This is a code compatibility
  rehearsal. Retest an actual release version before offering an upgrade.
- The [S7 replay](UPGRADE_PATH_ACCEPTANCE.md) used MySQL without Cargo.
  Check the three PDF pages separately and retain the namespace refusal
  as a passing control.

### Browser verification

All 231 IDs in 42 files passed in one unfiltered Chromium run with
one worker in 21 minutes 59 seconds. No skips, retries, failures or
flaky cases. Fresh discovery from `scripts/verify-browser-suite.py`
matched the report. SHA-256 of `ready-full/editor/release/results.json`
is `89eb7724036dc471ce2517f5fd715d2f28a5c22ad7b789cdec4984c766ddc61f`.
Use `ledger.json` for the individual IDs.

- All three migration sites retained their original seed editors after
  the ten-minute quiet period. The supplementary migrated accessibility
  probe first stopped inside that period without editing. It passed
  after the wait. The main run started after the wait and passed once.
- Independent reads matched 37 original slot pairs and parent chains
  across editor, scope, adoption, history and accessibility. Five Copy
  and three search or report chains also matched. The search word
  disappeared and both hold tables were empty. The first independent
  verifier used the former table names and returned an API error.
  Repeating with the actual `_hold_final` suffix passed. No test
  assertions or served code were changed.
- Migration preserved both plain controls and made all five expected
  copies across Project, Template, its consumer and two CC pages.
  Direct changed only `layerset=on` to `layerset=labels`.
  Of 17 comparisons, the greatest valid difference was 2.19%.
  The 98.99% change belongs to the intentionally invalid spaced slide
  name and its creation control. It had no saved slide to compare.
- Eighteen candidate sites each matched all 1,967 runtime files. A
  separate v1.84 publisher stayed on its old code. The twentieth site,
  S7, matched both complete archives. All sites used local synthetic
  data. Cleanup checked the private paths and shared site metadata.
  The local packet contains `runtime.json`, `chains.json` and
  `cleanup.json`. Owner decisions remain separate.

## Targeted follow-up

**December 14 · Page Forms checkpoint · FEAT-9, HIST-6, TYPES-2/4, UI-3, CARGO-2/4, OPS-3/4.**
The [preview](PAGE_FORMS_PREVIEW_BRIEF.md) is on
[`codex/v2-cargo-optional` at `2016eb00`](https://github.com/slickdexic/Layers/commit/2016eb0062a52a74ef5d08e6d29717dcf5c8bb2a).
[General CI](https://github.com/slickdexic/Layers/actions/runs/49467631034)
and [native MediaWiki CI](https://github.com/slickdexic/Layers/actions/runs/49467631025)
passed that exact commit. See [checkpoint results](M4_BROWSER_QUALIFICATION.md#page-forms-checkpoint-2016eb00).

The fresh SOP replay passed with and without Cargo. All eight review
screens matched before and after the size fix. Five targeted browser
cases passed without retries, including three migration checks. All
231 case IDs matched discovery. Full release coverage remains open.

The earlier `2016eb00` preview checkpoint still contained the pilot
writer. Keep its evidence separate from the combined qualification.
Owner screens are in `tmp/m4-pf-2016eb00/Preview-review.html`.

## Page Forms checkpoint 2016eb00

**December 14 · FEAT-9, HIST-4/6/8, SRCH-1/2, UI-3, TYPES-2/4, CARGO-1/2/3/4, OPS-3/4.**
[The initial preview commit](https://github.com/slickdexic/Layers/commit/f7b6107949639edc276442244a23a204e0ae41fa)
passed the native workflow. [Its first general run](https://github.com/slickdexic/Layers/actions/runs/49466751960)
passed all JavaScript tests but reported 80.3 KB against the history
module's 80 KB limit. The one-file follow-up shares view disposal and
rendering and uses the existing batch path for early reads. All 268
focused viewer tests passed. The unchanged cap now measures 79.8 KB.

| Final check | Result |
| --- | --- |
| Hosted general | 339 suites, 19,312 JavaScript tests, 1,716 PHP tests and 4,264 assertions. All 13 benchmark controls, two growth checks and 22 release tests passed. |
| Hosted native | MediaWiki 1.44.6 without Cargo ran 587 tests, 8,949 assertions and 17 expected skips. All 22 mandatory checks passed. |
| Local native | MediaWiki 1.45.3 ran 587 tests and 9,188 assertions without Page Forms or Cargo. All 22 mandatory cases passed. The 82-test Cargo run passed 2,554 assertions, including all 17 skips matched by class and test name. |
| Package | Local and hosted checks agreed on 3,022 files, 234 ResourceLoader references and SHA-256 `06eb272e029d749b2e98395020740b03f9147b81ecdfc3fc930726589109d639`. |
| Discovery | All 231 Chromium case IDs in 42 files matched earlier discovery. Count only executed cases below. |

Use `tmp/m4-pf-checkpoint/checkpoint.json` for the workflow receipts
and the cross-check of skipped cases. The first fixture on `f7b61079`
clicked before the saved text box opened. The test now waits for that
layer and uses its actual coordinates. No editor code changed. The fresh final archive passed this step. The native, search and
migration sites were seeded before the one-file follow-up. Before the
final checks all 1,966 runtime files on each site matched `2016eb00`.

### Station 7 on the final checkpoint

The full form rehearsal ran from a fresh archive of `2016eb00` at
localhost:8080 on MediaWiki 1.45.3, Page Forms 6.0.3 and Chromium 145.
The first pass ran without Cargo. The second used stock Cargo 3.8.5.
All 1,966 runtime files matched the commit. The eight review screenshots
matched the earlier `f7b61079` captures byte for byte. The size repair
preserved the displayed results.

- At revisions 20 and 23, Outlet previewed 19 bar and Inlet 15 bar on
  the same photo. Both slide notes, PDF page 2 and the plain backup
  appeared. Reordering, removal, Cancel, missing revision IDs, stale bases,
  new pages and a simulated empty layer read passed in each configuration.
- After a separate Save at 30, the independent Cargo card showed 9 bar
  without another card edit. Removing and returning Inlet at 31 and 32
  preserved all five layer sets. In a subsequent preview, full-size
  Outlet showed 19 bar while the anonymous article response and ordinary
  SOP table kept 9. An unmatched set left the adjacent saved set intact.
- Readback compared all 21 SOP revisions and two card revisions, both
  slots, all six form and template texts and the final SOP rows. No
  draft values were stored. Historical inline and full-size views kept
  the saved tokens. See `tmp/m4-pf-2016eb00/Preview-review.html`,
  `proof/evidence.json`, `readback.json` and `runtime.json`.

### M4 browser checks on 2016eb00

Use `tmp/m4-pf-checkpoint` for the local evidence. Fresh installs on
localhost:8080 ran MediaWiki 1.45.3. The sites kept synthetic page data
through the one-file viewer update. All tests used one Chromium worker
per run, no retries and the required ten-minute interval after seeding.

- **Search, PDF and native gallery.** With Cargo absent, the search
  witness cleared after restoration. The PDF selected page 2 and the
  gallery card selected its own file and layer set. The eight-revision
  owner history returned to both exact seed slots.
- **Optional Cargo.** Stock Cargo 3.8.5 exercised the earlier writer on
  public synthetic content. Both layouts tracked edits and the exact
  restore. Removing the declarations cleared both tables. The two
  owners' seven and three revisions returned to their seed slots.
  Check `report/focused.json` and
  `report/search/final-search-cargo-independent.json`.
  These results do not qualify restricted reports or the separate local
  hold. For the hold, repeat with its own no-publication assertions.
- **Cargo-free migrations.** Verified the original authors of both
  page seeds and all three file revisions. The bare-name, shown-set search
  and migration cases passed. Readback covered 16 pages. The template,
  its consumer, Project page and both CC pages retained the same source
  pin and layers as the migrated file set. Both plain pages stayed at
  their original revisions. The two search owners returned to their
  original slots. See `migrations/authors.json`, `migrations/results.json`
  and the before and after records.
- **Coverage.** Five distinct suite cases passed with zero skips or
  retries. Their IDs match the 231-case inventory in `candidate-list.json`.
  See `browser-matches.json`. The separate Page Forms rehearsal adds
  evidence outside that inventory. A full browser run is still required
  on the eventual release candidate.

## Earlier verification

**December 14 · Page Forms SOP · FEAT-9, TYPES-2/4, HIST-2/6, SRCH-1/2, CARGO-2/3/4.**
The [nested SOP test](PAGE_FORMS_SOP_ACCEPTANCE.md) passed saved-page
checks without Cargo and with optional ordinary Cargo input. Inline and
full-size text boxes followed their own file and set. Form edits, reorder,
removal and return preserved the five saved surfaces. Deleting a form row
does not delete its saved slide text from search. Readback covered 19
revisions on two pages. The separate Cargo card changed from 8 to 9 bar
without a card Save. Keep the shared report hold in force.

**December 14 · Page Forms preview · FEAT-9, HIST-6, TYPES-2/4, UI-3, CARGO-4.**
The [approved preview](PAGE_FORMS_PREVIEW_BRIEF.md#local-verification)
passed the [Station 7 replay](PAGE_FORMS_SOP_ACCEPTANCE.md#form-preview)
on synthetic 8080 with Cargo absent and installed. Draft pressures
followed the correct saved sets. Both slides and PDF page 2 rendered
read-only. Cancel preserved both slots. Stale forms stayed unbound.
The new native regression also ran without Page Forms or Cargo.

**December 14 · Approved shared report trial · CARGO-1/3/4, SEC-2, OPS-1/3.**
The owner approved the [publication hold](SHARED_REPORT_UPGRADE.md).
Local changes follow `b23cf628`. That commit's green workflows cover
the earlier writer. Keep Cargo optional and continue native, field and
gallery qualification independently of upstream work.

- Check existing wikis **before** changing code. The v1.84 fixture stopped
  with both declarations detected and its 4 / 5 report rows and one SOP
  row intact. An isolated offline restore matched 2,992 files and ten
  tables. Existing reporting installations remain on hold.
- Fresh stock Cargo fixtures retained the ordinary SOP row and published
  zero Layers rows to either active or replacement tables. Preview warned
  once across both modes. Ordinary preview and two reader visits did not
  warn. The ordinary-only inventory passed after historical review.
- **Next.** Review the local screens, repeat native and browser checks
  on the release SHA and confirm both hosted jobs. Preserve the old
  publisher fixtures as baseline evidence only. A transition for existing
  publishers still needs separate proof of audience, withdrawal and
  rollback. Never bypass a hold with a rebuild or by disabling Cargo.

**Local verification · MediaWiki 1.45.3, stock Cargo 3.8.5 where installed.**
The Cargo-free CI selection ran 587 tests with 9,175 assertions, 18 expected
skips and all 22 required checks passing. The focused store class passed
all 18 tests with 249 assertions with Cargo. It ran 14 with four skips
without Cargo. The earlier runner setup failures were resolved by loading
the existing MediaWiki test helper in the isolated test bootstrap.

Chromium discovered 231 cases and executed two. Search, PDF and native
gallery coverage passed without Cargo. The first reporting run stopped
before an owner edit because Cargo required an alias for `_pageID`.
After adding the alias, the report case passed on two fresh tables using
the unchanged seed revisions. It verified Save, visibility changes,
Restore, rebuilds and removal of the declarations from the owner.
Independent readback matched all 18 revisions on three pages. Keep both
runs in `tmp/m4-hold-1214`. This is a focused replay, not a new full run.

Review `mixed/proof/warning0.png` for both modes together, `warning3.png`
for the ordinary SOP preview and `article1.png` for the reader. Use
`upgrade/release.log` for the pre-upgrade decision. The backup comparison
was offline. No existing reporting installation was upgraded or reopened.

**December 14 · Published report checks · CARGO-1/3/4, SEC-2, OPS-3/4.**
[`b23cf628`](https://github.com/slickdexic/Layers/commit/b23cf628885c8481e8f2315179781bab73c264f6)
on `codex/v2-cargo-optional` passed [general CI](https://github.com/slickdexic/Layers/actions/runs/49381660927)
and [native MediaWiki CI](https://github.com/slickdexic/Layers/actions/runs/49381660924).
General CI passed 19,311 JavaScript tests, 1,716 PHP tests and 13 benchmark controls.
Cargo-free MediaWiki 1.44.6 ran 585 tests with 8,934 assertions and
17 expected skips. Each skipped test passed separately with Cargo installed.
No promotion to `main` or release tag.

The [stock upgrade and editor checks](OPTIONAL_CARGO_ACCEPTANCE.md#december-14--checkpoint-b23cf628)
preserved both existing report layouts and ordinary SOP data across a
v1.84 upgrade. Removing and returning Cargo preserved all five owner
histories. [Save and rebuild](OPTIONAL_CARGO_ACCEPTANCE.md#december-14--report-writes)
checks cover owner eligibility and independent notes when a pin is unavailable.

**M4 remains open.** A correct write cannot certify every reader or
withdraw previously published results. The subsequent approved hold is recorded above. Continue standalone qualification,
template values and gallery selection without waiting on upstream.

### Earlier checkpoint browser replay · OPS-3/4, HIST-8, CARGO-1/3/4, SRCH-1/2, TYPES-2/4

Fresh Chromium discovery on `b23cf628` matched all 231 earlier IDs, files
and titles. Two focused cases ran in one pass without retries, skips or
failures. The other 229 were discovered only on this commit.

| Synthetic localhost:8080 site | Case | Independent readback |
| --- | --- | --- |
| Stock Cargo | `page-owned-cargo.spec.js` | Seven owner revisions and three control revisions. Restore matched the earlier snapshot. Both report queries ended empty. |
| Cargo absent | `page-owned-search-pdf-gallery.spec.js` | Eight revisions after migration. Search, PDF page selection and native gallery checks passed. |

Both 1,965-file runtime manifests matched the published SHA. Inspect
`tmp/m4-report-b23cf628/discovery.json`, `focused.json` and
`search/final-search-cargo-independent.json` in the local evidence folder.
Retain the full-suite result below against its original commit. Run all
cases on the release candidate after the remaining decisions.

**December 14 · Hosted checkpoint passed · OPS-3/4, HIST-2/4/6, SRCH-1/2, CARGO-2/3/4.**
Published [`06f3ed80`](https://github.com/slickdexic/Layers/commit/06f3ed8032c327ce6e6870b0129278753bea2ea6)
on `codex/v2-cargo-optional`. [General CI](https://github.com/slickdexic/Layers/actions/runs/49367136566)
passed all 19,311 JavaScript tests and 13 benchmark controls.
[Native MediaWiki](https://github.com/slickdexic/Layers/actions/runs/49367136640)
ran 579 tests with 8,869 assertions and 16 skips on Cargo-free 1.44.6.
All 16 required Cargo-free cases were confirmed separately.
The [editor rehearsal](OPTIONAL_CARGO_ACCEPTANCE.md#december-14--editor-rehearsal-on-06f3ed80)
covered image history, three slides, Copy, PDF page selection and optional
gallery inputs. All 20 revisions matched after disabling Cargo.
The branch push leaves `main` and v1.84 unchanged.

**December 14 · M4 browser qualification passed locally · OPS-3/4, TYPES-2, FEAT-4, HIST-4/8, DATA-1.**
The combined v2 runtime at `35b0b1d2` passed [all 231 browser cases](#latest-full-run)
in one Chromium run. Zero skips, failures, retries or flaky results.
The 230 prior passes held and the namespace migration case now passes.
Independent readback verified 27 history owners and eight additional
Copy, native search and optional Cargo chains.

Both approved [PDF page-turn repairs](#pdf-and-marker-checks)
passed 23 additional browser checks. The saved editor clears selection
only on success. The legacy editor ignores marker clicks until the page
data and decoded image are ready. All 19,311 JavaScript tests passed at
`b633233d` after a test-only update. The published v1.84 tag is unchanged.

**M4 remains open.** Follow the [next assignment](#next-assignment).
The [disable and return run](OPTIONAL_CARGO_ACCEPTANCE.md#december-14--disable-and-return)
passed with 22 matching revisions. Review the S1 and S3 screens and
review delivery of existing reports. Track S7 separately.
The owner will contact Yaron. Reproduced MediaWiki and Cargo defects,
upstream tickets, replies and fixes do not gate M5 or release. Preserve
standalone use and SEC-2. Use synthetic localhost:8080 fixtures only.

## Latest full run

Historical anchor for 35b0b1d2. See [current verification](#combined-qualification-on-f8aeb96a).

**December 14 · Local browser gate passed.** Chromium ran the exact
`35b0b1d23ff636ef3699290c81a44b8e7ebc5060` runtime on MediaWiki 1.45.3.
All 231 discovered IDs across 42 files ran once in 21 minutes 13 seconds
with one worker. No skips, failures, retries or flaky results. The
coverage verifier accepted this single report. The 230 passes from
`6010d3ac` held and the namespace migration case passed. The original
failed reports remain separate.

| What was checked | Result |
| --- | --- |
| Installation | All 1,965 runtime files matched on each of twelve synthetic sites, eleven without Cargo and one with stock Cargo 3.8.5. The thirteenth site repeated the migrated accessibility control. |
| History and recovery | Anonymous reads verified the revision chains, both restored slots and unchanged witnesses on 27 owners. Eight further Copy, search and Cargo chains matched. The report fixtures ended empty. |
| Migration | Compared 17 embeds, including both PDF members. The largest valid visual difference was 2.19%. An invalid spaced slide name had no saved slide. Its transition to a creation control remains separate. |
| Namespace safeguard | The Project page, Template page, ordinary consumer, CC:Direct and CC:Steps each received a copy. Both plain controls retained their exact revisions. Every tracked article kept its page ID. |
| Wikitext | The first independent comparison expected identical main slots everywhere. Direct revision 8 → 21 changed only `layerset=on` to `layerset=labels`, as required by the fixture. Exact comparison with that single expected rewrite passed. The other eleven article texts matched byte for byte. |
| Accessibility | The pre-migration check and separate migrated replay each reported zero axe violations in their tested light and dark states. The migrated replay restored both original slots at revision 7. Manual review remains separate. |

The evidence is local under `tmp/m4-browser/ready-full/`. Open
`review.html` for 27 screenshots and 35 revision summaries, or
`pdf-upgrade-review.html` for 14 focused captures. The ledger, original
`editor/release/results.json`, identity manifests, independent readbacks
and slot digests are adjacent. The report SHA-256 is
`d8d70a161a1e11f06d3e32a285b39ea5a56a2f5963ad362fa22e87e92c06f141`.
Review locally. Keep raw evidence out of published packages.
All 13 installations still matched the runtime before removal.
The cleanup record confirms that every disposable root was removed
and the shared wiki metadata matched the preflight.

### PDF and marker checks

**TYPES-2, FEAT-4, DATA-1.** The owner approved the [selection change](PDF_PAGE_SELECTION_BEHAVIOUR_BRIEF.md)
and [loading change](PDF_PAGE_LOADING_BEHAVIOUR_BRIEF.md) on December 14.
The v1.84 numbering change is already present. These two additional
repairs are on the published v2 qualification branch.

| Check | Expected and observed on the combined runtime |
| --- | --- |
| Saved PDF selection · `f78b0570` | Success clears canvas, list and Properties. Failure preserves the selected rectangle and unsaved X = 73. Retry and return preserve the edit. Undo restores X = 20. |
| First Save, saved and sparse sets | Markers 1 through 7 survive turns and Save/reopen. Setting 20 yields 21. Reused IDs and blank destinations are covered separately in Jest. |
| Slow legacy turn · `35b0b1d2` | 21 early presses across 13 checks placed nothing and added no Undo entry. Delay the data, then the image, then a buffered image. A failed request or decode keeps the old page. A late reply cannot replace a newer turn. |
| Legacy Save and reopen | Auto-number produced 1 and 3 on page 1, 2 on page 2, then offered 4. Manual mode preserved 1 and 2 on page 1 and 1 on page 2. Only pages visited in the current legacy session contribute to numbering. |

Both disposable editors matched all 2,087 archived files outside docs
and tests. The 10 page-owned and 13 legacy checks are additional to the
full run. Both sites were removed. See the offline captures in
`tmp/m4-browser/ready-full/pdf-upgrade-review.html` and the detailed record
in `tmp/m4-browser/marker-v2loading-60d3/README.md`.

**OPS-3/4.** Six initial Jest failures on `35b0b1d2` came from an incomplete
test editor. The fixture now binds the real navigation method and checks
successful turns before and after first Save. Only that test changed at
`b633233d`. Both full reruns passed 19,311 tests in 339 suites. Coverage
was 95.31% of lines and 87.42% of branches. Grunt and the remaining
offline JavaScript consistency checks passed. Handwritten JavaScript uses
116,480 of 116,500 lines. Consolidate existing code before expanding it.
The local package check verified 3,018 files on `35b0b1d2`, 234
ResourceLoader references, 22 release tests and 15 benchmark and growth
controls. Keep hosted CI and final package identity separate.

### Next assignment

1. Open `tmp/m4-qual-f8aeb96a/Review.html` in the qualification
   checkout. Record the decision, build and any differing screen for
   Page Forms, report warnings, S1 image history, S3 slides and S7.
   Review the corrected PDF display page by page. Arrange a fresh
   isolated login for hands-on legacy history review. Keep historical
   screenshots identified by build. S1 link interactions belong in M5.
2. Confirm the upgrade scope. Keep Cargo optional. Ordinary fields,
   templates and gallery selections remain supported. Keep both shared
   report writers paused. Existing report publishers must stay on
   their current version. Review [the inventory](SHARED_REPORT_UPGRADE.md)
   before installing files. A new build cannot retract older rows or
   cached results. No outside ticket or maintainer reply is required.
3. **M4.4 · Data-bound text fields · FEAT-9, CARGO-2/4, HIST-6, UI-3.**
   The [field brief](DATA_BOUND_TEXT_FIELDS_BEHAVIOUR_BRIEF.md) is approved. Follow the
   [Field results and next assignment](IMPLEMENTATION_HANDOFF_PLAN.md#draft-previews-and-export-access).
   Start without Cargo or Page Forms. Require owner review of the finished
   screens and requalify the combined candidate before M4 exit.
4. After M4 exit and explicit approval of the [M5 behaviour brief](M5_LAYER_LINK_BEHAVIOUR_BRIEF.md),
   start with the Link field, Undo, Redo and Save on a single selected
   layer. Then test on-page keyboard, pointer and touch activation on
   images, PDFs and slides. Verify historical targets and diffs. Keep
   unlinked media unchanged. Show the owner the finished screens.
5. At release preparation align the version, manifests and release
   notes. The branch still reports 1.8.3. Repeat clean installation,
   supported upgrade, full native, MySQL, Chromium, package and both
   hosted checks on the exact release SHA. No release or promotion
   is implied by this checkpoint.

### Earlier combined run and migration replay

The full Chromium run at `60d3dd3b` recorded 228 passes, three failures
and zero skips or retries. All 231 case IDs matched fresh discovery.
The launcher created a second test author after seeding. The bare-name,
shown-set and migration cases stopped on their author check. New sites
using each original seed author passed those three exact case IDs in
two targeted runs. The original full report remains failed. The separate
post-migration accessibility run found zero axe violations in either theme.
An early attempt stopped inside the ten-minute quiet interval.

Anonymous readback matched all 27 history owners and eight Copy, native
search and optional Cargo chains. All 16 disposable sites were removed
after checking their configuration and paths. The shared site metadata
matched before and after. See `tmp/m4-browser/join-full/` and
`tmp/m4-browser/mig60d3/{pair,single}.json`.

**Already switched sites · HIST-8, DATA-1.** A separate rehearsal used
`6010d3ac` for the original conversion. Loading `60d3dd3b` left the
four missing displays unchanged. After enabling the intended CC namespace,
three scoped migrations recovered Direct, Untouched and Mixed. An intervening
edit left the Steps template call in wikitext but removed its indexed
reference. A verified source at revision 12 and the existing Copy confirmation
recovered Steps as revision 22 on parent 16. Two fresh comparisons matched
all six displays and both plain controls. Search matched after reindexing.
The original request interruption and canvas timeout are recorded in
`tmp/m4-browser/recovery-60d3/README.md`. Follow the [scoped procedure](UPGRADING.md#recovery-after-an-earlier-switch).
This did not test route discovery or repair historical rendering.

**Native compatibility · OPS-1/3, CARGO-4.** On `60d3dd3b`, MediaWiki
1.45.3 and 1.44.6 each discovered 1,991 cases. Both passed 1,973 without
Cargo, with 27,290 and 27,214 assertions respectively. Each skipped 16
Cargo-only and two MySQL-only cases. On each version the full seven-test
column-type class passed under both MySQL 8.4.6 defaults (utf8mb4 and
binary), 25 assertions per run. See `tmp/native-60d3/README.md`.
PHP, SQL, the manifest and native tests matched the combined PDF runtime.
These are local checks. Hosted CI must run on the exact reviewed commit.

## Previous full run on `6010d3ac`

Local `6010d3ac8bf574273f94d31bfa5bac929e58c815` executed every case
from fresh discovery. **230 passed, one failed, zero skipped, retried or
flaky.** All 223 previous passes held. All 231 case IDs and 42 test files
matched. The [eight previously skipped cases](#eight-previously-skipped-cases)
now have direct evidence. The complete run used one Chromium worker
and took 21 minutes 20 seconds. Playwright and the release coverage verifier
returned nonzero. This run did not qualify the release. See the [targeted follow-up](#targeted-follow-up).

**HIST-8 · Failure at this earlier checkpoint.** The command lists
`namespace-not-enabled` when an excluded page cannot receive a copy.
Scoped migration still showed the image annotation. Completing the
wiki changed how bare names resolve everywhere. The unchanged Project
and Template pages then had no page-owned copy to display. Their
revision IDs did not reveal the loss. The ordinary page using the same
template received a copy and still showed the annotation.

In the controlled run, the layer canvas on each affected page contained
551 dark text pixels before completion. Afterwards the canvas and
`layer_anatomy` were both absent. Only 0.64% of the whole thumbnail changed.
The original 10% image tolerance alone would have passed. The test
checks the actual layer data and visible text as well. The separate
spaced slide name was invalid before conversion. It produced a creation
control after conversion. That is a transition for an invalid input. No saved slide existed for that name.

**Upgrade guidance.** Stop at preview when an excluded page displays a
shared annotation. Confirm whether each affected namespace can own
layer sets. Include custom namespaces such as `CC:`. Check templates
both on their own pages and on the ordinary pages that use them.
Do not change the default namespaces or switch an active installation
to work around the failure. See the [approved safeguard](MIGRATION_NAMESPACE_BEHAVIOUR_BRIEF.md).

### Synthetic SOP comparison

A separate Cargo-free fixture on `6010d3ac` used custom namespaces
`CC:` (3000, excluded) and `CCEnabled:` (3002, enabled). Each had one
direct image, the same step template and a plain image. The template
call was `{{StepFrame|StepImage=Training.png|layerset=001}}`. There was
no Page Forms submission or Cargo lookup in this comparison.

| Owner scope | Direct image | Template image | Plain control |
| --- | --- | --- | --- |
| Excluded | Revision 4 remained, label disappeared | Revision 5 remained, label disappeared | Revision 6 stayed plain |
| Enabled | 7 → 11, label retained | 8 → 12, label retained | Revision 9 stayed plain |

Before conversion the four annotated views showed the same instruction.
The preview identified both excluded pages. After conversion the enabled
pages retained the exact layer, name, page identity and wikitext. For
the enabled pages the viewer replaced the original image element with
a bound canvas. The first diagnostic expected the image element to stay
present. The resumed inspection checked the visible canvas and its exact
binding against the original evidence. All six results repeated without
another revision. See `tmp/m4-browser/cc-6010/cc-complete.json` and
the before and after captures. This proves the risk under the stated
configuration. It does not identify any production namespace settings.

A second positive control enabled Main, Project, File and Template on
a separate installation before conversion. The Project page, template
and transcluding article retained their own bindings, original layer
data and wikitext. Repeating the migration added no revision. See
`tmp/m4-browser/mig7410/scope-positive/capture.json`.

### Independent checks on the candidate

All twelve sites ran MediaWiki 1.45.3. Eleven were Cargo-free.
All 1,965 runtime files on every site matched the candidate.
The private branch changed browser checks and fixtures only.
The JavaScript suite passed 19,296 tests in 339 suites. All 22 release
controls and 13 benchmark controls passed. The package contained
3,013 files and 234 ResourceLoader references and still identifies
as 1.8.3. The separate Cargo-free MySQL 8.4.6 run passed all seven
schema tests and 25 assertions, including both column-type upgrades.

Independent API queries verified the complete revision chains and
both original slots on 27 history owners and two unchanged witnesses.
The joint adoption case recorded 83 → 128 → 129 → 130 → 131 → 132 → 133 → 134 → 135 → 136 → 137. Its second owner recorded
85 → 127 → 138. Both Copy destinations returned to baseline. Their
sources and witness kept their original IDs. The search term cleared,
the Cargo tables emptied and the report owners returned to their
original slots. The scoped PDF source and destination were restored
and the concurrent edit survived. The test installations were removed
after verification. The root wiki's identity and extension list matched.

See `tmp/m4-browser/adopt-full/` in the local qualification checkout.
Open `review.html` for the screenshots and histories. See
`browser-ledger.md` for the inventory, `editor/release/independent.json`
and `editor/release/copy-search-cargo.json` for independent readback,
and `editor/release/results.json` for the unfiltered attempt.
The report's SHA-256 is
`e739b54356b6523a28c3e4d52d2add6081e4790ff0f3c2791528944f5cc8c7e5`.

## Previous full run on `68ed8a11`

On December 13 local `68ed8a11076fb88642da319a6e2f7a3b5d36800d`
matched all 231 Chromium case IDs in 42 files from the previous run.
**223 passed, eight skipped, no failures, retries or flaky cases.**
All 219 previous passes held. The four new passes were the three editor
journeys and Move. The unfiltered run used one worker and took 17 minutes 44 seconds.
Playwright exited 0. The coverage verifier exited 1 because eight cases still lacked a pass.

All six synthetic sites on localhost:8080 ran MediaWiki 1.45.3 without
Cargo. Their 1,965 runtime files matched the candidate. Independent reads
verified the revision chains and both restored slots on 25 seeded owners
and both untouched witnesses. The separate PDF destination and source were
restored exactly. The stale Save could not replace the newer font size 46.
The accessibility run reported zero violations on the tested elements.
The legacy site removed seven test layer sets. The temporary installations
for both attempts were removed and the shared site's identity and extension
list matched the initial checks.

See `tmp/m4-browser/solid-full/` in the local qualification checkout.
Open `review.html` for the screenshots and revision histories. See
`browser-ledger.md` for each file's results, `editor/release/independent.json`
for the readback and `editor/release/results.json` for the complete report.
The report's SHA-256 is
`3f18781c61fa8e2c0dbee5388bf5eb057c22797a4ffd6e5921e1af5cd677e1a5`.

## Editor and Move qualification

**December 13 · FEAT-4, DATA-1/3, HIST-4/6, UI-3/7 and OPS-3/4.**
The four tests passed together on local `68ed8a11` in 89 seconds with
one Chromium worker, no retries and no Cargo. Each test used a separate
owner. The table lists the targeted run's revision chains. The last
revision of each chain restores the test fixture. Never configure another
run with these IDs.

| Journey | Revisions, oldest first | Independent checks |
| --- | --- | --- |
| Tools and formatting | 38 → 135 → 136 → 137 → 138 | The slide showed the saved shapes and formatted text in the article, history and visual diff. A second Save changed only the selected rectangle's stroke. |
| Layer types | 40 → 139 → 140 → 141 → 142 → 143 | Saved the marker, symbol, emoji, image and group. Hiding the group removed its members from view. Restore recovered the exact visible layer set from 140. |
| Move | 44 → 144 → 145 → 146 → 147 → 148 → 149 | Both moves kept the page ID and left no redirect. The edit moved the rectangle one pixel. Restore returned it to its original position. |
| Properties | 42 → 150 → 151 → 152 | All eight layers retained their property values, including false and zero. The rectangle retained its solid fill and the explicit clear marker. Saving without changes returned 151 again. |

Fresh API reads confirmed the revision parents, the saved values, both
original slots on all four pages and the unchanged independent witness.
Six offline controls refused writes after an unexpected parent, author,
unconfirmed revision, intervening Save, changed move source or occupied
destination. The runner leaves interrupted batches unused. In the initial
setup one batch was refused during seeding. Its partial pages were never
used as a baseline. The [fixture guide](RELEASE_CHECKS.md#editor-and-move-fixtures)
describes the disposable sites and account setup.

### Why the earlier runs failed

- The original tests looked for the retired edit link and assumed a fixed
  page ID. Use the visible overlay for the recorded binding and revision.
  Verify the destination and the loaded editor against those same values.
- Navigating away directly kept recoverable editing history. A diagnostic
  found the saved and local editor states matched. The supported **Close**
  action ends that session. After Save and Close the editor reopened without
  a recovery prompt. The existing interrupted-session checks still apply.
- The property test used synthetic change events while a field had focus.
  Committing the input on blur before clicking visibility or lock made the
  real controls reliable. The test proves a linear gradient existed before
  choosing Solid Color and checks that selection again after reopening.
- The older Properties check expected an absent gradient. An attempted
  editor change in `8541490e` passed that narrow check but broke the
  existing Solid Color journey during the unfiltered run. The
  [November contract](GRADIENT_REGRESSION_REPAIR_2026-11-18.md#solid-color-follow-up)
  requires the native Save to keep `gradient: null`. Commit `d720875c`
  reverted the runtime change. The corrected Properties check requires
  that exact marker and rejects a missing property. The additional image
  and slide integration checks retain unrelated imported nulls, metadata,
  sibling surfaces and source citations. The simpler bridge without
  working-copy history still has its own serialization test.

The superseded attempts in `tmp/m4-browser/journey-0382/` and
`journey-full/` are diagnostic only. Discard the entire superseded
unfiltered run for qualification. Its runtime had the rejected change,
and test files were subsequently corrected while that run finished.
Use only the new full run from a fixed checkout and fresh sites.

### Local checks on the corrected candidate

- All 19,296 JavaScript tests in 339 suites passed. The 79 focused
  checks included both editor publication paths. ESLint on the changed
  browser files, the code growth check, version and compatibility checks,
  22 release controls and 13 benchmark controls passed.
- The local package had 3,005 files and 234 ResourceLoader references.
  Its SHA-256 was
  `f018adb6da3945e37c5bf1bad7eda47f58f010815c33da3b6247e6461df9d725`.
  Every runtime file matched `0382f360`. The package still identifies as
  1.8.3. No new release was built for distribution.
- On MediaWiki 1.45.3 with MySQL 8.4.6 and no Cargo, the complete
  `ForeignIdentifierSchemaUpgradeTest` passed **7 tests and 25 assertions**,
  including both text and binary column upgrades. The final run used
  MediaWiki's case-sensitive `includes/composer` path for the test loader.
  It produced no bootstrap warning and no skips. Each disposable schema,
  user and fixture was removed. See `mysql-clean.xml` and `mysql-clean.log`.
  The previous full SQLite run remains evidence for its own commit.
  Repeat the native matrix and both hosted jobs on the exact public SHA.

## Previous full run on `f79be57e`

On December 13, local commit `f79be57ee2dad23a5d72bf7714af0ba18b1ab961`
matched all 231 discovered Chromium cases in 42 files. **219 passed and
12 were skipped. Zero failures, retries or flaky cases.** One worker
completed the unfiltered run in 16 minutes 42 seconds. Playwright exited 0.
The coverage verifier exited 1 because the remaining 12 still need a
pass. All six synthetic MediaWiki 1.45.3 installations on localhost:8080
matched the candidate's 1,965 runtime files and ran without Cargo.

| Previously skipped | Passed in this run |
| --- | ---: |
| [History and recovery](#nine-history-and-recovery-cases) | 9 |
| Bindings, rename and template fields | 7 |
| Creation, namespaces and adoption | 5 |
| Accessibility | 1 |

Independent readback verified the revision chains, both original slots
on all 21 seeded owners and the unchanged witness on each history site.
In the PDF conflict, revision 21 could not overwrite 22. Font size 46
survived. Restored revisions 23 and 24 matched both original slots at 3
and 5, and the witness stayed at 7. On the accessibility site, both slots
at 7 matched 4. Axe recorded zero violations for the tested elements.
Legacy teardown removed seven temporary layer sets. All six browser sites
and the native test installation were removed after verification. The
shared site's identity and extension list matched their original state.

Local evidence on `codex/v2-cargo-optional` is under
`tmp/m4-browser/history-full/`. Open `review.html` for the 12 screenshots,
21 revision chains and outstanding cases. See `browser-ledger.md` for the
inventory and `editor/release/independent.json` for the revision checks.
The SHA-256 of `editor/release/results.json` is
`0b7ef45e58b1628f25bbace7bab06bbf56768eff21b7b0adbaa2708635e45a6e`.

### Additional M4 coverage

**HIST-3/4/6/7/8, DATA-1, FEAT-9, UI-3 and OPS-3/4.** The seven binding,
rename and template field cases passed in one targeted run. Both migration
states rendered the supplied pressure correctly. The historical viewer
preserved the saved token. The unmarked duplicate stayed plain beside the
named image. The five creation, namespace and adoption cases passed in a
second targeted run. A separate API client verified every parent, the
original main and Layers slots and both witnesses in each group.

The empty-slide control found a runtime issue. On `ed705a7b`, a request
for a slide with no layer set passed a null name into a method requiring
a string. The API reported `infofailed`. Local fix `a80ff189` skips the
revision query when there is no matching set. The native regression failed
before the repair and passed afterward. It also verifies that two existing
named sets remain discoverable, that selection by name and by ID still works
and that asking for a missing name returns no revisions. The browser used
the same lookup before creating and after removing a temporary shared slide.

The first-Save cases exercised real slide and image overlays. The main
namespace allowed a new layer set and the Project namespace refused the
same operation. The pre-migration cases exercised the retained adoption
form by its exact URL, including the pinned image version. They verify
confirmation, keyboard use, cancellation and a stale submission. The old
links box is retired. These results establish no article entry point for
adoption and authorize no interface change.

The normal fixture seeder uses create-only edits. It verified 18 migrated
and five pre-migration pages including an independent witness on each site.
It refused both an occupied batch and a root URL on each configuration.
All raw captures and local fixture scripts stay out of the release package.

### Native and package verification

The six independent native batches on MediaWiki 1.45.3 and SQLite
without Cargo accounted for 1,991 tests and 27,288 assertions. There
were 1,973 passes, 18 skips, no failures, errors or warnings. The full
suite includes the new slide lookup check. On a separate pass with
stock Cargo 3.8.5, all 76 focused tests passed with 2,427 assertions.
Comparing JUnit case IDs confirmed passes for all 16 Cargo skips.
The two remaining native skips require MySQL text and binary column
upgrade checks. The earlier MySQL evidence belongs to its original SHA.

The local package inspection of `f79be57e` covered 3,004 files and 234
ResourceLoader references. SHA-256 was
`ad6bdd99a0397d2f598605ed899acd8b90ddafaf21aec5e7c309909575cccbfc`.
All 22 offline release controls passed. ESLint on the changed browser
tests and helpers, PHP syntax and style, PHP class references, MediaWiki
compatibility and the JavaScript growth check also passed. The qualification
branch is local. The previous hosted checks on `ed705a7b` cover that commit
only. Do not publish this private branch or local evidence. Prepare the
reviewed changes separately for the public qualification branch and repeat
the checks on its exact SHA.

## Previous full run on `ed705a7b`

On December 13 the unfiltered run on [ed705a7b](https://github.com/slickdexic/Layers/commit/ed705a7b2299971dbd32b036e80fe69e316d7ed9)
matched all 231 discovered Chromium cases in 42 files. **197 passed,
34 explicitly skipped in 27 files, zero failures, retries or flaky cases.**
Playwright exited 0 in 13 minutes 44 seconds. The coverage verifier exited
1 because 34 cases still need a pass. The three synthetic sites all used
MediaWiki 1.45.3 without Cargo. Both hosted workflows passed this commit.
Keep the local review in `tmp/m4-browser/review.html` and the case ledger
in `tmp/m4-browser/ed705a7b/browser-ledger.md` in the qualification checkout.
The full JSON report has SHA-256
`9d0010099233d9197a72150726477ffa4d4074e8da5122babe76d49a4be61b2e`.

The corrected scoped PDF, copy and recovery journey passed within this run.
Revision 21 could not overwrite 22. The recovered font size remained 46.
Independent API reads matched the main and Layers slots of revisions 23 and
24 exactly to 3 and 5, with the witness unchanged at 7. The legacy suite
removed seven test layer sets. The original failed run remains below.

### Accessibility follow-up

Local test commit `2ade0ae5` on `codex/v2-cargo-optional` passed separately
on the same runtime. Axe reported zero violations for the tested Layers
elements across **14 pre-migration and 12 post-migration screen and theme
combinations**. Both runs checked the article, full-size slide and image,
selected-layer properties, historical Restore and diff. The seventh screen
before migration was the compatibility confirmation form. The editor opened
through its real overlay. The compatibility form used a direct URL.
Independent reads matched both slots of revision 7 to 4 on each site.
The five temporary installations were removed and the shared site identity
and extension list matched their initial state.

## Checkpoint

The qualification tree `0e497de8` has two runtime changes. The editor keeps the
[approved draft choices](KEEP_DRAFTS_EDITING_BEHAVIOUR_BRIEF.md) open when
Escape cancels discard confirmation. A canvas with a selection leaves the arrow
shortcuts to the editor. With no selection, arrows still pan. Check both
the selected layer's position and its actual stacking order. A layer count
alone cannot establish either.

The old suite used Ctrl+brackets, drew only one of the intended rectangles
and sometimes checked nothing. Use the advertised Alt+Up/Down commands,
confirm the exact layer IDs in panel order, and check keyboard focus. The
shape tests now require every category and compare titles and SVG previews
to the shape index. The 11 categories have 1,385 shapes. The obsolete
list included five missing categories and treated a missing button as success.

## Nine history and recovery cases

**December 13 · HIST-1/2/4/6, DATA-1, OPS-3/4.** Local test commit
`8e3b5e30` advances these checks on the `ed705a7b` runtime. No runtime
files changed. All nine cases passed in one 76-second, one-worker
Chromium run on a fresh migrated MediaWiki 1.45.3 fixture without Cargo.
Zero retries, failures and skips. A separate API client compared both
original slots with the final slots on every owner. All matched.
It also checked every parent and the unchanged witness revision 61.

| Case | Oldest through newest in the targeted run | What passed |
| --- | --- | --- |
| Draft recovery | 43 | Cancelling navigation preserved the live editor. Continue draft recovered the changed position. There was no Save. |
| Concurrent editors | 45 → 234 → 235 | The first Save won. The other editor retained its local position and checking the saved page did not publish again. |
| Earlier revision | 47 → 236 → 237 | The new position was saved once and the historical viewer opened the previous layer set read-only. |
| Visibility | 49 → 238 → 239 | Both false values survived Save, reopen and historical viewing. The original true values returned on the latest revision. |
| Lost response | 51 → 240 → 241 → 242 | One committed Save lost its response. A second click did not duplicate it. Check saved page adopted 240 and a deliberate new edit used 240 as its parent. |
| Summary | 53 → 230 → 231 → 232 → 233 | Automatic, rename and typed summaries appeared on the expected tagged revisions. |
| Diff and Restore | 55 → 216 → 217 → 218 → 219 → 220 | The visual diff showed changed layers. A text-only change omitted the layer diff. Restore preserved unrelated data and a stale repeat was refused. |
| History tools | 57 → 221 → 222 → 223 → 224 → 225 → 226 | Undo on changed and newly added sets, core text Undo, rollback, three feeds and watch-state restoration passed. Anonymous readers and a signed-in text editor without layer editing had no Layers Undo. |
| Refused Save | 59 → 227 → 228 → 229 | The editor named the offending property, retained local work and published the corrected change once. |

These revision numbers belong to the disposable targeted run. The last
revision in each edited chain restores the fixture. Never reuse the IDs
as setup values. The two initial workflow failures came from using Down
while focus was in the layer list. Up and Down navigate that list. The
tests now move left and right and assert the actual coordinates.
The previous cleanup could take an arbitrary newer revision as its base.
It now requires an acknowledged Save and checks its parent and author.
The [setup guide](RELEASE_CHECKS.md#history-and-recovery-fixtures)
covers the two seeded installations, receipt checks and synthetic roles.
Keep the local report and independent readback under
`tmp/m4-browser/history-367a/history-nine/`.

## Earlier run on `0e497de8`

Before the scoped test correction, on the Cargo-free MediaWiki 1.45.3 test installation, Playwright 1.58.2
ran Chromium with one worker, no test filters and zero retries. All 231
case IDs matched fresh discovery in 42 files. **196 passed, 34 skipped
and one failed.** The release verifier correctly refused the run. The local
ledger is `tmp/m4-browser/browser-ledger.md` in the qualification checkout.
Do not combine the earlier 230-case runs with this report.

- The recovery regression passed the second Escape, failed destination,
  intact backup and healthy reopen. No saved slot changed.
- All 13 pre-migration cases passed in the same unfiltered run. Teardown
  removed seven test sets and retained the original inventory. A separate
  earlier attempt saw a connection reset during login. Keep the failed
  record and use the subsequent complete run as evidence.
- The PDF history test restored the removed page while retaining a later
  unrelated slide change. The annotated PDF matched the reference bytes.
- All 339 Jest suites passed, with 19,294 tests. Grunt, all twelve additional
  project checks, 22 release checks and the package inspection passed. The
  inspected archive contained 2,996 files. It was a local check, not a release.
- The scoped preflight passed. The combined scoped journey expected the
  retired `.layers-page-edit-link` selector. Cleanup restored both baseline
  slots on the destination and source and verified the independent witness.
  The failed run still counts as failed.

### Follow-up evidence

[ea39aff0](https://github.com/slickdexic/Layers/commit/ea39aff0e3b6d7bccbe871b80b198699454582df)
corrected the scoped test. Match the editor overlay to its owner, exact
revision and surface. A blank page in a saved PDF uses the PDF anchor
with target page three. After Save, the same page has its own binding.
Use the editor's Close control when testing a saved reopen. Raw navigation
can offer recovery of the editing history. Use the accessible name
**Rename layer set** to distinguish the command from Import.

The test forced draft storage before the font-size history entry was ready.
A separate ten-surface probe observed live size 44 with history still at 36
at 300 ms. Normal history and storage reached 44 by the next observation
at 1.3 seconds. Wait for the actual stored values, 44 and 46, in the
two scopes. Do not sleep for a fixed interval. Both draft recoveries
passed on that probe. An immediate read of a Save also missed the tag
that appeared later on the same revision. Poll only while the expected
owner and revision still match.

General CI on `ea39aff0` stopped at the existing JavaScript growth limit.
[ed705a7b](https://github.com/slickdexic/Layers/commit/ed705a7b2299971dbd32b036e80fe69e316d7ed9) consolidated four equivalent pan branches.
The limit remains 116,500 lines. The corrected tree measures 116,495.
All nine focused keyboard and overlap cases passed without retries.
The test wiki matched all 1,965 runtime files. The 2,996-file archive
passed inspection with SHA-256
`6ec951529cf12ce83769cb61687876953edc247485aa072a4a2b2c6224b3ce2e`.
Keep the original 231-case result separate from these later checks.

### Separate two-case replay

[ed705a7b](https://github.com/slickdexic/Layers/commit/ed705a7b2299971dbd32b036e80fe69e316d7ed9) on `codex/v2-m4-qualification` passed
[general CI](https://github.com/slickdexic/Layers/actions/runs/49154305499)
and [native MediaWiki CI](https://github.com/slickdexic/Layers/actions/runs/49154305410).
In this separate replay the two scoped cases passed on that commit with no skips or retries.
The PDF retained separate notes on pages one and two. Page three started
blank, gained its own annotation and took the new layer-set name together
with the other pages. Copy preserved the previewed revision, then created
the distinct second copy. An editor on revision 66 could not overwrite 67.
The conflict retained the recovered size 46. Independent API reads matched
both slots at 68 and 69 to the original revisions 3 and 5, and the witness
remained at 7. Local screenshots are in `tmp/m4-browser/review.html`
under the unserved qualification checkout.

## Eight previously skipped cases

One worker, no retries. The following results refer to the same complete
run. Run the [fixture setup](RELEASE_CHECKS.md#local-browser-fixtures)
before repeating them. Case IDs and titles remain stable across the two
inventories, even where a historical title uses retired terminology.

| File | Result | What the checks establish |
| --- | --- | --- |
| `page-owned-journey-acceptance.spec.js` | Pass | The same owner adopted a slide, image and PDF page two using the direct confirmation route. Each overlay opened the exact saved surface. A one-pixel edit showed different edges at the two revisions. Both revisions were tagged. The second page retained its shared versions. |
| `page-owned-copy.spec.js` | Pass | The direct compatibility URL showed the pinned source. Cancel wrote nothing. The copied slide and later edit belonged to the destination. |
| `page-owned-copy-from-list.spec.js` | Pass | The picker, keyboard, filtering, empty result, duplicate naming and stale confirmation refusal worked. Both sources and the control page were unchanged. |
| `page-owned-search-pdf-gallery.spec.js` | Pass | Native search found the owner, the PDF used page two and two gallery images retained their selections without Cargo. The test waits for actual search results without waiting for unrelated jobs. |
| `shown-set-search.spec.js` | Pass | Before migration the search index followed the displayed shared text through edits and deletion. |
| `bare-names-after-migration.spec.js` | Pass | After migration the overlays, Save, history and search used page-owned sets. |
| `page-owned-cargo.spec.js` | Pass | With stock Cargo 3.8.5 and its own SQLite file, both public row modes followed editing, hiding a layer, Restore, isolation and removal. This does not cover archived uploads or restricted owners. |
| `migration-fixtures.spec.js` | Fail | The preview matched the corrected expectations and reruns were idempotent. Two excluded pages lost visible text after completion. The template consumer and both members of the PDF set were correct. |

### Earlier attempts and boundaries

- **Adoption.** Uppercase file selectors were refused on the first two
  fixtures. `DirectEmbeddingSelection` deliberately rejects these ambiguous
  legacy selectors. The passing case uses lowercase names. The form was
  opened directly. No article adoption link was reinstated or claimed.
  The PDF has a landscape first page and portrait second page. A missing
  PDF or skipped page-two phase now fails the test.
- **Copy.** An immediate same-second article edit could redisplay the prior
  revision. The scripted embed edit waits for the next MediaWiki timestamp
  second, then checks the displayed revision. This isolates the Copy
  assertions. A separate [stock MediaWiki reproduction](MEDIAWIKI_SAME_SECOND_REVALIDATION.md)
  confirmed the stale response for anonymous Chromium without Layers or
  Cargo. The HTTP issue remains open. Keep the separate rapid-edit evidence.
- **Cargo.** Shared-file SQLite stalled during stock table creation.
  Keep the successful separate-file fixture distinct from that failure.
  The report test reads six surface fields and eight per-layer fields.
  It does not certify grouped cache freshness or visibility changes.
- **Migration.** Pages 1 and 3 belong to one PDF layer set named `notes`.
  Each keeps its page-specific data. Names are scoped to the file or
  slide, so an existing slide called `anatomy` does not rename a copy on a
  different image. The earlier test expected separate PDF names and owner
  IDs in migrated wikitext. Preserving valid existing bare names is required.
  The conversion verifies thirteen repeat commands, including a whole-wiki
  repeat, with no extra saved revisions.

### Routes to check before enabling a case

At `ed705a7b`, 17 browser test files mention an old Edit, Create, Copy
or Adopt link. Some are negative assertions. Read each use in context.
The [approved overlay behavior](PAGE_OWNED_OVERLAY_ENTRY_POINTS.md)
and commit `57c87554` explain the removal of the links box.

- To edit a saved layer set, match the overlay to the page ID, surface
  ID and exact revision before clicking it. Check the editor destination.
  To test a first Save, start with an explicit eligible embed and verify
  the saved binding on return. Check that the plain control stays plain.
- For Copy, test the editor's picker and preview revision. Keep tests of
  older direct links separate. To test a pre-migration adoption form,
  use the exact owner, revision, raw embed and its UTF-8 byte offset and
  the shared set's ID. Reaching that form directly proves only that the
  compatibility URL still works. Do not claim an article link exists.
- Keep negative checks meaningful. Also include a positive control using
  the current overlay so a missing viewer cannot satisfy the test.
- If a workflow has no documented equivalent, record the exact task the
  user can no longer perform. Seek an owner decision before changing the
  interface or removing the acceptance requirement.

### Working rules for each group

1. Read every setup, action and cleanup path. Record the expected wiki
   script path, migration state, uploads and exact main and Layers slots.
   Use a dedicated owner per incompatible baseline. Preserve the existing
   quiet period and any stricter preconditions. Stop on a mismatch.
2. Resolve web and API calls against the same explicit script directory.
   Keep the original root-only route separate. A test that drops the
   subdirectory can reach another wiki. Never enable the old migration
   command on a shared site.
3. Require the actual visible control, the correct owner and revision,
   and an independent witness. Preserve a newer unrelated edit. Restore
   only test-owned revisions with a known parent. Record refused cleanup.
4. Run the group first, then the unfiltered suite from a fixed candidate.
   Run the [browser verifier](RELEASE_CHECKS.md#reconcile-browser-cases)
   on complete JSON reports from that candidate. A later targeted pass
   cannot erase a failure. Keep raw reports local and publish no accounts
   or session material.
