# Action API and PDF delivery

**M4 candidate · OPS-2/4.** This index covers the seven manifest actions
and seventeen registrations from [the PHP callback](../src/Hooks/PageOwnedPilotRegistration.php).
The callback includes MediaWiki’s `mergehistory` adapter. Cargo and Page Forms
are optional. Use [native reads and publication](PAGE_OWNED_API_GUIDE.md)
for page-owned layer sets and the [legacy reference](../wiki/API-Reference.md)
for older shared storage.

## Reading the tables

Use MediaWiki’s `api.php` with `format=json&formatversion=2`. Required means
required by `action=paraminfo`. Optional inputs can still be required together
or mutually exclusive. GET identifies actions that allow a query request.
POST means the module requires a form POST. Include the current session’s
CSRF token when `token` is listed. Some POST actions only prepare data.
Omit false boolean flags. Check for an API `error` even on HTTP 200.

The tables show module inputs only. Use `action=paraminfo&modules=layersread|layerspublish`
to inspect types and limits on the installed MediaWiki version. Ignore line wrapping
in long names. The [native reference test](../tests/phpunit/core/ActionApiReferenceTest.php)
checks the action names, POST requirements and both parameter lists on the
running test installation.

## Native reading, editing and history

| Action | HTTP | Required | Optional |
| --- | --- | --- | --- |
| `layersdrawings` | GET | — | `exclude`, `limit`, `purpose`, `search` |
| `layerspdfcreationread` | POST | `baserevid`, `embedstart`, `embedtext`, `pageid`, `pdfpage` | `exacttext`, `sourcekey` |
| `layerspdfcreationview` | POST | `baserevid`, `embedstart`, `embedtext`, `pageid` | — |
| `layerspublish` | POST | `baserevid`, `data`, `owner`, `token` | `creationexpected`, `creationsourcekey`, `creationstart`, `importsources`, `maintext`, `pageid`, `summary`, `templateselection` |
| `layersread` | GET | `owner`, `revid` | `archivepreview`, `binding`, `controls`, `editorpage`, `exactsource`, `snapshotonly`, `viewer`, `viewpage` |
| `layerswikiimage` | GET | — | `check`, `layer`, `ownerid`, `pageid`, `pins`, `revid`, `search`, `sha1`, `surface`, `thumb`, `timestamp` |
| `mergehistory` | POST | `token` | `from`, `fromid`, `reason`, `starttimestamp` (1.45+), `timestamp`, `to`, `toid` |

- `layerswikiimage` supports private PNG and JPEG access. Editor-only
  `search` returns up to ten readable local matches while `LayersWikiImages`
  is enabled. Use `pageid`, `timestamp` and `sha1` for an exact upload.
  An ordinary reader must also provide `ownerid`, `revid`, `surface` and
  `layer`. The result is a binary image. Use `thumb=1` for a small preview
  or `check=1` for a JSON permission check. Never cache either result.
  To check multiple uploads together, an editor can POST `check=1`
  and `pins` as a nonempty JSON array of objects with `pageId`,
  `timestamp` and `sha1`. Omit search, thumbnail, owner and individual
  upload parameters. The array can span two PDF pages, up to twice
  `LayersMaxLayerCount` entries and 65,536 bytes. Require `allowed: true`
  and a matching `count`. A failed check grants no part of the selection.
  Full saved-image delivery has a separate allowance. HTTP 429 with
  `error.code=ratelimited` means to wait a minute before retrying. Keep
  unsaved edits. Search, previews and permission checks use the information
  allowance. Neither response identifies a restricted upload.
- `layersread` checks the exact owner and revision. A normal read returns
  `revisionId`, `snapshot` and source information. Binding, viewer and editor
  requests return different shapes. A saved snapshot can contain tokens.
- `layerspublish` replaces the complete snapshot in one revision. Follow the
  [publication constraints](PAGE_OWNED_API_GUIDE.md#publish-the-complete-owner-snapshot).
  Preserve unrelated surfaces. Keep the draft on a conflict.
- `layersdrawings` lists eligible source pages for a signed-in editor with
  `editlayers`. Choose `purpose=copy` (default), `purpose=picker` for localized media
  descriptions, or `purpose=import`. Listing never authorizes a Save.
- The two PDF creation actions prepare the viewer or a specific editor page
  for a saved embed that has no layer set yet. Use the exact occurrence and base
  from the editor. See [empty PDF viewing](PDF_CREATION_VIEWER.md).
- `mergehistory` keeps core’s permissions, source and destination title or ID
  rules and token checks. MediaWiki 1.44.6 has no `starttimestamp` input.
  MediaWiki 1.45.3 accepts it. Layers can refuse an incompatible merge.
  Open earlier shared versions from page history to compare or restore them.

## Import into an existing or new image or slide

| Action | HTTP | Required | Optional |
| --- | --- | --- | --- |
| `layersworkingcopyimportcreationdraftrebase` | POST | `baserevid`, `originrevid`, `originsurface`, `targetpageid` | `exacttext` |
| `layersworkingcopyimportcreationpublish` | POST | `baserevid`, `data`, `embedstart`, `embedtext`, `importsources`, `targetpageid`, `targetsurface`, `token` | `summary` |
| `layersworkingcopyimportcreationread` | POST | `baserevid`, `embedstart`, `embedtext`, `sourcepageid`, `sourcerevid`, `sourcesurface`, `targetpageid`, `targetsurface` | `exacttext` |
| `layersworkingcopyimportcreationrebase` | POST | `baserevid`, `originrevid`, `originstart`, `origintext`, `targetpageid`, `targetsurface` | `exacttext` |
| `layersworkingcopyimportread` | GET | `baserevid`, `sourcepageid`, `sourcerevid`, `sourcesurface`, `targetpageid`, `targetsurface` | `exacttext` |

The read actions obtain the source and check the current target. With
`exacttext` present, parse the version 1 envelope’s `data` string as JSON
to preserve stored text. The rebase actions check whether a target from an
earlier base still matches. Keep both original and current identities.
For an existing target, publish the complete proposal with `layerspublish`
and the returned Import provenance. For a new target preserve the returned
embed location, text and identity in the creation workflow.
See [Import into an existing layer set](WORKING_COPY_IMPORT_PUBLISH_API.md),
[creation](IMPORT_CREATION_API_CONTRACT.md) and
[creation draft recovery](CREATION_DRAFT_READ_API_CONTRACT.md).

## Whole PDF Import

| Action | HTTP | Required | Optional |
| --- | --- | --- | --- |
| `layersmissingpdfimportoutcome` | POST | `baserevid`, `data`, `embedstart`, `embedtext`, `importsources`, `owner`, `targetpageid`, `token` | `summary` |
| `layersmissingpdfimportpublish` | POST | `baserevid`, `data`, `embedstart`, `embedtext`, `importsources`, `targetpageid`, `token` | `summary` |
| `layersmissingpdfimportread` | POST | `baserevid`, `embedstart`, `embedtext`, `sourcepageid`, `sourcerevid`, `sourcesurface`, `targetpageid` | — |
| `layersworkingcopypdfimportcatalog` | GET | `exclude` | `limit`, `search` |
| `layersworkingcopypdfimportpublish` | POST | `baserevid`, `data`, `importsources`, `targetpageid`, `token` | `admissionrevisions`, `summary` |
| `layersworkingcopypdfimportread` | POST | `baserevid`, `sourcepageid`, `sourcerevid`, `sourcesurface`, `targetpageid`, `targetsurface` | — |

Use the catalogue to choose a source. Pass its exact source revision to
preparation. Publish all PDF members together. Carry forward supplied
`importsources` and any required `admissionrevisions`. For a missing
target the outcome action checks an uncertain publication before retry.
Preserve the original request details and follow the integrated editor’s
reconciliation result. Never infer success from a later unrelated edit.

## Legacy storage

| Action | HTTP | Required | Optional |
| --- | --- | --- | --- |
| `layersdelete` | POST | `setname`, `token` | `allpages`, `filename`, `page`, `slidename`, `sourcewitness` |
| `layersinfo` | GET | — | `archivepreview`, `continue`, `exactsource`, `filename`, `includehistory`, `layersetid`, `limit`, `offset`, `page`, `setname`, `slidename`, `sourcewitness` |
| `layerslist` | GET | — | `continue`, `limit`, `offset`, `prefix`, `sort` |
| `layerspdfexport` | POST | `filename`, `token` | `setname`, `sourcewitness`, `width` |
| `layersrename` | POST | `newname`, `oldname`, `token` | `allpages`, `filename`, `page`, `slidename`, `sourcewitness` |
| `layerssave` | POST | `data`, `token` | `createonly`, `filename`, `page`, `setname`, `slidename`, `sourcesha1`, `sourcewitness` |

Before migration, send `createonly=1` with `slidename` to create a slide
using the configured initial layer set. An existing slide returns
`slideexists`. Omit the flag when editing an existing slide.

For uploaded media use the file title. For a standalone slide use its
slide name where supported. After migration completion the three legacy
mutations refuse shared writes. Use `layerspublish` for native Saves.
The legacy export is separate from Print and Download in the native viewer.

For an explicit file `layersetid`, the current integration authorizes its exact stored upload and saved internal page. The response includes `sourceUrl` and `sourceSha1` for the original authorized source, `sourceIsCurrent` and page-specific geometry/rendition. Refuse unverified sources and never fall back to the current upload. Named/default legacy reads, shared Save/Rename/Delete and legacy server export require exact current-source identity. `layersinfo` uses private zero-age responses. The legacy explicit-ID article and PDF viewer acceptance is tracked in the [December 27 review brief](FRESH_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md).

Ordinary legacy file embeds carry a public selector, page and opaque `sourcewitness`, with the selected layer set resolved privately from the primary database when read. `sourcewitness` binds the request to the rendered title, source repository, upload timestamp and hash. A changed, unreadable or ambiguous current source returns `setnotfound`. A successful matching request echoes `sourceWitness` and supplies the selected row, source geometry and rendition. An authorized missing set is represented by `setMissing: 1` and a null row. Specify `includehistory=1` when an editor needs the normal named-set and revision metadata. An explicit `layersetid` combined with an opening-source witness must also identify a row on that exact current source and requested internal page. Shared article HTML contains no saved layer payload or resolved stored set name.

Public deferred media markers have the same attributes for present and missing named sets. File history and summary metadata also use the primary database so a deleted set does not reappear because of replica lag. The existing `layers-shown-sets` search and migration property records a generic selector for a plain gallery fallback when an admitted saved set exists. That property remains visible through parser properties and conveys existence, while the saved fallback name and layer content stay private. Changing the existing property inventory requires separate search and migration compatibility qualification.

For the local PNG, JPEG, GIF, WebP and PDF originals, the exact-row response also includes `sourceAssetUrl`. Use that URL to retrieve authenticated, verified source bytes through native MediaWiki REST. Article rendering requests the saved internal PDF page and retains the complete PDF in the viewer. Exact article selectors are public markup; their saved layers, source URLs and names are resolved privately. Older parser-cache entries with exact-row markup require a fresh parse. Unsupported historical raster formats require further verified rendering work.

The legacy file editor supplies `sourcesha1` and `sourcewitness` from the upload originally selected at opening. The witness identifies the title, repository, upload timestamp and hash, including repeated byte-identical uploads. A save with a stale pin returns `filenotfound`, preserving unsaved edits. Existing independent API clients may omit these optional parameters and address the verified current source at request time. Carry both opening values when editing a previously read snapshot.

Legacy Delete and Rename accept the same opening `sourcewitness`. A stale pin returns `setnotfound` before the layer-set lookup or mutation.

## Exact media delivery

| REST path | Methods | Budget |
| --- | --- | --- |
| `/layers/v0/image` | GET, HEAD | `editlayers-pdf-view` |
| `/layers/v0/pdf` | GET, HEAD | `editlayers-pdf-view` |
| `/layers/v0/image/creation` | GET, HEAD | `editlayers-render` |
| `/layers/v0/pdf/creation` | GET, HEAD | `editlayers-render` |
| `/layers/v0/legacy-source` | GET, HEAD | `editlayers-pdf-view` |

Use the exact URL returned by preparation. The saved image and PDF routes
bind the owner, revision and selected layer set. The image route supports
PNG, JPEG, GIF and WebP. The image and PDF creation routes identify the
saved embed using the supplied page, revision, occurrence or template
selection and exact compared source digest. All routes recheck access and
use private delivery. A local copy already received
by a reader cannot be recalled. See [quota defaults](../wiki/Configuration-Reference.md#saved-pdf-views).

The legacy source route accepts `filename`, numeric `id` and exact `sha1` from
the authorized `layersinfo` response. When repeat admission supplies
`sourcewitness`, the same witness must match the current upload. The route
reselects the retained row and source
on the primary database, streams from the same SHA-1-verified native temporary
copy, rechecks admission before delivery and returns private no-store headers.
Ranges are ignored, and conditional requests are refused. A wrong filename,
row, hash, unsupported source or inaccessible source receives a generic 404.
