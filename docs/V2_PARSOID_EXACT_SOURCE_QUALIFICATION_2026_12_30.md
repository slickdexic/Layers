# Exact native Parsoid media sources on MediaWiki 1.47

December 30, 2026 · SEC-2/6, DATA-1/3, FEAT-3, HIST-6/8, UI-4/10, OPS-1–4.

Parsoid records the media dependency by title. The stock Gallery can
render individual cards separately, and later records replace the earlier
title-level record. A synthetic test on the exact 1.47.2 version supplied
two different upload identities to two native gallery cards. The cards
still emitted the same thumbnail and resource URLs. The current path and
thumbnail dimensions cannot establish the original upload per occurrence.
[Parsoid extension API](https://www.mediawiki.org/wiki/Parsoid/Extension_API),
[MediaWiki HTML specification](https://www.mediawiki.org/wiki/Parsoid/MediaWiki_DOM_spec).

## Authored exact IDs and archived owner bindings

An explicit legacy ID belongs to the occurrence that authored it. A
recognized local native file can hand the public selector to the existing
exact-row reader, including when the same title occurs more than once.
The native URL check establishes the canonical file and repository. The
reader separately resolves the selected row, upload and saved page, then
uses its same-origin, authorized source response. The verified bytes
replace the native placeholder before Layers are painted. A missing or
denied private source leaves the native image. The existing full-size PDF
viewer uses the exact original PDF and shows the ID’s layers on its saved
page. Captions, native layout and existing actions continue through their
own paths. The public marker contains no resolved layer data or archive URL.

Page-owned archived image and PDF bindings use the exact saved owner
revision, file, layer set and saved page. Only a visible retained local
archive can enter this path. The private binding read resolves and
reauthorizes it, then confirms that its storage location stayed identical
through rendition generation. If delivery fails, the native placeholder
remains available. The archive canvas replaces it after an authorized
rendition actually paints. Full-size image View rechecks the archived
rendition. Full-size PDF View uses the existing exact-file delivery route.
No archive locator is published in parser HTML.
[MediaWiki file history](https://www.mediawiki.org/wiki/Manual:Image_administration).

## Qualification on the existing 8080 MediaWiki core

The staged build passed 267 isolated core cases and
3,794 assertions with no skips. Ordinary and packed
gallery repetitions retained the native image markup and captions before
each explicit ID loaded its own authorized PDF source. The archive’s private
response matched the original bytes. Suppression denied the archive read
and GET/HEAD delivery while the current media stayed available. Raster
and PDF owner bindings used their own archived source and saved revision.
The private reader coverage includes the archive move or visibility check
after rendition generation, and the full-size image source requirement.
The test tree was `ca097c6592dea67ecdd76e2a27ba26997ea50d14` and the exact test archive
was `d4fcb8c193f85851a691a22a17492d06e0ef4fbfa62696eb04cec4777fada6f3`.

The standalone PHP suite passed 1,811 tests. All 20,506 JavaScript
tests in 381 suites passed. Browser component tests cover
inline and full-size refusal, unchanged native media during the archived
paint, separate controls, and dismissal or supersession while loading.
Edge browser probes on 8080 used synthetic responses to confirm that the
candidate drew verified archive pixels and layers together and decoded
distinct sources for two IDs on the same file title. A denied archive and a
row without verified bytes kept their native images, links and captions.
The measured JavaScript total is 125,286 lines, 61 above the previous
ceiling. Offline checks on 1.44.6 and 1.45.3 confirmed the native callbacks
leave their DOM unchanged. Saved rows, original and archived media, live
tables and historical test tables matched after the isolated cleanup.
The full media witness covered all 7,515 files.

## Release gates still open

The [repeat follow-up](V2_PARSOID_NAMED_REPEAT_QUALIFICATION_2026_12_30.md) qualifies exact private delivery for supported
named, default and page-owned repeats. The list below records the earlier checkpoint.

- Named and default repeats that would paint over unproved native pixels
  retain the native media. They still need per-occurrence source evidence
  or a reader path that supplies both exact pixels and layers. Repeated
  current owner bindings still need that same verified rendition boundary.
- A native error placeholder, including a page beyond the current PDF’s
  length, keeps MediaWiki’s presentation. Repairing that occurrence needs
  a qualified replacement that preserves its caption, link and controls.
  Archived empty PDF pages and unsupported original formats remain open.
- Wider viewport, transfer and reader acceptance is still required for
  the newly supported exact IDs and archived bindings before default
  Parsoid is enabled. Generated options and captions, native Page Forms
  previews and the remaining owner journeys also remain open. The approved
  temporary legacy article parser stays active on 8080.
