# Layers 2.0 Beta1

**Manifest 2.0.0-beta.1 · January 1, 2027 (UTC)**

Layers 2.0 Beta1 is the first public beta of the new page-owned visual-content workflow for images, PDF pages and standalone slides. Use this prerelease on fresh private test wikis and backed-up staging copies of existing wikis. The stable 2.0 release has a separate acceptance gate.

## Published release verification

[Layers 2.0 Beta1](https://github.com/slickdexic/Layers/releases/tag/v2.0.0-beta.1) was published on January 1, 2027 at 04:35:18 UTC as a prerelease, from exact public commit `e4475141e240810a6601ad45a89b9996a52ec21e` (tag `v2.0.0-beta.1`, release ID 506127798). Stable v1.8 remains the latest release.

The final versioned candidate passed [CI](https://github.com/slickdexic/Layers/actions/runs/53088067316), [native compatibility](https://github.com/slickdexic/Layers/actions/runs/53088067346), [browser](https://github.com/slickdexic/Layers/actions/runs/53088067242) and [lint](https://github.com/slickdexic/Layers/actions/runs/53088067270).

- 20,661 JavaScript tests across 385 suites, with 93.75% statement coverage. 1,813 standalone PHP tests with 4,638 assertions. All 26 release-tooling checks passed.
- Native MediaWiki 1.44: 894 cases, 12,870 assertions, 28 skips. MediaWiki 1.46: 894 cases, 12,936 assertions, 29 skips. MediaWiki 1.47 legacy configuration: 894 cases, 12,993 assertions, 27 skips. MediaWiki 1.47 native default Parsoid: 243 cases, 7,813 assertions, six skips. All four cohorts reported zero failures or errors. The required Cargo-free and default-native report guards passed.
- All 46 independent browser cases passed (18 smoke, 24 editor, four accessibility) with no failures, retries or skips. PHP and JavaScript lint passed.
- Production npm and Composer audits reported zero advisories. Eight moderate development-only npm findings remain recorded. The high/critical dependency gate passed.
- The [extension archive](https://github.com/slickdexic/Layers/releases/download/v2.0.0-beta.1/Layers-v2.0.0-beta.1.tar.gz) contains 3,285 tracked source files with shipped assets and exact executable modes. SHA-256 `85f96e2dc03e2a79baf73be4599340d69b5f561e3e93027cd02f9c807cc2eb82` (16,251,660 bytes). The [checksum file](https://github.com/slickdexic/Layers/releases/download/v2.0.0-beta.1/SHA256SUMS) and published archive both passed download readback. GitHub's generated source ZIP and tar.gz independently matched all 3,285 source files.
- The [release-triggered wiki sync](https://github.com/slickdexic/Layers/actions/runs/53089218228) passed, and all 22 published wiki pages matched their tagged sources.

The maintained MediaWiki 1.47.2 development installation and 1.46.6 compatibility installation passed the Beta1 installation and data-preservation checks. The latter's previously reviewed Beta1 archive has exactly the same runtime and test bytes as the final tag, with four subsequent documentation link corrections. This post-publication evidence supplements the immutable release tag. The remaining limits and stable acceptance below still apply.

## What to test

- Create, Save, reopen, compare and restore layer sets in the owning page's native revision history. A Save preserves unrelated layers and complete PDF groups. Historical views and exports require the exact authorized saved media source, including archived uploads.
- Use linked layers for clickable diagrams and read-only page fields in text. Cargo and Page Forms are optional. Named and Default embeds, PDF page options and standalone slide dimensions use verified native MediaWiki context.
- Test the native Parsoid article renderer, supported template and gallery expansions, historical Template views, Page Forms previews and VisualEditor media-option preservation. Unproved contexts retain native presentation and authored controls. Meaningful unresolved legacy selectors hold migration for review.
- Exercise source-bound draft recovery, overlapping-edit recovery, pending Save/Close, selection transfer and JSON Import, Undo/Redo (including edited polygon points), keyboard and touch reordering, independent reader links, reading order and accessible viewer controls.
- Review public and restricted access, exact-source Save and export, regenerated unverifiable cached exports, admission quotas and decoded-image resource limits. Current owner-page layer text is included in MediaWiki search after migration and cleanup.

## Install or rehearse an upgrade

Use the [Beta1 release files](https://github.com/slickdexic/Layers/releases/tag/v2.0.0-beta.1) and `SHA256SUMS`. Verify the archive checksum before extracting `Layers-v2.0.0-beta.1.tar.gz` into MediaWiki's `extensions` directory. For a Git-based staging installation, check out the exact tag `v2.0.0-beta.1`. The release contains the runtime assets needed for installation. Add `wfLoadExtension( 'Layers' );` in `LocalSettings.php` for a fresh installation.

The package requires MediaWiki 1.44 or newer and its supported PHP and database versions. Prefer a maintained 1.46 or 1.47 release with the current security patches. The compatibility floor includes legacy-parser installations. Native default Parsoid on 1.47 is covered by separate qualification. PDFs require the configured media handler and its normal rasterization dependencies. Use the separate `REL1_43` branch for MediaWiki 1.43.

Before changing an existing installation, review the [shared-report hold](SHARED_REPORT_UPGRADE.md) and follow the [upgrade and recovery guide](UPGRADING.md). Preserve a consistent database, code, configuration and all current and archived uploads. Rehearse recovery on an isolated staging copy. Keep reader and editor access restricted throughout schema update, migration and search cleanup. The documented synthetic MySQL rehearsals cover released Layers 1.5.0 image histories, 1.5.95 image/PDF/slide histories, and already migrated 1.8.5 installations on MediaWiki 1.46.6 and 1.47.2. Other data and starting versions need their own rehearsal.

Run the normal MediaWiki updater. An unmigrated installation, including a fresh wiki with no shared legacy layer sets, must complete the reviewed global migration in the upgrade guide. An already migrated installation should verify that its completion state remains true and follow the applicable update and search steps. Refresh links, rebuild Layers search and finish pending jobs before reopening access. Preserve retained shared rows and all source media. If preview or migration refuses a use, investigate the actual source and selector rather than forcing completion.

Verify `Special:Version` reports **2.0.0-beta.1**, completed page-history migration, expected search results and an empty job queue. Check images, PDF navigation, exact historical viewing, slides, actual Save/reopen, and authorized and unauthorized account behavior. See the [quick start](../wiki/Quick-Start-Guide.md), [Wikitext guide](WIKITEXT_USAGE.md) and [configuration and permissions](../wiki/Permissions.md).

## Qualification and remaining limits

The preceding reviewed source/test candidate (public `66ac3701d6b209e74f6e1cfcefbae59e8695c9b6`) passed [CI](https://github.com/slickdexic/Layers/actions/runs/53076483880), [native compatibility](https://github.com/slickdexic/Layers/actions/runs/53076483557), [lint](https://github.com/slickdexic/Layers/actions/runs/53076483581) and [browser tests](https://github.com/slickdexic/Layers/actions/runs/53076483563). All 46 browser cases passed (18 smoke, 24 editor and four accessibility). The native matrix covered MediaWiki 1.44, 1.46 and 1.47 and the 1.47 default-native parser, with precondition-dependent skips recorded separately. See the [qualification record](V2_HOSTED_COMPATIBILITY_QUALIFICATION_2027_01_01.md). The exact Beta1 release verification is recorded above.

The local native security, exact-source, migration and accessibility results are documented in the [beta readiness review](V2_BETA_READINESS_AND_SECURITY_2026_12_31.md). The preceding production npm audit and Composer audit reported no advisories. Eight moderate development-only npm findings remain tracked. Beta testing should include the owner's representative workload, site-specific migration and performance, physical mobile devices, assistive technology and operating-system printing. The documented deployment never claims universal WCAG compliance or arbitrary external search backend compatibility.

Complex unresolved or opaque template/gallery-helper expansions, ambiguous repeated generated occurrences and contexts that cannot prove the saved source remain bounded by the safety rules above. Shared report publication through `#layers_cargo_store` remains on hold. Existing ordinary SOP tables and native page fields are separate. Wikitext options, authorized native media, native revision history and the original uploaded files remain available under their respective permissions. Wider editor control layout work follows 2.0.

Report reproducible beta defects through the [project issue tracker](https://github.com/slickdexic/Layers/issues), with the exact Layers tag, MediaWiki/PHP versions, browser, relevant optional extensions, minimal synthetic steps and expected result. Use the [security reporting process](../SECURITY.md) for vulnerabilities. Keep private wiki data and credentials out of public reports. Review [known limits](KNOWN_ISSUES.md) and the [current release status](CURRENT_STATUS.md) when planning tests or a staging upgrade.
