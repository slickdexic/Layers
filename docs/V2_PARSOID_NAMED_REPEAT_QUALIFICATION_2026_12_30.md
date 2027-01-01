# Native Parsoid proof for named and default repeats

December 30, 2026 · SEC-2/6, DATA-1/3, FEAT-3, HIST-6/8, UI-4/8/10,
TYPES-2, PERF-6, OPS-1–4.

Two native occurrences of the same file can have identical thumbnail URLs
even when their upload identities differ. The native title and rendition
path establish the local file reference. The deferred Layers reader now
gets the source and layer set from an authorized exact-source path for each
supported named or default repeat. See the
[prior exact-ID qualification](V2_PARSOID_EXACT_SOURCE_QUALIFICATION_2026_12_30.md)
and the [MediaWiki native media specification](https://www.mediawiki.org/wiki/Specs/HTML/2.8.0#Media).

## Source verification and reader behavior

- Legacy repeats keep their authored selection, effective page and current
  upload witness. The private asset response rechecks the title, retained
  row and current upload before reading and before delivery, and verifies
  the delivered bytes. A file moved into the archive cannot satisfy a
  named read. Even a different upload with identical bytes cannot satisfy
  an earlier upload's current witness.
- Repeated page-owned bindings keep the saved owner revision, layer set
  and upload. An opt-in private read gives the browser the exact local
  original route. Images are limited to PNG, JPEG, GIF and WebP. The PDF
  reader validates the saved page against the original document's page
  count. Its renderer loads separately from full-size viewer controls.
- While the source loads or when proof is unavailable, the native
  rendition, link and caption stay available. Valid repeats retain their
  own selection and controls. Legacy witnessed loading still follows the
  viewport and explicit interaction rules, and legacy gallery activation
  still follows the existing named-card policy. Full-size View reads the
  authorized source, and named legacy PDF output rechecks each saved page
  used in the export.
- Exact-source verification for empty PDF pages now also checks that the
  original did not move while MediaWiki generated its preview.

## Qualification on MediaWiki 1.47.2

The exact staged candidate passed 282 isolated native
cases and 4,119 assertions with no skips. The native
cases cover ordinary and gallery occurrences, different named/default
selectors on one title, immutable raster and PDF delivery, PDF page
count, authorization changes during delivery and correct fallback.
Live page data, schema and historical test tables matched after the run.
Full hashes matched for all 7,515 original and archived files. The tested
tree was `d42cd53817af95b089edd73b35f00592026329f1` and the staged native archive was
`cc95eb642cc0c84f404169ffd333d7ab2d963996b3c9c3089beef51ac26c6825`.

The standalone PHP suite passed 1,811 tests and 4,625 assertions.
JavaScript passed 20,531 tests across 381 suites.
Focused reader tests cover the existing viewport and focus rules, repeat
paint, expired admission, superseded elements, the original native link,
and full-size PDF navigation and output. The separate PDF renderer adds
no full-size viewer controls to article initialization. The measured
handwritten ceiling is 125,526 lines. See the
[code growth record](CODE_GROWTH_POLICY.md#december-30-exact-named-and-default-repeats).

## Remaining native release gates

The [approved recovery follow-up](V2_PARSOID_ARCHIVED_PDF_PREVIEW_QUALIFICATION_2026_12_30.md) qualifies the archived PDF preview cases.
The list below records the earlier checkpoint.

- Native PDF error presentations remain available for an archived page
  without a usable preview. The
  [presentation repair brief](V2_PARSOID_REPEATS_AND_ARCHIVED_PDF_BEHAVIOUR_BRIEF_2026_12_30.md)
  records the proposed recovery and owner approval required before the
  preview takes the native error's place. The affected native shape is
  documented in the [missing media specification](https://www.mediawiki.org/wiki/Specs/HTML/2.8.0#Missing_media).
- Repeated non-local files, unsupported image formats and ambiguous
  native sources keep their ordinary presentation. Archived empty PDF
  pages and generated options, captions and previews still need their
  own qualification. An exact source can require the original transfer.
  Distinct legacy rows on one large PDF can require separate raw reads.
  The wider viewport, transfer and reader acceptance gates remain open.
- The owner-approved temporary legacy article parser remains active on
  8080 during native Parsoid qualification.
