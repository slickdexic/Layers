# Screen-reader and broader reference qualification · December 28, 2026

**UI-3/4/5/8/10, DATA-1, PERF-0–7, OPS-1–4.** Follow-up to the
[startup and accessibility review](STARTUP_ACCESSIBILITY_REVIEW_2026_12_28.md).
The owner requested actual assistive-technology qualification and broader
native workloads on the maintained 8083 reference, with local repair and
8080 integration where needed.

## Starting checkpoint and qualification method

Both maintained MediaWiki 1.45.3 lanes previously verified the local
`8df67d74d8020d4198a286d89bf0c98fa9f860d5` candidate, Layers
2.0.0-alpha.1, package SHA-256
`2ed340437afeacf8b57965117cbddbd0cec32530a3cb953271d1108f387ad5ed`.
The C:-backed synthetic 8083 reference passed five of five 300 ms native
100-layer visits at a 238.0 ms median. The main 8080 source mount and
existing 8081 and 8082 versions remain the owner's maintained lanes.

Use real Windows Narrator and its spoken output history, plus browser
keyboard, native accessibility trees and axe for the individual workflows.
Speech Recap exposes actual Narrator output. It is a separate evidence
source from browser AX snapshots. Follow [Microsoft's Narrator guide](https://support.microsoft.com/en-us/accessibility/windows/narrator/chapter-2-narrator-basics)
and [W3C's combined evaluation guidance](https://www.w3.org/WAI/test-evaluate/).
Preserve the user's original desktop/audio state and guard the synthetic
editor copies against persistence. Check saved revisions and slots before
and after.

Qualify the full PERF-0–7 workload against the unchanged charter targets
using the shipped benchmark and the deliberately authorized, exact 8083
reference target. Provision separate synthetic fixtures with verified
content and revision identity and back up the reference before writable
qualification. Preserve the prior page 3/revision 4 native image fixture.
Use ordinary MediaWiki Save/history entry points. Score server Save and
historical view from matched origin timing records, separately from browser
elapsed time. Retain every run, including first-page-load and warm samples,
failed measurements and any measurement-harness corrections. The owner
accepted the prior inline screenshot duplication exception for Beta only;
continue to measure PERF-7 under that scope.

## Stable synthetic workload setup

The maintained reference's native SQLite snapshot and original media backup
passed before provisioning. The new writable benchmark owner `Layers browser
acceptance`, page 4/revision 6, matches the shipped benchmark's exact expected
main and Layers slots. A separate test actor and `Layers reference reader
media` page 6/revision 9 are dedicated to synthetic qualification. The latter
contains a nine-layer image with nested folders and three ordered instructions
including a native linked middle step, a 100-layer slide, and a programmatically
generated three-page 800 × 600 PDF. PDF pages one and two each have 100 layers;
page three is the empty-page control. The original page 3/revision 4 native
100-layer image, both slots, source bytes, reference image and persistent
volume match the prior witnesses. Existing service identities match. The
operator evidence is outside the extension checkout under
`testing/layers-reference-8083/broader-workloads-8df67d74d802/`.

## Reproduced accessibility findings

Two actual-component, network-blocked Chromium cases establish independent
reproducible defects before a new runtime change. An author order of three
visible steps (first, linked second, third) produces `First safety step` and
`Third safety step` in the Layer text group, with the missing second step
read separately as an action afterward. The existing full-layer link stays
valid, but the author's meaningful readable sequence is incomplete. The
nonempty-folder Delete alert dialog also remains open when Escape is pressed
on its destructive choice. Focus stays trapped, Cancel works when activated,
and the existing child count is displayed without an associated accessible
description. There were no underlying editor commands or saved changes.

The owner-approved [complete reader order and folder cancellation brief](LINKED_TEXT_AND_FOLDER_CANCEL_BEHAVIOUR_BRIEF_2026_12_28.md)
records both findings, the exact retained wording and actions, and the
approved repair and acceptance. This advances
[WCAG 2.2 SC 1.3.2](https://www.w3.org/WAI/WCAG22/Understanding/meaningful-sequence.html)
and the [WAI-ARIA modal and alert-dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/alertdialog/).
The private before-witness is `reader-order-folder-dialog.json`, in
`tmp/remaining-qualification-20261228-accessible/`.

The native installed baseline then reproduced both defects on the maintained
reference page 6/revision 9. The actual article image, slide and PDF page 1
each omitted its linked second instruction from the Layer text group, then
exposed it as a separate named native link. Original media links and
independent authorized View actions were correct. The authenticated synthetic
editor's nonempty OuterFolder dialog initially focused Cancel, exposed no
description and remained open on Escape from the destructive Delete all
choice. Explicit Cancel restored its invoking Delete control. No dirty,
selection, layer or tool state changed. Both saved slots matched before/after;
browser and request-guard errors were zero. The actual installed receipt is
`reference-baseline-accessibility.json` and screenshots in the private task
evidence directory above.

## Full reference performance workload (8df67)

The installed 1.45.3 synthetic reference completed the shipped five-run
PERF-0–7 benchmark with its measurement thresholds and workload preserved.
The private execution copy explicitly admitted only the verified 8083 site,
synthetic actor, owner, page and initial revision. Every direct publication
verified its owned parent, child and target; the browser Save used the
existing scoped publication guard. Owner and plain controls used fresh
contexts with independently checked 200 gzip responses. A scoped local
origin timing log associated only opaque operation/seed tags and durations
with the successful Save and history requests. The reference fixture was
restored to its exact original two slots at its new revision 40. The earlier
page 3/revision 4 and stable media page 6/revision 9 remained untouched.

| Charter criteria | Measured result on the exact 8df67 reference | Result |
| --- | --- | --- |
| PERF-1 | 111,801 B Layer modules gzip on all five owner visits, zero on plain control, no blocking Layers requests | Pass |
| PERF-2 | Image-to-paint 261.6, 111.8, 54.8, 53.1, 47.7 ms | 5/5 pass |
| PERF-3 | Editor ready 1,104 ms first, then 478, 351, 426, 409 ms (median 417.5 ms warm) | Pass |
| PERF-4 | Minimum observed drag/resize/pan 59.5 fps, worst typed character 19.0 ms | Pass |
| PERF-5 | Matched origin Save max 255.500 ms, historical page max 122.605 ms | Pass |
| PERF-6 | 17 of 20 slide sets deferred in every iteration, all painted on scroll; zero observed long tasks | Pass |
| PERF-7 | All five small edits repeated 200,034 B inline image data, each slot 200,787 B | Open, scoped Beta exception |

The five exact server Save durations were 176.874, 109.696, 255.500,
164.202 and 87.056 ms. Historical responses took 65.460, 43.957, 122.605,
51.213 and 50.324 ms. All ten were 200 responses, exactly matched to
benchmark seed revisions 11, 17, 23, 29 and 35, and successful native child
revisions 12, 18, 24, 30 and 36. The server timings establish the PERF-5
criterion independently from end-to-end browser measurements.

The browser Save-to-decoded-response durations were 379.22, **13,455.90**,
774.42, 284.04, and 664.05 ms. The second sample's origin time was 109.696
ms; this substantial browser-visible outlier is retained and requires client
path diagnosis. Historical browser open times were 245.09, 198.26, 159.51,
142.05 and 144.07 ms. The warm median is 151.79 ms. No runtime/browser
guard errors were observed. PERF-7 remains open under the owner's existing
Beta-only inline screenshot decision.

Independent readback verified all ten distinct content addresses in the
five PERF-7 revision pairs and matching 200,034-byte inline image hashes.
The wider benchmark's last cleanup revision 40 retained exact main and
Layers baseline slot contents. The original image and stable media fixtures
retained their earlier revision and source witnesses. Both native SQLite job
queues were empty, and the temporary origin log configuration was removed.

### Native multi-media and author workflow checks

Three independent fresh browser visits to the stable page 6/revision 9
confirmed the exact native slide overlay. Inline admission (from the
controlled viewport) was 162.9, 156.8 and 169.3 ms; full-size opening and
paint took 80.4, 79.2 and 72.6 ms. The generated 800 × 600 PDF's authorized
first-page inline paints measured 190.9, 196.6 and 196.9 ms; full-size
opening and paint took 416.5, 378.8 and 384.1 ms. Page two, empty page
three and the return to the first page painted within 33.7–43.7 ms after
the page control click; the expected distinct page-two pixel, transparent
page-three overlay and the original first-page pixel matched. These
modal/page timings supplement the charter's image-load metric. Earlier
private observer attempts retained a hidden slide trigger and a 5 px PDF
viewport shift; they were corrected by ordinary pointer activation and
centered viewport admission. No runtime, source or stored data was modified.
The completed guarded visits report no errors.

On the real authenticated synthetic image editor, keyboard operation of
Reading order opened the native list, moved Step2 earlier and applied
Step2 → Step1 → Step3 in one history step, with the actual paint order and
layer values preserved. Undo and Redo restored the exact states. The
no-drag Layer actions → Move to folder dialog presented the three eligible
named/nested destinations. The keyboard selected TargetFolder, moved
RootRect preserving geometry and reading order, and returned focus to its
grab area. Remove from folder made the second history step. Undo twice,
Redo and Undo returned the entire editable state to the clean baseline.
Both saved slots matched, with zero request-guard and page errors. This
native no-Save receipt is `reference-author-baseline-accessibility.json`.

The repeatable benchmark helper now has explicit synthetic reference
target admission alongside its original 8080/disposable cases, checks the
actual site and full fixture and guards direct publication parent identity.
The reference request path keeps the warm cache during ordinary reads and
uses the scoped exact-owner Save guard for the one measured publication.
The optional origin timing marker is attached to that exact Save request.
The 22 focused Node tests pass, including rejection of wrong target, owner,
identity, migration, unexpected POST and parent; targeted ESLint passed.

## Approved accessibility repair, staged verification

The repaired reader's existing Layer text group now keeps every eligible
rendered text instruction in the saved or automatic order, including a
whole-layer linked instruction. The same existing independent native link,
target, label, hit geometry, keyboard focus and original media action remain
available. Coverage filtering, visibility, clipping, current PDF page and
source admission use their existing mechanisms. The staged exact-module
before/after Chromium comparison exposes First safety step → Second linked
step → Third safety step and a single separate `/manual` link. Figure pixels
match byte-for-byte (PNG SHA-256
`d811239d6260c484842841094997bb82d0c1844a9a4da3a295054cdb0a43c0ba`
in the private witness). Scoped axe, browser errors and
network requests were zero.

The staged folder dialog associates a uniquely identified existing message
with its alert description. Its local Escape handler invokes the same safe
Cancel cleanup, excludes IME composition and consumes the key before global
commands. Actual EditorFocusBoundary checks passed Escape from each of the
three options, returning focus to the original delete trigger, with no
editor commands. Its existing forward/reverse Tab loop and deletion options
remain. Six focused actual-component Jest suites passed all 224 tests and
targeted ESLint passed. The measured source is 124,588 handwritten lines
under its 124,590 cap; raw editor 2,346.0 KB and viewer core 223.6 KB pass
their existing limits. All bundle limits passed without increasing budgets.

## Actual Windows Narrator speech

The built-in Windows screen reader was exercised on the actual 8df67 main
8080 build in a separate guarded test browser profile. The initial Chrome
window could not be controlled because the native helper rejected its
returned owner identity. The subsequent Edge attempt first timed out. A
fresh documented native tool session and uniquely identified Edge window
recovered actual Narrator Speech Recap. This provides speech evidence in
addition to the browser accessibility trees.

- **Image, page 282/revision 2987:** Narrator spoke the named saved image
  link independently of the native action toolbar. Actual Tab announced
  “Layer actions tool bar, Edit layers, button” and “View full size, button.”
  Return announced the viewer dialog and Close, as well as zoom and loading
  controls. Actual Escape returned visible Narrator focus and DOM focus to
  the original View full size action.
- **PDF, page 277/revision 2898:** the eleven-page native viewer announced
  Download PDF, Print and Next page. Return on Next page produced exactly
  one “Page 2 / 11” in the immediate Speech Recap segment. Native page
  identity and focus agreed, and old page text had detached. Actual Escape
  announced and restored the original View full size action.
- **100-layer editor, page 282/revision 2987:** actual Recap announced
  the editor heading and Release performance layer set, “Toolbar tool bar,
  Select Tool, toggle button, on,” the Skip to toolbar/canvas/layers panel
  links and “Layer added. 100 layers total.” The source witness confirmed
  clean, unchanged editor content. A native window activation failure
  blocked the later Presets and slide-specific spoken journeys. Their
  browser-level evidence is distinct.

The actual editor announcement also exposed a misleading initial hydration
message. The editor had opened 100 already saved layers with a clean working
state, yet Narrator reported “Layer added. 100 layers total.” The layer-panel
subscription initializes before the saved-layer load and treats any increase
as an addition. The [initial layer-count briefing](INITIAL_LAYER_COUNT_BEHAVIOUR_BRIEF_2026_12_28.md)
proposes using the existing aggregate count for verified initial saved loading
while retaining genuine author addition/removal and PDF page messages.

Both temporary, guarded profiles were closed with exact saved revision and
slot witnesses and zero refused requests or page errors. The Narrator helper
reported higher Windows integrity; documented automated exit did not retire
its visible window. The owner was asked to restore the initial off state.
An independently escalated process query confirmed the unique task-started
Narrator process (PID 53704, 15:34:07 local start), its graceful close request
did not exit, and Windows denied the exact-process stop. Owner desktop exit
remains the concrete restoration dependency. System volume and mute were
preserved. The private task-specific transcript,
tool recoveries and scope are recorded in
`tmp/screen-reader-20261228/SCREEN_READER_ATTEMPT.md`.

## Full successor source qualification

The exact staged approved repairs and benchmark guard passed 20,398
JavaScript tests in 378 suites with 93.78% statement, 87.32% branch,
94.92% function and 95.07% line coverage. Full Grunt passed with the five
existing lint warnings, stylelint and localization; all 249 registered
JavaScript sources passed native 1.45.3 minifier and syntax validation.
The parallel Jest worker-shutdown warning seen during the prior review
recurred. A serial open-handle check of the two changed runtime suites
passed 91 cases, with no reported open handles. The separate benchmark
guard tests passed all 22 cases and targeted lint passed. No PHP runtime,
schema, growth allowance or reader timing target change is needed.

The pre-deployment 8080 runtime verified the exact 8df67 SHA, 2,018 files,
migration and maintenance. The fresh standard backup independently verified
2,018 code files, 7,515 media files and 77 SQL tables; the database dump
contains 2,023,657,468 uncompressed bytes, SHA-256
`dc905b86e9658dc6bb2bb438c19f9240b1947ae1922737879eabb55741c7000a`.

## Installed approved successor (9a9fff)

The local integration is `9a9fff2ac30f271b7b58bcb6c935ef23affdda35`.
The verified 3,190-file package SHA-256 is
`699c26def03de1fdc70515ddba62502dfe53a3ed38abc4c09e652d116ecd6579`.
Canonical documentation checks passed 284 maintained/policy documents and
53 historical records. The local publisher updated the two changed runtime
files in the original 8080 checkout, verified all 2,018 files, completed
schema, links, search and both job drains, and recorded identical eight
content counts before/after in `run-9a9fff2ac30f-1798491920367363500`.
Root API, Special:Version, exact integration SHA, migration and successful
maintenance match; editing is enabled and the jobs queue is zero.

The maintained 8083 independently installed the exact package in image
SHA-256 `c04dbbdb49038b81a5e070f2a4cf8ec1ec6210d94d29abfcf2588bd520e1030c`
using its same persistent Linux-local volume, after a verified consistent
synthetic backup. It verified all package bytes/modes, both job queues,
migration, links, search, native root and Special:Version, HTTP guards and
aggregate web-SAPI cache settings. Original image page 3/revision 4,
benchmark owner page 4/revision 40 and stable media page 6/revision 9 each
retained their complete slot/source hashes. Other existing service identities
match. The full native benchmark and diagnostics next exercise this exact
candidate using the newly supported reference-mode harness.

The actual installed 8083 reader passed the corrected three ordered
instructions for each of image, slide and PDF page 1, including the middle
linked instruction in the Layer text group. Its single independent native
link remained named and operable. The baseline and corrected actual article
screens for image, slide and PDF1 matched their individual SHA-256 hashes.
In the full-size three-page PDF, the p1 → p2 → p3 → p2 → p1 journey exposed
the correct page-local text, blank page without stale group, current Page
n / 3 status and usable opposite direction focus at the ends. Escape restored
its exact View action. The actual folder alert exposed the existing count
and question, and Escape from Delete all returned focus to the invoking
Delete layer - Outer folder control with no state mutation. Author Reading
order and no-drag move/remove, Undo and Redo again passed; final local
working copy was clean. The full two-slot page6/rev9 witness was unchanged.
The guarded native browser error lists were empty. Screens and structured
receipt are `reference-corrected-accessibility.json` and accompanying
`reference-corrected-*` screenshots in `tmp/remaining-qualification-20261228-accessible/`.

The actual updated main wiki independently passed a guarded headless
installed reader and folder journey. Page 282/revision 2987 kept its native
original image link and separate keyboard View action. The live ResourceLoader
viewer painted the canvas and exposed “Release performance fixture”; Escape
restored the exact View opener. On the actual page 277/revision 2898 group
slide editor with seven layers, the nonempty folder contained five children.
The alert description matched “This folder contains 5 layer(s). What would
you like to do?”, initially focused Cancel, and preserved all deletion
choices. Escape from Delete all closed the dialog, restored the invoking
control and preserved the whole working layer, selection, tool and dirty
state. Both saved revision/main/layers SHA-1 and SHA-256 witnesses matched
before/after, with no request or page errors. The private receipt is
`tmp/screen-reader-20261228/successor-9a9fff-8080-smoke.json`.

The independent final 8080 verifier again returned the exact 9a9fff SHA,
2,018 runtime files and zero mismatches, completed migration and maintenance,
Special:Version, editing enabled and zero jobs. Harmless private-path
canaries in `tmp/`, `acceptance/` and `.git/` returned 403 and were removed.
All 25 live default-minified ResourceLoader script modules passed syntax
validation against the exact installed 8080 root.

## Repeated browser Save outlier: passive phase measurements

The final exact 9a9fff reference replay reproduced the large browser Save
observation on its second iteration: 13,471.67 ms, compared with the original
8df67 value of 13,455.90 ms. Passive trusted input and network timestamps in
the diagnostic execution show the pointer down at 50 ms, click at 53 ms,
publication request observed at 183.4 ms and guarded route continuation at
184.8 ms. The click promise resolved at 187.7 ms. Chromium's network
request-start followed at approximately 193 ms and its first response byte
did not arrive until approximately 13.3 seconds. JSON decoded at 13,471.67
ms. The matched native origin request for seed 48 → 49 returned HTTP 200
with an independently measured server duration of 97.927 ms.

This locates the large measured delay after the publication request and route
continuation, before the browser receives the response. Actual pointer
actionability, the pre-publication durable draft processing and response
decoding were brief, and the native origin processing met the charter's
server threshold. The repeated delay is a concrete browser/transport-path
performance concern; its precise boundary requires matching the paired
client and origin timestamps. It does not establish a Layers Save-code
defect, so the verified draft/publication semantics remain in place.

Supplemental host/container chronology further isolates the delayed request.
The browser request-start was 21:09:47.312 UTC. The standard Apache request
timestamp of the corresponding preceding POST, immediately before seed 48's
exact historical GET, was 21:10:00 UTC at second granularity. Docker log
emission occurred at 21:10:00.499 UTC, and Chromium response-start at
21:10:00.449 UTC. The measured host/container clock offset bracket ranges
from −23.4 to +161.2 ms, yielding approximately 12.53–13.71 seconds before
origin receipt. The exact independently tagged seed-48 origin processing
was 97.927 ms. The four other Save requests arrived within the coarse
timestamp uncertainty. Standard access-log matching is a chronology
correlation; the opaque scoped header independently identifies the exact
server duration. The data substantially isolate pre-origin transport or
browser/interception queuing. They do not identify a particular connection
failure mechanism. No production or Layers runtime changes are justified
by the presently available evidence. [Apache log timing definitions](https://httpd.apache.org/docs/2.4/mod/mod_log_config.html).

### Final reference performance scope

The successor completed the exact conditional repository benchmark with
its independently checked package and unmodified workload thresholds;
the private diagnostic copy adds only passive phase observations. Both
browser rounds met PERF-1, 2, 3, 4 and 6 on every scored visit. Both matched
native server Save/history rounds met PERF-5. PERF-7 remains the repeated
inline-image-data result under the Beta exception.

| Criterion | Initial 8df67 | Installed 9a9fff successor |
| --- | --- | --- |
| PERF-1 gzip / plain | 111,801 / 0 B | 111,771 / 0 B |
| PERF-2 first / warm median | 261.6 / 53.95 ms | 264.9 / 60.05 ms |
| PERF-3 first / warm median | 1,104 / 417.5 ms | 1,041 / 399 ms |
| PERF-4 minimum movement / worst typing | 59.5 fps / 19.0 ms | 60 fps / 20.1 ms |
| PERF-6 offscreen sets / longest observed task | 17/20 / 0 ms | 17/20 / 0 ms |
| PERF-7 repeated inline bytes / slot size | 200,034 / 200,787 B | 200,034 / 200,787 B |

The final successor's five full benchmark image paints were 264.9, 114.7,
59.6, 59.6 and 60.5 ms. Warm editors took 439, 323, 371 and 427 ms.
The five browser Save durations were 317.16, 13,471.67, 277.70, 289.21 and
684.09 ms; historical browser visits took 243.42, 192.14, 144.53, 145.80
and 128.43 ms. Exact benchmark cleanup verified the baseline at its new
revision 71, directly descending from revision 70.

Final matched origin Save durations were 172.973, 97.927, 123.474, 161.636
and 90.966 ms (maximum 172.973 ms). Historical origin timings were 63.292,
55.234, 124.994, 52.989 and 122.399 ms (maximum 124.994 ms). The ten
responses were HTTP 200 for the exact seeded revisions 42, 48, 54, 60 and 66.
Both native origin timing criteria passed. The passive request record lacks
DNS/connect fields, so the pre-origin outlier cannot distinguish a connection
retry, reuse or another transport queue. On Run2 the route callback took only
1.47 ms; warm pinned-rendition queue/wait evidence is separately retained.
The broader benchmark repeated the same 200,034-byte inline payload on each
of five small edits, with all ten actual 200,787-byte distinct content slots
verified.

The separate shipped native 100-layer reader benchmark again passed the
unchanged 300 ms reference threshold in all five fresh scored contexts on
the original page 3/revision 4. Warm-up was 232.7 ms; scored results were
225.3, 241.5, 253.8, 254.2 and 239.9 ms (median 241.5 ms). Exact original
and overlay pixels and native source identity matched, no errors. The
uninstrumented direct IPv4 profile returned 24 of 24 HTTP 200 responses;
startup first sample 231.566 ms, next 71.108 and 68.449 ms. The median
was 71.108 ms. The final scored window had no concurrent agent browser or
desktop activity; the earlier task-started Narrator process remained idle
at the last check because Windows refused its automated exit. The measured
environment and all raw samples are retained.

Final reference witnesses confirm exact installed package and same persistent
volume, preserved five other service identities, unchanged page 3/revision 4
and page 6/revision 9 source and slots, and the verified baseline of page 4
at revision 71. The synthetic reference now contains six pages, 71 revisions,
two generated files and three test/core users, with no legacy layer set rows.
Both native job queues are empty. Temporary scoped timing instrumentation
was removed and its private evidence retained. The complete receipt index
and sanitized clock correlation are in
`tmp/reference-broader-20261228/BROADER_WORKLOADS_EVIDENCE.md` and
the reference operator's broader workload directory. The current 8080 and
8083 roots use the exact reviewed 9a9fff package. The integration source
worktree is clean, and the mounted runtime has zero differences.

The initial spoken layer-count correction was subsequently approved
by the owner for the next reviewed integration. Manual Presets, slide/complete
ordered transcript speech and physical-device coverage also remain open.
The final desktop process check still showed the original 15:34:07
task-started Narrator process; graceful close and the exact stop request
were unable to exit it under the available Windows access. The owner was
asked to close it with the standard Narrator shortcut. No temporary browser
profile remains. This restoration blocker is separate from the qualified
wiki installations and saved data.

## December 28 controlled pre-origin transport experiment

**PERF-0/5, OPS-3/4.** The maintained 8083 reference on exact `9a9fff`
ran an independent read-only transport comparator. The input was a native
anonymous MediaWiki `query&meta=siteinfo` POST padded to 25,353 URL-encoded
bytes, matching the size of the synthetic historical 100-layer Save request.
No editor, saved content, authentication token or publication action was used.
Each of six browser arms ran three POSTs with intervening native GETs and
idle periods. The ordinary Chromium, scoped Playwright route plus Chrome
DevTools Protocol Fetch guard, and Fetch-only guard were compared at both
localhost and explicit IPv4. All 18 responses were HTTP 200 from the correct
wiki and independently matched native high-resolution begin/duration tags.

| Request mode | localhost browser ms | 127.0.0.1 browser ms |
| --- | --- | --- |
| Ordinary | 84.7, 22.0, 21.4 | 22.1, 17.6, 16.4 |
| Scoped route plus Fetch guard | 25.7, 22.0, 22.7 | 24.3, 23.0, 24.9 |
| Fetch-only guard | 18.9, 19.9, 20.0 | 21.2, 18.7, 22.9 |

Chromium 145.0.7632.6 reported reused connections for all samples and no
long response or arrival interval. The original direct persistent native
client recorded a successful 12.306 ms origin POST, followed by peer close
on its GET after seven seconds idle. It stopped without another POST, and
that partial comparator is explicitly retained. A fresh IPv4 connection
for each of three supplemental read POSTs completed in 59.0, 31.5 and
21.3 ms; corresponding origin durations were 51.872, 23.210 and 14.251 ms.
The host/container clock bracket was taken after the interrupted persistent
comparator; it is not a contemporaneous clock witness for each browser
sample. The browser durations themselves never exceeded 84.7 ms.

The experiment did not reproduce the 13-second full-workload Save outlier.
It establishes that the isolated body size, loopback address and exercised
interception mode are insufficient to reproduce the delay. It does not
establish how the original connection or queue behaved under the full
editor workload. There is no demonstrated Layers code repair for this
remaining transport issue. The benchmark's normal guarded publication
and all measured thresholds are retained. The original precise pre-origin
chronology remains valid evidence, and the complete successor workload
will provide a further observation without a separate retry workload.

Before/after witnesses matched the exact package and runtime, synthetic
saved slots, original files, maintained volumes and existing services.
Both native queues were empty. The temporary reference-only Apache
opaque-tag logging configuration was removed; its sanitized file records
only timing, method, status and tag. The private evidence is indexed by
`testing/layers-reference-8083/transport-diagnostic-9a9fff2ac30f/transport-summary.json`
under the local wiki project. No runtime or server setting was changed to
work around an unproven mechanism. [Playwright routing semantics](https://playwright.dev/docs/api/class-page#page-route).
[Chromium network resource timing](https://chromedevtools.github.io/devtools-protocol/tot/Network/#type-ResourceTiming).

## Owner-approved initial saved-layer count repair

**UI-3/7/8.** The [approved behaviour brief](INITIAL_LAYER_COUNT_BEHAVIOUR_BRIEF_2026_12_28.md)
addresses the confirmed false addition on entry into a saved 100-layer editor.
`LayersEditor.loadInitialLayers` passes startup intent through the existing
legacy default/named and page-owned admitted load paths, including allowed
cached legacy data. `LayerPanel` associates the exact applied layer array
with a one-shot weak marker and consumes it at the state notification.
There is no timing window dependent on count zero, dirty state or generic
loading activity. A later distinct array, actual addition/removal, explicit
recovered state and named-set change use the existing behavior. A PDF page
transition takes precedence over initial total feedback; empty startup stays
quiet. The implementation reuses localized count/status messages.

The focused replay passed all 740 tests in six suites, including actual
legacy default/named cache and network admission, refused reads and first
real edits, page-owned read/recovery, initial PDF entry and blank/equal-count
page transitions, and queued/coalesced state identity. It also verified
preserved history and genuine author-add/removal feedback. Focused lint
passed with two existing `prefer-const` warnings. The exact four runtime
modules add 19 handwritten lines and 1,084 bytes across the two editor
bundles. The scoped growth review permits 124,610 lines (124,607 measured),
editor 2,347.1 KiB (2,347.046875 measured); page-owned 1,023.8115 KiB stays
inside 1,024 KiB. Reader/shared budgets and charter timing targets retain
their existing thresholds. No extra translation or script module is needed.

The complete frozen-source JavaScript replay passed 20,415 tests in all
378 suites (17 more than the preceding checkpoint), with 93.8% statement,
87.34% branch, 94.95% function and 95.08% line coverage. All 249 registered
JavaScript files passed the actual native MediaWiki minifier syntax probe.
Grunt ESLint/Stylelint/Banana passed with five existing ESLint warnings;
compatibility, class-reference, rate/atomicity/state, translation wiring,
parallel-list, filename ownership, emoji/shipped asset and exact size/growth
checks passed. The complete test run ended normally. The normal main-wiki
publisher backup verified 2,018 runtime files, 7,515 media files and the
native database state before any successor deployment.

### Exact installed saved-layer count and authoring qualification

The clean local integration `71464fbb4d57185c6b76cb968ef5bafc2be3d78e`
produced the 3,190-file independently verified package SHA-256
`b915e26314c3e44a43c9210b4c820573ec6dbac7ada8d8013ce44873e00c913b`.
The mounted 8080 publisher updated four of the 2,018 runtime files, completed
schema, link, both job drains and search maintenance, and confirmed matching
root API/Special:Version, completed migration, zero mismatches and no jobs.
Page, revision, slot, layer-row and upload inventory matched before/after.
The maintained 8083 reference uses the same package on its original C:-backed
volume, with image SHA-256
`0cbd5a3fc4390a0f507c65ab5bbffcc1bac43442654e391ace464d85623144df`.
Native root/version, cache capacity and maintenance passed; original page
3/revision 4, benchmark page 4/revision 71 and media page 6/revision 9 matched
before the new scored workload.

Two guarded installed browsers observed the existing LayerPanel polite,
atomic ARIA live region through a pre-document MutationObserver. This
checks actual live messages; it does not constitute a new spoken Narrator
or NVDA replay. Both workflows used actual UI navigation, keyboard and
pointer input and exact source/saved-slot readbacks without publication.

| Native installed journey | Observed panel live-region text |
| --- | --- |
| 8080 image page 282/revision 2987, clean saved 100 layers (the prior false Narrator fixture) | `100 layers total.` only |
| Actual local Rectangle gesture, 100 → 101 | `Layer added.101 layers total.` |
| Confirm deletion of just the new layer, 101 → 100 | `Layer removed.100 layers total.` |
| 8083 PDF page 6/revision 9, clean saved page 1 (100) | `100 layers total.` only |
| Actual next PDF page 1 → 2 (100 → 100) | No panel count change announcement |
| Actual next PDF page 2 → 3 (100 → 0) | `Page 3. 0 layers.` |
| Actual previous PDF page 3 → 2 (0 → 100) | `Page 2. 100 layers.` |
| Independently opened saved empty PDF page 3 | No initial count announcement |
| Actual first local rectangle, 0 → 1 | `Layer added.1 layers total.` |
| Confirm deletion of the local layer, 1 → 0 | `Layer removed.0 layers total.` |

Each working layer array was restored exactly. The main editor returned to
its original clean state. Both complete saved main/layers slots matched by
SHA-1 and SHA-256, with zero unexpected browser requests or page JavaScript
errors. Both disposable browsers closed. Private receipts are
`tmp/screen-reader-20261228/live-region-8080-71464fbb4d57.json` and
`tmp/screen-reader-20261228/live-region-8083-71464fbb4d57.json`.
Harmless local `tmp/`, `acceptance/` and `.git/` web denial canaries each
returned 403 and were removed. Manual spoken retesting of the corrected
announcement, Presets and complete ordered slide transcript remains open.
The final escalated Windows process inventory returned neither the exact
prior task-started Narrator PID nor another Narrator process, and the
independent read-only native window inventory found no Narrator, Speech
Recap or known disposable browser window. The original Narrator-off
desktop state is restored. A further test session was not started while
the owner choice of desktop screen-reader arrangement was pending. Physical
and other assistive-technology acceptance also remains open.

The independent 8080 root verification repeated after both installed journeys:
exact commit, 2,018 runtime files, zero discrepancies, root API and matching
Special:Version, migration complete, edit access restored, all maintenance
completed and zero jobs. The live default-minified ResourceLoader response
syntax replay passed all 25 registered script modules. The clean canonical
integration worktree is at the same exact commit. Older unrelated mounted
non-runtime files remain locally modified; the reviewed package and official
source test replay use the clean integration worktree.

### Exact 71464f broader and original native reference performance

The maintained 8083 reference independently rebuilt the final package from
Git. Its committed benchmark and native-reader fixture/guard blobs are
identical to the preceding qualified `9a9fff` benchmark. The final isolated
five-run workload used the same thresholds with passive capture of browser
Save phases and opaque native origin arrival/duration tags. No other agent
browser, main-wiki or test activity ran during the scored window.

| Criterion | Final exact successor result |
| --- | --- |
| PERF-1 | All five passed, 111,771 B gzip on the owner page, 0 B plain |
| PERF-2 | **Failed broader all-run threshold**, first 329 ms, repeats 114, 63.9, 58.5, 61.2 ms (warm median 62.55 ms) |
| PERF-3 | All warm starts passed, 444, 407, 363, 494 ms, first 1,070 ms |
| PERF-4 | All movement at least 60 fps, worst character 21.6 ms |
| PERF-5 | **Native server pass**; Save max 171.929 ms, history max 69.836 ms, every tagged response 200 |
| PERF-6 | All five pass, 17 of 20 sets deferred, longest observed task 0 ms |
| PERF-7 | Repeated inline bytes 200,034 B; approved Beta exception remains |

The official full benchmark explicitly requires every PERF-2 visit within
300 ms, so the 329 ms cold sample fails that run even though every warm
sample passes. Its core image loaded at 421.8 ms, page loaded at 668.5 ms,
layersread began at 691.6 ms and the history module was ready at 710.4 ms.
Relative to image load, read started at +269.8 ms and module ready +288.6 ms;
the API duration was 36.9 ms, pinned source decode request-to-ready 14.5 ms,
and final paint +329 ms. Most of this miss preceded the Layers read/module
readiness boundary; the repaired editor-only count path is unrelated to
this measured reader phase. Preserve the actual cold miss in the record.

The separate shipped original 100-layer page3/revision4 benchmark again
passed all five fresh scored browser contexts within 300 ms, with visits
224.4, 258.6, 237.3, 252.2 and 242.1 ms (median 242.1 ms). Its excluded
warm-up was 238.3 ms. Exact original and overlay pixels and source identity
matched without errors. Direct IPv4 control returned all 24 HTTP 200
responses; native startup TTFB was 694.459 ms first, then 67.905 and
65.932 ms (three-round median 67.905 ms).

#### Recurrent pre-origin browser Save delay

The browser Save click-to-decoded times were 303.36, **6,963.18**, 354.40,
**27,470.38** and 299.72 ms (warm median 3,658.79 ms). Historical browser
times were 246.25, 241.07, 143.38, 168.15 and 163.28 ms. Independently matched
native Save durations for seeded revisions 73, 79, 85, 91 and 97 were
95.823, 169.866, 171.929, 117.852 and 105.047 ms. Native history durations
were 63.965, 59.287, 51.373, 61.010 and 69.836 ms. The official browser-only
PERF-5 verdict is unassessed; separate exact-origin server measurements
establish its server threshold pass. Browser delays are significant and
remain an open response-time concern.

For runs 2 and 4, trusted click arrived at 37.5 and 44.1 ms, route callback
at 185.35 and 181.21 ms. Chromium request-start followed its observed
network phase at 3.804 and 2.216 ms, then response-start was 6,640.826 and
27,133.664 ms. DNS/connect/TLS timing fields were all −1 on all five samples;
no separate browser connection-setup phase was exposed. Opaque native Apache
begin tags matched the exact Save revisions. After host/container clock
uncertainty, the request-start to origin receipt bounds were
6,333.34–6,543.21 ms and 26,890.35–27,100.22 ms; other visits were near zero
within clock uncertainty. The browser outliers precede native request
receipt. The earlier isolated 18-request read transport control did not
reproduce them. There is no evidence that a Layers server change would
remove this browser/transport delay. [Apache timing definitions](https://httpd.apache.org/docs/2.4/mod/mod_log_config.html).

The benchmark confirmed all 31 successive revision parent relationships and
exact content, then restored the synthetic baseline at revision 102 directly
from revision 101. Final reference witnesses matched the installed package,
original maintained volume, stable image and PDF source/slots, and all other
service identities. The reference contains six pages, 102 revisions, two
synthetic files, three users, zero legacy sets and zero jobs. No extra
publication was performed outside the exact full workload and expected
cleanup. Temporary scoped origin instrumentation was removed. Private
receipts are in `testing/layers-reference-8083/broader-workloads-8df67d74d802/final-count-successor/`
(full result, reconciled browser/origin timeline, exact storage and final
witness) and `testing/layers-reference-8083/release-71464fbb4d57/`
(original native scored reader, direct IPv4 profile and final source witness).

#### Bounded authenticated read-only application-shaped follow-up

After the exact successor benchmark, one further guarded no-publication
probe attempted to compare the full editor-shaped request lifecycle using
the existing stable page6/revision9 100-layer synthetic slide and restricted
actor. It performed the existing renderer gesture/typing exercise and
local Undo, then issued the exact harmless padded native siteinfo query
with a unique opaque marker. The first mixed-guard cycle reached that
native access-log marker and returned HTTP 200. The browser telemetry gate
then raised an assertion at the query POST stage. The sanitized exception
did not record the failed operand or source location; no admitted browser
sample or exact paired arrival interval is available. There were no guard
failures. The second guard arm and remaining cycles were not executed.
This partial result is inconclusive, and cannot distinguish a lost passive
network event, identity assertion or transport behavior. No threshold or
runtime change is based on it.

The final before/after witness establishes the same installed package,
original volume, service identities, exact current page4/revision102 and
stable page3/revision4 and page6/revision9 sources and slots, and empty
job queue. The temporary browser closed; no server setting, saved layer
set, account or revision was changed. Private operator, exact state and
coarse HTTP200 marker receipts are in
`testing/layers-reference-8083/application-transport-71464fbb4d57/`.
This ends the bounded investigation with the observed full-workload
browser/pre-origin delay still open. The independent server timing pass,
broader cold-reader miss and original native reader pass retain their
individual scopes.

## Owner-directed follow-up: browser Save, cold reader, spoken qualification

**PERF-0/1/2/3/5/6, UI-3/4/7/8/10, OPS-1–4.** The owner requested
resolution of the previously observed browser Save delays, the broader
cold-reader performance miss and the remaining actual screen-reader
journeys. The starting exact integration is
`71464fbb4d57185c6b76cb968ef5bafc2be3d78e` on both the main 8080 wiki and
maintained synthetic 8083 reference. The approved 300 ms all-visit reader
threshold and one-second server Save/history thresholds remain in effect.
The investigation distinguishes actual origin receipt/processing, browser
request phases and ResourceLoader execution/paint. It uses the existing
reference actor, package, volume and exact synthetic fixture guards. Spoken
results use Windows Narrator Speech Recap and controlled native input;
old speech, DOM and accessibility-tree evidence retain their separate scopes.

### Completed spoken desktop journeys on the exact baseline

The controlled Narrator preflight started the preinstalled Windows screen
reader from a verified disposable Edge target. The documented Narrator+Esc
command sent to that foreground browser terminated the temporary Narrator
instance. After confirming absence, the guarded sessions exercised actual
speech with exact app focus, saved-slot readbacks and no publication.

- **8080, page 282/revision 2987:** on entry into the clean saved 100-layer
  image editor, real Speech Recap said “Layers Image Editor, application,”
  and “100 layers total.” without the preceding false addition.
- **8080, same editor:** Narrator spoke the existing Presets trigger,
  the Outline default action, the synthetic custom preset Apply action,
  its independent Set as default and Delete preset actions, and the
  Delete preset alert dialog, its confirmation and Cancel. Escape restored
  the invoking custom Delete action, and the disclosure closed locally.
  Native Highlight application selected `#ffff00` and restored trigger
  focus; the existing clean layer set and synthetic preset were preserved.
- **8080, page 277/revision 2898:** actual Speech Recap announced “7 layers
  total.”, “Delete Folder alert dialog, Cancel, button,” and the existing
  five-child question. From the spoken Delete-all choice, Escape cancelled
  and restored the same root-folder delete action; the editor remained
  clean with seven layers and the complete saved state.
- **8083, page 6/revision 9:** actual native View opened the named full-size
  dialog. Narrator read the complete Layer text group. Reverse navigation
  spoke Slide Step Three, Slide Step Two Link and Slide Step One; forward
  navigation repeated Slide Step Two Link and Slide Step Three. Escape
  restored and spoke View full size. Shift+Tab reached the existing Edit
  layers action, then independently spoke “link, Slide Step Two Link —
  Layers NVMe reference performance,” on the actual focused anchor.
  The link destination was preserved and was not followed.

Both disposable guarded browser sessions finished successfully. Exact saved
main/layers slot SHA-1/SHA-256 witnesses matched before/after, with zero
unexpected requests or page errors. The preflight and final documented
Narrator exit restored the original Narrator-off state. Native window
inventory contained no Narrator or Speech Recap; the escalated Windows
process inventory had no Narrator match. System volume and application
settings were preserved. This completes the outstanding recorded spoken
Windows Narrator scope for corrected startup, Presets, safe folder
confirmation and ordered linked reader content. At this point actual Highlight invocation was verified in the browser but
the specific Highlight speech and Save-current-style dialog speech were
still outstanding. The supplemental spoken replay below supersedes that
limit; the existing keyboard and accessible-name checks retain their scope. See
`tmp/screen-reader-20261228/SCREEN_READER_ATTEMPT.md`, and its
`spoken-8080/session-evidence.json` and `reference/reference-session.json`
for the private exact receipts. Other device, browser and
assistive-technology qualification remains a distinct release gate.

### Repaired passive timing and read-only transport diagnostics

The previous application-shaped comparator was investigated offline. The
new version identifies the exact passive Chromium method and unique opaque
URL marker separately from the active guard, which still verifies the whole
25,353-byte query body, exact same-origin route and actor. It records each
safe assertion and partial numeric phase independently. The first new
mixed-guard code path reached the native origin and completed authenticated
jQuery HTTP 200 in 32.2 ms, with exact Playwright body/request, Chromium
request and response-extra-info, independently matching origin and no guard
error. A passive `Network.responseReceived` gate had not yet fired when the
jQuery promise resolved. The measurement harness stopped with that specific
telemetry synchronization failure; the response duration itself was known.

The subsequent version awaited matching Playwright completion and passive
Chromium response/loading events after the decoded-response timer, retaining
separate active and passive admission. Its first mixed cycle reached HTTP
200 and complete browser/origin evidence in 31.9 ms on reused connection
172. Playwright response-end was 29.614 ms. The second cycle stopped at
editor reopening after owner navigation, before any second query POST, with
no guard error; its exact readiness subphase was unavailable. Both attempts
preserved the complete current page 4/revision 102, original page 3/revision
4, stable page 6/revision 9 and source hashes, exact runtime and empty queues.
No saved content, account or server setting was changed. These fast partial
results do not establish which mechanism causes actual full-workload Save
outliers; the bounded read-only approximation was ended.

Playwright's browser routing implementation disables the browser HTTP cache
while routing is enabled. The existing private reference benchmark alternates
a normally enabled CDP request-stage guard with a scoped Playwright Save route.
These are real browser instrumentation differences, so the next controlled
comparison uses a single persistent CDP request-stage admission guard, with
the same exact restricted publication fields, single accepted request,
actual Save click to decoded response timer, revision-parent and cleanup
checks. No application Save semantics or benchmark thresholds are changed.
[Playwright routing and cache](https://playwright.dev/docs/api/class-browsercontext#browser-context-route).

### Cold reader telemetry and exact historical diagnostic

The official PERF-2 observation formerly split its ResourceLoader `modules`
query at every comma and pipe. MediaWiki packs shared module-name prefixes;
for example `ext.layers.bounds,history,render` contains the exact
`ext.layers.history` module. The older observer therefore missed the actual
combined script request. The reviewed test-only matcher implements the
native last-dot shared-prefix grammar, requires exact name and same-origin
root `load.php` path, and uses the same matcher for browser request and
Resource Timing. Two focused regressions cover packed siblings, distinct
read/styles modules, exact single names and URL query decoding. All 24
benchmark fixture tests and focused lint passed. The existing image-load to
paint timer and all-run 300 ms verdict are unchanged.

A guarded historical diagnostic on the actual earlier seed, page 4/revision
72 descending from revision 71, re-established the complete P1 main text and
Layers snapshot, original source hash, exact bound image and red probe pixel,
complete two-binding read and normal native View action. Six fresh contexts
painted in 277.2, 235.5, 238.5, 238.9, 274.8 and 270.9 ms (median 254.9 ms),
all within 300 ms. The initial witness harness had compared content hashes
to the previous operator's full canonical slot-object hashes; this stopped
before browser work. Its exact canonical slot comparator was corrected and
both stable slots/original source/current revision remained verified. No API
write or page error occurred. These historical diagnostics do not replace
the official prior cold 329 ms miss.

CSS finished 30.8–36.9 ms before the image. Relative to image load, startup
completed at +46.1–83.3 ms, combined JavaScript response at +163.1–198.2 ms
(196,794 transferred bytes in every sample), Layers API started at
+192.2–228.5 ms and renderer/history readiness was +205.3–242.2 ms. The usual
API duration was 20–27 ms. ResourceLoader's actual serialized renderer
module was 274,728 characters; viewer core 135,707, history 87,303 and the
early read 2,261. The installed core refuses module-store entries exceeding
100,000 characters. The after-flush client store was enabled, contained
history and early read, and excluded renderer and viewer core. A native
installed minifier probe measured the renderer JS at 494,541 raw,
253,231 minified and 47,386 gzip bytes.

This establishes a concrete oversized-module cache-fragmentation issue.
MediaWiki's documented ResourceLoader group mechanism describes such large
modules as a legitimate exception where independent HTTP cache reuse may
justify extra requests and compression cost. The isolated candidate assigns
only `ext.layers.render` the group `ext.layers-render`; scripts, styles,
messages, dependencies and native admission remain the same. The shared
renderer can then reuse an invariant versioned HTTP URL across differing
reader/editor closures. The one-property change will be tested in the
maintained reference only before adoption, against fresh historical paint,
ordinary navigation, actual aggregate bytes, no-Layers plain page, exact
source/slots, native controls and normal benchmark thresholds.
[MediaWiki ResourceLoader groups](https://www.mediawiki.org/wiki/ResourceLoader/Architecture#Groups).

### Actual full Save comparison with continuous CDP admission

The first private comparison materialization stopped at exact fixture
admission before publication: the Windows default decoder had corrupted a
known Unicode fixture string. The original receipt was retained, the source
was decoded as Git UTF-8 and hash-verified, and the authorized exact
five-run workload resumed from the unchanged verified r102 backup. The
continuous guarded candidate's original plus focused unit inventory passed
42 cases and lint. It keeps one request-stage CDP session active, permits
only the exact uniquely armed owner/page/base/action and matching body,
refuses mismatches, duplicate/late attempts and unexpected writes, and
checks the actual browser response and direct revision parent. No product
runtime code or normal benchmark score changed.

| Run | Browser actual Save (ms) | Tagged origin Save (ms) | Tagged origin history (ms) |
| --- | ---: | ---: | ---: |
| 1 | 325.73 | 141.289 | 61.909 |
| 2 | 13,372.69 | 230.796 | 49.850 |
| 3 | 681.27 | 101.723 | 51.102 |
| 4 | 272.29 | 95.333 | 50.266 |
| 5 | 657.40 | 85.573 | 49.835 |

Run 2 reproduced the long Save with no Playwright routing or cache toggles.
The native origin arrival gap was 12,897.93–13,030.29 ms. Exact CDP Fetch
and Network IDs matched a reused HTTP/1.1 loopback connection 229, with
DNS/connect/TLS unset, sendStart 2.101 ms, sendEnd 2.280 ms and response
headers start 13,064.001 ms. The four other arrival gaps include zero
within the measured host/container uncertainty. Runs 1 and 4 reused a
connection and were fast; runs 3 and 5 were fresh connections with roughly
319.6 and 309.0 ms connect phases. The repeated delay cannot be attributed
solely to the mixed request guard. The anomalous request was offered to
Chromium's reused connection promptly and reached MediaWiki about 13 seconds
later; instrumentation does not establish the underlying retry mechanism.

The same unchanged five-run broad benchmark passed PERF-1/2/3/4/6, including
first image paint 255.9 ms and warm 113.6, 50.0, 55.3, 41.0 ms. Matched
native origin PERF-5 passed every Save/history; PERF-7 remains the approved
Beta inline-image exception. Exact cleanup restored page4/revision133,
with the original and stable media slots/source unchanged, all other
services and same package/volume verified, and both job queues empty.
Temporary exact native timing configuration was removed. The private
receipt folder is `testing/layers-reference-8083/broader-workloads-8df67d74d802/continuous-cdp-comparison-verified/`.
The single CDP guard did not remove the transport delay and is retained as
a diagnostic, without altering the public benchmark's established Save
helper. A fresh-connection comparator is justified to distinguish this
reused-socket observation; no non-idempotent Layers Save retries are added.
[Chrome DevTools network timing](https://developer.chrome.com/docs/devtools/network/reference#timing-explanation).

#### Supplemental complete Presets spoken actions

A second bounded guarded 8080 Narrator/Edge session captured the specific
Highlight and Save-current-style speech still missing from the prior
walkthrough. Native focus spoke “Highlight, button,” and activation
returned “Presets, button, collapsed, Choose a style preset,”. A subsequent
native disclosure and focus reached “Save current style..., button,” then
“Save Preset alert dialog, Enter a name for this preset:, edit, Enter preset
name,” and the existing question. Native Tab spoke “Cancel, button,” with
that control actually focused. Return safely cancelled the empty prompt and
spoke “Presets region, Save current style..., button,”. Escape returned
“Presets, button, collapsed, Choose a style preset,”. This exercises the
existing action and prompt without publishing or persisting a new preset.

The same guarded native session also exercised an actual Rectangle gesture
adding a 101st local layer. Real Narrator spoke “Layer added.101 layers
total.”; native Delete of just the independently identified new layer
spoke “Layer removed.100 layers total.”. All original 100 IDs remained, the
exact serialized original layer stack, empty selection and clean editor
state returned, and preset storage recorded no writes. Both saved revisions
and main/layers SHA-1/SHA-256 witnesses matched, with zero guard/page errors.
The documented Narrator+Esc exit, native windows inventory and escalated
process check confirmed no Narrator or Speech Recap remained. The temporary
browser exited successfully. The previously outstanding Windows Narrator
scope is complete. The supplemental exact private receipt is
`tmp/screen-reader-20261228/spoken-8080-supplemental/session-evidence.json`.
Other physical device and assistive-technology platforms still need their
distinct release qualification.

### Temporary global connection-lifetime diagnostic

Docker Desktop forwards published host ports across its backend into the
Linux VM. The browser-relative send/receipt observations do not themselves
identify a TCP retransmission. To test the local reuse-path hypothesis,
the reference-only Apache comparator temporarily set `KeepAlive Off` and
verified its effect on a native HTTP/1.1 siteinfo request (`Connection:
close`, `willClose=true` versus the prior normal persistent response). A
fresh same-volume r133 backup and exact continuous CDP guarded full workload
were used. The comparator installed no product change or host-wide setting.

Browser Save (ms) was 699.82, 277.06, 281.43, 277.05, 277.19. Native Save
origin (ms) was 180.421, 107.212, 109.423, 165.131, 113.213; native history
60.854, 49.890, 50.252, 50.069, 51.016. Every measured pre-origin interval
included zero within the clock uncertainty, and no observed browser Save
exceeded one second. CDP's all-fresh witness did **not** pass: the first
connection was fresh with connect from 1.801 to 310.709 ms, but four later
requests reported reused connection identifiers and no DNS/connect phase.
The verified native close policy therefore cannot be treated as proof that
all browser sockets were newly established or of a particular TCP failure.

This comparator imposes an unacceptable reader cost. First and repeat image
paints were 1,232.5, 607.7, 368.3, 354.6 and 369.4 ms, all failing PERF-2.
Editor starts worsened to 1,667, 1,291, 1,071, 1,384 and 1,741 ms (warm still
passes PERF-3). PERF-1/4/6 and matched native PERF-5 passed; PERF-7 retains
the existing exception. Global connection-lifetime change is rejected as a
product or persistent reference performance improvement.

Cleanup restored exact page4/revision164, stable and original slots/source,
normal `Connection: Keep-Alive` / `willClose=false` protocol behavior, exact
package/volume, other service identities and empty queues. The temporary
Apache configuration and log were removed. Private receipts are in
`testing/layers-reference-8083/broader-workloads-8df67d74d802/keepalive-off-comparison/`.
[Docker Desktop forwarded ports](https://docs.docker.com/desktop/features/networking/#how-exposed-ports-work).
[Apache connection lifetime environment](https://httpd.apache.org/docs/2.4/env.html#special).

The normal main-wiki publisher backup on the exact 71464f mounted runtime
verified 2,018 code files, 7,515 media files and all 77 native tables with
matching migration, root API, Special:Version, completed maintenance and
zero jobs. The full database dump was parsed against its exact table
inventory and native state; no 8080 source or runtime was changed by the
performance experiments.

The independent cross-closure read-only baseline navigation on the exact
reference used P1/r72, the existing native File page, then P1 again, with
client-store flush and a fresh independent plain page. The renderer was
included in three different packed ResourceLoader request URLs with
196,794, 150,754 and 123,984 B transferred. Total ResourceLoader transfers
were 239,765, 161,750 and 123,984 B. The renderer response could not reuse
a single stable HTTP cache key across those distinct closures. The fresh
plain page had zero Layers modules/requests. Grouped Layers-only gzip
was 111,777 B. First/revisit historical image paint was 717.5/96.2 ms;
the additional slow first observation is retained, separately from the six
fresh contexts and official all-run target. The exact trial Git object
`5db438e02cd8d7526e863f8bc7bf1ce94c518c13` contains only the render group
manifest property above parent `71464fbb`. Its independently verified
3,190-file package has SHA-256
`c328b340949767a4b66720293f1d9bffde36f1627315296637f2b944cb49420f`.
The prepared image SHA-256 is
`05c12dba322c71a40fbd32d1b989872fef9adae6e529a34078e9e5e1f035a21f`;
preparation did not replace the reference runtime. The exact normal
integration remains in the main wiki during this candidate comparison.

### Narrow API-only local connection-lifetime comparator

To preserve static/ResourceLoader connection reuse, the final one-variable
Apache comparator used only `SetEnvIf Request_URI "^/api\.php$" nokeepalive`
on the local reference. The verified same-origin native siteinfo control
returned `Connection: close` / `willClose=true`, while a known static SVG
continued `Connection: Keep-Alive` / `willClose=false`. No request body,
authorization, cache or Layers Save semantics were changed. The exact
71464f baseline r164 received a fresh native backup and the same continuous
CDP guarded five-run benchmark, with independently tagged origin receipt.

| Run | Actual browser Save (ms) | Origin Save (ms) | Origin history (ms) | Full image paint (ms) |
| --- | ---: | ---: | ---: | ---: |
| 1 | 280.07 | 116.241 | 73.315 | 294.3 |
| 2 | 276.53 | 165.114 | 65.772 | 128.2 |
| 3 | 282.52 | 133.994 | 64.648 | 53.9 |
| 4 | 274.74 | 100.298 | 47.975 | 54.4 |
| 5 | 314.59 | 242.430 | 51.776 | 60.5 |

All five Saves were below 315 ms and every pre-origin bound includes zero.
All five image paints meet the unchanged 300 ms threshold. Editor start
1,042, 1,071, 1,107, 1,488 and 1,791 ms meets the warm three-second target
but is slower than the normal persistent baseline. PERF-1/2/3/4/6 are all
true; separately matched origin PERF-5 passes, and PERF-7 retains its
approved Beta exception. CDP reports reused connections for all five
(with distinct IDs 227, 541, 816, 1112, 1435 and DNS/connect unset), so this
does not establish fresh physical sockets or a specific TCP retransmission
mechanism. It establishes a strong observed local mitigation for the
repeated pre-origin Save stall, while preserving the reader gate in this
run. Global KeepAlive Off had failed the reader gate on every visit.

Exact cleanup restored the synthetic baseline at revision 195, original
r4/stable r9 slots/source and PDF, same image/volume/services, six pages,
195 revisions, two images, three users, zero legacy sets and both empty
job queues. The temporary directive and timing config/log were removed;
both API and static controls again report native persistent connections.
The private receipt folder is
`testing/layers-reference-8083/broader-workloads-8df67d74d802/api-nokeepalive-comparison/`.
The reference-only mitigation is a supported test-host connection policy,
separate from extension runtime and production deployment guidance. Its
retention requires the final exact reviewed build to repeat the complete
qualified workload and the narrow protocol controls.
[Apache SetEnvIf request attributes](https://httpd.apache.org/docs/2.4/mod/mod_setenvif.html).

### Rejected renderer-group trial and measured cache benefit

The exact prepared `5db438e` trial package was installed only on the maintained
reference after a fresh verified r195 backup. Its native MediaWiki maintenance,
package, source, database/slots and volume checks passed with normal API and
static persistent connections. The trial runtime included only the one
ResourceLoader manifest property; main 8080 continued the verified integration.

The six exact historical P1/r72 fresh contexts painted in 796.6, 234.6, 253.6,
251.8, 248.8 and 242.0 ms. The all-six median was 250.3 ms versus baseline
254.9 ms; the remaining-five median was 248.8 versus baseline 238.9 ms. Read
start median improved from 207.4 to 199.6 ms, only 7.8 ms. The first trial
cold miss was genuine: startup completed +253.2 ms and the shared script
batch +527.3 ms after core image load, while the independent renderer arrived
+364.2 ms. It did not satisfy the predeclared all-visit 300 ms and useful
cold-headroom review. No sample is substituted or discarded.

The group did deliver objective cross-closure HTTP cache reuse. The dedicated
renderer request was 50,002 B on the first historical page and transferred
zero bytes on each subsequent File and historical navigation, with the same
versioned URL (`1tjj9`) and actual native group ID 6. Overall ResourceLoader
navigation transfers were 239,772 / 112,038 / 74,585 B instead of
239,765 / 161,750 / 123,984 B, saving approximately 99.1 kB in that sequence.
Grouped Layers-only gzip was 111,771 B rather than 111,777 B and the plain
article loaded zero Layers requests. Historical navigation-only paint was
250.0/78.5 ms, compared with the retained prior navigation outlier and warm
96.2 ms. The exact authorized View modal red pixel, Print/Download controls
and Escape focus passed. The actual installed PDF/empty author smoke also
passed the saved 100 count, equal/changed page announcements, genuine first
local addition and removal, and exact restored working layers. All current
r195, historical r72, original r4 and stable r9 slots/source remained exact,
with zero guarded request or JavaScript failures.

The property is removed from the reviewed integration source. Although the
request partition offers material warm cross-closure cache efficiency, it
failed the cold-reader objective and the explicit fresh/paint gate. The
trial Git object and private exact image/evidence remain available for future
separate investigation; no unverified trial runtime is installed on the main
wiki. The final reference will advance directly to the reviewed integration
with the original ResourceLoader dependency configuration. The actual
trial's authorized media and editor controls passed, but that does not
override the performance gate. Private receipts:
`tmp/browser-cold-reader-20261228/cold-reader-trial.json`,
`tmp/browser-cold-reader-20261228/cold-reader-evidence.md`,
`tmp/screen-reader-20261228/live-region-8083-5db438e02cd8.json`,
and `testing/layers-reference-8083/release-5db438e02cd8/`.

### Frozen integration source verification

After removing the rejected manifest trial, all 2,018 registered runtime
files match the 71464f baseline. The only executable source change in the
reviewed successor is the passive benchmark timing recognizer and its
fixture regression coverage. The full local JavaScript replay passed
20,415 tests in 378 suites, with unchanged 93.8% statement, 87.34% branch,
94.95% function and 95.08% line coverage. The parallel Jest runner emitted
its previously observed worker-shutdown warning despite all tests passing;
this leaves the existing test-teardown investigation separate, with no
identified new runtime or Jest-suite change here. All 24 benchmark fixture
Node tests passed. Grunt ESLint/Stylelint/Banana passed with the same five
existing ESLint warnings. All 249 registered JavaScript native minifier
syntax probes passed, and static growth (124,607/124,610 lines) and bundle
checks passed. No runtime JavaScript source or approved budget was changed.

### Exact current main-wiki integration

The reviewed local integration is
`28dd1ea33a621f1705bfd803df4fb0af40843be9`. The independently verified
3,191-file package has SHA-256
`f852aeb2ecf74228f55a79881e3775083c9deb14a41c5674464045e840d2b5e6`.
Source documentation verification passed 284 maintained/policy documents
and 53 historical records, links and mirrors. The exact source commit
contains only the passive benchmark test matcher, existing benchmark spec
and node regression additions, plus current qualified documentation. The
rejected renderer manifest property is absent; the 8080 publisher updated
zero of 2,018 runtime files from the previous integration, with all runtime
hashes matching. The actual mounted branch, native API and Special:Version
report the new full ID. Schema, link refresh, jobs before/after search and
search maintenance completed, migration remained complete, editing is
available and the job queue is empty. Before/after native page/revision/
slot/layer/upload inventory remains exact. The local canonical integration
worktree is clean; older unrelated mounted non-runtime files are preserved.
The 8080 native private-path canaries returned HTTP 403 for `tmp/`,
`acceptance/` and `.git/` and were removed. Actual final native reader and
local reference scope verification follows.

The repeated independent 8080 verifier confirmed all 2,018 runtime file
hashes, zero mismatches, exact root API and Special:Version, completed
maintenance/migration and empty job queue after the publisher. All 25 live
default-minified ResourceLoader script modules passed syntax validation.
The earlier actual Windows Narrator speech replay was on the identical
runtime bytes, with no separate product behavior change in this successor.

Two independently verified final reference images were prepared from the
same exact 3,191-file package and approved clean base. The normal rollback
image `5753ea114f0599ae8741a8423bdcc5cb0374fd4a36356d7919c901e13fc501a8`
was prepared only. The canonical scoped image
`03eee5ee46c5bd57fdfd3e6d6226cb60fd5f0233b1be0c0aa1b36c7a914fc756`
was installed on the existing named 8083 volume, with the exact one-property
local Apache request-lifetime policy baked into the candidate image. The
normal operator recipe remained unchanged before qualification. Its hash
was `ad3491f5f8342c3755f860206654a6b229dd04e5232c3e53a5185d7444b1332f`;
the exact private candidate recipe SHA-256 is
`20072ec9e19b0d956c06b65c6298289ab7d74eadf9d9dd1cd07c9ba41f0143d6`.
The diff adds a comment and `SetEnvIf Request_URI "^/api\.php$" nokeepalive`
only in this maintained test-host operator. Initial installed exact protocol
controls confirmed HTTP/1.1 200 API close, and static HTTP/1.1 200 persistent.
The fresh native backup/replacement maintained page4/revision195, original
r4 and stable r9/PDF identities, same persistent volume, other services and
native queues. No group trial property or transport policy is in Layers
runtime; the candidate directive belongs to the local reference image.

### Final exact scoped reference performance and disposition

The final `28dd1ea33a621f1705bfd803df4fb0af40843be9` package with the
reference-only API connection-lifetime policy baked into its verified local
image passed the isolated full official benchmark using its normal mixed
publication guard and the corrected passive packed-module timing observer.
The scoring thresholds and exact synthetic workload remained the same.

| Criterion | Final exact 8083 result |
| --- | --- |
| PERF-1 | All five owner pages 111,771 B gzip, nonblocking; plain page 0 B |
| PERF-2 | **All five passed:** 273.7, 119.8, 53.1, 50.9, 51.1 ms |
| PERF-3 | First editor 1,025 ms; warm 1,044, 1,140, 1,291, 1,805 ms (all warm ≤3 s) |
| PERF-4 | Movement ≥60 fps on each run; worst typed character 19.1 ms |
| PERF-5 | **Independent native pass:** max Save 161.287 ms, history 72.445 ms |
| PERF-6 | 17 of 20 offscreen sets deferred, zero observed long tasks |
| PERF-7 | Repeated 200,034 B inline data, approved Beta exception |

The fixed timing observation actually identifies the packed ResourceLoader
request. The first image-relative history module request began +66.76 ms,
response finished +194.65 ms, module ready +228.3 ms, with final paint
+273.7 ms. All warm and first broad samples meet the unchanged 300 ms
criterion. The separate shipped native-reader workload on original
page3/revision4 independently scored 232.7, 246.8, 229.2, 235.1 and
241.2 ms (median 235.1 ms; designated warm-up 227.1 ms), exact original and
overlay pixels and source identity, no errors. All 24 direct native
controls returned HTTP 200; startup first 224.853 ms, then 68.782 and
66.908 ms (median 68.782 ms).

| Run | Actual browser Save (ms) | Native origin Save (ms) | Native origin history (ms) |
| --- | ---: | ---: | ---: |
| 1 | 272.29 | 106.814 | 72.445 |
| 2 | 272.14 | 119.533 | 44.358 |
| 3 | 267.09 | 161.287 | 51.759 |
| 4 | 263.51 | 89.195 | 61.852 |
| 5 | 274.34 | 120.194 | 57.151 |

Every browser Save completed below 275 ms, every exact origin interval
includes zero within clock uncertainty, and all passive exact body witnesses
matched. The prior narrow standalone comparator also recorded five Saves
below 315 ms and all reader visits within 300 ms. This is reproducible
observed mitigation on the 8083 Docker development lane as it is configured.
CDP continued reporting reused connection identifiers in the final run;
the physical transport/forwarding retry mechanism is unresolved. Production
server tuning and network acceptance remain their own scope; the extension
implements native MediaWiki publication, with no runtime retry or Docker
backend dependency.

The final benchmark cleanup restored the exact synthetic baseline at revision
226 directly after revision 225. The final source and saved-slot witnesses
were exact for original r4, stable r9, original source/PDF and the restored
benchmark document. Same persistent volume, existing unrelated service IDs,
six pages/226 revisions/two images/three users/zero legacy sets and zero jobs
were confirmed. Exact scoped image and configuration hash matched; HTTP/1.1
API close and static persistent controls were unchanged after qualification.
The temporary origin timing configuration was removed. The local final gate
receipt reports all required checks true, with the approved PERF-7 exception
kept independent. The alternate normal exact-final image remains
prepared only as the reviewed rollback. Private receipt roots:
`testing/layers-reference-8083/release-28dd1ea33a62/` and
`testing/layers-reference-8083/broader-workloads-8df67d74d802/final-local-api-scope-successor/`.

### Honest remaining scope

The narrow API-scoped connection policy is retained for the maintained
Windows Docker reference because independent exact full workloads validate
the browser Save and reader gates with it enabled. The 8080 runtime and its
native MediaWiki operation remain on the exact current integration; the
local reference policy belongs to its own operator recipe outside the
extension. The previous initial reader miss and rejected renderer-group
trial remain recorded as actual failures, not replaced by the qualified
final data. PERF-2 is met by the measured final reference workloads, while
physical-machine/network/other deployment first-visit variability and the
observed host forwarding mechanism remain open as release evidence. The
recorded Windows Narrator scope is complete. Other assistive technology and
physical-device acceptance, and the approved Beta PERF-7 exception, remain
separate release work.

### Local policy persistence and final verification

The final gate receipt reported all required checks true. The approved
candidate recipe was therefore atomically copied to the existing local
`testing/layers-reference-8083/scripts/reference-apache.conf` operator
path. Original 1,180 bytes (`ad3491f5f8342c3755f860206654a6b229dd04e5232c3e53a5185d7444b1332f`)
are preserved in `reference-apache-operator-pre-policy-backup.conf` within
the final release receipt directory. The retained 1,335-byte operator recipe
hash `20072ec9e19b0d956c06b65c6298289ab7d74eadf9d9dd1cd07c9ba41f0143d6`
matches the exact active baked Apache configuration. This makes future
maintained reference rebuilds reproduce the qualified policy. Exact active
image/package, r226 source/slots, local protocol scope, normal prepared
rollback image, unchanged existing service identities and both zero job
queues were verified after the file update. No new container or benchmark
publication was needed. The final local persistence receipt is
`testing/layers-reference-8083/release-28dd1ea33a62/local-api-policy-persistence-receipt.json`.
The canonical clean integration HEAD and direct-mounted main runtime both
remain the verified exact `28dd1ea33a621f1705bfd803df4fb0af40843be9`.

## December 29 local follow-up: test teardown, transport and device scope

**OPS-3/4, PERF-0/2/5, UI-3/4/6/8/10, DATA-1.** The owner requested
resolution of the intermittent Jest worker-shutdown warning and further
transport-mechanism investigation, and completion of available device
qualification. Exact starting integration is
`28dd1ea33a621f1705bfd803df4fb0af40843be9` on 8080 and maintained 8083, with
its verified local API-only connection-lifetime mitigation retained. The
owner selected available desktop browsers and mobile emulation after
read-only Windows/ADB inventory showed no attached authorized physical
Android device. Physical-device qualification remains pending by that
explicit scope. Browser/device emulation and any existing Android OS
emulator evidence are reported separately from actual hardware or actual
spoken assistive-technology checks. No additional wiki, account, port,
software installation or host networking change is needed for initial work.

### Bounded own-socket Windows/published versus Linux-local transport control

The initial transport investigation retained the active baked local API
connection policy. Microsoft documents `SIO_TCP_INFO` for querying one's own
TCP socket; the installed Windows SDK v0 layout and IOCTL were checked before
use. A single admitted, anonymous synthetic HTTP/1.1 driver compared Windows
`127.0.0.1:8083` (the Docker Desktop published port) to `127.0.0.1:80` directly
inside the already running existing Linux reference container with the same
verified Host and exact harmless 25,353-byte native informational POST.
Each arm used eight planned fresh sockets, measured normal idle EOF and
sent only on an observed open socket at the defined interval. No retry,
new service, packet capture, saved revision or configuration change was
needed. Exact source, page4/r226, original r4, stable r9/PDF, runtime image,
volume, unrelated services and both empty queues matched before and after.

| Control | Windows published | Native Linux guest |
| --- | --- | --- |
| Idle EOF after persistent static GET | 5,001.325 / 5,003.489 / 5,000.576 / 5,000.369 ms | 5,001.983 / 5,005.267 / 5,004.987 / 5,005.187 ms |
| Four harmless query POSTs | 45.039 / 27.908 / 22.370 / 22.789 ms | 21.949 / 21.918 / 11.918 / 18.099 ms |

All eight actually admitted POSTs matched their exact HTTP 200 origin tag
and identity. None was attempted on a known closed socket. For each of the
four Windows POSTs `BytesRetransDelta` and `TimeoutEpisodesDelta` were zero
and sampled bytes in flight were zero. Linux direct total retransmitted
segment deltas were zero. Both arms respected the advertised five-second
idle timeout; the normal published-port FIN/EOF propagation is healthy in
these bounded controlled samples. This does not reproduce the earlier
application-shaped multi-second outliers or establish their physical
transport cause. The verified active local API policy remains qualified.
Private evidence: `testing/layers-reference-8083/socket-lifetime-root-cause-28dd1ea33a62/`.
[Microsoft SIO_TCP_INFO](https://learn.microsoft.com/en-us/windows/win32/winsock/sio-tcp-info).
[Docker Desktop forwarding](https://docs.docker.com/desktop/features/networking/#how-exposed-ports-work).

### Test teardown diagnostic and corrected Promise assertion

The previous clean exact parallel JavaScript runs sometimes recorded a
worker-shutdown warning despite identical tested runtime bytes. The local
installed Jest 30.1.3/worker 30.1.0 hardcodes a 500 ms grace after END.
A private child-process preloader records only selected resource types
and weak references, suite boundary and END timestamps, and unref'd
observation timers. It alters no runner timeout or runtime code. In the
first instrumented run, 377 of 378 suites passed (20,414 of 20,415 tests);
all four test workers received END and exited 0–4 ms after the event, with
only the native Jest IPC/stdout PipeWrap resources and no cross-suite test
or runtime referenced handles in the sampled suite boundaries. Haste-map
and coverage worker groups also ended promptly; there was no shutdown
warning in that run.

The lone failed test revealed a genuine brittle assertion. The existing
ViewerManager test's intent is that `initializeFilePageFallback()` resolves
when the native API is unavailable. It compared two distinct Promise
objects with deep equality, which Node async-hook instrumentation exposed
as different internal async identity symbols. The reviewed test-only fix
awaits `expect(result).resolves.toBeUndefined()`, testing the contract
instead of object internals. The production function and its behavior are
unchanged. The next diagnostic includes parent worker creation, END send,
native exit and force-kill timing in addition to child resource evidence.
[Upstream Jest intermittent shutdown discussion](https://github.com/jestjs/jest/issues/11354).

The parent/child diagnostic added actual worker fork kind, parent END send,
child END, beforeExit and exit, parent force-kill and native process exit
witnesses. With the corrected Promise test, the second full parallel
instrumented run passed 378/378 suites and 20,415/20,415 tests, unchanged
coverage, 138.859 seconds and no visible test-worker shutdown warning. The
four actual test workers received END promptly, JavaScript exit about 1 ms,
and parent native process exit 190.05–224.91 ms later, with only three
PipeWrap streams and no identified test/runtime referenced handle. Coverage
worker native exits were 23–25 ms. During the heavy instrumented HasteMap
startup, three non-test crawl workers were force-signalled near the native
500 ms deadline: one recorded JavaScript exit after 4 ms and parent exit
at 527 ms, another received END at 467 ms and native exit at 555 ms, and
another JavaScript exit at 502 ms/parent exit 556 ms. However, the diagnostic
was writing synchronous resource/exit receipts to the external F: drive;
its instrumentation is a material confound. Those observations are kept as
suspect infrastructure timing evidence, not proof of a test leak.

A lighter independent F:-source replay removed async_hooks, per-suite disk
writes and Promise instrumentation, buffered parent records to exit and
wrote only minimal child completion records to C:-local temporary storage.
It passed all 378/20,415 tests with unchanged coverage in 127.279 seconds,
with no visible warning. All four test workers exited JavaScript 0–1 ms
from END and parent-native exit at 162.48, 174.46, 203.85 and 240.15 ms,
no force-kill; only PipeWrap resources remained at END. Coverage workers
ended 20.88–21.63 ms; the maximal observed C:-receipt write was ≤0.41 ms.
No new dependency, runner timeout, fake termination or suppressed warning
has been introduced. The original intermittent warning has not yet been
reproduced with this lower-overhead observer. The next exact C:-backed
isolated replay uses the same actual core installed Jest/worker/JSDOM/Babel
versions and verified matching key package-entry hashes. The two full
installed dependency caches are not assumed byte-identical.

### Localized underlying network mechanism: guest TCP handshake

The negative direct socket comparator justified one bounded application-shaped
native trace because the actual earlier multi-second stalls reliably occurred
in the second full-workload Save. The exact final package was retained; a
separate temporary, scoped Apache `!nokeepalive` API override restored the
original persistent behavior after verified backup on the same synthetic
reference. Only the original workload through its first and second actual
Save/history cycles ran, then exact fixture cleanup. This diagnostic is
unscored and does not replace the previously qualified full reference run.
A private, isolated Chromium default-private-stripped NetLog was captured;
only numeric event/connection/relative timing, dependency and byte metadata
was retained, with the raw private file deleted. Linux guest socket state
sampling was restricted to `/proc/net/tcp{,6}` local port 80 and exact opaque
Apache Save markers additionally recorded native remote port, KeepAlive
request count and connection status. No broad host packet capture, account,
new port, service or host setting was involved.

The two actual browser Save durations were 317.99 and **6,838.25 ms**. The
second Save's opaque NetLog URL request source (517) mapped uniquely to
Chromium connection/socket 222. Browser-facing TCP connect began 25,506 ms
before Save and completed at −25,500 ms (6 ms), so Chromium's connection
was reported reused at submission. HTTP POST headers and 25,341 body bytes
were sent by +2 ms, response headers arrived at +6,499 ms, and the trace
contains no HTTP restart/error for that request. The paired native Apache
remote port was 46574, `%k=0` (first HTTP request handled on that guest TCP
connection), server duration 111.155 ms. The exact browser-request-to-native
origin arrival bound was 6,323.95–6,460.65 ms.

Guest port 46574 first appeared in `SYN_RECV` (state 3, inode 0) about
31,924.9 ms before Apache first received the request, which coincides with
the browser-facing connection's preconnection roughly 25.5 seconds before
submission. The guest was still half-open while the browser sent the POST.
Sampled SYN-ACK retransmission count progressed 0→1→2→3→4 over roughly
1/2/4/8-second backoff; all 60 samples before origin showed a zero receive
queue. The guest socket finally appeared `ESTABLISHED` (state 1, inode
3109416) approximately 426 ms before native origin receipt, after a delayed
~31.5-second handshake. The first HTTP request then reached Apache and
completed within its normal origin budget. The direct earlier controls
showed normally propagated idle FIN and no retransmission on those sockets;
this actual browser trace distinguishes that healthy case from the stalled
forwarding-path guest handshake.

This localizes the observed delay to the Docker Desktop Windows published
port's guest-facing TCP connection establishment, before MediaWiki receives
an HTTP request. Browser-facing connect had already succeeded while that
Linux guest connection retransmitted SYN-ACKs without an established receive
queue. There is no evidence of a Layers Save retry or Apache/PHP execution
stall in this trace. The exact lost SYN-ACK/final ACK location and Docker
backend implementation fault remain unproved; proving that finer boundary
would require additional lower-level packet-level or vendor diagnosis. The
verified local API response-lifetime policy remains the measured mitigation
on this maintained reference. No production retry/connection policy was
added to the extension.

The exact temporary override and timing configuration were removed, the baked
scoped API response policy restored and reverified, and the synthetic
benchmark baseline restored to r236 with original r4, stable r9/PDF and
source hash/slot witnesses, same image/volume/service identities and both
empty queues. No further transport probe was performed.
[Linux TCP SYN-ACK retry documentation](https://docs.kernel.org/networking/ip-sysctl.html).
[Apache request log timing and KeepAlive count](https://httpd.apache.org/docs/2.4/mod/mod_log_config.html).
[Docker Desktop published-port forwarding path](https://docs.docker.com/desktop/features/networking/#how-exposed-ports-work).

The independent numeric join confirms the exact second Save tag and matching
NetLog URL source/socket, with NetLog start epoch within −1.752 ms of the
browser CDP witness. The guest first SYN_RECV sample aligns the host TCP
connect start within −81.2 to +61.4 ms after measured clock uncertainty;
guest establishment occurred 31,411.5–31,553.8 ms after the browser-facing
connect completed. Retransmission states 0/1/2/3/4 occurred at relative
0/1,054.9/3,060.2/7,169.3/15,382.5 ms; all 60 pre-origin matched port
samples had maximum receive queue zero. The matched Apache request was
HTTP 200, KeepAlive count zero, and Chromium reported zero HTTP transaction
retry/restart events. Browser-side sent metadata was 1,239 header bytes
and 16,384 + 8,957 body bytes. The saved numeric-only independent correlation
is `testing/layers-reference-8083/netlog-root-cause-28dd1ea33a62/handshake-root-cause-correlation.json`.

Read-only platform checks identified the loopback published-port listener as
`com.docker.backend`, Docker Desktop 4.102.0 build 247973, Engine 29.10.1,
WSL 3.0.5.0, Linux guest kernel 6.18.58.1-microsoft-standard-WSL2 and Windows
10.0.26300.10253. The guest namespace has `tcp_synack_retries=5`; since the
current namespace start its recorded ListenOverflows, ListenDrops, SYN
cookie counts and TCPReqQFullDrop/DoCookies counters are zero. This excludes
recorded listener/SYN backlog overflow as an alternative in this namespace.
Official inspected Docker Desktop 4.103.0 and Engine 29.10.2 release notes
identify no specific fix for this published-port half-open guest handshake
symptom. A Docker/Windows system-wide upgrade, VM/network change or packet
capture would affect the maintained development environment beyond this
bounded diagnosis, and no supported version-specific repair is established.
The precise drop point is vendor-level investigation. The already-qualified
local API response policy is the retained operational mitigation. Private
platform context is `installed-platform-and-readonly-tcp-context.json` in
the same trace receipt directory.
[Docker Desktop release notes](https://docs.docker.com/desktop/release-notes/).
[Docker Engine release notes](https://docs.docker.com/engine/release-notes/29/).

The equal-cold comparator copied the exact Git source and reviewed Promise
assertion into an isolated C:-NVMe test stage using the already-installed C
Jest dependencies. Verified key entry files of Jest, worker, runner,
configuration, environment-jsdom, Babel and Babel-Jest match the F-side
installed bytes and versions; the full installed dependency caches differ
in their hidden lockfile hash and are not claimed identical. Each run used
four workers, coverage, its own initially empty C:-local Jest cache and the
same lightweight parent/child receipt instrumentation. The C fresh-cache
suite passed 378/378 and 20,415/20,415 in 149.177 seconds; F fresh-cache
passed the same in 145.112 seconds. All coverage remained identical to the
source baseline tested during this diagnostic. No visible runner shutdown
warning was emitted in either run. A single pair does not establish an
NVMe suite-duration or warning advantage.

The C actual test workers' JavaScript exit occurred 1–58 ms from END and
parent native exit notifications at 208.9/214.4/236.2/252.5 ms, no forced
process, End resource type only PipeWrap, C receipt write ≤0.288 ms.
Fresh C HasteMap workers showed JavaScript exit 0–1 ms and native parent
notifications 511.6–513.6 ms, also without a kill; C writes ≤0.49 ms.
Equal-cold F actual test workers JavaScript-exited at 2 ms, parent-native
exit at 184.015/198.680/213.947/256.152 ms, no forced process, only
PipeWrap, C writes ≤0.438 ms. F HasteMap native notifications were
12.55–410.02 ms after 0–2 ms JavaScript exit; coverage native notification
25.57–45.27 ms. This establishes a real distinction between JavaScript
teardown and parent OS event observation even with negligible C-local
instrumentation. It does not prove that delayed event observation caused
the previous visible Jest runner warning, which never reproduced in the
four corrected full diagnostic replays. No specific test/runtime referenced
handle was identified. The only retained code correction from this audit
is the test assertion awaiting the actual Promise outcome.

Current published Jest 30.4 includes a documented configurable worker grace
option (default 500 ms); installed 30.1.3 has a hardcoded grace. A read-only
local cache check found no 30.4 install tarballs, and the official 30.4
release has broader runtime/projects changes. With no actual test-worker
kill reproduced, the pinned dependencies, runner deadlines, QA threshold
and parallel workflow are retained. Upstream deadline susceptibility and
the historical intermittent warning remain recorded as an unresolved
infrastructure observation, with four successive full corrected instrumented
suite passes and no known leaked test handle. Private sanitized evidence:
`tmp/teardown-network-device-20261228/jest-teardown-evidence.md` (individual
local receipts indexed there).
[Jest 30.4 release notes](https://github.com/jestjs/jest/releases/tag/v30.4.0).
[Jest worker graceful-exit configuration](https://jestjs.io/docs/configuration#workergracefulexittimeout-number).

### Available-device qualification and approved narrow viewer correction

Read-only Windows present-device inventory and the existing Android SDK
confirmed no connected/authorized physical phone, tablet or emulator at
initial inspection. Chrome and Edge are separately installed browsers sharing
Chromium; no additional non-Chromium browser or screen reader was installed.
The existing Pixel 9 Pro XL Android Virtual Device may be used in read-only
emulation with its temporary state discarded; any such result is an Android
OS emulator result only. The previously completed actual Windows Narrator
scope remains recorded.

Guarded actual available desktop browsers and mobile viewport/touch
emulation on 28dd1ea used the exact current 8080 saved image and maintained
8083 synthetic image/slide/PDF reference. Installed Chrome and Edge desktop
reader/editor checks on 8080 passed, including 200% root-text/720 × 450
reflow stress. The 1280 × 800 Android-UA landscape editor passed fitted
centering, actual CDP two-finger pan/pinch, manual zoom/centre preservation
when rotating the viewport, quiet cancellation of unfinished one-finger
preview, subsequent one-finger editing and Undo/Redo. Chrome Minerva phone
slide/PDF flows and slide/PDF tablet editors passed. All admitted saved
fixture revisions and full slot hashes remained exact; request/page guards
reported zero errors. These are actual installed browser controls in emulated
viewports, with physical-device qualification explicitly pending by owner
choice. The private matrix and numeric/screenshots are under
`tmp/device-qualification-20261229/`.

One early Chrome pinch observer did not see browser magnification, and one
narrow Edge PDF automated tap hit a different toolbar control. Controlled
native touch sequences with both DPR 1/2 confirmed ordinary Minerva and
actual viewer visual viewport scale 1→1.04; a native one-finger 60 CSS-pixel
image pan handed off to the second finger, stopped translation precisely
and allowed browser magnification. Five single-finger moves were prevented;
nine multi-touch events were not. Correct physical-coordinate native touch
on the revealed Zoom In also passed in each browser; the original automated
tap observer had mixed layout/visual coordinates. However, independent
geometry, hit tests and actual screenshots established a real defect:
at 320 × 568 touch Minerva, normal root 16 px and browser scale 1, the page
expanded layout to 349 × 620 but the visual viewport remained 320 × 568.
The full-size PDF viewer followed the wider layout and Close occupied
x305–341: only 15 of its 36 CSS pixels visible. With 32 px root text the
layout expanded to 512 × 909 and Close x468–504 was wholly outside the
320-pixel screen. This reproduced on both installed Chrome and Edge. Native
focus/toolbar scroll reveals the existing tab action; the persistent
normal-scale off-screen viewer chrome is the independently confirmed defect.

The owner explicitly approved the [visible-viewport viewer repair](VISIBLE_VIEWPORT_VIEWER_BEHAVIOUR_BRIEF_2026_12_29.md).
At valid normal browser scale, the existing full-size viewer now follows the
actual visual viewport rectangle when it differs from layout geometry. The
scoped inherited dimensions preserve existing toolbar overflow, Fit, Pan,
current source and media/controls. Native browser magnification retains the
last normal geometry through a pinch and remeasures on normal-scale return.
The original dimming and hit-testable backdrop covers the full underlying
layout including the closing fade, with no change to article viewport
metadata, browser zoom settings or viewer wording. Viewport resize/scroll
is coalesced; exact listener and pending RAF cleanup occurs on close, while
a still-open revision-refusal dialog retains its Close geometry. An invalid
or absent viewport falls back to ordinary fixed layout. The owner approval,
protected register and documented source-growth review are included.

The reviewed source adds 91 handwritten lines in the existing lightbox
lifecycle, raw viewer core source to 232,491 B (227.1 KiB ceiling) and
styles to 21,287 B (20.8 KiB ceiling). There is no extra dependency, module,
translation or viewer action. Other budgets and the charter transferred
reader/timing thresholds retain their existing bounds. Sixteen new targeted
regressions cover normal/RTL/offset bounds and fallback, scale/pinch return,
active focus reveal, invalid zero/negative geometry, idempotent watcher,
refusal, pending-frame cleanup and reopen/fade. The complete five affected
Jest suites passed 312/312, targeted ESLint/Stylelint, exact source growth,
bundle and shipped-asset checks passed. Independent read-only lifecycle
review found and verified the duplicate-subscription and finite-invalid
scale corrections; actual installed browser backdrop/fade hit and visual
viewport geometry remain the final native validation.
[CSSOM View VisualViewport](https://www.w3.org/TR/cssom-view/#visualviewport).
[MDN VisualViewport geometry and events](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport).

### Frozen approved correction source qualification

The complete uninstrumented final candidate JavaScript replay passed all
379 suites and 20,431 tests in 130.241 seconds, including sixteen new viewer
viewport tests and the corrected Promise assertion. No worker-shutdown
warning was emitted. Coverage is 93.8% statements, 87.35% branches,
94.95% functions and 95.09% lines. The exact source focused viewport suites
pass 312/312 and the existing Node benchmark fixture suites pass 24/24.
Grunt full ESLint/Stylelint/Banana passed with five previously present
ESLint warnings, native MediaWiki JavaScript minifier syntax passed all
249 registered sources, and the compatibility, class reference, translation
wiring, state keys, rate/atomicity, exact lists/source ownership, code growth,
raw bundle and shipped asset checks passed. The local standard main publisher
backup on 28dd1ea verified 2,018 runtime and 7,515 media files plus the native
77-table database state, including migration, root, maintenance and zero jobs.
The previous intermittent Jest worker warning did not recur in the four
corrected diagnostic full runs or this final ordinary full replay; a specific
historic forced-test-worker mechanism has not been reproduced. No timeout,
worker count, dependency or QA-gate change was made to suppress it.

The independent actual MediaWiki `Wikimedia\Minify\CSSMin::minify` probe on
frozen viewport CSS SHA-256
`21d8efc76778f8254156e546602d41a727a00fffb378118241b238945af98bb1`
produced 14,179 bytes from 21,287 source bytes, output SHA-256
`4050cfd60f7586161b8133cf3bce2f301e6dcc520d54ee4f488b5aa3f3d7bd7e`.
The exact corrected stage class, scoped custom properties and full-layout
backdrop pseudo-selector survived native minification. The JavaScript
native probe likewise passed all 249 registered source scripts. The local
integration worktree passed 285 maintained/policy documents/53 historical
record link/mirror checks. The exact reviewed local integration
`1f6c4b524b278e491ccacdbc1be4b0289a104958` contains the 2 viewport runtime
files, the corrected Promise test, sixteen new viewport cases, approved
brief and scoped review documentation/size limits. The independently
verified 3,193-file package has SHA-256
`f277ce7e94cedf2a89a3fcc17029116f0ba809b4f5545af7a9186fd9bc72d631`.
The root publisher has applied those two exact runtime files to the main
wiki and is running the usual native maintenance procedure. Actual installed
verification and device/reader retest are separate below.

The main publisher and repeated independent root verifier now confirm exact
`1f6c4b524b278e491ccacdbc1be4b0289a104958` on 8080. Two of 2,018 runtime
files were updated, all 2,018 match, migration complete, matching native API
and Special:Version, native update/link refresh/search and both job drains
completed, edit access restored and zero jobs. Before/after page/revision/
slot/layer/upload inventory matched. All 25 live default-minified
ResourceLoader modules passed syntax validation; harmless `tmp/`,
`acceptance/` and `.git/` web canaries each returned 403 and were removed.
The clean canonical integration matches the mounted runtime, preserving
older unrelated mounted non-runtime edits.

The maintained 8083 reference independently installed the same exact
3,193-file package with existing scoped local operator recipe, image
SHA-256 `20bec04483f46811d05db9a7a6c4ddcf0ecac6e7c297e0f011b04ea14f667269`.
Its fresh same-volume backup and native replacement preserved current
r236, original r4 and stable r9/PDF exact source and slots, same volume,
other services, both queues zero and exact persisted configuration hash
`20072ec9e19b0d956c06b65c6298289ab7d74eadf9d9dd1cd07c9ba41f0143d6`.
Native API close/static persistence protocol controls passed before/after,
with no connection setting change. Exact reference device and performance
qualification follows in the same report.

### Exact intermediate installed correction and RTL forward finding

The first installed `1f6c4b5` English Chrome/Edge narrow viewer quadrants
confirm the approved correction: actual normal and doubled-root 320 × 568
visual stages, Close, native Zoom In/Reset, Fit and Pan all reach the
available rectangle. The installed Chrome image and Edge forced-colors PDF
replays passed native touch and scale 1→1.04→1, including the active/closing
fade backdrop hit target outside the corrected stage. The guarded actual
8080 Chrome narrow image case also passed. The first short pinch observer
had assumed that the left offset cannot move at browser scale 1 early in
an actual gesture; the observed 0→3 px offset is expected at normal scale,
while the stage width/height remained 320 × 568. The corrected observer
retains the native geometry trace. Actual screenshots of corrected controls
and the original failing stage are retained under `tmp/device-qualification-20261229/`.

An independent Arabic Minerva RTL slide replay exposed a remaining genuine
physical-coordinate edge on the intermediate build. The browser reported
`visualViewport.offsetLeft=12`, stage width/height 320 × 568, but the overlay
actual rect.left was −12 and Close was clipped. First, native MediaWiki
ResourceLoader CSSJanus transforms the corrected rule's `left` to `right`
in the RTL stylesheet. Second, native local physical left=12/right=auto
control alone still measured rect.left −17. The actual RTL fixed coordinate
origin was −29 (client width 320, layout innerWidth349); scrollX−28, visual
pageLeft−16 and offsetLeft+12. Aligning the physical left edge to current
visual offset requires CSS inset 41. The owner-approved viewport brief
already explicitly requires RTL and actual normal-scale offsets, so the
remaining correction is part of the existing approval. A forward source
correction will preserve the physical rule from CSSJanus, calibrate physical
insets against the actual fixed overlay coordinate origin and verify the
native RTL case on the next exact integration. No earlier main-wiki runtime
is substituted. No saved fixture changed in the diagnostic.
[MediaWiki ResourceLoader CSS direction conversion](https://www.mediawiki.org/wiki/ResourceLoader/Architecture#Flipping).

The physical-left-only browser control demonstrated a further dynamic
coordinate requirement: doubled root text expands Arabic RTL layout width
349→512 and the fixed coordinate origin shifts −29→−192 without observed
visual-viewport geometry change. A constant left-based calibrated inset
therefore does not remain correct. The reviewed forward correction instead
measures the actual fixed inline-start edge, using the stable physical right
edge for RTL and left edge for LTR. At scale 1, desired visual inline-start
and the current rect plus previous inset determine the physical offset.
`inset-inline` is protected by the native ResourceLoader `@noflip` annotation
so CSSJanus does not convert the explicitly calibrated rule. The backdrop
covers the union of the fixed layout rectangle and the visible viewer using
logical inline extents and physical top/bottom extents, preventing the last
12 CSS pixels of the visible area from exposing the underlying article in
the reproduced RTL overflow. Native browser magnification and existing
mirrored controls stay in their normal direction. No layout-change polling,
extra DOM or user-visible action is introduced.

A guarded disposable-browser local proof of the specific forward geometry
in actual Arabic Minerva passed the 320 × 568 stage both before/after root
text enlargement, with measured rect x12/y52, width320/height568 despite
layout width349→512. The mirrored native Close rect x20–56/y60–96 was fully
inside the visual area, actual Zoom/Reset/Fit touch and keyboard scrolling,
four 44×44 Pan controls and returned Close focus passed. Exact saved slots
matched and zero guard/page errors occurred. The CDP RTL screenshot can
appear CSS-sized within a DPR2 bitmap in this emulated configuration; actual
rects and physical native interactions are the geometry evidence. This
local proof motivates the forward installed correction. It is separate
from final exact-package qualification.


### Forward RTL calibration source qualification

The native CSSJanus and CSSMin probes on MediaWiki 1.45.3 preserved both
explicit inline geometry rules and continued to mirror the ordinary Close
control. The reviewed candidate passed 310 focused tests including 18
visible-viewport cases, all 379 Jest suites (20,433 tests) in an ordinary
146.434-second full run with no worker-shutdown warning, 93.8% statement,
87.36% branch, 94.95% function and 95.09% line coverage. Grunt passed
with its five existing JavaScript warnings and zero errors; all 249
native JavaScript minifier probes and 24 evidence/benchmark fixture tests
passed. The exact source and shipped-asset checks also passed. The
scoped viewport correction uses 10 additional handwritten JavaScript
lines, 550 core bytes and 466 CSS bytes within the measured limits in
CODE_GROWTH_POLICY.md. This advances the charter reader accessibility,
reader performance and verified integration criteria. Final installed
device and reader measurements require the forward deployment.
