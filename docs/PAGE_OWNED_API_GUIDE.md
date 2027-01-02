# Page-owned API guide

The [action and PDF index](ACTION_API_INDEX.md) covers native and legacy
registration in the M4 trial. Tagged 1.5.95 uses shared storage. Follow the
[upgrade procedure](UPGRADING.md), including migration completion, before
expecting bare embeds and the integrated editor to use page ownership.

## Registration and identity

Load Layers through `wfLoadExtension( 'Layers' )`. Static modules are in
[extension.json](../extension.json); additional native actions are installed by
[PageOwnedPilotRegistration](../src/Hooks/PageOwnedPilotRegistration.php).
[services.php](../services.php) supplies the native owner scope. The historical
`Pilot` class names do not mean these APIs are currently unregistered or that
normal saves must use legacy storage.

By default, new ownership is available in content namespaces and File. Existing
owners retain their stored content when moved to another namespace. See
`LayersPageDrawingNamespaces` in the [configuration guide](../wiki/Configuration-Reference.md).

The owning page, its exact revision and the file/slide/name scope identify
content. A member ID identifies a record within the snapshot. A legacy Layers
row ID is not a native revision ID. PDF pages are members of one visible set
name. Equal names on different owners or different files are independent.
Native IDs and binding tokens are internal transport values, never author
wikitext and never permission tokens.

Use MediaWiki's `api.php` and `format=json`. Inspect native `paraminfo` on the
exact installed candidate rather than copying a dated example from another
version:

```text
api.php?action=paraminfo&modules=layersread|layerspublish&format=json
```

## Read an exact saved revision

`layersread` is GET. Required `owner` is a native page title (maximum 512 UTF-8
bytes); required `revid` is a positive native revision ID, at most 2147483647.
The revision must belong to that owner and remain readable. An unavailable
revision must not fall back to latest content.

| Optional parameter | Contract |
| --- | --- |
| `binding` | Up to 50 internal binding strings, each at most 128 bytes. Unavailable, foreign or malformed entries are omitted. An empty result does not authorize creation. |
| `controls` | Requires bindings; asks for freshly authorized edit controls. |
| `viewer` | Requires exactly one binding; prepares the full-size viewer. |
| `viewpage` | Positive PDF page number; allowed only with `viewer`. |
| `editorpage` | Positive PDF page number; requires one binding and excludes viewer/control modes. Preparation does not publish changes. |
| `exactsource` | In saved PDF editor mode, request the authorized private original PDF descriptor and native raster target. Validate the context and render its requested page before admitting the background. |
| `snapshotonly` | For the full revision snapshot, omit native thumbnail generation. Exact owner, revision, source visibility and geometry are still checked. Excludes bindings, viewer, editor and control modes. |

The response is keyed by `layersread`. Its shape depends on the selected mode:
an exact bundle, `bindings`, `viewer`, or `editor`. Preserve supplied geometry,
source versions and false/zero/null values. Do not infer PDF dimensions from a
JPEG's rounded natural dimensions or substitute another stored PDF member.

Metadata reads consume the existing `editlayers-info` quota. Source-render
preparation retains `editlayers-render`. GET and HEAD on `/layers/v0/pdf`,
`/layers/v0/image` and `/layers/v0/legacy-source`
share [the saved exact-source quota](../wiki/Configuration-Reference.md#saved-pdf-views)
called `editlayers-pdf-view`. The `/layers/v0/pdf/creation` and
`/layers/v0/image/creation` routes share `editlayers-render`. A limited
creation response is private HTTP 429. MediaWiki
exemptions still apply. An ordinary API HTTP 200 can contain an API error.
Check MediaWiki's `error` result and the module-specific response.

## Publish the complete owner snapshot

`layerspublish` requires POST and a native CSRF token. The publisher rechecks
ordinary owner read/edit authority, `editlayers`, owner identity, the base
revision, schema, source visibility and exact source identity. Preparation or an
earlier read grants no authority that survives those checks.

| Parameter | Contract |
| --- | --- |
| `owner` | Required native title, maximum 512 bytes. |
| `pageid` | Original server-derived owner ID for bound editors. Optional for older internal callers; an identity assertion, not authority. It cannot be combined with new-page `baserevid=0`. |
| `baserevid` | Required current revision, or zero only for an admitted new owner. A stale base refuses publication. |
| `data` | Required JSON for the **complete** proposed document, not one layer or a partial member update. |
| `maintext` | Optional main-slot wikitext. Omission preserves it; an explicit empty string is different. |
| `summary` | Optional edit summary, up to 500 characters. |
| `templateselection` | For a template-created target only. Use the server-supplied selection (up to 100 bytes) and current owner `pageid`. Omit `maintext`. The target and selection are rechecked against the base. |
| `creationstart`, `creationexpected`, `creationsourcekey` | For a source-key-backed initial image/PDF Save, send all three original server-supplied values, current `pageid` and positive `baserevid`; omit `maintext`. `creationstart` is the UTF-8 offset (zero for templates), `creationexpected` the exact embed or template selection (2 MiB maximum), and `creationsourcekey` the 64-character lowercase hex digest. A template selection must also match `templateselection`. The native publisher verifies the current source before and after preparation. |
| `importsources` | Optional guarded Import provenance, JSON up to 16384 bytes; requires existing owner identity/current base and excludes `maintext`. Do not invent descriptors. |

The schema is defined by [DocumentSchema](../src/Revision/DocumentSchema.php)
and [JsonSnapshotCodec](../src/Revision/JsonSnapshotCodec.php). Limits are
2 MiB, 100 members, 100 layers per member, 1000 total layers and dimensions up to
4096. Strict validation rejects unsupported fields and malformed/duplicate JSON;
it does not repair a payload by dropping unrelated content.

A successful changed publication creates one atomic native page revision,
preserving the complete PDF set and unrelated owner content. Treat a refused,
conflicting or transport-failed Save as unconfirmed. Preserve current work and
drafts; do not retry blindly, advance saved Undo markers, or replace the base
with an unverified latest revision. Use the integrated reconciliation flow.

### Worked read after Save

On an existing synthetic page with `{{#Slide:Panel}}`, use the original
page ID and base revision from the editor and the complete snapshot on
Save. Send the CSRF token and fields in a form POST to `api.php`. This
example has only one slide. Never use it to replace a page with other sets.

```json
{"schemaVersion":1,"surfaces":[{"id":"panel","kind":"slide","label":"Panel",
"canvas":{"width":600,"height":400,"backgroundColor":"#ffffff","backgroundOpacity":1,"backgroundVisible":true},
"layers":[{"id":"note","type":"text","x":50,"y":60,"text":"Pressure {{pressure}}","fontSize":30,"color":"#155369"}],
"readingOrder":["note"]}]}
```

For this example `data` is the JSON above. Use `action=layerspublish`,
`owner`, `pageid`, `baserevid` and `token`. For a changed Save, read the
returned `layerspublish.revid` on the same page. Replace the placeholders
and URL-encode the title.

```text
api.php?action=layersread&owner=<title>&revid=<saved-revision>&format=json&formatversion=2
```

Check that `layersread.revisionId` is the saved revision and
`layersread.snapshot` contains the entire document. Even if the
page supplies `{{#layers_fields:panel|pressure=12 bar}}`, the saved text
still contains `{{pressure}}`. On a wrong owner or an editor page without
the required binding, expect `layers-revision-unavailable`. Reusing the
old base after a changed Save returns `layers-edit-conflict`.

## Import and missing-content preparation

The registered families below support the integrated workflow. Use native
module help for their exact parameters; an endpoint name alone does not prove
every editor/device journey is qualified.

| Area | Registered actions |
| --- | --- |
| Source listing | `layersdrawings` (`purpose=import` for Import choices); PDF catalog: `layersworkingcopypdfimportcatalog` |
| Existing image/slide Import | `layersworkingcopyimportread`, followed by guarded application and native publication |
| Empty image/slide target | `layersworkingcopyimportcreationread`, `layersworkingcopyimportcreationpublish`, `layersworkingcopyimportcreationrebase`, `layersworkingcopyimportcreationdraftrebase` |
| Whole-PDF working copy | `layersworkingcopypdfimportread`, `layersworkingcopypdfimportpublish` |
| Missing PDF target | `layersmissingpdfimportread`, `layersmissingpdfimportpublish`, `layersmissingpdfimportoutcome` |
| Empty PDF viewer/editor | `layerspdfcreationview`, `layerspdfcreationread` |

`layersdrawings` is an internal compatibility name; its results are **layer
sets**, not a different content type. Listings are not built-in full-text
search and do not grant Import or publication authority. Source reads require
exact readable revisions/members; target reads require fresh edit authority
and a current base. Whole-PDF preparation must retain every member and refuse
partial output. A catalog or preparation response creates no page revision.

`layerspdfcreationview` uses a read-only POST with `pageid`, `baserevid`,
`embedstart` and the complete saved `embedtext`; it does not need a CSRF token.
It admits the exact saved occurrence.
`layerspdfcreationread` additionally accepts the original editor's `sourcekey`
when preparing an exact missing-PDF page. It reauthorizes the same current
owner, occurrence and original PDF on each page request. `exacttext=1`
returns the existing exact JSON envelope. Use the supplied private PDF route,
page count and geometry for rendering. Publication rechecks authority.
See [PDF creation viewer](PDF_CREATION_VIEWER.md) and
[exact editor background qualification](V2_PARSOID_PDF_EDITOR_AND_TEMPLATE_EXPANSION_2026_12_31.md).

## Privacy and delivery

All `layersread` responses, including anonymous current-binding reads and
failures, are private with maximum age zero. Import preparation also uses
private zero-age responses. `LayersBindingReadMaxAge` is a retained compatibility
setting, not an opt-in to public caching. Request-selected cache ages do not
override the private policy. Exact PDF delivery uses its own no-store policy.

Use returned exact-source descriptors and delivery URLs. Never synthesize a
path into private capture/export storage. The native PDF path captures a
private source, verifies its digest and repeats visibility/authorization checks;
a reupload must not silently change historical bytes. Viewer Download/Print
uses admitted source plus saved layers. Images/slides offer PNG first and PDF;
PDFs offer PDF only. A failed page must refuse complete PDF assembly rather
than emit a shortened document.

## Legacy and release boundaries

`layersinfo`, `layerslist` and the legacy export endpoints do not replace
native snapshot reads. After completion, `layerssave`, `layersrename` and
`layersdelete` refuse shared writes; they are not owner-page mutation APIs.
The [legacy API reference](../wiki/API-Reference.md) retains their contracts
for older/pre-completion deployments.

The guarded native `mergehistory` adapter preserves core behavior outside its
Layers scope; it is not a custom set-copy API. History, restore, suppression and
other native lifecycle actions retain their own checks.

Refer to the [release checklist](MILESTONE_1_RELEASE_CHECKLIST.md) for qualified
version/device/security/data combinations. Dated implementation notes are
historical evidence, not current registration instructions or complete release
acceptance. Current page-owned text search is included after migration and
cleanup; broader search acceptance, Cargo readiness, Cargo and on-page links
remain in their charter order.
