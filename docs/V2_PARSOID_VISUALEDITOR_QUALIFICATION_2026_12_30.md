# VisualEditor media option preservation on MediaWiki 1.47

## December 30 · Native repeated and archived source evidence

The [exact-source qualification](V2_PARSOID_EXACT_SOURCE_QUALIFICATION_2026_12_30.md) records private exact-ID delivery
and saved-page archive bindings. Native thumbnail URLs still cannot
verify named or default repeats. The remaining default parser gates include
that proof, native error and empty PDF page fallbacks, broader reader
acceptance, and verified previews.

December 30, 2026 · DATA-1/3, SEC-2/6, FEAT-3, HIST-6, UI-4/10, OPS-1–4.

MediaWiki 1.47.2 treats Layers media options as unrecognized native
options. Its serializer can retain them on unchanged source, then drop
them when a caption, size or another native field changes. A gallery
edit can rebuild each card from the editor model and lose its original
`data-parsoid`. VisualEditor uses Parsoid even while 8080 uses the approved
temporary legacy article parser.
[VisualEditor software overview](https://www.mediawiki.org/wiki/VisualEditor/Design/Software_overview).

## Existing media editing

The Layers Parsoid module transports bounded, literal authored options in
standard per-node `data-mw`. Options stay with the same canonical File
title through stock image editing, block and inline conversions, and
gallery card reconstruction. Separate occurrences of the same file retain
their own selectors. Replacing or removing an occurrence does not add its
old selector to a new file. Direct edits to wikitext remain authoritative.

During the native HTML-to-wikitext pass the extension validates the option
group and places it in a standard Parsoid placeholder in the existing
media caption. The media and gallery serializers still apply native
caption and field escaping. The placeholder exists only while serializing.
The resulting wikitext uses existing Layers syntax and keeps independently
edited native fields. An untouched occurrence can reuse its original
source. Native link reversal survives reconstruction without turning a
generated Layers link into an authored `link=` option. The extension
does not introduce a separate editor control or change the core parser.
[MediaWiki HTML specification](https://www.mediawiki.org/wiki/Parsoid/MediaWiki_DOM_spec),
[Parsoid extension API](https://www.mediawiki.org/wiki/Parsoid/Extension_API).

The transport includes only content derived from the authored options and
native link presentation. Saved layer content and the existing exact-source
and authorization checks remain behind the reader/API boundary. The cache
marker is refreshed for relevant native output so a new editing document
uses the current metadata.

## Qualification on the maintained 8080 core

The exact staged package passed 242 isolated core cases and
3,432 assertions with no skips. Full and selective
serialization preserved same-file options through captions, alternative
text, dimensions, native links, repeated occurrences, card edits and
reorder. The tests covered native transclusions, explicit source removal,
file replacement, reconstructed media and unchanged source next to a
prose edit. The real VisualEditor API serialized an isolated edit,
generated its diff and saved it using the native cache key. The persisted
revision matched the serialized source. The prior revision and Layers
secondary slot remained intact.
Live records, original and archived media, and historical test tables
matched after private test cleanup. The test archive was
`67338e9648a211eee26c4b2353d5375341b72e5f379d37006db2fbdb3787e39d` from tree `13018cf2911607188d0b82546c9378679cf5b7dd`.

The stock VisualEditor dialogs and model ran in a disposable Edge
context using the real 8080 ResourceLoader modules. In-memory fixtures
exercised captions and alt text, block and inline conversion, replacement,
gallery editing and reorder, and same-title card removal. This browser
check verified client transport, while the isolated API case verified the
native server and saved revision. The PHP unit suite passed 1,811 tests
and 4,625 assertions. Offline MediaWiki 1.44.6 and 1.45.3 checks loaded
the new processor and confirmed that both callbacks leave their DOM
unchanged. Their maintained wikis keep their existing builds.

## Default parser release gates

Qualify complex generated or displaced options and captions in their
original expansion context before broadening the native edit contract.
Earlier edit sessions use the HTML they originally loaded, so the
qualification starts with a fresh editing document for each case.
The [native reader qualification](NATIVE_PARSOID_QUALIFICATION_2026_12_30.md)
also tracks per-occurrence source proof for repeated references, exact
archived renditions, native Page Forms preview and creation, and broader
default-parser acceptance. MediaWiki 1.47.2's recorded media dependency
still provides one upload witness per title. Rendering overlays on repeated
or archived native references requires an independently verified rendition.
That evidence needs to identify the actual occurrence, repository, upload
and effective PDF page. Archived media still needs the authorized reader
rendition path.

The native preview proof kept the unsaved main revision separate from the
verified Layers base. It confirmed that the parser-function expansion and
the native conversion share request-local parser options. Qualification
still needs an explicitly supported native context handoff, a matching
final parser output, and isolated Page Forms acceptance for the verified
current base, stale bases, and nested or unrelated parses. Keep the approved
temporary legacy article parser on 8080 during that work.
