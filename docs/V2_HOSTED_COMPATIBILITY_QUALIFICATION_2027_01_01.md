# First hosted qualification and compatibility follow-up

**January 1, 2027 UTC · SEC-1/2/6/7, DATA-1/3, HIST-6/8, UI-4/10, OPS-1–4.** This evidence advances the Layers 2.0 release criteria for supported MediaWiki compatibility, reliable native publication, authorization, packaging and reproducible release qualification. The owner approved publication of sanitized documentation and an equivalent reviewed integration candidate on the existing public integration branch. Beta tagging and release publication remain separately gated.

## Exact first hosted candidate

- Private integration commit `b9a9ca0eec5c8b54024a0620aec63d96e5bd1f8d`, tree `2abe47ece1abd5dce51b708931aa2270b2aa2a16`. The verified local publisher installed this runtime on 8080 and preserved the existing wiki state.
- Public integration commit `09a25d274be52eea1c40e40e602ca65adcb28285`, tree `663844484565a974c9f5decc5ceab7fe0dfe3484`, sole parent `d9c7035de43dcbb3698c5e46187e2d7e5a184876`. A normal fast-forward advanced `codex/v2-cargo-optional` to the reviewed public commit.
- Every runtime, resource, test, build script and workflow blob matched the private candidate. Sixteen documentation paths had only machine-local path or account metadata sanitized. All 54 local-history commits remained private.
- Each release package contained 3,283 files. Private package SHA-256 `c6596489547bf7f34a1c70c35af500e610ec2939e63ec1e3ca8a630db8dd8019`. Public package SHA-256 `36bc8b9a9d32e221728d502416b7e614e968e497deb9f6c8dcce596ca1e68498`. The hosted package receipt matched the independently verified public package.

## Terminal first-run outcomes

All four workflows ended on public commit `09a25d27`.

| Workflow | Outcome | Recorded results |
| --- | --- | --- |
| [CI](https://github.com/slickdexic/Layers/actions/runs/53064240166) | Passed | 20,661 Jest tests across 385 suites, 93.75% statement coverage, 1,813 standalone PHP tests with 4,638 assertions, 26 release-tooling tests, exact package receipt, maintained and historical documentation checks, asset and dependency gates. |
| [Lint and Style Checks](https://github.com/slickdexic/Layers/actions/runs/53064240171) | Passed | PHP and JavaScript jobs passed. JavaScript repeated 20,661 tests across 385 suites. |
| [E2E Tests](https://github.com/slickdexic/Layers/actions/runs/53064240158) | Failed | The 18-case smoke job passed. The native editor fixture failed during its first page-owned Save with `layers-publication-failed`. Editor and accessibility journeys were therefore unqualified in this hosted run. |
| [Native MediaWiki tests](https://github.com/slickdexic/Layers/actions/runs/53064240153) | Failed | 1.46 and 1.47 stopped during PHPUnit bootstrap. 1.44 ran 890 cases with 392 errors, two failures and 27 skips. |

The passing CI job checked 320 maintained/policy and 53 historical documents, 273 ResourceLoader references, 106 fonts, 1,385 symbols and 2,817 emoji. The production npm audit reported zero advisories. The development audit reported eight moderate advisories. The configured high/critical npm and Composer dependency gates passed. These are the actual first-run dependency audit results and should accompany the exact hosted report.

## Diagnoses and reviewed repairs

- [1.44 native job](https://github.com/slickdexic/Layers/actions/runs/53064240153/job/164316295116) recorded 330 instances of `RevisionStore::loadRevisionFromConds` rejecting `PageReferenceValue` where core required `PageIdentity`, originating at `PageHistoryAccess.php:154`, and 62 resulting `layers-publication-failed` errors. Two further compatibility assertions failed for the SharedLayerHistory and Slides special-page permission restriction. Their listing assertions passed.
- [1.46 native job](https://github.com/slickdexic/Layers/actions/runs/53064240153/job/164316295085) and [1.47 native job](https://github.com/slickdexic/Layers/actions/runs/53064240153/job/164316294869) required the installed core's generated PHPUnit configuration. Neither executed Layers tests. The 1.47 default-native parser run therefore remained unqualified as well.
- [Editor E2E job](https://github.com/slickdexic/Layers/actions/runs/53064240158/job/164316294764) passed pinned archive verification, fresh core installation, exact candidate extraction, loopback HTTP setup, fixture upload and migration. The first Save returned `layers-publication-failed`. The matching 1.44 native publication defect is a strong explanation pending a successful hosted rerun. The [smoke job](https://github.com/slickdexic/Layers/actions/runs/53064240158/job/164316295005) separately passed all 18 tests.

The combined private follow-up `37badbbef2811b4fff9820af5b05753ee181b1b6`, tree `8a6ca7ccde5c94e8e5b18eb0b211ae88b640aa0c`, changes six paths relative to `b9a9ca0e`:

- `src/Revision/PageHistoryAccess.php` uses the supported older-core primary revision-by-ID lookup, verifies the positive revision and page ID and the exact owner title, then rechecks the current primary revision by page ID. The common exact revision and owner checks remain in effect. The modern lookup remains on MediaWiki 1.46 and newer.
- `src/SpecialPages/SpecialSharedLayerHistory.php` and `src/SpecialPages/SpecialSlides.php` supply the appropriate older-core constructor restriction and listing contract. Direct Slides dispatch checks permissions before reader output.
- `tests/phpunit/core/MediaWiki147CompatibilityTest.php` and `tests/phpunit/core/PagePublicationServiceTest.php` extend native regressions for direct dispatch authorization, missing or foreign revision parents and the current primary page identity. The latter exercise the version-specific parent lookup.
- `.github/workflows/native-phpunit.yml` invokes the installed core's `composer phpunit:config` on the 1.46 and 1.47 matrix lanes before the existing native tests. The older 1.44 bootstrap remains unchanged. Existing tests, parser variants and report checks remain in the workflow.

Initial focused native runs exercise this six-path candidate. During the follow-up qualification the 1.47 core log revealed a deprecated `WikiPage::newPageUpdater()` argument. The final compatibility snapshot is `174a10a3e90f397a9114e23fbec0891db7cfcdde`, tree `422fdeb80daaa5709e758816d509c963b8f3f69d`. Its seventh changed path is `src/Revision/PagePublicationService.php`, where the page updater now receives the explicit performer as `$authority->getUser()`. The supported cores already unwrap an Authority to this same UserIdentity internally. All scoped Layers authorization continues to use the original Authority. Final targeted cohorts use this exact seven-path snapshot, separately from the initial six-path focused runs.

The original E2E runner repair remains in effect. It caches only the verified official 1.44.3 release archive, validates its pinned SHA-256 on every run, extracts a clean disposable core, exports the exact event commit into an empty extension directory and serves the synthetic fixtures through the loopback server. Generated wiki settings, credentials, runtime and uploads reside only on the disposable runner. The existing smoke, editor and accessibility cases remain in scope.

## Incremental publication verification

The offline protected sanitizer plan for private `37badbbe` against public `09a25d27` found exactly six additional candidate paths beyond the 16 existing documentation overrides, with zero new manual-review findings. The sanitized bytes for all 16 documentation overrides match the already published documentation exactly. The plan establishes continuity with the previously verified private/public mapping and anticipates only the six reviewed repair paths changing the public tree. No new public commit or remote update was made during this review.

The maintained initial and final local compatibility cohorts have completed, as recorded below. The incremental plan above records the initial six-path candidate. After qualification and verified 8080 integration, prepare the final exact private/public mapping again, independently export and check the package, verify the prospective public commit's parent and payload, and perform the approved normal fast-forward only after the main-wiki verification handoff. All four hosted workflows must reach terminal outcomes for that exact new public commit. A green package or lint job alone does not close the compatibility, browser or full security release gates.

Protected detailed evidence resides under `tmp/v2-release-qualification-ci-archive/public-09a25d27/hosted-results.json` and `tmp/v2-release-qualification-ci-archive/hosted-repair-37bad-plan/plan.json`.

## Local follow-up qualification

The exact initial combined candidate passed the isolated publication, parent, direct permission and existing authorized-route checks on MediaWiki 1.44.6 (164 cases and 969 assertions with no skips), 1.46.6 (123 cases and 617 assertions with 1 expected skip) and 1.47.2 (123 cases and 625 assertions with 1 expected skip). The final performer-identity cohort passed on 1.44.6 (30 cases and 81 assertions with no skips), 1.46.6 (19 cases and 82 assertions with no skips) and 1.47.2 (19 cases and 79 assertions with no skips). All accepted runs retained the existing ordinary wiki state and media inventories and removed their independent test roots. The two modern-core initial cohorts skip only the dedicated older-core two-query test. All selected direct no-read Slides cases and existing authorized history and slide journeys were exercised. The final 1.47 cohort additionally exercised the existing actor, restricted authority, exact scope, revocation and rate-limit checks without the earlier updater deprecation.

The read-only probe on actual MediaWiki 1.45.3 checked two primary queries against an existing stable synthetic revision and matching page identity, and confirmed refusal of a different local reference and nonexistent revision. It read no slot content and made no writes. This is production-core query evidence rather than a complete 1.45 native suite.

The 1.44 and 1.45 parent path retains the existing injected `RevisionLookup`. The first query requires the requested positive revision and same exact local page title. The second query reads the current primary revision by the exact verified page ID. The final check requires the same page identity, exact revision and title before any slot content is read. Modern 1.46 and 1.47 retain the existing single primary title lookup. Missing, foreign, moved, changed and hidden revisions continue to refuse publication. The existing parent rollback and scope tests retain the actual current primary and authorized content checks.

The previous 8080 installation of `b9a9ca0e` passed the exact installed publisher, independent API/root/Special:Version checks, minified ResourceLoader syntax for all 29 modules, all 24 documented Action APIs, six private source routes and actual guarded historical/preview, image and slide reader journeys. It retained 7,515 original/archive media files and nine existing synthetic table witnesses, with no saved-row drift. The same reviewed integration was installed and verified on 8085, preserving its five original/archive media files and all 16 durable saved table digests. The current follow-up is ready for the same verified update procedure.

The final integration additionally uses test-only formatting tree `35fc67613016c0f1e224c5de589dfde7e74e56a2`. The sole difference from `422fdeb80daaa5709e758816d509c963b8f3f69d` is two PHP whitespace changes in `PagePublicationServiceTest.php`. An exact PHP token comparison, excluding whitespace tokens, confirms identical semantics. Strict PHP coding standards and syntax checks passed all six affected PHP files. The ordinary standalone suite passed all 1,813 cases and 4,634 assertions after running with the normal isolated subprocess temporary path.

Public release gate remains open until the next equivalent reviewed public candidate's native, E2E, lint and CI jobs pass. No beta tag is authorized by the hosted integration approval.

## Second hosted browser qualification

The second exact hosted candidate is public commit `1a3bcf8c7f2f157362cee093c0d1e1a6d3fa6847`, tree `41e2c6fd2086cf0b6214fff8f0b3e8ac11b78198`. Its sole parent is the first public candidate `09a25d274be52eea1c40e40e602ca65adcb28285`. It contains the exact runtime, tests and workflows of locally qualified integration `d997a1dc0362364ff2998d21b77883eaf2749e12`, with the approved documentation sanitization. The main installed wiki and independent package checks passed before the normal public fast-forward. Local integration history was preserved.

The 3,284-file public package independently verified SHA-256 `1f5e112f9bb5e3ee63e334adccb5bc057bf22dd25b9f56a1d059565308d8435b`. The hosted CI package receipt matched that digest. All four exact-head hosted workflows reached terminal outcomes.

| Workflow | Outcome | Evidence |
| --- | --- | --- |
| [CI](https://github.com/slickdexic/Layers/actions/runs/53068064292) | Passed | 20,661 JavaScript tests, 385 suites, 93.75% statement coverage. Standalone PHP 1,813 tests and 4,638 assertions. 26 release-tooling checks and exact package. Production npm zero advisories, development npm eight moderate advisories and high/critical gate passed, Composer no advisories. |
| [Lint and Style Checks](https://github.com/slickdexic/Layers/actions/runs/53068064147) | Passed | PHP and JavaScript jobs terminal green. |
| [Native MediaWiki tests](https://github.com/slickdexic/Layers/actions/runs/53068064197) | Passed | 1.44, 1.46, 1.47 legacy baseline and 1.47 default native Parsoid suites passed with zero failures or errors. |
| [E2E Tests](https://github.com/slickdexic/Layers/actions/runs/53068064198) | Failed | Smoke passed all 18 tests. Clean editor fixture and Save succeeded. Editor ran 24 cases, 20 passed and four exceeded their 120-second per-case timeout on all three attempts. Accessibility was skipped downstream of the failed editor step. |

## Native test results

| Core and parser | Tests | Assertions | Skips | Required Cargo-free cases confirmed |
| --- | ---: | ---: | ---: | ---: |
| [1.44 legacy](https://github.com/slickdexic/Layers/actions/runs/53068064197/job/164328797421) | 894 | 12,871 | 28 | 125 |
| [1.46 legacy](https://github.com/slickdexic/Layers/actions/runs/53068064197/job/164328797715) | 894 | 12,935 | 29 | 125 |
| [1.47 legacy](https://github.com/slickdexic/Layers/actions/runs/53068064197/job/164328797670) | 894 | 12,999 | 27 | 125 |
| 1.47 default native Parsoid, same job | 243 | 7,813 | 6 | 38 |

The hosted logs report aggregate skips. The selected suites contain version-specific, optional-extension, backend and image-tool prerequisites. Every mandatory Cargo-free case executed, as established by the explicit JUnit guard. Per-case skip explanations are not retained in these hosted logs. Full optional-provider qualification uses the separately maintained local installed lanes.

## Browser evidence

The [editor job](https://github.com/slickdexic/Layers/actions/runs/53068064198/job/164328797363) succeeded in verified core archive extraction, exact candidate export, disposable wiki initialization, upload and migration, page-owned fixture publication and browser installation. The fixture step completed in five seconds. Twenty editor cases passed, including basic Save and reload. The four failing cases completed their initial work and persisted their local draft before the browser reload.

The exact job's `playwright-editor-results` artifact (ID `18373252500`) was downloaded into protected task evidence. Inspection of all four first-retry traces and all twelve failure accessibility snapshots established the primary cause.

| Case | Passing reload | Stale locator and waiting time |
| --- | ---: | --- |
| Radial diagonal radius and exact centres | 0.600s | `Continue draft`, 114.285s, editor spec line 308. |
| Gradient to Solid Color | 0.618s | `Continue draft`, 113.381s, line 375. |
| Discard recovery then immediate Save and Close | 0.577s | `Discard draft and open saved version`, 116.248s, line 411. |
| Arrow and text gradients | 0.560s | `Continue draft`, 109.305s, line 500. |

All twelve failure snapshots displayed the actual dialog **Recover unsaved changes?**, with the existing user-facing **Recover changes**, **Discard changes** and **Cancel** buttons. The exact PageOwnedRecoveryDialog implementation overrides the generic new-draft wording for existing drafts. When the user chooses Discard changes, the explicit confirmation presents **Discard draft** and **Keep draft**. The hosted editor tests retained old generic locators. The route interception for the pending Save races had not begun when those tests expired. Reported `unrouteAll` and `restoreSnapshot` errors occurred in final cleanup after the timeout, so the terminal stack obscured the original stale locator. The evidence does not indicate a failed runtime recovery or network transport in these four cases.

The forthcoming accessibility journey also contains stale existing-draft locators. Update those to the approved existing-draft labels and exact dialog scope while keeping every workflow, real recovery action, exact geometry and history comparison, failed-destination case, publication assertion and deletion choice. Improve failure diagnostics and fixture isolation so a failed case cannot silently contaminate the next retry. Keep the actual runtime UI and messages unchanged.

`hosted-e2e-accessibility-independent.patch` adds two prerequisite IDs and one conditional expression so the independently seeded accessibility owner/surface still receives its browser journey after prior editor assertion failure. It is gated on successful fixture seeding and browser installation and a run that has not been cancelled. The editor failure remains a job failure. Original test commands, timeouts and report upload/retention behavior are preserved. YAML and `git apply --check` passed.

## Gate status

Native compatibility, package, lint and CI passed on the second candidate. Hosted editor and hosted accessibility qualification remain open pending another exact reviewed candidate and full hosted results. The protected details are in `tmp/v2-release-qualification-ci-archive/public-1a3bcf8c/hosted-results.json` and `recovery-failure-evidence.json`. No Beta tag or release has been created.

The reviewed test and workflow tree `35612935d38cd3ccdb6f2099cbbfcc9d815a3352` only changes the six existing browser specifications and E2E workflow. The actual runtime PHP, JavaScript, CSS, localization, API and stored-data formats are identical to the prior qualified integration. Exact existing-draft locators now target the native dialog, the approved current recovery labels and the separate confirmation focus. The retained earlier draft test explicitly verifies the older scope and original browser backup before opening the current saved version. It waits for actual asynchronous draft retirement before asserting the discarded key is absent. Creation and other ambiguous draft contexts retain their established selectors. No Save, Undo, Redo, publication, read-only, keyboard, original snapshot or backup assertion was removed.

Isolated actual Chromium 1.58.2 probes loaded the existing recovery-dialog module, approved English messages and CSS and verified the exact existing-draft actions, retained draft confirmation, Escape restoration, compact keyboard focus at 640px and 320px width and the earlier saved-version action. A separate real EventManager browser probe confirmed default/accepted beforeunload reload and canceled-navigation retention. Neither sent a live network request or wrote a real owner page. All six changed JavaScript specs passed Node syntax and ESLint. Playwright discovered all 28 existing editor and accessibility cases. These checks qualify the selector and diagnostics repair. The hosted browser replay still supplies the actual native Save and recovery outcome. The owner’s hosted-publication approval covers the reviewed incremental integration snapshot, while beta tagging remains a separate decision.

## Third hosted browser qualification

Public commit `adb585c8c90ef5330b63df4b1deea837c579961b`, tree `6a820bb4cc8527e22b1806aefa30de225f693d56`, is the sanitized equivalent of exact local integration `5a8463b6889b0b794d05f11a4adff3227b02c18d`. It is one normal fast-forward above public `1a3bcf8c7f2f157362cee093c0d1e1a6d3fa6847`. Its 3,284-file independently qualified package, SHA-256 `f0a55ab4f967b14d0ea1809a1066b0eaa58ab9d3f9ca2530ac5fc57143002590`, matched hosted CI. The runtime was byte-identical to the previous local candidate, with the reviewed browser-test and workflow follow-up and documentation changes. The independent 8080 witness preceded the public fast-forward.

## Third exact-head workflow results

| Workflow | Outcome | Results |
| --- | --- | --- |
| [CI](https://github.com/slickdexic/Layers/actions/runs/53073438059) | Passed | 20,661 JavaScript tests across 385 suites and 93.75% statement coverage, 1,813 standalone PHP tests and 4,638 assertions, 26 release-tooling tests, 321 maintained/policy and 53 historical documents, exact package and asset checks. Production npm zero advisories, development eight moderate advisories, Composer no advisories, and high/critical audit gates passed. |
| [Lint and Style Checks](https://github.com/slickdexic/Layers/actions/runs/53073437974) | Passed | Both PHP and JavaScript jobs passed. |
| [Native MediaWiki tests](https://github.com/slickdexic/Layers/actions/runs/53073438050) | Passed | All three compatibility jobs and both 1.47 parser modes passed. All 125 mandatory Cargo-free cases in each legacy suite and 38 mandatory native-default cases executed. |
| [E2E Tests](https://github.com/slickdexic/Layers/actions/runs/53073438026) | Failed | Smoke 18/18. Editor 21 passed, one flaky (passed on retry), two failed after retries. Independent accessibility ran after the editor failure, with three passes and one failure. |

Native detailed actual counts were 1.44 legacy 894 tests, 12,877 assertions and 28 skips, 1.46 legacy 894/12,935/29, 1.47 legacy 894/12,993/27 and 1.47 default-native Parsoid 243/7,813/6. There were zero native failures or errors. Hosted logs provide aggregate skips and the required-case guard result.

## Browser outcomes and exact evidence

The previously failing radial diagonal radius and exact centres case and gradient-to-Solid-Color case both passed. Editor suite runtime fell from 26.5 minutes to 8.3 minutes. The separately seeded accessibility suite executed and passed the confirmed draft-discard/failure/reopen journey and both theme accessibility journeys. The remaining three failed assertions and one transient test are documented below. The exact editor job was [164346041898](https://github.com/slickdexic/Layers/actions/runs/53073438026/job/164346041898).

### Pending Save button

The discarded-draft immediate Save and Close test, `editor.spec.js:422`, completed its recovery journey and first Save. The captured first-retry trace performed the original first Save click at line 447 in 0.262 seconds and received the deliberately intercepted publication API response at line 444 after 0.375 seconds. At the trace snapshot `after@call@107`, the actual native Save button had the `disabled` HTML attribute. The next test operation at line 448 attempted a second normal locator click on that pending-disabled button with the first response deliberately withheld. That click waited for 115.177 seconds and timed out. The final cleanup errors followed this timeout. The Close action and duplicate-publication assertion were not reached in the third run. Preserve the actual pending disabled-button behavior, exercise the repeated Save and Close intent with the existing assertion, and bound the test barrier and cleanup.

### Draft identity across reload

The arrow and text gradient recovery test, `editor.spec.js:462`, reached recovery, Discard changes and Keep draft successfully. It failed the whole-draft comparison at line 555. Structured comparison of each of the three expected/actual JSON pairs found the same record keys and only one changed numeric field, `savedAt`, advanced by 141, 152 and 139 milliseconds respectively. All remaining fields were equal.

The retry trace also contains actual storage-read results. The earlier draft's `savedAt` advanced by 163 ms across its first reload (`call@240` to the later read `call@296`) and all its other fields remained equal. The earlier record was byte-exact on the second reload and confirmation (`call@296` to `call@312`). The current draft's `savedAt` advanced by 152 ms on the second reload. This accords with the editor's durable page-hide flush. A regression should allow only the active record's monotonically updated save timestamp across navigation while keeping all payload and history fields exact. After navigation establishes the actual stored record, Keep draft and Cancel must preserve those exact bytes, and confirmation must discard only the chosen record. The actual fixture-restoration cleanup passed after the assertion failure.

### Global Layer actions access

The accessibility reordering test, `editor-accessibility.spec.js:38`, passed its checks for the **Layer actions** accessible name and `aria-haspopup`. Its initial line 69 assertion expected that global button to be disabled before any layer selection. The trace's `after@call@47` frame snapshot confirms the single ordinary text row was unselected, with the grab area reporting `aria-pressed=false`, while **Layer actions** was enabled and `aria-expanded=false`. No menu had been opened. The globally available menu intentionally exposes Reading order and JSON actions without a single selected layer. The stale initial test must check that this menu is available and the selection-dependent Move up and Move down actions are disabled. The subsequent actual reorder click, keyboard, touch, focus, disabled boundary, announcement and unchanged-saved-revision assertions remain in scope.

### One flaky basic arrow case

The initial basic arrow creation case, `editor.spec.js:118`, expected one additional ordinary layer and observed zero at line 125. Its failure accessibility snapshot shows the Arrow tool pressed and no ordinary layer row. The retry trace shows the actual shortcut and drag completed and the count assertion passed. No trace was retained for the first attempt, so the specific transient cause remains unproven. Bounded state-based synchronization and an explicit active-tool check can improve test reliability while retaining the creation assertion.

## Protected artifacts and gate status

The exact editor artifact ID is `18375465788` and the accessibility artifact ID is `18374787500`. Both have been downloaded into `tmp/v2-release-qualification-ci-archive/public-adb585c8/browser-results`. The detailed structured receipt is `hosted-results.json` in that same protected qualification directory. Artifacts contain only the hosted disposable synthetic fixture material. They remain outside the released repository and served tree.

The third exact hosted CI, lint and native compatibility gates passed. E2E remains open until both editor and accessibility suites pass without an unresolved failed case on a final reviewed candidate. No Beta tag or release exists.

The fourth reviewed test-only tree `a5bef95ab286ed3a6335d4a832efe7c006bf9bb7` changes exactly the two hosted editor and accessibility specifications. The Save test now verifies a real successful HTTP publication is held, asserts the pending native Save control disabled, attempts a real pointer click on that disabled control, repeats Save via Ctrl+S, checks exactly one publication before Close and retains the previously required queued Close, no confirmation, exact saved snapshot, one final publication and zero errors. The commit wait and repeated command checks are bounded.

The gradient draft test captures the existing current writer's exact storage key across each reload. The exact key inventory and all bytes of every unrelated record must match, while the departing writer's only permitted byte change is a monotonic integer `savedAt` from the final unload backup. All editor payload, revision, layer and history fields must otherwise remain exact. After actual Recover, Keep or Cancel, the test verifies the appropriate exact retained raw records and exact current saved revision. Discard still requires the reviewed key to be removed without changing the earlier independent backup. The arrow creation test now polls the actual active tool and exact count after the original canvas gesture. The first transient loss was not reproduced reliably and no runtime defect is claimed.

The layer-actions test now verifies global Reading order and Import actions with no selection, disabled movement and Export in that context, and enabled multi-selection Export with movement still disabled. It retains the original single-selection top/bottom, lock, move, keyboard, touch, focus, live announcement and unchanged saved-revision assertions. Actual isolated Chromium using the shipped menu, model, dialog, Selection JSON, CSS and English messages passed the no-selection, multi-selection, locked selection, move, announcement, keyboard and compact touch controls with zero network requests and live owner writes.

Node syntax and ESLint passed for both changed browser specifications. Playwright discovery lists the same 28 editor and accessibility tests. Focused unchanged runtime Jest runs passed 351 cases across four suites and 200 cases across five suites (overlapping suites counted separately). The exact hosted trace records were independently replayed to verify the timestamp-only comparisons. The runtime and dependencies remain byte-identical to the prior successful native/CI/lint candidate. The next exact hosted replay is necessary for the real browser release gate.

## Final exact hosted qualification passed

All four GitHub Actions workflows completed successfully on the exact public integration commit `66ac3701d6b209e74f6e1cfcefbae59e8695c9b6`, tree `f000290e1ea82b85db99763fea2d7ce63e8b1e13`, on `codex/v2-cargo-optional`. This is the owner-approved sanitized equivalent of locally qualified integration `742413f3c1521c28cc475d15df8e3ee7f4fd2d09`, tree `7b8e447626a70c3a3844183498ef5001c0ed6e7f`. The independent 8080 runtime/data witness passed before the ordinary fast-forward from public `adb585c8c90ef5330b63df4b1deea837c579961b`.

Each independently verified package contains 3,284 files. The private local package SHA-256 is `94a86aa450ba802a2581b06bcd091714295423a492a75060335fac3ae84d0394`. The public package SHA-256 is `68ccf6128b960f961933c93d49714a443b2bdb47ebb49f701ea285501e768c64`, which matched the exact hosted CI receipt. All runtime, resource, test and workflow files matched the reviewed private candidate. Sixteen documentation paths generalize previously identified machine-local environment details. The incremental public graph contains one commit, five trees and eight newly reachable blobs from the exact nine reviewed changed paths. The private branch and its history remain intact.

## Terminal hosted workflows

| Workflow | Outcome | Evidence |
| --- | --- | --- |
| [CI](https://github.com/slickdexic/Layers/actions/runs/53076483880) | Passed | 20,661 JavaScript tests, 385 suites, 93.75% statement coverage, 1,813 standalone PHP tests and 4,638 assertions, 26 release-tooling tests, 321 maintained/policy and 53 historical documents, verified exact release package, asset and dependency gates. |
| [Lint and Style Checks](https://github.com/slickdexic/Layers/actions/runs/53076483581) | Passed | PHP and JavaScript lint/source checks passed. JavaScript repeated 20,661 tests across 385 suites. |
| [Native MediaWiki tests](https://github.com/slickdexic/Layers/actions/runs/53076483557) | Passed | Zero native errors or failures across the 1.44, 1.46 and 1.47 compatibility matrix, including current native-default Parsoid. Every required Cargo-free case executed. |
| [E2E Tests](https://github.com/slickdexic/Layers/actions/runs/53076483563) | Passed | All 46 browser cases completed without failures, flaky results or skips. The exact disposable native fixture, editor and independent accessibility journeys passed. |

### Native compatibility qualification

| Core/parser | Tests | Assertions | Skips | Required Cargo-free cases confirmed |
| --- | ---: | ---: | ---: | ---: |
| [1.44 legacy](https://github.com/slickdexic/Layers/actions/runs/53076483557/job/164355947727) | 894 | 12,869 | 28 | 125 |
| [1.46 legacy](https://github.com/slickdexic/Layers/actions/runs/53076483557/job/164355947984) | 894 | 12,936 | 29 | 125 |
| [1.47 legacy](https://github.com/slickdexic/Layers/actions/runs/53076483557/job/164355947966) | 894 | 12,996 | 27 | 125 |
| 1.47 default native Parsoid, same job | 243 | 7,813 | 6 | 38 |

The hosted suites have explicit version, optional-extension, SQL backend and image-tool prerequisites. Aggregate skips reflect the hosted configuration. Hosted logs provide totals and independently verified the mandatory Cargo-free JUnit guard, with 125 required cases on each legacy lane and 38 on the default-native lane. The exact hosted logs do not retain each skip reason, and separately maintained installed lanes provide optional-provider coverage.

### Browser qualification

- [Smoke job](https://github.com/slickdexic/Layers/actions/runs/53076483563/job/164355947625) passed all 18 cases in 5.0 seconds.
- [Editor job](https://github.com/slickdexic/Layers/actions/runs/53076483563/job/164355947298) passed all 24 cases in 2.0 minutes. It includes real opening, shapes, selection, history, exact Save/reopen, draft recovery, timestamp-aware exact record preservation and the deliberately held Save/Close race. The pending-disabled Save and duplicate publication checks passed.
- The independent accessibility step in the same job passed all four cases in 33.2 seconds, including native draft recovery/discard, click/keyboard/touch layer reordering, selection-dependent movement controls, focus and both theme journeys. No saved revision changed during the read-only reordering checks.
- Published result artifacts are `playwright-smoke-results` ID `18376241436`, `playwright-editor-results` ID `18376596552`, and `playwright-accessibility-results` ID `18376491025`. They use the hosted synthetic wiki only.

### Security and packaging gates

The shipped production npm audit reported zero advisories. The development dependency audit reported eight moderate advisories and passed the high/critical severity gate. Composer reported no security advisories. Both PHP and JavaScript checks passed, alongside the exact package receipt, all 273 ResourceLoader file references, 106 fonts, 1,385 symbols and 2,817 emoji checks. The package's sanitized documentation and all other exact reviewed content passed independent export and version checks.

The exact hosted qualification gate is green. The tested public commit is retained for release evidence. This result supports proceeding to the owner's Beta1 release decision, together with the previously recorded local security, compatibility, migration, performance and physical-device limitations. Beta naming, version changes, tag creation and release publication require their separate authorization. No Beta tag or release was created.

The structured protected receipt is `tmp/v2-release-qualification-ci-archive/public-66ac3701/hosted-results.json`.

This terminal results record is a documentation-only local follow-up after clean hosted CI. The tested public commit remains the exact qualified public snapshot. Runtime and tests are identical in the local follow-up. A versioned beta candidate will require the normal version/package verification for that release and the separate owner decision. The stable gate retains the physical-device and assistive-technology qualification scope, representative performance and owner journeys, and documented safe native presentation for unresolved template contexts. The wider controls and layout review remains post-2.0 at the owner’s direction.
