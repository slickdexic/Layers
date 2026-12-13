# M4 browser qualification

**December 13, 2026 · OPS-3/4, UI-3/7, DATA-1/3, HIST-4/6/8, TYPES-4.**
Use the local synthetic fixtures in [Release checks](RELEASE_CHECKS.md#local-browser-fixtures).
Do not point a missing setup at the shared wiki. Never use production.

## Latest full run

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

Keep the accessibility case in the 34 until the new test passes in unfiltered
reports. The targeted runs use the same test source on two independent sites.
They do not establish manual accessibility, owner acceptance or hosted CI on
the follow-up. Keep the other 33 cases assigned below.

### Next assignment

Port the nine history cases in group 2. All five files use the same owner
name. Isolate incompatible baselines. Review every use of `url.origin` in
the five workflow cases and the four companion tests before enabling
writes. Ensure site info, login, editor, history, API, and cleanup use one
verified script path. Run history tools after migration and use the real
overlay in the refusal test. Start with draft recovery, then two editors,
old revision, false values and interrupted publication. Test summary, diff
and Restore, history tools and refusal separately. Compare both slots and
verify the witness before accepting each result. Include the accessibility
fixture in the next unfiltered run from the same fixed checkout.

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

## Uncovered fixture work

Track the 34 cases skipped on the full run in these groups. Numbers
refer to cases, not files. File names in the table omit `.spec.js`. Except
where written in full, prefix each name with `page-owned-`.

| Order | Cases | Files | Evidence to collect |
| --- | ---: | --- | --- |
| 1 | 1 | `accessibility` (full name) | Both targeted runs passed locally. Require all applicable screens in both themes in the next unfiltered runs. |
| 2 | 9 | `workflow`, `summary`, `diff-restore`, `history-tools`, `refusal-message` | Seed the exact history baseline. Confirm Save ancestry, old revision, conflicts, Restore, edit summaries and refusal text. Compare both slots after cleanup. |
| 3 | 10 | `adoption`, `binding`, `create`, `default-on`, `file-adoption`, `file-binding`, `named-embeds`, `rename` | Provision matching uploads, named sets and independent pages. Check each saved and first-Save overlay against its owner, file, page and revision. Include a plain control. |
| 4 | 5 | `journey-acceptance`, `journey-drawing-tools`, `journey-layer-types`, `journey-move`, `journey-properties` | Exercise the visible editor tools. Keep evidence for each tool and verify the saved result after reopen. |
| 5 | 6 | `copy`, `copy-from-list`, `fields`, `search-pdf-gallery`, `cargo` | Prove independent copies, token history, search and page selection. Run the Cargo-specific case on a separate stock Cargo site. Keep the standalone installation Cargo-free. |
| 6 | 3 | `migration-fixtures`, `bare-names-after-migration`, `shown-set-search` (full names) | Use a new pre-migration database with known uploads and owners. Verify the maintenance and HTTP configuration identities before migration. Reopen the migrated pages and verify search. |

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
