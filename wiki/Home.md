# Layers

Layers is a MediaWiki extension for editable layers on images, PDF pages and
standalone slides. It preserves uploaded originals. Docker is only a
possible development/test environment, not a runtime requirement.

Use [[Installation]] to try **Layers 2.0 Beta1** on a fresh private test wiki
or backed-up, rehearsed staging upgrade. Existing publishers using
`#layers_cargo_store` must stay on their current build. Ordinary SOP tables
and native page fields are separate.
See the [Beta1 release notes](https://github.com/slickdexic/Layers/blob/v2.0.0-beta.1/docs/RELEASE_NOTES_2_0_BETA1.md),
the [upgrade procedure](https://github.com/slickdexic/Layers/blob/v2.0.0-beta.1/docs/UPGRADING.md)
and [GitHub Releases](https://github.com/slickdexic/Layers/releases).
Complete migration and search cleanup before reopening readers.

| Current manifest and tagged baseline | Value |
| --- | --- |
| **Manifest version** | 2.0.0-beta.1 |
| **Release date for this version** | January 1, 2027 |

## Page-owned layer sets

A layer set belongs to one page and one file/slide. Save captures the complete
owner snapshot in one native page revision. Equal names on different owners or
files remain independent. A PDF keeps one visible set name across all its pages;
the PDF page number selects an internal member.

Use **Edit layers** and **View full size** on hover, focus or tap. Edit returns
to the owning page. Native history belongs to that owner. Ordinary embeds add
no owner/revision caption or automatic layer-set list above the content.
Images/slides offer PNG first and a separate PDF Download; PDFs offer PDF only.

## Start here

- [[Installation]] and the [upgrade guide](https://github.com/slickdexic/Layers/blob/v2.0.0-beta.1/docs/UPGRADING.md): exact versions,
  backup, rehearsal, updater, discovery, dry run, completion and recovery.
- [[Quick Start Guide]], [[Slide Mode]], [[Drawing Tools]] and
  [[Keyboard Shortcuts]]: edit and use the existing tools.
- [[Wikitext Syntax]] and [[Named Layer Sets]]: choose this page's content.
- [[Configuration Reference]] and [[Permissions]]: administer Layers.
- [[Troubleshooting]] and [[FAQ]]: diagnose failures while preserving work.
- [Release guide](https://github.com/slickdexic/Layers/blob/v2.0.0-beta.1/docs/RELEASE_GUIDE.md),
  [[Current Status]] and [known limits](https://github.com/slickdexic/Layers/blob/v2.0.0-beta.1/docs/KNOWN_ISSUES.md): qualified scopes
  and remaining acceptance. Old dated reports retain their historical scope.
- [[API Reference]] and the [native API guide](https://github.com/slickdexic/Layers/blob/v2.0.0-beta.1/docs/PAGE_OWNED_API_GUIDE.md):
  current developer contracts and clearly labelled legacy APIs.

## Embed examples

Save these on the page that will own the layers, then use its overlay:

```wikitext
[[File:Diagram.png|thumb|400px|layerset=ABC]]
{{#Slide: Safety overview}}
[[File:Manual.pdf|page=2|400px|layerset=001]]
```

After completion, `layerset=on` selects `Default`. `off`/`none` hide layers.
Use the name only; never add native owner IDs or internal binding tokens to
author wikitext. Slide `noedit` hides the edit overlay without changing rights.

## Release scope

Beta1 includes page-owned revision history, current page text search, linked
layers and native page fields. Optional Cargo and Page Forms integrations
retain their documented limits. Stable acceptance and broader control layout
work remain separate. See [[Current Status]] for qualification and known limits.

[Repository](https://github.com/slickdexic/Layers) ·
[Technical documentation](https://github.com/slickdexic/Layers/blob/v2.0.0-beta.1/docs/README.md) ·
[Release preparation](https://github.com/slickdexic/Layers/blob/v2.0.0-beta.1/docs/RELEASE_PREPARATION.md)
