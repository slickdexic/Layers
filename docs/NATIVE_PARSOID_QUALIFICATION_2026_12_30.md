# Native Parsoid reader integration

The later [December 31 owner-approved native activation and complex-context record](V2_PARSOID_COMPLEX_CONTEXTS_AND_NATIVE_ACTIVATION_2026_12_31.md) gives the present deployment configuration and subsequent qualification. This document retains the earlier checkpoint evidence.

The [December 31 expansion and default-parser qualification](V2_PARSOID_EXPANSION_AND_DEFAULT_QUALIFICATION_2026_12_31.md) records the subsequent evidence and current remaining gates. The earlier measurements below remain dated.

December 30, 2026 · SEC-2/6, DATA-1/3, FEAT-3, HIST-6, UI-4/10, OPS-1–4.

The owner approved MediaWiki’s temporary legacy article parser on 8080
and asked for native Parsoid support. MediaWiki 1.47.2 and PHP 8.3.38
remain installed on the existing main wiki. The compatibility and
performance reference wikis were independently checked by service identity.
[MediaWiki parser configuration](https://www.mediawiki.org/wiki/Manual:%24wgUseParsoidParser).

## 8080 compatibility setting

The main wiki now uses `$wgUseParsoidParser = false` for article rendering.
The native link-update default follows that selection. The existing
service alone restarted, and native schema check, links, search index
and drained jobs passed. The operator retained the pre-change backup and
took a new backup under the approved setting. The expanded 176-case native
suite passed 2,649 assertions, including the two gallery cases that failed
under default Parsoid. Saved rows, historical test tables and all 7,515
original and archived media file hashes matched after cleanup.

The current configuration keeps the previous reader available while
the native implementation is qualified. Actual Parsoid tests force the
parser through the supported per-render option in isolated native tests.
The presentation setting on 8080 stays in place during that work.

## Native reader behavior

The extension uses `ParsoidModules` and a DOM processor on MediaWiki 1.47.
It reads native media options from each actual media wrapper and uses
MediaWiki’s image, gallery, layout, caption and link output. A source
check matches the recorded native upload timestamp and SHA-1 before
the existing Layers renderer can add public selectors. Stored layer
data still comes from the authorized private reader request. Repeated
titles and sources without a trustworthy match keep their native media.
Supported owner binding records use the exact saved revision and source.
Simple displaced captions are recovered when a Layers option would
otherwise appear in the caption. The recovery leaves native explicit
alternative text and file links intact. Failed file renditions keep
MediaWiki’s own error and link behavior. The caption and any fallback
tooltip are repaired only when their source is unambiguous.

Independent parser-function expansions merge exact binding records
without losing another occurrence. A conflicting revision context is
refused for that binding. The public selector property remains sorted,
deduplicated and limited to 50 entries for search. The cache refresh
targets older native media and Layers output. Existing secondary-slot
link recovery still protects current-owner link and search metadata.
[Parsoid extension API](https://www.mediawiki.org/wiki/Parsoid/Extension_API).

## Qualification on MediaWiki 1.47.2

The expanded isolated core suite passed 213 cases and 3,035
assertions. It included native gallery layouts and PDF page selection,
ordinary media, exact named and opaque owner bindings after an upload
changes, revision-owned slide and search metadata, and existing migration,
authorization and preview tests. Saved rows, original and archived media,
and live and historical test tables matched before and after cleanup.
The candidate tree was `1d8dbc77fbc935d4e17d8ab29fcf9cc3db2c3cac` and the
test archive SHA-256 was `e11df7bc0b6cd631ed4afcce8aff41a8e3443de8caa6aa1a0a30006a0a192b91`.

After the final caption, alternative text and tooltip corrections, the code
passed 50 focused core cases and 496 assertions, including
unchanged native wikitext serialization. The final candidate tree was
`e12636fcf55763a11211b0fc89d6f85a3723508c` and the test archive SHA-256 was
`164871d4b1f8a576058516e22ef9a0d36bf8e704fa58edd070cb1a6a231e2d2f`.
The two trees differ only in the caption helper and its regression tests.
The standalone PHP suite passed 1,811 tests and 4,625 assertions.

The exact 1.44.6 and 1.45.3 code packages accepted the manifest and
loaded the processor in offline smoke tests. The processor remains
inactive on both versions. The maintained installations keep their
current builds.
[Parsoid extension module schema](https://www.mediawiki.org/wiki/Parsoid/Internals/Module_Configuration_Schema).

## Release gates still open

The [exact-source follow-up](V2_PARSOID_EXACT_SOURCE_QUALIFICATION_2026_12_30.md) qualifies repeated explicit IDs and retained owner
archive renditions. The initial implementation and its evidence above record
the earlier checkpoint.

- **Occurrence-level source identity.** The native file dependency list
  records one upload witness per title. A later occurrence can replace
  that title’s record. Native repeated references and aliases need an
  occurrence-level witness before Layers can attach an overlay safely.
  An earlier PDF upload needs an exact authorized rendition before its
  saved layers can appear over the native thumbnail.
- **Native VisualEditor edits.** The [native edit follow-up](V2_PARSOID_VISUALEDITOR_QUALIFICATION_2026_12_30.md)
  qualifies direct literal Layers options through ordinary media and
  gallery edits, using the native serializer and a real isolated save.
  Generated options and captions still need their original parser context.
- **Captions from an expansion context.** A displaced caption that
  depends on template parameters, extension tags or embedded media needs
  its original parser context. The native reader leaves such references
  with MediaWiki’s output and skips the Layers overlay until that context
  can be preserved.
- **Owned preview and creation.** The [native form preview qualification](V2_PARSOID_FORM_PREVIEW_QUALIFICATION_2026_12_30.md)
  and [native creation follow-up](V2_PARSOID_NATIVE_CREATION_QUALIFICATION_2026_12_30.md) establish the verified saved base,
  direct literal creation and direct/template slide admission. The
  [repeated/template creation follow-up](V2_PARSOID_REPEATED_TEMPLATE_CREATION_AND_POLYGON_2026_12_31.md) verifies supported repeated
  and generated file occurrences by separately admitting private current
  media. Unverified expanded selections, exact missing-PDF editor pixel
  delivery, and complete archived PDF/copy journeys remain to qualify.
- **Broader acceptance.** Qualify the complete browser and physical-device
  journeys, native layout and search under default Parsoid, and owner
  acceptance before removing the 8080 compatibility setting or promoting
  the stable v2.0 release.
