# Native Parsoid Page Forms preview qualification

December 30, 2026 · SEC-2/6, DATA-1, HIST-6, FEAT-9, CARGO-4, UI-4/8,
TYPES-2/4, PERF-6, OPS-1–4.

The existing [Page Forms](PAGE_FORMS_PREVIEW_BRIEF.md) and
[Edit source preview](NATIVE_SOURCE_PREVIEW_BEHAVIOUR_BRIEF.md) decisions
require the exact readable saved base and the submitted draft field values.
Keep the existing form and source editor, including their preview and Save
controls. The preview's layers stay read-only. Media with unavailable saved
layers stays native and slides retain their empty canvas and background.

## Maintained Page Forms dependency

The existing 8080 Page Forms 6.0.3 build failed during the real FormEdit
preload. It called `Parser::replaceLinkHolders()`, which MediaWiki 1.47
removed. The maintained Page Forms 6.2.1 release has already corrected this
upstream. Its release history also records Parsoid support and security
fixes. Qualify the official tagged distribution in the isolated native
harness. No local Page Forms compatibility shim or core modification is
required. [MediaWiki 1.47 release notes](https://www.mediawiki.org/wiki/Release_notes/1.47),
[Page Forms release history](https://www.mediawiki.org/wiki/Extension:Page_Forms/Version_history),
[official download](https://www.mediawiki.org/wiki/Extension:Page_Forms/Download_and_installation).

The pinned release tag is `3382a282e725c71b7011dbb7803dc926908a1559`
and the downloaded ZIP has SHA-256
`2f2bd99ef1d1a182a557eab74d89bbb6c5d55b31a4fa189811d3d28bd0121b81`.
The test harness verifies the exact active package version and private
extension path before running any tests. The owner approved and the
[verified dependency transaction](V2_PAGEFORMS_621_8080_INSTALLATION_2026_12_30.md) installed 6.2.1 on the main wiki.

## Saved-base continuity

MediaWiki builds unsaved text for the native preview. A draft can have no
saved revision of its own. The Page Forms preload and hidden base field
remain the source of the submitted base ID. The primary revision must still
match that ID, including when a concurrent edit only changed the layers
slot. The ordinary whole-page source preview uses its existing `editRevId`.
The revision's primary visibility bitmask also refuses an inconsistent
current revision that claims hidden text. MediaWiki normally prohibits
hiding the text of the current revision.

`EditPageGetPreviewContent` identifies the actual submitted preview and the
same `Article` instance passes the request-local witness through
`ArticleParserOptions`. For Page Forms 6.2.1 the actual edit request is a
derivative request. The original submitted form, exact generated main text
and derivative request identity must all agree. The registered parser option retains that witness
when core clones `ParserOptions`. Both the legacy preview parser and native
Parsoid consume the scoped context. Native PageBundle conversion creates a
second parser-output object. The supported `ContentGetParserOutput` and
`ContentAlterParserOutput` hooks carry the verified render identity across
that conversion using the actual output reference and exact submitted
content. The witness stays in request-local memory.
[ContentGetParserOutput](https://doc.wikimedia.org/mediawiki-core/1.42.1/php/interfaceMediaWiki_1_1Content_1_1Hook_1_1ContentGetParserOutputHook.html),
[ContentAlterParserOutput](https://doc.wikimedia.org/mediawiki-core/REL1_46/php/interfaceMediaWiki_1_1Content_1_1Hook_1_1ContentAlterParserOutputHook.html).

An unrelated same-title parse, forged or absent context and ordinary
reader output cannot borrow the proof. The draft
text and authorization checks are request-local, the saved base is
revalidated, and the associated preview output has zero cache expiry.
Only the admitted exact revision and required draft values are sent to the
browser. The existing private read path continues to check access.
[EditPageGetPreviewContent hook](https://doc.wikimedia.org/mediawiki-core/1.43.7/php/interfaceMediaWiki_1_1Hook_1_1EditPageGetPreviewContentHook.html),
[ArticleParserOptions hook](https://doc.wikimedia.org/mediawiki-core/1.45.0/php/interfaceMediaWiki_1_1Page_1_1Hook_1_1ArticleParserOptionsHook.html),
[MediaWiki PageConfigFactory](https://doc.wikimedia.org/mediawiki-core/1.47.0-rc.1/php/PageConfigFactory_8php_source.html).

## Reader behavior

An admitted preview uses the existing history and PDF reader modules within
`wikiPreview` with the verified owner, revision and draft fields. Early
ordinary reader startup is bypassed. Repeated media and slides retain their
individual saved bindings; archived and ordinary PDF page reads use the
same preview context. Do not request edit controls for preview reads. On a
refused exact read keep the native image/link or the declared empty slide.
No creation action is exposed. Other article readers keep their existing
native file admission and on-demand View behavior.

## Native test evidence on MediaWiki 1.47.2

The isolated native suite passed 122 cases and
2,266 assertions with no errors or skips. The
actual `Special:FormEdit` request path exercised the initial preview-base
field and a submitted preview. Repeated saved media, a PDF page, slide
bindings and submitted field values used the authorized base. A layer-only
concurrent save, foreign, missing or noncanonical IDs, an inconsistent
text-hidden current revision, late read refusal and ordinary source preview
were checked. Both saved slots were compared during the preview flow.

The guarded Edge preflight replayed the actual synthetic native FormEdit
HTML with fixture-only authorized API responses. All five saved occurrences
painted. The preview displayed 19 bar, made only exact read requests without
edit controls, left an unrelated outside element untouched, and returned
focus after keyboard View and Escape. The deployed browser replay is part of
the 8080 update verification.

The tested tree is `1a9f1b128d074795474c13e7563807a56ebe06d8` and the native test archive
is `4ce284e670945e586a8afe6ece498ed3051c1db5fb3f26d2ccc6a509898a4031`. The live saved row inventory, table list,
existing isolated test tables and hashes of all 7,515 original and archived
media files matched after the run. Native Parsoid was selected only inside
the isolated test requests.

Standalone PHP passed 1,811 tests and 4,625 assertions. JavaScript passed
all 20,557 tests across 382 suites. The final focused
preview-startup suite also passed 50 tests, including prevention of
ordinary reader fallback after final preview admission is denied. Module
budgets follow the [measured code growth](CODE_GROWTH_POLICY.md#december-30-native-form-and-source-preview-base).

## Remaining release gates

Complex generated captions for which native Parsoid discards the earlier
expanded frame still need exact round-trip qualification. The [optional
extension matrix](V2_PARSOID_NATIVE_CREATION_QUALIFICATION_2026_12_30.md) covers native form and source preview metadata
with all four Cargo/Page Forms combinations. Repeat complete journeys
across the maintained compatibility lanes, including subsequent Save,
Cancel, historical reopen, owner screen acceptance and unavailable-file
pins. Broader native reader viewport and transfer qualification also
remains open. 8080 retains the approved temporary legacy article parser
setting while the native release gates are completed.
