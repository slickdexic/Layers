# Layers 2.0 trial notes and installation

> **Historical M4 instructions.** For [issue #69](https://github.com/slickdexic/Layers/issues/69),
> use the [M6 diagram test](TEST_DIAGRAM_LINKS.md) on a new wiki.
> The older checkout below predates clickable layer links.

**December 19, 2026 · M4 · OPS-1/2/3, HIST-4/8, FEAT-9, CARGO-4, UI-3.**
The [verified checkpoint](https://github.com/slickdexic/Layers/commit/551642f01ab15c5917f8568ef382411bd1cc8712)
is for synthetic testing. A stable 2.0 tag, release archive and owner
acceptance are pending. The manifest still says **1.8.3**. Check the
commit hash. The separate owner review sites stay at `97b28f45`.

The [performance update](PAGE_HISTORY_PERFORMANCE.md#december-17--reader-and-complex-slide-follow-up)
reduces the reader download and defers offscreen slide paint. Embedded
images still use the existing format.

**Build check.** The commands below select this dated trial.
If you already have a complete candidate archive, verify its SHA-256
against the matching build record and skip the Git checkout. An archive
may include notes for an earlier trial. Never use those instructions to
switch a newer installation back to an older commit.

## What to try

- Reopen a draft on an existing layer set. Check the preview and select
  **Recover changes**. With two edits to one layer, use **Review changes**
  and choose a version for each difference. **Apply choices** returns to
  the editor for inspection. Choose **Save** to publish. With changes to
  separate layers, verify that one Save preserves both edits.
- Use **Insert Field** to choose an available page value for a text layer
  on an image, slide or PDF. Format the displayed text in Layers. Edit
  the value in the page or form that supplies it. See the
  [field example](WIKITEXT_USAGE.md#insert-a-page-field-in-text-v20-candidate).
- Save a multi-page PDF and check the one history summary, parent PDF
  and single Undo action. Verify that Auto-number continues across page
  turns. A template can expose Edit before the first Save on an unlinked
  PDF. Check that an unmarked backup remains plain.
- From page history, compare earlier shared versions. Restore to one
  owner and check that other pages using the same source are unchanged.
  Search for current slide text without Cargo.
- With optional extensions installed, preview repeated Page Forms rows
  and check selections on repeated Cargo gallery cards. Ordinary
  `#cargo_store` and `#layers_fields` remain available where configured.
  Shared report publication through `#layers_cargo_store` is on hold.
  This M4 snapshot predates the M5 link feature.

## Choose the right path before changing files

| Starting point | Action |
| --- | --- |
| New wiki with no previous Layers installation | Skip the old-site inventory. Install, then complete the unscoped migration even on an empty wiki. |
| Existing installation | Restrict access, pause edits and jobs, back up matching code, configuration, databases, original uploads and archives, and verify restoration. Perform the [shared report check](SHARED_REPORT_UPGRADE.md) on the old installation before replacing files. |
| Prior or uncertain shared Layers report use | Stop. Keep the old installation and protect stored rows and cached results. Do not remove a declaration or clear data to pass the check. |
| Existing, cleared for upgrade and already migrated | Record the completion flag before updating. Review previous copies against backups for missing template, gallery or PDF uses. Run maintenance below. Skip the migration if completion is still true. Investigate any unexpected flag change before proceeding. |
| Existing, cleared and still using shared sets | Rehearse from a verified backup. Review every proposed owner, source and refusal in the migration preview. Resolve outstanding cases before committing. |

The old-site check requires manual review. Its first nonzero exit is
expected. Only after reviewing prior use and caches can an operator use
`--confirm-no-prior-reports`. Require exit zero and
`no-report-use-identified`. A disabled Cargo installation alone proves
nothing about prior publication. The owner's local test-only exception
does not transfer to another wiki.

## Install and verify the exact trial

Use a supported MediaWiki installation meeting the **1.44** minimum,
its supported PHP/database versions and writable upload, thumbnail and
temporary storage. PDF sites need PdfHandler and working native PDF
thumbnails. Neither Cargo nor Page Forms is required. Run from the
MediaWiki root. For an existing site, stage separately and deploy a
complete matching tree following the [upgrade procedure](UPGRADING.md).
Do not clone over an existing extension directory.

For a **new** checkout only, from the MediaWiki root run these commands.

```sh
git clone --no-checkout https://github.com/slickdexic/Layers.git extensions/Layers
git -C extensions/Layers checkout --detach 551642f01ab15c5917f8568ef382411bd1cc8712
git -C extensions/Layers rev-parse HEAD
```

Keep private files and Git metadata inaccessible to web clients.
The extension includes its runtime assets. Load Layers once in
`LocalSettings.php` and preserve existing rights and configuration.

```php
wfLoadExtension( 'Layers' );
```

Confirm the intended owner namespaces in `$wgLayersPageDrawingNamespaces`,
including File for a full legacy migration. Confirm ordinary page edit
permissions and `editlayers` for the test editor. Verify the configured
media handlers before interpreting missing thumbnails as a Layers error.

## Maintenance and recovery

Keep public access restricted while maintenance runs. Stop on a failed
command. Use the wiki's PHP environment and maintenance account.

```sh
php maintenance/run.php update
php maintenance/run.php refreshLinks
php maintenance/run.php runJobs
```

Check `api.php?action=query&meta=siteinfo&siprop=general&format=json&formatversion=2`.
For a new or unmigrated installation, run the preview without arguments.

```sh
php extensions/Layers/maintenance/migrateLayersToPageHistory.php
```

Review the [migration plan and gallery examples](UPGRADING.md#3-review-and-apply).
After a satisfactory preview, apply the complete plan.

```sh
php extensions/Layers/maintenance/migrateLayersToPageHistory.php --commit
```

For **every** path require `query.general.layerspagehistorymigrated` to
be true. Run the full index cleanup with search updates enabled, then
drain jobs and verify that the queue is empty.

```sh
php extensions/Layers/maintenance/reindexPageDrawings.php
php maintenance/run.php runJobs
```

Check Special:Version and the exact build, current and obsolete search
terms, each media type, old uploads, page history, read access and an
independent sibling owner. Preserve the backup. On interruption, review
completed copies and preview again before resuming. For rollback, read
[recovery](UPGRADING.md#5-recovery) before using Undo. A successful
process exit can include skipped targets. Recheck the completion flag,
preserve newer edits and keep access restricted until content and index
state agree. Full recovery requires the matching backup.

## Release status

The [hosted build](https://github.com/slickdexic/Layers/actions/runs/50518585672)
and [native workflow](https://github.com/slickdexic/Layers/actions/runs/50518585656)
passed on this checkpoint. Check [known limits](KNOWN_ISSUES.md) and
[release checks](RELEASE_CHECKS.md) before proposing a release. Repeat
the gates for the eventual release commit, its archive and its actual
upgrade path. No remote production testing is part of this trial.
