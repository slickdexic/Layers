# Cold-reader and reliability follow-up · December 29, 2026

**PERF-0/1/2/5/6, OPS-3/4, DATA-1, SEC-2, UI-10.** This follows the
[December 28–29 screen-reader and reference qualification](SCREEN_READER_PERFORMANCE_QUALIFICATION_2026_12_28.md).
The owner requested further cold-reader performance and outstanding reliability
repairs while keeping the main 8080 wiki current.

## Exact starting evidence

The starting integration and maintained test reference are
`5a66cee7680144fe6a346a59bdfe4e24fd75195c`.
The prior standard full cold reader was 322.2 ms against the unchanged
300 ms PERF-2 all-visit target. Four warm full visits and five original
native fresh visits passed. All five browser Saves were below 378 ms.
The maintained synthetic 8083 uses native MediaWiki 1.45.3 on C:-backed
Linux-local storage, APCu, OPcache and the existing local API-only
connection-lifetime mitigation. Main 8080 retains its direct source
mount; other wiki versions and production remain outside this work.

The first cold sample in an additional exact guarded historical P1
photo/slide reader experiment was 486.1 ms; all six timings are
486.1, 244.4, 283.3, 267.4, 266.0 and 254.2 ms. The exact
page 4/revision 72 P1 and current revision 267, original page 3/revision 4,
media owner page 6/revision 9, source/PDF bytes, queues, service identities
and active Apache recipe matched before and after. No saved data changed.
The unchanged benchmark defined image load and first painted pixels
independently of ResourceLoader milestones.

Cold native startup ended +229.7 ms after image load in the first case,
compared with +41–54.5 ms for the subsequent five. Startup request wait
was 230.4 ms in that first case versus 74.6–83.1 ms. The packed default
script request transferred 197,734 bytes and ended +395.7 ms in the
first case. The existing independently declared authorized read began
+429.2 ms, only after the packed script response, while renderer/history
readiness followed it by 9–16 ms on the later visits. The pinned decode
and paint lasted 29 ms in the first case. This confirms the principal
measured critical path is native startup and request/evaluation fan-out.
It does not establish the cause of startup's first-request variance.

## Native grouping experiment (rejected)

One local manifest-only Git trial object
`262239be7fd3259fa87baff2e13f89cbfec02ee8` was prepared from the
exact baseline. Its only six changes gave a shared native ResourceLoader
group to history, history styles, viewer core and styles, render and
bounds. The existing `history.read` and `mw.Api` dependencies stayed
in the default group. MediaWiki's native versioning, dependency gating
and packaging remained in force. The purpose was to start the same
authority-specific read without waiting for the heavier script batch.

The independently verified local reference-only package contained 3,193
files and SHA-256
`69271b3e8712c2ccc690240e2756ab1d2f41c894143876eabf77e62f32b3343c`.
It installed in the same approved maintained reference volume after backup;
the main wiki remained on the reviewed integration.

| Exact historical P1 fresh visit | Baseline paint (ms) | Group trial paint (ms) |
| --- | ---: | ---: |
| 1 | 486.1 | 1,299.0 |
| 2 | 244.4 | 264.7 |
| 3 | 283.3 | 276.8 |
| 4 | 267.4 | 287.9 |
| 5 | 266.0 | 288.7 |
| 6 | 254.2 | 281.4 |

The browser confirmed the heavy response (112,568 bytes) and distinct
default response (85,849 bytes). The default request queued 83.2–92.4 ms
after startup in the later five versus 37.0–41.2 ms for the baseline
combined response. Early authorized read started +213–222 ms rather
than +201–217 ms. The later-five median increased 266.0→281.4 ms.
First trial startup ended +984.9 ms on the freshly replaced native
reference, with request wait 986.1 ms. That first startup cache state
differs from the earlier arm, so the 1,299 ms outlier cannot be attributed
to grouping alone. All guarded source/slot/queue/recipe witnesses matched.

Reject the group trial and preserve the native default packaging.
Changing request partition produced no useful cold headroom; extra
parallelism does not compensate for the actual connection/request queue.
No trial code was installed on 8080. No threshold, fixture, failed sample
or authority check was removed. The previous independent render-only
group trial was also rejected despite narrower warm HTTP-cache reuse.

MediaWiki's documented default dynamic loading batches dependencies,
uses versioned module URLs and keeps the unversioned startup manifest
under its short HTTP cache lifetime.
[ResourceLoader architecture](https://www.mediawiki.org/wiki/ResourceLoader/Architecture)
and [development guidance](https://www.mediawiki.org/wiki/ResourceLoader/Developing_with_ResourceLoader)
describe those mechanisms. The native 8083 operator recipe and supported
extension architecture remain distinct.

## Confirmed reliability repairs

The sparse page-owned PDF occurrence bootstrap had two races. A pending
binding or viewer read could fail after the image's exact source or
marker changed, yet its catch path inserted an error placeholder for the
obsolete occurrence. A second gap after the pinned rendition preload
settled and before DOM publication could overwrite a concurrently changed
source, or remove its responsive attributes when another consumer chose
the same rendition URL. This contradicts the existing owner-approved
exact-source and supersession behavior. The repaired bootstrap reuses one
current-occurrence admission at each async boundary and on pre-publication
failure, cleans stale work, and records source ownership only after the
actual source assignment. A current occurrence still receives its
existing failure message and the existing legitimate controls; disposal,
source restoration, focus and saved data semantics are preserved.

Four explicit regression cases failed with the baseline runtime. After
the correction all 123 tests across the PDF entry, revision bootstrap,
viewer adapter and PDF creation viewer suites passed. The production
script is 14,875 bytes (+47), loses three handwritten lines, and remains
inside the ext.layers.history source budget. Existing bundle ceilings
and Jest worker configuration remain intact.

The historical editor entry also prepared a full authorized snapshot,
source resolution and possibly a PDF rendition before checking that its
requested revision was current. Historical reader controls cannot enter
the existing editor. The reviewed optimization checks the latest revision
identity after normal owner edit preflight and before that costly read.
The existing final native current-revision check after preparation remains
in place to reject an intervening edit. The same generic unavailable
response and current editor access, exact source and public/private rules
stay in force. A native regression checks that a historical request
never starts the snapshot's read authorization.

The earlier intermittent Jest test-worker shutdown warning remains
unreproduced in the retained resource-aware C/F comparisons and ordinary
full runs. The evidence shows no retained test-worker resource and does
not support extending a timeout, force-exit, disabling coverage or changing
dependencies merely to suppress the diagnostic. Repeat the ordinary full
suite on the reviewed source and retain all output.


### Native and source verification

The staged historical editor regression, executed against the genuine
pre-change installed MediaWiki class with isolated native test tables,
failed precisely on an unexpected `Authority::authorizeRead('read', ...)`
from PageReadService. The same regression and all five editor preparation
cases passed after the early identity check (70 assertions).
The 23 native layersread API tests (110 assertions) and three
reader/source revalidation tests (21 assertions) also passed.
The isolated candidate class SHA-256
`7b49d386915f9d56a43456058d7a621f24437d4fe10771a53edb83a40528d5f5`
was verified by reflection in each run. No mounted runtime was replaced
to execute the staged class. The earlier native bootstrap missing
TestingAccessWrapper was resolved using the three genuine locally
installed test-only helper packages from the maintained 1.44 lane.
Their exact 111-file inventory, package versions and SHA-256 receipt
were recorded. Core configuration, both other version-wiki services,
data and production dependencies were preserved.

Native PHP lint, all 249 installed MediaWiki JavaScript minifier probes,
24 benchmark-fixture regressions, code growth (124,705 of 124,708 lines),
bundles and shipped assets passed. Grunt passed with zero errors and
the five existing unrelated JavaScript warnings; unchanged style and
message validation also passed. The native default ResourceLoader
manifest is byte-identical to the starting build.

The ordinary full source replay completed 379 suites and 20,437 tests in
146.974 seconds without a worker-shutdown warning. Coverage is 93.81%
statements, 87.36% branches, 94.95% functions and 95.09% lines. Retain
the existing worker deadline, coverage and pinned dependencies.
