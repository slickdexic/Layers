# Layers for MediaWiki

## M4 trial for Layers 2.0

**Before upgrading**, check the [shared report hold](docs/SHARED_REPORT_UPGRADE.md).
Keep wikis that publish through `#layers_cargo_store` on their present build.
The trial does not retract stored rows or cached results. Reading existing
Cargo data and using ordinary SOP tables remain separate.

Use the [trial installation and upgrade steps](docs/RELEASE_NOTES_2_0_TRIAL.md)
for `5d246bbd`. The owner review sites remain on `97b28f45`. Both report
1.8.3, as does `v1.83`. Verify the exact commit. M4 acceptance is pending.
Use [Insert Field](docs/WIKITEXT_USAGE.md#insert-a-page-field-in-text-v20-candidate)
to display saved page values. Cargo and Page Forms are optional.

## Search in Layers 1.8

After completed migration and search cleanup, MediaWiki's normal search includes
eligible text from the current owning page's layer sets, including slides and
PDF layers. Old page revisions and retained legacy rows do not supply obsolete
terms to the current page index. Ordinary page text remains searchable.

Layer text saved in a page revision follows that page revision's permissions.
Hiding the referenced file does not hide text saved in a readable page revision.
To restrict that text, restrict the appropriate page revision as well. Media
viewing still checks the referenced source. External search backends and publicly
served unmigrated legacy mode are not certified by this candidate.

Keep readers and editors restricted through migration and successful search
cleanup; an edit-only freeze is insufficient. Use the
[upgrade guide](docs/UPGRADING.md).

**Layers is a MediaWiki extension, not a Docker-based application. Docker is only used for our development/test environment. Layers features must not require or provide Docker workers, host supervisors, PowerShell or .NET backends.**

[![CI](https://github.com/slickdexic/Layers/actions/workflows/ci.yml/badge.svg)](https://github.com/slickdexic/Layers/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-GPL--2.0--or--later-blue)](COPYING)

Add layers to **images and PDF pages**, or build **standalone slides** without a background file. A layer set belongs to its wiki page and file or slide. Saving creates a native revision of the owning page; uploaded originals remain separate.

> **Version:** 1.8.3 (December 8, 2026) — page ownership and native revision history.

Layers 1.8 includes draft recovery, complete-PDF history restoration and accessibility improvements for the editor. It requires MediaWiki 1.44 or newer and the PHP and database versions required by that MediaWiki release. See the [1.8 release notes](docs/RELEASE_NOTES_1_8.md) and [GitHub Releases](https://github.com/slickdexic/Layers/releases).

> **Upgrade prerequisite:** Page-owned embed selection starts after the documented migration records completion, including on a fresh wiki with no legacy layer sets. Until then, legacy lookup remains active and public legacy operation is not qualified for this release. Keep readers and editors restricted until migration and search cleanup succeed. Follow the [upgrade guide](docs/UPGRADING.md); do not delete retained legacy data or change completion records manually.

## Start here

| Task | Documentation |
| --- | --- |
| Install or upgrade | [Installation](wiki/Installation.md) |
| Make your first layer set or slide | [Quick start](wiki/Quick-Start-Guide.md) |
| Review candidate readiness | [Release checklist](docs/MILESTONE_1_RELEASE_CHECKLIST.md) · [Release preparation](docs/RELEASE_PREPARATION.md) |
| Embed content | [Wikitext syntax](wiki/Wikitext-Syntax.md) |
| Configure limits and permissions | [Configuration](wiki/Configuration-Reference.md) · [Permissions](wiki/Permissions.md) |
| Resolve a problem | [Troubleshooting](wiki/Troubleshooting.md) · [Known issues](docs/KNOWN_ISSUES.md) |
| Integrate or contribute | [API](docs/ACTION_API_INDEX.md) · [Contributing](CONTRIBUTING.md) · [Documentation index](docs/README.md) |
| Browse online | [GitHub wiki](https://github.com/slickdexic/Layers/wiki) |

## Content types

| Type | Edit | Embed |
| --- | --- | --- |
| Image | Use **Edit layers** on the embed in its owning page | `[[File:Diagram.png|600px|layerset=annotations]]` |
| PDF | Use the owning page's **Edit layers** overlay; navigate PDF pages inside the editor | `[[File:Manual.pdf|page=2|600px|layerset=annotations]]` |
| Standalone slide | Save the embed on its owning page, then use **Edit layers** | `{{#Slide: SafetyProcedure | size=800x600}}` |

These examples apply after migration completes. Create or save the named layer set through its overlay. `layerset=on` selects Default; explicit names select that owner's set for the file. `layerset=none` or `off` hides layers. The older `layers=` spelling remains supported. Equal names on different owners or files are independent. Every page of one PDF layer set keeps the same visible name.

For slides, `canvas=1200x800` specifies creation dimensions and `size=800x600` controls display size. `noedit` hides an edit button; it does not revoke editing permission.

PDFs require working MediaWiki PDF thumbnails, normally through PdfHandler and its dependencies. Standalone slides do not require PdfHandler. Imported images within slides still depend on their saved assets.

## Editor and viewer

- Text, rich textboxes, callouts, shapes, arrows, freehand drawing, markers and dimensions.
- Imported images, the built-in shape library and emoji picker.
- Selection, resizing, rotation, alignment, grouping, style presets and undo/redo.
- Named layer sets stored in native owner-page revisions after migration, with history, diffs and restoration. Legacy table retention settings do not prune native page history.
- Inline overlays and a full-size viewer with Print and Download. Images/slides offer PNG first and an explicit PDF option; PDFs download as PDF only. Exports include saved layers.

See [Drawing tools](wiki/Drawing-Tools.md), [Keyboard shortcuts](wiki/Keyboard-Shortcuts.md) and [Slide mode](wiki/Slide-Mode.md).

PDF page turns preserve pending work. The page-owned Save publishes the complete owner snapshot in one native page revision, including the PDF's members. A refusal keeps work unsaved; review recovery or conflict choices before continuing. Browser/device qualification and owner acceptance are tracked separately in the release checklist.

## Installation summary

From the wiki's `extensions` directory:

```sh
git clone https://github.com/slickdexic/Layers.git
git -C Layers checkout --detach REVIEWED_COMMIT_OR_TAG
```

Replace `REVIEWED_COMMIT_OR_TAG` with the release or candidate selected for
deployment. Check CI for that exact commit; the manifest version and a badge for
another branch do not identify the tested candidate.

In `LocalSettings.php`:

```php
wfLoadExtension( 'Layers' );
```

From the MediaWiki root:

```sh
php maintenance/run.php update
```

The updater creates/migrates `layer_sets`. Do not manually create tables from a documentation sample. Back up the database and uploads before upgrading. No Node/Composer developer toolchain is required just to load the committed extension assets. To move shared layer sets and slides into page history, follow the [upgrade guide](docs/UPGRADING.md).

`REL1_43` is the separate branch for MediaWiki 1.43; consult its own changelog and verify security backports. `REL1_39` is unmaintained. Do not treat a branch name as evidence of parity with `main`.

## Cargo today and the roadmap

Cargo galleries can select named layer sets from a `layerset` query field:

```wikitext
{{#cargo_query:tables=Equipment|fields=Image,layerset|format=gallery}}
```

The table supplies the file and layer set name for each card. Repeated
files can select different sets. To show a value from Cargo inside a
layer, see the [template examples](docs/WIKITEXT_USAGE.md). Neither
workflow requires publishing layer text into Cargo.

The delivery order is **page ownership/history**, **MediaWiki text search**, **Cargo readiness**, **Cargo integration**, then **links from layer objects on wiki pages**. Later milestones do not delay the first. Existing Cargo gallery selection is preserved; broader Cargo and search acceptance is separate from the page-history candidate.

## Validation and security

Use CI for the exact candidate commit and the [release checklist](docs/MILESTONE_1_RELEASE_CHECKLIST.md). The [HTTP checkpoint](docs/MILESTONE_1_HTTP_PRIVACY_ACCEPTANCE.md) and [server performance measurements](docs/PAGE_HISTORY_PERFORMANCE.md) record their tested scope. Passing tests do not replace the project owner's acceptance.

Read [Security guidance](SECURITY.md) for private reporting, permissions, export storage and dependency checks. [The codebase review](codebase_review.md) tracks both fixes and open findings.

## License

GPL-2.0-or-later. See [COPYING](COPYING) and [third-party licenses](THIRD_PARTY_LICENSES.md).
