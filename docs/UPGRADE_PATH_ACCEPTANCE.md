# Upgrade-path acceptance

**October 26, 2026. Advances Milestone 1 / OPS-1 / HIST-8 / DATA-1.**
The [upgrade guide](UPGRADING.md) is the operator procedure; this document records
what has actually been tested, without assigning support to untested paths.

## December 31 · Supported-core full legacy rehearsals

**OPS-1, DATA-1/3, HIST-6/8, SEC-2/6, CARGO-4.** The [dynamic template and full migration qualification](V2_DYNAMIC_TEMPLATE_AND_FULL_MIGRATION_2026_12_31.md) rehearses the exact released 1.5.0 image-only legacy schema and richer 1.5.95 image/PDF/slide history on MediaWiki 1.46.6 and 1.47.2 with MySQL. Both routes use the normal registered schema updater, links refresh, reviewed full migration preview/commit, repeat, native search reindex and the documented backup/recovery procedure. The preflight also checks excluded namespaces when Layers selector metadata is missing. Review and retain the original database and uploads, compare each saved revision and source, and follow the shared report inventory hold before proceeding on a real wiki. The actual synthetic tests qualify these starting versions and fixtures; site-specific data, other starting versions and database backends still require their own rehearsal.

## Owner upgrade rehearsal S7 · December 12, 2026

**Open · OPS-1, HIST-8, DATA-1, CARGO-4.** Use only synthetic data on
the local `localhost:8080` test installation. The baseline is the
released **v1.5.95** tag (`ae15bcfa`) on MySQL without Cargo. The
destination is the exact candidate submitted for owner acceptance.
The earlier 1.8 rehearsal, the v1.83 Cargo store check and individual
schema tests are separate evidence. None completes this scenario.

### MySQL rehearsal on 98ff56b2

**December 16 · HIST-4/8, DATA-1, OPS-1/3/4, SRCH-1/2, CARGO-4.**
On a private localhost:8080 fixture, the original v1.5.95 archive and
the [candidate archive](https://github.com/slickdexic/Layers/commit/98ff56b245987bfd476ea7506c1e5e7d121b655c)
matched all 2,156 and 3,065 files respectively. MediaWiki 1.45.3 and
MySQL 8.4.6 ran without Cargo or Page Forms.

- Restoring a backup before and after the exercise reproduced nine
  shared saves, four uploads and the original revisions on 11 pages.
  Excluding Template blocked the full command without writing. The
  operator enabled it only inside the disposable fixture.
- Stop the command after the first File edit, resume, then repeat.
  The first revision retained its migration tag. The repeat wrote
  nothing. The 15 resulting entries on ten owners matched source bytes,
  file versions and PDF pages. Eight positive and obsolete search
  checks passed using both list and generator queries.
- Undo, migrate again and reopen all nine earlier saves. Chromium
  compared the first and latest labels, verified the old upload by
  its pixels and checked the inline and full-size PDF. Pages 1 and 3
  showed different notes and page 2 stayed blank. Later image and
  slide Saves were independent. Undo refused to replace those edits.
- On a separate restored copy the named native gallery and a reversed
  template gallery showed the right notes on first and repeat visits.
  The blank-only owner stored no copy. Selecting only page 3 retained
  both saved PDF pages and their searchable text. The search checks
  covered four terms. Canvas-rendered media and plain thumbnails were
  checked separately.

**Finding through `91b3b49a`.** A native gallery card with no selector could gain a
visible note and View full size after migration when Default was
latest. With a different latest name the command refused to proceed.
The same image in a plain direct embed and an explicit off card stayed
plain. See the [subsequent gallery checks](IMPLEMENTATION_HANDOFF_PLAN.md#plain-gallery-migration).
Keep this separate from the verified
named selections, S7 owner acceptance and existing shared-report hold.
No production data was used.

### Original nine-save rehearsal after the catalogue repair

**S7 · HIST-2/4/8, OPS-1, DATA-1, SEC-2, TYPES-4.** On a separate
synthetic v1.5.95 upgrade at localhost:8080, the ordinary signed-in
reader selected both old label versions before migration. On the
local candidate the reader opened all nine saves from the migration
entries or the retained File history, including the unreferenced slide.
The comparison showed `Labelsolds7one` beside `Labelscurrents7probe`.
The archived C.png showed its original green pixels and text after
replacement. Both marked PDF pages kept their notes and page 2 stayed
blank. The PDF readback preserved the original bytes.

The namespace refusal left the original data intact. After including
the synthetic template namespace the interrupted migration resumed.
A repeat added no revisions. All eight search controls passed.
Undoing and replaying migration reproduced the saved slots. After
separate image and slide edits, migration Undo refused to overwrite
either newer Save. The same reader then reopened all nine originals.
Both independent backup restores matched nine versions, four uploads
and 11 original page histories. The restored legacy selector still
opened both older texts. All three synthetic schemas, the isolated
account and temporary wiki paths were removed. Shared metadata matched.

See `tmp/m4-upgrade-4e1f/` in the candidate checkout. Compare
`before-summary.json`, `earlier-summary.json`, `replay-summary.json`
and `recovered-summary.json`. Retain the interrupted-run, comparison,
refusal and `99-cleanup.json` records. The first temporary browser
helper skipped a disclosure when the list of closed groups shrank.
The complete runs enumerated stable groups before opening them.
Owner review and a packaged candidate remain separate.

### S7 history comparison on 9231514f

**December 15 · HIST-8, OPS-1, DATA-1, SEC-2, CARGO-4. S7 stays open.**
The signed-in comparison found a missing way to view earlier saves.
See the [shared history brief](PRE_MIGRATION_HISTORY_BEHAVIOUR_BRIEF.md).

| Step on the local synthetic fixture | Result for the same ordinary user |
| --- | --- |
| On v1.5.95 open File:S7 A.png, Edit for labels, select a version and use Load. | Both earlier texts `Labelsolds7one` and `Labelsolds7two` appeared separately. |
| After migration follow the File page, View Layers, native history and the compatibility editor. | Both migration revisions 14 and 34 displayed `Labelscurrents7probe`. No earlier selector appeared. The other two File revisions had no layer content. Import and Copy did not expose older saves. |
| Compare storage and restore the original backup in isolation. | All nine retained API payloads matched. The restored v1.5.95 selector reopened both earlier texts. No edit was made to recover them. |

The two archives matched 2,156 and 3,049 files. MySQL migration with
neither optional extension passed namespace review, interruption,
resume, repeat, independent edits, Undo protection, reader and native
search checks. Both backup restores matched the manifest. The fixture
account, three schemas and temporary paths were removed. Shared site
metadata remained unchanged. See `tmp/m44-s7-9231/Review.html` and
`99-cleanup.json`.

Repeat the three steps on a fresh fixture after the reviewed repair.
Check the original upload of C.png and the PDF page identities in the
viewer. Record access refusals and the owner's decision separately.
An API read alone cannot close S7.

### Shared history acceptance

**December 15 · Local implementation on 9231514f · HIST-2/4/8,
OPS-1, DATA-1, SEC-2, UI-3, TYPES-4. Owner review pending.** The
[approved behaviour](PRE_MIGRATION_HISTORY_BEHAVIOUR_BRIEF.md)
passed the synthetic five-page exercise on localhost:8080, without
Cargo or Page Forms. The existing migration entry is the route into
shared history. No original save becomes an extra native page edit.

#### Five pages after the catalogue repair

On the indexed build the five-page rehearsal passed twice. One
v1.5.95 wiki first migrated on `9231514f` and gained the history
links without a second migration. The other upgraded directly to the
working build. Both MySQL sites matched all 1,979 runtime files before
and after the browser checks. Neither site had Cargo or Page Forms.

* Per site, keyboard navigation opened 24 versions and eight comparisons.
  The inherited groups contained 0, 1, 2, 0 and 3 earlier saves for
  pages A–E. Five standalone routes had no Restore. New pages and
  unannotated images had no empty action.
* Cancel created no revision. For Page E, the slide and the whole PDF,
  Restore and Undo produced revision chains 28 → 38 → 39, 31 → 40 → 41
  and 33 → 42 → 43 respectively on each site. Undo recovered both slots.
  The PDF recovered its two contemporary notes and left page 2 blank.
* The invalid token, newer edit, wrong owner, changed access, hidden
  archived upload, mixed comparison and incomplete PDF controls passed.
  All 16 original saves and 17 main slots matched at final readback.
  Only the two deliberate independent edits remained.

The first fresh-site attempt stopped during API setup before taking
samples or editing. The complete rerun passed. Both sites were removed
and the shared wiki metadata matched. For review use
`tmp/shared-s7-56ac/Review.html` including the three post-Undo screens.
See `README.md`, `final-verified.json`, `99-cleanup.json` and their
fresh-site evidence under `fresh/`. Earlier results below predate the
catalogue change. S7 still needs the owner's decision.

#### Engineering results

The published baseline had no earlier-history link even though all
16 saves were present. We applied the local changes to that migrated
fixture without rerunning migration. Separately we upgraded a fresh
v1.5.95 fixture. Both sites matched all 1,979 runtime files in the
working tree. Keep this separate from the original nine-save exercise.

| Check | Observed result |
| --- | --- |
| Five pages sharing A.jpg · 001 | A through E grouped 0, 1, 2, 0 and 3 earlier saves. C used a template. E also kept Sibling.png · 001 separate. |
| Keyboard controls on each site | 24 individual views and eight comparisons matched the expected text on the five pages, a slide and PDF pages 1 and 3. Browsing left the slots unchanged. |
| Other routes | File pages and Special:Slides included unreferenced media. C.png displayed the turquoise original after replacement. The File comparison had no Restore destination. Unrelated page and File controls had no empty link. |
| Restore then Undo on the fresh upgrade | Page E went 28 → 38 → 39, Slide owner 31 → 40 → 41 and Manual 33 → 42 → 43. Each Restore had the reviewed parent and confirming editor. Cancel and duplicate submissions created no revisions. Undo matched both original slots. Page A retained independent revision 37. |
| PDF completeness | At page 3's first save, page 1 had reached save 3. The preview and result used those two versions. Page 2 stayed blank. The earlier page 1 saves without evidence for page 3 had no Restore. |
| Access and conflicts | The installed-site replay refused a mixed comparison, wrong destination, hidden upload, missing access, invalid token and access lost after preview. A stale confirmation against 26 preserved 44. Anonymous viewing had no Restore. |
| Native edge cases | A missing or tied creation date stayed grouped. The named-slide collision resolved to the original ID. Missing PDF members, gaps, no-op restores and hidden migration revisions were refused. |

Each site kept all 16 original shared saves and all 17 main slots.
The only lasting layer changes before cleanup were the two deliberate
independent edits. Both disposable sites were removed. The two
`99-cleanup.json` records confirm removal of the synthetic accounts,
schemas and files and unchanged shared site metadata.

The owner review is in `tmp/shared-s7/Review.html` in the candidate
checkout. Check `final-results.json`, `permission-results.json`,
`stale2-results.json` and `clean-results.json` there. The fresh run is
under `fresh/` with `stage-results.json`, `matrix-results.json`,
`stand2-results.json` and `recover-results.json`. The two runtime
manifests are `staged-1797392014.json` and
`fresh/staged-1797392084.json`. These local results do not qualify a
published build. Repeat the upgrade, backup recovery and screen review
on the release candidate before closing S7.

#### Repeat on the release build

Exercise the [revised brief](PRE_MIGRATION_HISTORY_BEHAVIOUR_BRIEF.md)
with ordinary accounts on the synthetic localhost:8080 fixture.
Keep Cargo and Page Forms absent. Start at **View history**. A direct
API read or an old screenshot cannot establish that the route works.

#### Set up the five pages

Use a separate fixture alongside the original nine-save S7 baseline.
Save three visibly distinct versions of **001** on **A.jpg**. Give
the pages distinct creation times and use the same set at migration.
Include one template embed. Record the page IDs, original timestamps,
upload identity, text and layer slots, legacy IDs and migration
revision IDs. Retain the standard S7 counts separately.

| Page | Setup relative to saves 1, 2 and 3 | Expected expanded history |
| --- | --- | --- |
| A | Created before save 1 | All three saves labelled as shared. |
| B | Created between saves 1 and 2 | One inherited entry for 1, then shared saves 2 and 3. |
| C | Created between saves 2 and 3 | One inherited entry for 1 and 2, then shared save 3. |
| D | Created before save 1, first uses the set after save 3 | All three as shared. No claim that D displayed them then. |
| E | Created after save 3 | One inherited entry. Open it to reach all three versions. |

Each page keeps its one migration revision. No shared save acquires
a native page revision, page author attribution or older Undo action.
Check a missing creation record and a timestamp tie. Keep the
uncertain history grouped without fabricating dates. Also check a
renamed set and an unrelated file using the same label.

#### Prove the actions

1. From each page, open the three versions by keyboard. Compare
   versions 1 and 3. Check the exact text and original upload on both
   sides. Repeat with a shared slide and a PDF. Confirm the File
   and Special:Slides routes work even without a referring article.
   Include the original archived C.png and its different replacement.
   Viewing, comparing and cancelling must leave every slot unchanged.
2. Edit Page A independently. On Page E preview Restore of version 1.
   Verify the parent, set, destination and version. Cancel once.
   Confirm once and verify exactly one child of E's reviewed revision
   under the confirming editor. Only the chosen set changes. Check
   A through D, the File page, all original saves, unrelated sets and
   main text byte for byte. Undo the new edit on E and verify its
   earlier state. Repeat for a slide and a verified complete PDF set,
   including marked pages 1 and 3 and blank page 2.
3. Check an intervening edit, duplicate submission, missing rights,
   revoked source access on either side of Compare, hidden upload,
   incompatible media, ambiguous owner and incomplete PDF history.
   Require no unintended write or metadata disclosure. Preserve all
   existing controls. Repeat on an already migrated installation
   and confirm a clean installation shows no empty history controls.
4. Save screen captures, revision counts, identity and slot comparisons
   and cleanup evidence. Obtain owner review of the grouped history,
   comparison, confirmation and resulting Undo before S7 sign-off.

### M4.4 rehearsal on efa3da5d

**December 15 · OPS-1, HIST-8, DATA-1, CARGO-4.** Local engineering
checks passed. Owner acceptance is separate. A disposable MySQL
installation with neither optional extension matched 2,156 files
from v1.5.95 and 3,048 from the candidate. A namespace refusal
preceded enabling the synthetic Main, File and Template namespaces.
The interrupted migration resumed. Repetition left 15 surfaces on
10 owners without duplicates. The original uploads, the archived
pin, the PDF bytes and all nine legacy versions were verified. The
earlier versions were checked through the API. The legacy history
controls were outside this run.

The legacy view repeated the page 1 note on all three PDF pages.
The candidate displayed notes 1 and 3 and kept page 2 blank, inline
and full size. A rollback reproduced the legacy display. Eight search
checks and eight normal-reader screens passed. Undo protected the
newer image and slide edits. Two separate recovery checks matched
11 pages, nine saves and four uploads. Cleanup removed the three
isolated schemas, the temporary account and fixture paths. See
`tmp/m44-s7-qual/Review.html` and `99-cleanup.json`.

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

### December 15 · S7 replay on f8aeb96a

**OPS-1, HIST-8, DATA-1, SRCH-1/2, TYPES-4, CARGO-4.** Engineering
replay passed on a new synthetic localhost:8080 site with MySQL 8.4.6,
MediaWiki 1.45.3 and no Cargo. The owner still needs to review the
visible difference and the supported upgrade scope. Use the comparison
in `tmp/m4-qual-f8aeb96a/Review.html`. The fixture was removed.
Use a fresh fixture for any hands-on acceptance session.

1. Start from v1.5.95 (`ae15bcfa`) with the fixture below. Capture each
   occurrence in article order using a normal reader login. Save raw HTML
   before decoding, visible canvas text, full-size screens and source
   hashes. Repeat under the same account after migration and rollback.
2. Read the migration preview even when the command exits zero.
   The direct embed on `Template:S7 frame` was outside enabled owner
   namespaces. The unscoped commit refused with exit 1 and the baseline
   comparison matched. For this synthetic case only, owner namespaces
   were set to Main, File and Template. Repeat the preview. Expect an
   extra copy on the template itself as well as the consumer. Do not
   automatically broaden another wiki's namespace policy.
3. Stopping before the second File publication left only A changed.
   A new run completed and a repeat created no duplicate revisions.
   Compare all nine earlier payloads and both uploads of C. The old
   set stayed on its original upload. Fifteen surfaces on ten owners
   matched, including the unused slide. The earlier 14 on nine result
   predates the namespace safeguard. All eight search controls passed.
4. Migration Undo restored main content and removed the unused slide
   page. Replaying recovered the same slots. Edits 45 and 46 descended
   from image 39 and slide 41. Both scoped undos returned exit 0 **and**
   reported `edited-since-migration`. Check that message and the
   unchanged content of both newer edits, peers and File page.
5. The reader opened the current, historical and independent image and
   slide, the template consumer and unused slide. All eight screens
   matched. The same login retrieved all nine exact legacy versions
   through the API and the archived upload by hash. This does not
   establish the older version controls in the UI.
6. The restored database and media matched the original backup manifest,
   including all four uploads, original revisions and legacy rows. The
   same reader reproduced the original display. Both code trees matched
   their respective Git archives. Cleanup verified the isolated account,
   schema and paths absent and unchanged shared site metadata.

| Occurrence | v1.5.95 before and after rollback | Candidate |
| --- | --- | --- |
| First five images | Anatomy twice, current label, two plain images | Same |
| PDF page 1 | Page 1 note | Page 1 note |
| PDF page 2 | Page 1 note | Plain source |
| PDF page 3 | Page 1 note | Page 3 note |

All three comparisons agreed inline and full size. Both builds read the
same PDF (SHA-1 `163d92ae2ed999f907366f4723feea20437b9d1c`).
The candidate follows the saved assignments. Keep those assignments
intact. Record the owner's decision about the visible difference. The
first candidate probe counted only three remaining image elements
because five placements used canvases. The final comparator checked all
eight displayed placements, including the five canvases. The first
probe is retained separately. This is qualification evidence only.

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

**Earlier replay instructions for 538d4561.** The December 15 comparison above covers the engineering steps. For hands-on owner review the administrator prepares a fresh isolated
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
