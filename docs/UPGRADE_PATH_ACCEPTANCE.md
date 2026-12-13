# Upgrade-path acceptance

**October 26, 2026. Advances Milestone 1 / OPS-1 / HIST-8 / DATA-1.**
The [upgrade guide](UPGRADING.md) is the operator procedure; this document records
what has actually been tested, without assigning support to untested paths.

## Owner upgrade rehearsal S7 · December 12, 2026

**Open · OPS-1, HIST-8, DATA-1, CARGO-4.** Use only synthetic data on
the local `localhost:8080` test installation. The baseline is the
released **v1.5.95** tag (`ae15bcfa`) on MySQL without Cargo. The
destination is the exact candidate submitted for owner acceptance.
The earlier 1.8 rehearsal, the v1.83 Cargo store check and individual
schema tests are separate evidence. None completes this scenario.

### Prepare the fixture

1. The test administrator isolates a disposable schema, uploads, cache,
   job queue and logs on the local test installation. Use a dedicated
   test account. Confirm that the target is isolated before any write.
   Never import real wiki data or settings. Keep the shared test wiki
   available. Record the two SHAs, environment versions and Cargo absence.
2. Follow the legacy examples in
   [the migration fixture specification](../tests/e2e/fixtures/seed-migration-fixtures.js).
   Create the following content using the old editor or its `layerssave`
   API. The complete seeder calls newer APIs including `layerspublish`.
   Do not run that seeder against v1.5.95.
3. Give every saved version a distinct visible marker. Record owners,
   page IDs, revision IDs, set names, source filenames, hashes, timestamps,
   PDF pages, geometry, author, saved payload and expected rendered text
   before the upgrade. Include every version, including unreferenced
   content. Capture the ordinary pages, back up the synthetic database
   and media and verify that the backup can be restored in isolation.

| Synthetic input | What the reviewer must find |
| --- | --- |
| A.png with anatomy and three saves of labels, labels saved last | File-page home, both sets and all prior labels versions. Verify repeated direct embeds, an explicit template selection, latest, off and bare uses against the baseline. |
| Three-page B.pdf with notes on pages 1 and 3 | Both marked pages in the same set, blank page 2 and unchanged page order, geometry and pinned source. |
| C.png with old on the first upload and no sets on its replacement | The earlier set and original media remain recoverable. Account for any refusal without moving the set to unrelated bytes. |
| One slide used on two pages, one unused slide | Each owner can edit its copy independently. The unused slide gets a home. |
| Two articles using the same image set | Each keeps its own revision, with the expected source attribution. Editing one leaves the other and the File page unchanged. |

### Prove the upgrade and recovery

The administrator follows [the upgrade procedure](UPGRADING.md).
Keep ordinary access to the fixture closed through migration and search
cleanup. Run the updater, refresh links, drain jobs and review a dry run.
Compare the manifest before and after the dry run. Stop for unexplained
omissions, ambiguous matches or refusals. Record what was retained and
resolve each exception before sign-off.

Interrupt after a completed unit of work, resume and verify the unscoped
completion marker. Rerun and check that there are no duplicate revisions
or sets. Compare every manifest entry and the rendered pages. Demonstrate
undo and re-migration on the disposable fixture following the guide,
including refusal to overwrite a later edit. Verify recovery from the
backup separately. Record search cleanup, restored versions and any
remaining discrepancies before allowing fixture access.

The owner uses a normal local login to inspect the upgraded examples,
open earlier versions read-only and confirm the independent edits.
Record the exact candidate, manifest reconciliation, recovery evidence,
owner decision and outstanding issues. Only an explicit owner decision
closes S7. Report any missing capability as open. Keep M4's engineering
checks separate from final release acceptance.

### Local engineering run on `538d4561`

**December 13 review · OPS-1, HIST-8, DATA-1, CARGO-4, SRCH-1/2.**
The December 12 local rehearsal supports preservation, independent edits
and recovery. **S7 is open for the owner's hands-on comparison and
decision.** No release or visual-equivalence decision is implied.

The engineer used MediaWiki 1.45.3, MySQL 8.4.6 and PdfHandler on the
existing `localhost:8080` service without Cargo. The start was v1.5.95
(`ae15bcfac184bb94cb31a2c7548bb1716192b306`). The destination was
`538d4561f8e084c008d1ab6a73221649f0044832`. The lead checked the
retained records offline after the isolated fixture was removed.

| Question | Evidence and conclusion |
| --- | --- |
| Did all versions survive? | All nine legacy API payloads matched the stored JSON, including the three labels versions. The archived C.png set stayed associated with the old upload. No set appeared on the replacement. |
| Did migration create the right copies? | Fourteen surfaces across nine File and article pages matched the saved layers. Both direct anatomy embeds referenced the same owner copy. The latest selection resolved to labels. The off and bare images had no binding. The template selected anatomy. The unused slide acquired its own page. |
| What happened after interruption? | Earlier attempts completed normally. After undo, a test hook stopped a new unscoped run before the second File publication with exit 75. Only File:S7 A.png had changed. Completion remained false. A fresh run finished the work and set completion. The repeat published no duplicate revisions. |
| Could undo overwrite later edits? | Undo restored the main content, emptied the added Layers slots and removed the migration-created slide page. All eight pre-existing migration targets regained identical slots on replay. Image revision 42 descended from 36 and slide revision 43 from 38. Both scoped undos reported `edited-since-migration` despite exit 0. Earlier snapshots and sibling owners matched. |
| Did the backup restore? | Both archive checksums matched. Four manifest comparisons, including the final restore under v1.5.95, matched all nine rows, four uploads and the captured latest revision for each of 11 original titles. This comparison did not enumerate all MediaWiki revisions. |
| Did search follow the edit? | The reindex processed 13 pages. Exact title lists, totals and generator results matched for five current and three excluded terms. The original anatomy term found Direct, Template and Image Two. The shared slide term found only Slide Two. |
| What could a reader see? | Six anonymous screens cover direct embeds, template, unused slide, edited and earlier image, and the independent slide owner. The captures report no browser errors. These screens do not exercise a normal login or the legacy history controls. |

**PDF result to review.** The saved PDF bytes matched the original
upload. The migrated viewer returned members 1 and 3 in order. Page 2
had the correct source and no saved member. The original and restored
legacy HTML both contain three page-1 text markers. On parsing the first
two captures, the layer attributes contain invalid JSON. In the final
restore the attributes decode to page 1's note on all three embeds.
These captures establish a difference in markup. The old browser paint
was not recorded. Do not infer either a legacy runtime defect or
unchanged appearance. Keep the saved page assignments intact.

**Next local replay.** The administrator prepares a fresh isolated
synthetic fixture for an agreed review window. Confirm the exact candidate
and record any change in runtime since this run. Do not reuse the
deleted fixture's URLs or request any production material.

1. Capture raw responses without unescaping and collect screenshots
   under the same normal test login before and after migration. Check
   pages 1, 2 and 3 separately inline and full size. Record filename,
   upload hash, requested page, actual note or blank and revision. Show
   any visible difference to the owner before accepting equivalence.
2. Check the final visible content of every occurrence in document
   order. Require the two anatomy copies, labels, two plain images,
   then page 1's note, a plain page 2 and page 3's own note. A page-wide
   set of unique text strings misses a swapped or missing copy. Fail on
   missing expected elements, failed loads or recorded browser errors.
3. Have the owner inspect all three old labels versions and the archived
   image against its original upload. Confirm earlier versions are
   read-only. Compare current and earlier edits on the image and slide,
   then open each untouched sibling. Record the decision, SHA, evidence
   and exceptions. Remove the temporary fixture after review.
4. Record cleanup separately. The earlier account, schema and paths
   were removed. Matching site information before and after does not
   measure continuous availability.

Keep this independent of M4's review of shipped report visibility,
applicable owner journeys and exact-commit CI. The v1.83 store upgrade
tests a separate optional Cargo workflow.

## Qualified starting point

**Layers 1.5.95 is the fully tested starting release** for the 1.8 candidate.
The retained native MySQL / MediaWiki 1.44.6 rehearsal installed that released
version, created legacy image/slide/PDF content, backed it up, deployed the
candidate, ran the native updater and link/job refresh, then migrated into page
history. It checked full payloads, source versions, geometry, bare references,
independent owners, completion, post-upgrade PDF Save/reopen and safe reruns
before and after a newer edit. Unsafe template intent refused completion.

Later source comparisons and the [current native command check](UPGRADING.md#current-candidate-migration-check--october-25-2026)
preserve that evidence's scope. The final publication-admission changes have
their separate native checkpoint. The
[application recovery check](INTENDED_WIKI_RECOVERY_CHECKPOINT.md#application-level-restore--october-26-2026)
also verifies restored data can be read by MediaWiki with matching captured code
and native dependencies. These are distinct upgrade and recovery results.

No version-number gate requires 1.5.95. Earlier direct upgrades may work, but a
supported minimum must be backed by complete migration evidence, not just
successful ALTER statements. Do not invent a mandatory intermediate release or
claim the full earlier-release route has passed from the tests below.

## New native historical-schema tests

The maintained MediaWiki 1.44.6 / MySQL environment ran the production Layers
schema hook through the public native installer/updater engine on a guarded
temporary table prefix. No installed wiki tables were substituted or reset,
and no new wiki, database clone, container or port was created.

| Released layout | First native update | Second update | Content-migration completion |
| --- | --- | --- | --- |
| 0.8.2 | Passed; legacy payload exact, missing page defaults to 1, NULL name backfilled | Passed; complete resulting row exact | Not set |
| 1.0.0 | Passed; same preservation checks | Passed; resulting row exact | Not set |
| 1.3.0 | Passed; same preservation checks | Passed; resulting row exact | Not set |
| 1.5.0 | Passed; same preservation checks | Passed; resulting row exact | Not set |
| 1.5.95 | Passed; payload, explicit name, user and revision retained | Passed; resulting row exact | Not set |

The first four released table files have identical bytes. Testing five tags
does not represent five distinct schema formats; the matrix covers two released
layouts and representative retained data. It does not run every earlier editor,
payload variant, database engine or complete history migration.

All 23 installed table/absence witnesses remained exact after the tests and
every temporary table was removed. Initial helper bootstrap/private-API/hook
setup refusals were retained; the final run uses the public updater entry point
with a separate hook registry. No production defect or runtime patch was needed.

This directly demonstrates why `mw-config` is insufficient on its own: the
extension schema updates preserve/prepare the legacy rows, while the global
Layers content-migration completion record stays absent. The web updater and
CLI updater use the native schema-hook mechanism; the actual web wizard UI was
not automated by this test. The full qualified upgrade used CLI maintenance.

## Before calling an upgrade complete

Run the complete [operator checklist](UPGRADING.md#4-validate-before-reopening-editing),
including migration dry-run review, unscoped commit, boolean completion using
API `formatversion=2`, source retention, owner isolation, whole-PDF members,
native Save/return/reopen, history and output, permission checks and safe rerun.
Keep editing frozen until those checks pass. Undo is a separately reviewed
operation; it does not replace the full matching backup or permit overwriting
newer edits.

The manifest/version tag is finalized at release cut. The supported starting
point and tested database/version scope remain explicit in the 1.8 release
ledger. A new installation does not need an old Layers release, but still runs
the updater and unscoped migration completion with no legacy content to copy.
