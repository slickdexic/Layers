# Upgrading layer sets to page revision history

## December 31 · Verified full 1.5.x migrations on supported cores

**OPS-1, DATA-1/3, HIST-6/8, SEC-2/6, CARGO-4.** The [dynamic template and full migration qualification](V2_DYNAMIC_TEMPLATE_AND_FULL_MIGRATION_2026_12_31.md) rehearses the exact released 1.5.0 image-only legacy schema and richer 1.5.95 image/PDF/slide history on MediaWiki 1.46.6 and 1.47.2 with MySQL. Both routes use the normal registered schema updater, links refresh, reviewed full migration preview/commit, repeat, native search reindex and the documented backup/recovery procedure. The preflight also checks excluded namespaces when Layers selector metadata is missing. Review and retain the original database and uploads, compare each saved revision and source, and follow the shared report inventory hold before proceeding on a real wiki. The actual synthetic tests qualify these starting versions and fixtures; site-specific data, other starting versions and database backends still require their own rehearsal.

## December 31 · Verified already-migrated 1.8.5 upgrade on supported cores

**OPS-1, DATA-1/3, HIST-6/8, SEC-2/6, CARGO-4.** The [supported-version qualification](V2_TEMPLATE_EXPANSION_AND_SUPPORTED_UPGRADE_2026_12_31.md) rehearses the actual released 1.8.5 code and the new 2.0 candidate on MediaWiki 1.47.2 and 1.46.6 with PHP 8.3.38 and MySQL 8.4.6. Each rehearsal started with exact released-code synthetic data whose page-history state was already completed. The registered updater preserved existing history, slots, source files and retained legacy rows and repaired the known obsolete 40-byte identifier CHECK and missing prefixed-table checks. The repeated updater was safe. Existing non-identifier safety ceilings and site-specific checks are retained, so a site that deliberately raised its PHP limits should review existing database constraints during its rehearsal. The supported 48-byte foreign identifier now fits the known legacy CHECK. Use the [shared report hold](SHARED_REPORT_UPGRADE.md) first, protect matching code/configuration, database and current/archive uploads, run normal MediaWiki update, confirm previously completed migration stays complete, refresh links, reindex search and drain jobs. The separate full earlier-release rehearsals above record actual 1.5.0 and 1.5.95 legacy conversion scope. A fresh 1.5.x migration applies the ordinary procedure below, with a site-specific rehearsal on a supported core. The synthetic setup and actual upgrade checks do not qualify affected shared-report installs, every older release, every backend or an automatic content restore.

## Existing migration procedure

**Wiki image trial · FEAT-3c, DATA-4/5.** Keep the new writer disabled
outside isolated qualification. The file page ID, upload timestamp and
hash must survive together. Back up the database, original uploads,
archived uploads and matching extension before testing. Older clients
can omit a reference. Never mix writers or downgrade code alone after
reference writes. Rehearse a consistent restore and verify both current
and earlier revisions before reopening. See the
[qualification steps](WIKI_IMAGE_REFERENCE_PLAN.md).

**2.0 trial · CARGO-1/3/4, SEC-2, OPS-1.** Check the [shared report hold](SHARED_REPORT_UPGRADE.md) before deploying files. Both report projections remain testable. The trial publishes neither to Cargo. Earlier writer results below apply only to the named builds.

For **5d246bbd**, follow the [trial decision table](RELEASE_NOTES_2_0_TRIAL.md#choose-the-right-path-before-changing-files)
first. An existing installation with verified global completion retains
its page history. After the old-site checks, update, refresh links and
drain jobs. Confirm completion stayed true, then go directly to
[search cleanup](#4-clean-search-and-validate-before-reopening).
Check for omissions from earlier migrations against backups. Do not rerun
content migration as routine maintenance.

The [1.8 ledger](RELEASE_1_8_ACCEPTANCE.md) records the earlier release.
This procedure advances [OPS-1](PROJECT_CHARTER.md). Docker is used for
local testing only.

Migration copies legacy shared layer sets into their owning pages' native
`layers` revision slots. It retains the `layer_sets` rows for historical reads
and recovery. Each owner then has an independent copy. Equal names on different
files are valid. A whole PDF keeps one name across its internal pages:
`layerset=ABC` names the layer set and `page=2` selects its second PDF page.

Author-facing references contain names without owner IDs. Existing references
that already select the same local set retain their bytes. A legacy
`layerset=on` reference to a set other than Default becomes that set's name;
the Default shortcut can remain unchanged. Multiple old sets of one slide use
the approved names `<slide> (<set>)` when separate slide names are needed.

## Starting version and prerequisites

**The documented full rehearsals now begin at released Layers 1.5.0 for image histories and 1.5.95 for the richer image/PDF/slide scenario.** Both were rehearsed on the supported MediaWiki 1.46.6 and 1.47.2 cores with MySQL. The earlier 1.44.6 / MySQL 1.5.95-to-1.8 rehearsal is additional historical evidence. These starting points are qualified by the actual rehearsals. The extension still uses its existing runtime version requirements. The full migration operator procedure still requires an actual site-specific rehearsal before upgrading.

The native schema updater also passes isolated tests using released layouts
from **0.8.2, 1.0.0, 1.3.0 and 1.5.0**. Those tests preserve a representative
legacy payload and pass reruns. The full 1.5.0 image-history rehearsal above adds application migration evidence for that released version. For an earlier installation, rehearse its actual data
on a copy before choosing a direct or staged route. An intermediate 1.5.95 hop
is not established as technically necessary, and a blind staged upgrade is not
a substitute for that rehearsal. See [test coverage](UPGRADE_PATH_ACCEPTANCE.md).

A new installation needs no previous Layers version. It still runs the updater
and the unscoped migration completion step below, even when there is no legacy
data to copy. Verify the package and its exact commit before checking
`Special:Version`. Tag `v1.8` reported 1.8.0. The M4 test checkpoint
`97b28f45` reports 1.8.3, as does tag `v1.83`. The version number alone
cannot identify this test build. For M4, see the separate
[1.5.95 rehearsal](UPGRADE_PATH_ACCEPTANCE.md#original-nine-save-rehearsal-after-the-catalogue-repair).
Keep testing on synthetic local data.

| Requirement | What to prepare |
| --- | --- |
| MediaWiki | **1.44 or newer**, with the PHP/database versions supported by that core release. The separate Layers builds for older MediaWiki are not this candidate. Upgrade core separately if needed, following its supported upgrade path. |
| Layers package | One reviewed candidate containing matching PHP, JavaScript, registration, translations and committed assets. Runtime installation does not require Node.js or the extension's development-only Composer packages. |
| Maintenance access | PHP command-line access, or a hosting operator who can run the maintenance steps. The browser updater alone cannot perform the Layers content migration. |
| Database access | Normal MediaWiki schema-update privileges for the updater, and normal page-publication access for migration. Do not use a SELECT-only recovery-test account for an upgrade. |
| Media | Existing uploads and retained file versions; normal image/PDF handlers and their configured programs. PDF sites need MediaWiki's PDF Handler and its native prerequisites. |
| Writable storage | The web-server user's normal upload/thumbnail, cache and temporary storage. Private source capture and regenerated media must work; preserve existing access controls. |
| Configuration | Keep `wfLoadExtension( 'Layers' );`, review enabled owner namespaces, and preserve site-specific rights/settings. No new Docker, worker, Node.js or host service is required. |
| Recovery | A verified consistent database/upload/configuration backup and matching old code/software, retained through acceptance. GitHub preserves extension code; it does not preserve a wiki's database, uploaded versions or private settings. |

The full upgrade rehearsal currently qualifies MySQL. Do not infer a complete
MariaDB or SQLite upgrade from schema-unit coverage or a fresh SQLite install.
Retain each database's actual rehearsal result with the site's upgrade record.

## Is `mw-config` enough?

**No.** `/mw-config/index.php` is MediaWiki's browser **schema updater**. Its
command-line alternative is `php maintenance/run.php update`; use either route
for schema updates, not both as a mandatory sequence. Both use extension schema
hooks. See MediaWiki's [updater instructions](https://www.mediawiki.org/wiki/Manual:Update.php).

The schema updater also widens the MySQL legacy layer-set file-identifier
column when needed, retaining existing identifiers. This accommodates the
complete fallback identifier for foreign files. SQLite already uses unrestricted
text for this column.

On the maintained MediaWiki 1.44.6 / MySQL test wiki, the candidate updater
widened an existing `VARBINARY(32)` identifier column to `VARBINARY(48)` and a
second run succeeded. Data hashes for 24 checked content tables were unchanged,
and image, slide and PDF editors reopened afterward. This was a schema update
on an already-migrated test wiki; it does not replace the separate migration
rehearsal or prove every starting version and database combination.

Layers then requires separate **link discovery and page-history migration**:

1. Refresh links and process jobs while legacy shared-set discovery is active.
2. Run the Layers migration without `--commit`, inspect its plan and refusals.
3. Run the reviewed unscoped migration with `--commit`.
4. Clean the search index using the completed-migration procedure below.
5. Verify completion, retained content, search and native editing/history before
   reopening reader and editor access.

Neither the schema updater nor `refreshLinks`/`runJobs` records Layers migration
completion. There is no documented browser-only replacement for this content
migration; ask the hosting operator to run it if shell access is unavailable.
Do not insert the completion record by hand.

## 1. Prepare and rehearse

Use a copy of the actual wiki first. The full historical rehearsals cover first stable 1.5.0 image histories and richer 1.5.95 content on the supported MySQL cores above. The earlier 1.44.6 evidence remains available. Other 1.5.x releases and database combinations require a site-specific rehearsal. The candidate requires MediaWiki 1.44 or newer,
with that core release's PHP/database requirements. A separate older-core
branch is not interchangeable with this candidate.

A separate [intended-wiki recovery checkpoint](INTENDED_WIKI_RECOVERY_CHECKPOINT.md)
restored persistent data, retained uploads and matching captured Layers files on
MediaWiki 1.45.3 / MySQL 8.4.6. Its October 26 application follow-up also passes
native startup, representative image/slide/PDF reads and exact HTTP source
delivery, with persistent data unchanged. It uses reconstructed test settings;
it does not archive a site's private configuration or replace the complete
backup and rehearsal below. The source was already migrated, so a fresh legacy
transition is covered by the separate retained 1.5.95 rehearsal.

Before cutover:

1. Record the exact old and candidate Layers commits, MediaWiki/PHP/database
   versions, enabled owner namespaces and media-handler requirements.
2. Take a consistent database, uploads and configuration backup, and verify that
   you can restore it with the matching old code. Include retained legacy tables
   and uploaded file versions; XML export alone is not the complete rollback.
3. Rehearse the commands below on the copy. Review counts, refusals, native
   history and complete image/slide/PDF contents before proceeding on the wiki.
4. Schedule a maintenance window that blocks ordinary reader and editor access,
   including the search page and APIs, using the site's normal access controls.
   An edit-only freeze or `$wgReadOnly` is insufficient: either leaves search
   readable. Keep operator access for the migration account/process, which must
   still be allowed to publish page revisions. Drain requests and background
   work running old extension code before installing the candidate. Restart
   existing job runners on the candidate through normal site procedures.
   Keep editors from continuing with a pre-cutover session.

The owner-approved [search boundary](RELEASE_1_8_MIGRATED_SEARCH_BOUNDARY.md)
requires migration and search-index cleanup to finish before readers return.
Retained legacy rows are recovery data after migration, not an additional live
search source. Do not reopen an incomplete migration as a qualified v1.8
installation. This also applies to a fresh installation's empty migration.

Do not run cleanup of legacy rows, upload archives, private PDF sources or local
drafts as part of the upgrade. Migration retains data deliberately.

## 2. Back up and update

Back up the database, uploads and `LocalSettings.php`. Record the old Layers
commit, MediaWiki version and database type. Retain the backups through acceptance.
The old 1.5.95 fresh table definitions use MySQL syntax; a fresh SQLite install of
that release does not establish a valid MySQL upgrade test.

Install the reviewed extension candidate through the site's normal deployment
process. Keep `wfLoadExtension( 'Layers' );` in configuration. Review
`LayersPageDrawingNamespaces` in the
[configuration reference](../wiki/Configuration-Reference.md): only enabled
owner namespaces can receive layer sets. A template need not own layer sets
for ordinary pages transcluding it to receive their own copies.

Deploy matching PHP, JavaScript and committed assets from that one candidate.
Follow the site's normal opcode/ResourceLoader cache deployment procedure;
do not mix an older branch's PHP with newer client files. No new Docker, Node.js
or host-service runtime is required.

From the MediaWiki root, as the web server user, run the preferred schema route:

```sh
php maintenance/run.php update
```

Alternatively, run the browser updater at `/mw-config/index.php`, using the
site's upgrade key if requested. Complete its database-update step and retain
the result. Keep the existing private configuration; do not replace it with a
fresh-install settings file. The web wizard itself is separate from Layers'
content migration. The tested full Layers rehearsal used the CLI route; the
new historical-schema tests exercise the native updater engine, not the wizard UI.

After **either** schema-update route, continue from the MediaWiki root:

```sh
php maintenance/run.php refreshLinks
php maintenance/run.php runJobs
```

Keep uploads, thumbnails, cache and temporary directories writable by that user.
Images and PDFs retain their existing media-handler prerequisites. Refresh links
**before** migration completion, while discovery still records shared sets shown
through templates and galleries.

The updater may add/backfill legacy fields, normalize legacy file-name keys,
replace indexes and remove the unused `layer_assets`/`layer_set_usage`
bookkeeping tables. It does not delete uploaded media or migrate layer sets
into page revisions. Do not perform these SQL changes manually. Keep the backup
because expected legacy metadata normalization can change stored key fields even
when payload bytes are preserved.

## 3. Review and apply

```sh
php extensions/Layers/maintenance/migrateLayersToPageHistory.php
```

Without `--commit`, the command publishes nothing. Review all planned file-page
sets, copies for pages showing shared sets/slides, and pages for unembedded slides.
Do not apply a plan with unexplained missing copies or refusals. Reasons include
missing/foreign files, older file versions, unsupported content, limits, pinned
legacy revisions, unsafe source syntax, disabled namespaces and occupied titles.
Preserve the old state for review; do not discard fields or rename sets to force
the migration through.

**Check the File namespace as well as the pages displaying layers.**
The default namespace setting includes `NS_FILE`. A custom list such as
`[ NS_MAIN ]` can admit the article but exclude the File pages the migration
needs first. The [File dependency check](MIGRATION_FILE_NAMESPACE_BEHAVIOUR_BRIEF.md)
lists the displaying page and each required File page in preview. A
full commit stops before writing if any required File page is blocked
by this policy. A second check protects the final switch. If it stops
there, keep the edit freeze and review the partial work before retrying.
The command never changes your configuration.

On builds through `109e0e2b`, completion could still be recorded despite
missing image and PDF copies. Check the exact code before deployment.

### Plain gallery cards

Check the original page in a browser before previewing migration. A card
can contain hidden data even when the viewer never starts. That card
needs no copy. If another embed activates the viewer and the card shows
a note, verify the same file, layer set and PDF page after migration.

If preview names an unsafe page, check for a plain card beside a named
card for the same file. With only one local set, both cards could show
the note. Even a blank page of the same PDF could gain a viewer. If
that card should stay plain, have the author explicitly select
`layerset=off` on that occurrence, review the result and repeat preview.
Check template and Cargo output at its source. The migration never
makes this editorial choice. If verification fails at the final check,
keep edits frozen and review completed copies before retry or Undo.
Earlier migrations are unchanged. Compare affected pages with the
backup before considering any correction.

**Check long SOPs and PDF pages.** Builds through `4f636657` could miss
a template reference beyond the 50 retained for search or look for
the wrong PDF page. The [template migration check](MIGRATION_TEMPLATE_COPIES_BEHAVIOUR_BRIEF.md)
expands the page afresh. Search still keeps 50 references. Check the
first and last rows against the original instructions, including an SOP
with a blank cover and a note on PDF page 2. One copy of the set includes
its other annotated pages. An empty selection needs no copy.

A full run checks before the first edit and again before switching to
page ownership. Incomplete expansion, including more than 1,000 distinct
indirect references on one page, can stop the run. On MediaWiki 1.44 a
parser warning can also stop verification because its type may be unavailable.
Unselected gallery cards and named selections with no saved data
also count towards the discovery limit. The storage limit is 100 entries per owner, including existing entries and
each annotated PDF page. Other document limits still apply.

If the command names an unsafe page, keep edits paused. Review its
expanded templates, parser warnings and required copies. Resolve the
cause, refresh links and drain jobs, then preview again. A late stop
leaves shared lookup active. Compare any completed revisions before
retrying or previewing Undo. Never discard notes just to fit a limit.
On a wiki that already switched, compare suspected omissions with the
backup and review subsequent edits separately. Installing this fix
does not backfill copies or rewrite history.

Stop before committing if the preview lists `namespace-not-enabled` on
a required File page or `file-not-migrated` for a shared layer set.
Review the ownership policy with the administrator. If appropriate, include
`NS_FILE` alongside the enabled article namespaces, then repeat the preview.
Verify each expected image, every annotated PDF page and the slide separately.
If completion was already recorded, keep the edit freeze and backups. Review
the actual revisions and the Undo preview before deciding how to recover.
Changing the setting alone cannot create the missing copies.

**Check pages outside enabled owner namespaces before committing.**
The [namespace safeguard](MIGRATION_NAMESPACE_BEHAVIOUR_BRIEF.md) in the
2.0 candidate lists recorded references in the preview. It refuses an
unscoped commit before writing and checks again before changing lookup.
If a new reference blocks completion, keep the freeze, review the listed
pages and rerun the preview after correction. Earlier scoped or partial
writes remain. Verify their histories. An empty list alone cannot prove
the index is complete. Keep the indexing checks and inspect the embeds.

On older builds without this safeguard, the following risk applies.
A page marked `namespace-not-enabled` can keep its original revision
and still lose visible annotations when the full migration changes how
the wiki interprets bare names. Record each affected title and its current
display. Check custom namespaces, templates viewed directly and pages
that use those templates. The transcluding page can succeed while the
template's own display changes. Inspect the actual text or shapes even
when the thumbnail looks almost identical.

In the synthetic rehearsal the default scope skipped Project and
Template. Enabling the four affected owner namespaces on a separate
fixture (Main, Project, File and Template) preserved all three displays
and a repeat added no revisions. This records one tested configuration.
Choose namespaces according to the individual wiki's ownership policy.

Stop before the full commit if any affected page needs a copy it cannot
receive. Review the owner namespaces with the site administrator. Rehearse
the intended configuration on the isolated test wiki, rerun the preview,
then verify every affected page and its history after rehearsal. Avoid
blanket namespace changes. If the switch has already happened, preserve
the backup and evidence and rehearse recovery before further changes.

Use `--file=<filename>` without `File:`, `--page=<wiki-page-title>` or
`--slide=<slide-name>` for a bounded inspection. Scoped runs do not record global
completion. Apply the reviewed full plan with:

```sh
php extensions/Layers/maintenance/migrateLayersToPageHistory.php --commit
```

The native account `Layers migration` makes bot edits tagged `layers-migration`;
`--user=<account>` selects another authorized actor. Failed publication or unsafe
author-facing output prevents completion. An unscoped successful run records
`layers-page-history-migration` in `updatelog` and purges discovered owner pages.
Confirm `meta=siteinfo` reports `layerspagehistorymigrated: true`.

For example, read this API URL on the wiki, authenticating if it is private:

```text
api.php?action=query&meta=siteinfo&siprop=general&format=json&formatversion=2
```

Check `query.general.layerspagehistorymigrated` is the boolean `true`. The
updater alone and scoped migration runs do not set this global completion flag.
A fresh installation with no legacy sets also runs the dry run and unscoped
`--commit` once; that records completion without adding content revisions.
Do not insert the completion record manually to skip a refused migration.

An unshown legacy slide with a historical layer-set name that cannot be represented
exactly under the current naming rules is refused as `invalid-layer-set-name`.
Its original rows are retained and the command cannot record global completion.
Review the affected names and source rows before retrying.

An unchanged template's legacy show-intent must still select the same Default
layer set after completion. If its old latest set has another name, migration
refuses that group as `template-latest-set` and blocks global completion. Review
the template and use an explicit layer-set name before retrying. Stored legacy
hints combine show-intent aliases, so this check deliberately refuses ambiguous
non-Default template hints rather than changing their displayed layers.

After completion, `layerset=ABC` selects the owner's ABC for that file;
`{{#Slide:ABC}}` selects the owner's slide. The deprecated `layerset=on` selects
Default. Legacy sets become read-only. Ordinary pages use the existing Edit
layers and View full size overlays, without a list of sets or owner/revision
captions. Use the editor's Import or Copy controls to copy from another page.

Check history, complete payloads, offscreen PDF members, source versions, geometry,
page text and independent owners. Exercise overlay entry, Save, owner return and
reopen. A rerun should recognize completed copies and add no duplicate revision.
If the process is interrupted, retain its output and run the same reviewed plan
again. Already completed, unchanged copies are recognized. Investigate edited
targets or new refusals rather than forcing them through.

### Check earlier shared versions

On a migrated page choose **View history**, then **Show earlier layer
history** beside the migration edit. Open **View shared versions** if
the saves are grouped. Check the parent and layer set, then select
two versions in that set and choose **Compare**. Verify the original
upload and saved text. Repeat on a page that inherited the same set.
No extra migration or preparation of individual files is needed.

In a rehearsal, preview **Restore** on one page. Confirm only after
checking the destination. This adds one revision to that page. Check
normal Undo and the unchanged sibling page. A PDF needs a complete
history of the marked pages for the selected save. Never fill a gap
with the current upload. File pages and **Special:Slides** also offer
**Versions before migration** for retained sources without a destination.
Keep the original layer set rows and uploads in backups. See the
[S7 checks](UPGRADE_PATH_ACCEPTANCE.md#shared-history-acceptance).

## 4. Clean search and validate before reopening

Keep the reader/editor restriction in place. Confirm the completion flag above
is true, and ensure `$wgDisableSearchUpdate` is false in the configuration used
by maintenance. Run from the MediaWiki root:

```sh
php extensions/Layers/maintenance/reindexPageDrawings.php
```

After migration this command scans **every current page**, in bounded batches,
and replaces its indexed text with ordinary main-slot text plus the current
owner's layer text. The full scan removes stale legacy terms even where a page
no longer has any Layers association. It preserves content revisions, original
layer-set rows and uploaded media. Before migration, the command's legacy mode
does not establish this cleanup guarantee; do not substitute a pre-migration
run. Core's `rebuildtextindex.php` alone indexes only the main slot and is not
a replacement for this step.

Require a successful exit and retain the output. Disabled search updates are
refused; an index-write failure aborts the command. On interruption or failure,
keep reader access blocked, resolve the cause and rerun the entire command.
Previously processed pages can be safely processed again. Do not clear the
migration flag or discard recovery rows to force completion. Drain candidate
search work and allow normal database replication to catch up before verifying
results on reader connections. A separately configured asynchronous search
backend also needs its own completed refresh and qualification; the native
database-search evidence does not certify an arbitrary backend.

Include a plain gallery with no new owner revision. Search for a word
unique to a note that was hidden on the old card. Until the full
reindex, old search entries can still point to this page. After cleanup,
only owners with that text should match. Check that a word from the
plain page's own wikitext still finds it.

Use known content from the rehearsal to check ordinary page text and current
image, slide and all PDF-member layer text in Special:Search, the search-list
API (including total hits), and generator search. Check obsolete terms unique
to removed legacy layers produce no results, counts or continuation. Do not
put secret production text into public test artifacts. Under approved policy A,
a readable page's own saved layer text remains searchable if its referenced
file is suppressed; media delivery still enforces source visibility.

| Check | Expected result |
| --- | --- |
| Migration output and completion | No unexplained refusal; unscoped completion is true. |
| Search cleanup | Post-migration command succeeded; ordinary/current layer text is found and obsolete legacy-only terms are absent from results, counts and continuation. No old-code indexing work remains. |
| Original sources | Retained legacy rows, uploads and older file versions remain available. |
| Owner identity | Equal names on different pages/files are independent. One PDF's pages share one visible layer-set name. |
| Main text and stored content | Expected references, complete layers, PDF siblings, source pins and geometry are preserved. No owner ID is introduced into author-facing references. |
| Editing | An authorized test Save creates one native owner-page revision; return, overlay reopen and draft/conflict behavior work. |
| History and output | Old-version viewing uses the old saved layers/source. Image/slide PNG and PDF, and complete PDF Download/Print preparation, include their layers. |
| Permissions | Read/edit denial, protection and visibility rules still apply. |
| Rerun | Unchanged completed copies add no duplicate content revision. |

Retain the command output, exact candidate commit and before/after checks with
the backup. Resume reader and editor access only after the site's acceptance checks pass.
Completion of migration is not a declaration that the release candidate has
passed all device, performance, security or owner acceptance.

## XML transfers and layer sets

MediaWiki XML exports include the Layers revision slot. A reference to a
wiki image identifies an upload on the source wiki. The same file page
ID can identify another image elsewhere. For recovery, restore the
matching database, uploaded files (including archived versions), code
and configuration together.

Layers blocks an incoming revision that contains layer data. It also
blocks a plain revision if importing it could overwrite layer sets on
the destination page. For a plain revision, choose a destination without
layer sets. An import can process earlier revisions or pages before
stopping. Check the import log and history before retrying.

Special:Import, the import API and `importDump` explain which condition
stopped the import. The API returns `import-unknownerror` and the reason
`layers-admission-unauthorized`. The command exits unsuccessfully.
Ordinary pages without layer data can still be transferred to ordinary
destinations. To reuse layers on another page of this wiki, use the
editor's **Import** control.

## 5. Recovery

The original database/upload/configuration backup is the complete rollback route.
The native migration also provides a narrower undo:

```sh
php extensions/Layers/maintenance/migrateLayersToPageHistory.php --undo
php extensions/Layers/maintenance/migrateLayersToPageHistory.php --undo --commit
```

Review the first command's plan before applying it. Undo restores unedited
migration targets and removes pages created solely by migration. A target edited
since migration is refused as `edited-since-migration`; newer work remains.
A missing or inconsistent predecessor is refused as `missing-migration-parent`.
A deleted-text or suppressed predecessor is refused as `hidden-migration-parent`;
if its visibility changes after planning, Undo refuses the publication as
`layers-revision-unavailable`. Undo checks the exact page, head and migration
revision chain before deleting a migration-created page. It refuses stale plans
as `layers-edit-conflict` and pages requiring multiple native deletion batches
as `layers-revision-save-failed`. Review the current page and its history before
retrying or using another administrator recovery procedure.
A successful process exit can include skipped targets. Read every
refusal before proceeding. Unscoped Undo clears the completion record
even if newer edits were skipped. Check the flag again and keep access
restricted. Scoped Undo leaves the record intact. Before
migrating again after unscoped undo, refresh links and run jobs again to restore
template/gallery discovery. Undo does not replace a backup or authorize
overwriting subsequent owner edits.

Before either undo or full rollback, restrict reader/editor access again and
drain in-flight indexing work. Unscoped undo restores legacy semantics, including
the known legacy search privacy gap; it does not qualify publicly served v1.8.
Review the restored code, data and index together before any reopening.

If a full rollback is needed, preserve any newer work first, stop editing and
restore the consistent backup with its matching code/configuration/uploads.
Rolling back only the extension files does not reverse migrated page revisions
or database changes. Rehearse recovery on the copy before using it on the wiki.
The updated editor may compact a large browser recovery draft after a storage
quota refusal. Older editor code cannot read that compact format: recover or
save those drafts with the updated editor before rolling back. Existing
uncompacted drafts remain supported.

RC2 includes the owner-approved IndexedDB fallback for
backups that cannot fit in localStorage even after compaction. Older versions
cannot discover those IndexedDB drafts. Before rollback, explicitly recover and
save them with the updated editor; preserve the browser profile and site data.
Use the same browser profile and wiki origin where the drafts were made. This
applies to builds that include the IndexedDB fallback.

New search features, Cargo and layer-object links remain later milestones.
Cleanup of the existing search index is a required part of this ownership
upgrade under the approved November 7 release boundary.

### Recovery after an earlier switch

**HIST-8, DATA-1, SRCH-1.** Work from an isolated restore. Keep the
pre-switch backup and a snapshot of the current wiki including its newer
edits and uploads. A second global run cannot establish what disappeared.

1. Inventory affected owners using the earlier render and the current
   wikitext. Include pages displaying a template, the template itself,
   direct embeds and plain controls. Record page and revision IDs, both
   slots, the original file revision and upload identity, the layer set
   and any later changes.
2. Confirm the affected namespace is intended to own layer sets. Enable
   only approved namespaces in the rehearsal. Capture the preview with
   `php extensions/Layers/maintenance/migrateLayersToPageHistory.php --page=CC:Direct`
   for each owner, substituting its exact title. Check the proposed source,
   destination and current parent against the inventory.
3. If they match, repeat that scoped command with `--commit`. Check the
   new revision and both slots before proceeding to the next owner.
   A later edit can remove the indexed reference even when the same
   template call remains on the page. **An empty preview is inconclusive.**
4. For a missing reference, verify the original shared source and exact
   revision independently. In the rehearsal, use the existing Copy
   confirmation only when it identifies the intended layer set and owner.
   Confirm **Copy to this page** and recheck the new parent. Stop if the
   source, destination, or route is ambiguous. Preserve the evidence for
   review. The rehearsal used a known Copy destination. It did not test
   discovering the route on an article without an editor entry point.
5. Compare the current visible annotations, file pin and both slots against
   the inventory. Verify unrelated owners, later edits and plain controls.
   Check for duplicate proposals before repeating any action. After search
   reindexing verify full-text results and open the matched owners.
   Recovery adds current revisions. Earlier revisions stay intact and
   their past display may still differ.

## Current-candidate migration check — October 25, 2026

This advances Milestone 1 / HIST-8 / HIST-9 / DATA-1 / OPS-1. The maintained
MediaWiki 1.44.6 / MySQL wiki directly mounted the reviewed `0220126` checkout.
The native migration command, page-copy migration component, pilot factory and
four associated regression files exactly match the final retained 1.5.95
upgrade rehearsal. That rehearsal's bare-name output, whole-PDF preservation,
template refusal and newer-edit/rerun results remain applicable within their
recorded scope. Later publication admission changes have the separate
[117-case native checkpoint](MILESTONE_1_HTTP_PRIVACY_ACCEPTANCE.md).

The current native command was exercised on the existing migrated synthetic
fixture, without resetting its database or installing another wiki:

- Dry run retained all 23 table/absence witnesses exactly.
- One unscoped `--commit` rerun added **zero revisions**; all 16 existing
  revisions, stored content, legacy rows, file records, activity and watchlist
  witnesses remained exact. Only `page_touched` changed during the expected
  native page-cache purge; other page fields were preserved.
- All 25 installed upload files, including existing generated files, remained
  byte-identical. No upload or configuration was replaced.
- A following `--undo` **dry run** left every witnessed table and page row exact.
  No undo, deletion or restore was applied. Completion stayed true.

This closes the current-command rerun and rollback-planning check. It does not
claim a second fresh 1.5.x upgrade or a complete application restore. Existing
owner-qualified fixture revisions were preserved, not rewritten to make a new
bare-output result. The [application read-restoration follow-up](INTENDED_WIKI_RECOVERY_CHECKPOINT.md#application-level-restore--october-26-2026)
now passes in its recorded scope; site-specific configuration preservation,
final-artifact reconciliation and pilot-data review remain. Main-wiki configuration was not copied;
no additional wiki, container, database clone or port was created.
