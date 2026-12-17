# Installation and upgrades

**Layers is a MediaWiki extension, not a Docker-based application. Docker is only used for our development/test environment. Layers features must not require or provide Docker workers, host supervisors, PowerShell or .NET backends.**

## Layers 2.0 integration trial

The [tested integration commit](https://github.com/slickdexic/Layers/commit/5d246bbd1747e6ee0bbeffe833b93d70d7c9a9c2)
is `5d246bbd`. The separate owner review uses `97b28f45`. Both report
manifest **1.8.3**. Confirm the commit before testing. No 2.0 release is published.

Follow the [upgrade procedure](https://github.com/slickdexic/Layers/blob/5d246bbd1747e6ee0bbeffe833b93d70d7c9a9c2/docs/UPGRADING.md).
Before replacing any files on an existing installation, check the
[shared report hold](https://github.com/slickdexic/Layers/blob/5d246bbd1747e6ee0bbeffe833b93d70d7c9a9c2/docs/SHARED_REPORT_UPGRADE.md).
Keep existing `#layers_cargo_store` publishers on their current code.
Ordinary SOP tables using `#cargo_store` are separate. Cargo and Page
Forms are optional.

For a new synthetic test site, use these commands from the MediaWiki root.

```sh
git clone --no-checkout https://github.com/slickdexic/Layers.git extensions/Layers
git -C extensions/Layers checkout --detach 5d246bbd1747e6ee0bbeffe833b93d70d7c9a9c2
```

Load `wfLoadExtension( 'Layers' );` once in `LocalSettings.php`. Run the
updater, refresh links and drain jobs. Preview and complete the unscoped
migration even on an empty installation. Verify completion and reindex
before opening access. A previously migrated site keeps its migration
record and skips content migration.

## Historical v1.8 instructions

The checkout commands and published archive below target the earlier
`v1.8` release. Obtain that archive and `SHA256SUMS`
from [the v1.8 release](https://github.com/slickdexic/Layers/releases/tag/v1.8).
Verify the checksum and follow the [migration and search cleanup guide](https://github.com/slickdexic/Layers/blob/v1.8/docs/UPGRADING.md)
before reopening readers.

## Requirements and branches

| Wiki | Layers branch | Manifest version | Notes |
| --- | --- | --- | --- |
| 1.44+ | `v1.8` release tag | 1.8.0 | Verify the exact package and the manifest in `Special:Version` |
| MediaWiki 1.43 | `REL1_43` | Check branch manifest | Separate branch; verify required fixes in its changelog |
| MediaWiki 1.39–1.42 | `REL1_39` | Check branch manifest | Unmaintained; upgrade core rather than choosing it for a new deployment |

Use the PHP and database versions required by your chosen MediaWiki release. The extension's compatibility floor is not an endorsement of an end-of-life core version. See [MediaWiki requirements](https://www.mediawiki.org/wiki/Manual:Installation_requirements) and [supported downloads](https://www.mediawiki.org/wiki/Download).

Use a current browser with JavaScript and canvas support. Images must already render through the wiki. PDF annotation additionally needs PDF thumbnails (normally PdfHandler and its rasterizer dependencies); standalone slides do not need PDF support.

## Install

From the MediaWiki `extensions` directory:

```sh
git clone https://github.com/slickdexic/Layers.git
git -C Layers checkout --detach v1.8
```

For an archive installation, verify its SHA-256 checksum before extracting it.

For an existing compatible 1.43 wiki, select the separate `REL1_43` branch. Do not copy main's JavaScript onto a different branch's PHP files.

Add to `LocalSettings.php`:

```php
wfLoadExtension( 'Layers' );
```

From the MediaWiki root, run:

```sh
php maintenance/run.php update
```

This creates/migrates **`layer_sets`**. Use the updater rather than executing an example SQL table manually. The repository includes runtime assets; Node.js, npm and Composer are needed for development checks, not the normal extension installation.

## Complete page-history setup

The updater creates database structures; it does not complete the legacy-to-page
migration. Follow the [upgrade guide](https://github.com/slickdexic/Layers/blob/v1.8/docs/UPGRADING.md) to refresh discovery,
review the dry run and apply the unscoped migration. A fresh wiki with no legacy
sets also needs the empty migration to record completion. Verify
`layerspagehistorymigrated: true` through siteinfo before testing page-owned embeds.

## Verify

1. Confirm Layers appears in `Special:Version`.
2. Follow the [[quick start|Quick-Start-Guide]]: place a named image embed on an owning page, use its Edit layers overlay, Save, return and reopen. Confirm that page's history contains the change.
3. Add `{{#Slide: InstallationTest}}` to an owning page and create its layers through the overlay. Check history and reopen.
4. If using PDFs, verify multiple pages under the same layer-set name, Save/reopen, historical viewing and complete Download.
5. Test an unauthorized account and any local protection rules.

An editor opening alone does not verify publication, revision history or permissions.

## Upgrade

The fully rehearsed Layers starting release is **1.5.95** on MediaWiki 1.44.6
with MySQL. This is a tested starting point, not an enforced technical minimum.
Rehearse an older installation's actual data before choosing its upgrade route;
see the [upgrade coverage](https://github.com/slickdexic/Layers/blob/v1.8/docs/UPGRADE_PATH_ACCEPTANCE.md).

Back up the database, uploads and configuration. Record the current branch/commit
and review the target's changelog. From a clean Layers checkout:

```sh
git fetch --tags origin
git checkout --detach v1.8
```

Run the MediaWiki updater again, then repeat the save/view checks. To move shared layer sets and slides into page history, follow the [upgrade guide](https://github.com/slickdexic/Layers/blob/v1.8/docs/UPGRADING.md): refresh links, dry-run the migration, commit it, and undo it if needed. Avoid forcing a pull over local modifications. If the schema has changed, rolling code back alone may not be sufficient; restore from a compatible backup when necessary.

The post-1.5.95 fixes bind server export cache files to their source title and preserve creator identity. Regenerate old cached exports. Legacy sets with missing historical creator evidence require `layers-admin` for delete/rename. No schema migration was introduced by those particular fixes.

## Optional setup

See [[Configuration Reference]] for actual defaults and limits, and [[Permissions]] for group configuration. Keep the export cache outside the document root. Enable same-origin framing only if using the editor modal and your core/proxy policy requires it.

Before production use, complete the release checklist and owner acceptance.
Current page-owned text search is included within the approved migrated
boundary. Broader charter search/Cargo acceptance remains separate.
