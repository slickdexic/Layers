# Native Parsoid archived PDF preview recovery

December 30, 2026 · SEC-2/6, DATA-1/3, FEAT-3, HIST-6/8, UI-4/8/10,
TYPES-2, PERF-6, OPS-1–4.

The owner approved [the archived PDF behaviour brief](V2_PARSOID_REPEATS_AND_ARCHIVED_PDF_BEHAVIOUR_BRIEF_2026_12_30.md).
Layers preserves the native media element, figure or gallery card, link and
caption while it prepares the recovered page. MediaWiki can emit either an
error span or an image URL for a page beyond the current upload. The
authorized original and its visible saved layers paint before replacement.
Native fallback remains available when authorization, the PDF render or a
visible layer asset fails. Existing reader actions and wording continue to
apply. [MediaWiki missing-media specification](https://www.mediawiki.org/wiki/Specs/HTML/2.8.0#Missing_media).

## Exact PDF authorization

- Native parser output carries only the authored ID or saved binding and
  occurrence information. It publishes no stored layer data, upload hash or
  archived URL. A genuine MediaWiki transform failure can qualify. A missing
  file, blocked file, media limit, manual thumbnail or ambiguous page keeps
  its native presentation.
- A saved PDF binding resolves the exact owner revision and retained
  original. A valid empty page can use the same exact named PDF set with
  no layers. A legacy ID shows its saved page and retains the complete
  authorized original for full-size navigation, Print and Download.
- The private archive-specific routes recheck archive visibility, exact
  source and storage location during delivery. They keep private no-store
  responses. Native original-link access remains independent of Layers.
- The archive preview module loads only on pages with eligible native
  previews. The preview makes its private request on viewport entry, focus
  or native print activation, with at most three active preview tasks.
  A print snapshot taken before recovery finishes can show the native
  fallback. The full-size viewer still loads on its existing activation path.

## Qualification on MediaWiki 1.47.2

The broad MediaWiki run exercised 292 isolated native
cases with no skips. The one failed assertion expected the original quote
style of a gallery attribute. MediaWiki normalized that attribute while
preserving the generated caption, option and gallery row text. The final
staged tree passed all 10 targeted cases and
502 assertions, including the corrected round-trip
case, same-file broken-preview caption editing, and six ordinary and packed
gallery recovery cases. The archive response matched the exact original
bytes. Live saved rows, table inventories and historical test tables matched
after cleanup. Media hashes matched across all 7,515 original and archived files.

The final focused tree was `afbb4e2ba0ff7fa27078f28af9bb6eb1826dbe95` and its native archive
was `8d3565b796209f4610efd23e56cac1980109d98029fbb0eafdacf330c66c6c7f`. The broad tree was
`a928baf8971f8bdf98223f7c11814090d27e337e`. The additions after that run tighten the browser's
PDF filename check and correct the generated gallery test expectation.
Standalone PHP passed 1,811 tests and 4,625 assertions.
JavaScript passed all 20,552 tests across 382 suites.
See the [code growth record](CODE_GROWTH_POLICY.md#december-30-archived-pdf-preview-recovery)
for the measured 125,821-line ceiling and module budgets.

The guarded candidate Edge fixture on 8080 used the actual PDF.js decoder
with synthetic authorized responses and a real two-page PDF. It checked
both native preview forms before exact bytes arrived, saved layer paint,
an empty page, private refusal, independent keyboard View, same-original
navigation and focus return after Escape.

## Other native Parsoid release work

Round-trip checks cover generated options and captions in ordinary figures
and packed galleries. Layers keeps complex generated captions on the
native fallback when the Parsoid extension hook cannot recover an earlier
expanded caption's frame. Broader owner journeys, viewport and transfer
qualification remain release gates. The approved temporary legacy article
parser remains active on 8080.
[Parsoid extension API](https://www.mediawiki.org/wiki/Parsoid/Extension_API).

### Native Page Forms preview provenance

The [native form and source preview follow-up](V2_PARSOID_FORM_PREVIEW_QUALIFICATION_2026_12_30.md) qualifies the handoff described
below. This section records the earlier engineering plan.

Layers already verifies the submitted form's saved base. Its legacy handoff
uses `ParserBeforeInternalParse`. MediaWiki builds an unsaved preview
revision for Parsoid, so native preview code needs an independent reference
to the verified base. On 1.47.2, `EditPageGetPreviewContent` precedes the
same article's `ArticleParserOptions` call. These hooks can carry a
request-local preview token into Parsoid. Parser options can be cloned, so
the handoff must survive cloning and stay out of shared output.
[EditPageGetPreviewContent](https://doc.wikimedia.org/mediawiki-core/1.43.7/php/interfaceMediaWiki_1_1Hook_1_1EditPageGetPreviewContentHook.html),
[ArticleParserOptions](https://doc.wikimedia.org/mediawiki-core/1.45.0/php/interfaceMediaWiki_1_1Page_1_1Hook_1_1ArticleParserOptionsHook.html).

Qualify that handoff with an actual native `Special:FormEdit` submission,
including repeated media, slides and PDFs. Exercise a stale layer-only
revision, missing or unreadable bases and an ordinary source preview.
Verify the plain fallback, read-only operation and absence of shared
preview data before enabling native Page Forms admission.
