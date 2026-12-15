# Shared Layers reports in the 2.0 trial

**December 14 · Owner-approved local trial · CARGO-1/3/4, SEC-2, OPS-1.**

## Which wikis are affected?

The trial holds publication through `#layers_cargo_store` in both surface
and `_rows=layers` modes. Stock Cargo has no verified way for Layers to
control every subsequent reader and revoke older results. There is no
switch to bypass the hold. Existing definitions remain recognizable.
Do not install this build over a wiki using these reports.

Native editing, history, search, Print and Download need no Cargo.
An SOP can still use ordinary `#cargo_store`, show an existing value
through `#layers_fields` and select a layer set on a gallery card.
None of these requires a Layers reporting table.

On a fresh installation with Cargo, using one or both reporting modes
adds a single MediaWiki preview warning.

> Shared Layers reporting is unavailable on this wiki. Saving this page still keeps its layers in page history.

A normal article has no added message. Save preserves the page and its
layers. Shared tables receive no Layers rows on Save or population. A query
may still return ordinary Cargo data. Without Cargo the optional function
remains unregistered. Do not add reporting calls to Cargo-free pages.

## Before changing an existing installation

**Check the old installation first.** A disabled writer cannot retract old
data. An update, Save or rebuild could leave stale rows or remove data that
is still needed. There is no automatic transition. This standalone command
is a release check, not a guard that runs when files are copied.

1. Use an isolated synthetic installation for qualification. Keep the
   original code and configuration in place. Halt concurrent edits, jobs
   and rebuilds during the inventory. Back up matching code, configuration,
   media, wiki and Cargo databases. Keep backups out of served paths.
2. Take only `maintenance/checkLayersSharedReports.php` from this candidate
   into a separate staging directory. Use the old wiki's PHP environment
   and configuration. The command reads the primary and can be expensive
   on large wikis. The JSON contains administrative IDs and table names.
   Store it privately. Never post it as an upstream report.

```sh
MW_INSTALL_PATH=/path/to/old/wiki php /staged/checkLayersSharedReports.php --conf /path/to/old/wiki/LocalSettings.php
```

3. The first run requires review and exits nonzero. Check store page IDs,
   declarations, both active and `__NEXT` tables, list and File helpers,
   and possible query pages. Review removed or indirect invocations,
   prior installations, detached databases, cached articles, aggregates,
   empty filters, CDNs, outstanding jobs and in-flight responses separately.
   The command reads current main slots without executing templates. It
   cannot enumerate all past calls, dynamic expansions or rendered copies.
   Ordinary tables using a field such as `text` may need manual review.
4. **Stop on any unresolved finding or incomplete run.** Detected store
   calls produce the approved message below. Keep existing report users on
   the old version pending a proven transition. This does not establish
   that old results are safe. Keep affected results isolated. Never erase
   tables, flush caches or remove declarations to get a passing result.

> This wiki uses shared Layers reports. Review existing tables and cached reports before upgrading.

5. Only after independent review establishes **no prior shared Layers
   reporting**, rerun with `--confirm-no-prior-reports`. This records the
   historical check for that run only. It cannot override detected stores,
   overlapping schemas, missing databases or uncertain metadata. Require
   exit 0 and `no-report-use-identified` before continuing normal upgrade
   checks. A new wiki with no prior installation needs no inventory.

## QA and rollback

- Use the stock v1.84 report fixture. Keep four surface rows, five layer
  rows and one ordinary SOP row before and after a refused upgrade.
  Compare every declared value, owner and saved slot. Restore the backup
  offline into a separate location, check integrity and compare code,
  configuration, media, page revisions, slots, tables and helpers.
  Keep traffic and workers disconnected. Never restore only the old writer
  or reopen old rendered copies as part of this check.
- On a fresh trial site repeat with the same templates. Expect zero Layers
  rows in both generations and one ordinary SOP row after Save, edit,
  Restore and repeated rebuilds. Check the ordinary row separately from
  the report-only browser fixture. Confirm one warning for either mode and
  both together, none on a normal SOP preview or reader view.
- Before offering an upgrade to existing publishers, prove the reader and
  withdrawal requirements with fresh, warm and overlapping responses.
  An unreadable owner must contribute no result or count. When only a pin
  becomes unavailable retain independent text and withhold source metadata.
  Verify restoration exactly once and prove rollback before reopening.
  Keep this path on hold until those conditions are met.

The owner reviews the screens separately. The trial does not approve a
release, change existing deployments or introduce a dependency on Cargo.
