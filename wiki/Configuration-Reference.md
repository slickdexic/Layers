# Configuration reference

These defaults apply to the M4 trial at `97b28f45` (manifest 1.8.3).
Set overrides after `wfLoadExtension( 'Layers' );` in `LocalSettings.php`.
Check the [shared report hold](https://github.com/slickdexic/Layers/blob/97b28f452e9f0a413572ab9ee984dc38ecbc9d18/docs/SHARED_REPORT_UPGRADE.md) before
installing over an existing wiki. Follow the [upgrade guide](https://github.com/slickdexic/Layers/blob/97b28f452e9f0a413572ab9ee984dc38ecbc9d18/docs/UPGRADING.md),
including migration completion on an empty new wiki. Changing a setting
cannot record completion or migrate content.

## Native page ownership and caching

| Setting | Default | Scope |
| --- | --- | --- |
| `$wgLayersPageDrawingNamespaces` | `null` | Namespaces where new ownership may start. `null` means content namespaces and File; `[]` admits no new owners. Existing owners retain their content in any namespace, subject to permissions. |
| `$wgLayersBindingReadMaxAge` | `300` | Retained compatibility setting. All binding reads remain private with maximum age zero regardless of this value. |

When overriding the namespace list, check the displaying pages and their
required File pages. With `[ NS_MAIN ]` alone the guarded migration lists
affected articles and stops before completion if their shared sets need
excluded File pages. Review the policy and repeat the preview. Older
builds through `109e0e2b` can finish despite missing copies. The default
already includes `NS_FILE`.

Native history, the `layers` slot and save/import/merge/restore guards are
registered through supported MediaWiki mechanisms. No pilot switch or owner
allowlist is needed. The retired `$wgLayersPageOwnedPilotEnabled`,
`$wgLayersPageOwnedPilotOwners` and `$wgLayersPageOwnedPilotNamespaces` are ignored.

All `layersread` responses, including anonymous bindings and failures, are
private with maximum age zero; request-supplied cache ages do not override this.
`LayersBindingReadMaxAge` is retained for compatibility and does not enable
public response caching. Exact PDF delivery has its own no-store policy and
fresh authorization. Previously delivered content cannot be recalled.

## Native document bounds

These are fixed schema bounds, independent of the legacy settings below:

| Bound | Candidate limit |
| --- | --- |
| Complete serialized owner snapshot | 2097152 bytes (2 MiB) |
| Members in one owner snapshot | 100 |
| Layers in one member | 100 |
| Layers across the complete snapshot | 1000 |
| Canvas width or height | 4096 |
| Serialized image data URL accepted by the strict layer validator | 1048576 bytes (1 MiB) |

The image-data limit measures the complete data URL, including base64 text,
not just decoded image bytes. PDF pages are internal members sharing one visible
set name. Raising a legacy
count, payload or export setting does not expand these native bounds. Client
import controls and format-specific MediaWiki handlers can impose additional
constraints. Preserve unsaved work when investigating a refused payload; do not
remove unrelated members or bypass validation to make a Save fit.

## General controls and client import

| Setting | Default | Scope |
| --- | --- | --- |
| `$wgLayersEnable` | `true` | Enables the hooks/UI paths that consult it. It does not unregister stored native content or replace API permissions. |
| `$wgLayersDebug` | `false` | Additional Layers logging. Keep diagnostic logs private and bound their collection. |
| `$wgLayersDefaultFonts` | `36 font names, listed below` | Server renderer font allowlist. A PHP override alone does not change the browser’s bundled font menu or install fonts. |
| `$wgLayersWikiImages` | `false` | Trial insertion of existing local PNG and JPEG versions into page-owned layer sets. Native File usage can expose filenames. Keep disabled pending compatibility checks. |
| `$wgLayersMaxImageBytes` | `1048576` | Imported-image validation/client paths using this setting. Native strict validation still has its own 1 MiB bound. |
| `$wgLayersMaxImportSide` | `2048` | Client image-import downscaling on the longest side. It does not change saved native canvas bounds. |
| `$wgLayersImportJpegQuality` | `0.8` | JPEG quality used by client import re-encoding, when that result is smaller. This is not the full-size viewer's PNG Download setting. |

## Legacy shared storage

After migration completion, shared sets remain read-only. These settings do
not provide a way to write them again or alter native page history.

| Setting | Default | Scope |
| --- | --- | --- |
| `$wgLayersMaxBytes` | `2097152` | Legacy stored payload limit; also exposed to client paths. Increasing it does not raise the native 2 MiB schema bound. |
| `$wgLayersMaxLayerCount` | `100` | Legacy validation/client callers. Native per-member count remains capped at 100. |
| `$wgLayersMaxComplexity` | `100` | Legacy request complexity budget: simple shapes cost 1, text/arrow types 2, image/path/custom shapes 3. |
| `$wgLayersMaxNamedSets` | `15` | Shared-file set allocation and client controls that read it; not the native member limit. |
| `$wgLayersMaxRevisionsPerSet` | `50` | Pruning of retained legacy set revisions. Never prunes native owner-page history. |
| `$wgLayersDefaultSetName` | `"default"` | Seed for a new unnamed shared set. Does not redefine the post-completion `layerset=on` shortcut, which selects `Default`. |
| `$wgLayersTrackChangesInRecentChanges` | `false` | Old experimental File-page null-edit audit attempt. Native history does not depend on it; leave it out of a native-history setup. |

## Server rendering and legacy PDF export

These settings apply to the Layers renderer/export callers that use them.
Native PdfHandler/source rendering also follows MediaWiki's own handler limits.
The page-owned viewer's Download/Print is a separate path from the cached legacy
`layerspdfexport` endpoint.

| Setting | Default | Scope |
| --- | --- | --- |
| `$wgLayersMaxImageSize` | `4096` | Image-admission fallback edge limit when the dimensions helper has no positive scalar limit. |
| `$wgLayersMaxImageDimensions` | `8192` | Dimensions helper's default edge limit. The helper also accepts width/height arrays; native schema bounds remain separate. |
| `$wgLayersImageMagickTimeout` | `30` | Seconds for Layers ImageMagick operations that use this setting. |
| `$wgLayersPdfExportWidth` | `1600` | Default raster width for legacy PDF export. A positive request width overrides it. The server clamps to 200–4096 and rounds to 200-pixel steps. |
| `$wgLayersPdfExportMaxPages` | `100` | Legacy server export page cap; `0` disables that cap. It does not remove native document bounds. |
| `$wgLayersExportDirectory` | `""` | Legacy export cache. Empty uses `$wgTmpDirectory/layers-export`; a configured directory must be writable and outside the document root. |

Serve legacy cached exports through `Special:LayersExport`, which checks source
access; do not expose the cache directory directly. Old filenames from before
the source-title binding fix need regeneration. Inspect critical legacy output
rather than treating it as a native historical export.

## Slides

| Setting | Default | Scope |
| --- | --- | --- |
| `$wgLayersSlidesEnable` | `true` | Controls slide entry points and access to earlier shared slide versions. Disabling slides preserves stored native history. |
| `$wgLayersSlideDefaultWidth` | `800` | Default width for eligible new slide canvases; saved geometry remains authoritative. |
| `$wgLayersSlideDefaultHeight` | `600` | Default height for eligible new slide canvases. |
| `$wgLayersSlideDefaultBackground` | `"#ffffff"` | Default background for new slides. |
| `$wgLayersSlideMaxWidth` | `4096` | Legacy slide dimension parser/management bound; native schema also caps dimensions at 4096. |
| `$wgLayersSlideMaxHeight` | `4096` | Legacy slide dimension parser/management bound. |

## Fonts

Arial, Verdana, Times New Roman, Courier New, Roboto, Open Sans, Lato, Montserrat,
Noto Sans, Source Sans 3, PT Sans, Ubuntu, Inter, Poppins, Work Sans, Nunito,
Raleway, DM Sans, Merriweather, Playfair Display, Lora, Libre Baskerville,
EB Garamond, Crimson Text, Bebas Neue, Oswald, Archivo Black, Fredoka, Caveat,
Dancing Script, Pacifico, Indie Flower, Source Code Pro, Fira Code, JetBrains Mono,
IBM Plex Mono.

Check that custom fonts are available to the browser and the renderer used for
an export. A configured name alone does not supply the font bytes.

## Permissions, quotas and framing

MediaWiki applies these `RateLimits` defaults per **60 seconds**. Each applicable
counter must allow the request. Local overrides and exemptions can change the
effective policy. Examples identify the operation using each budget.

| Action | anon | ip | subnet | newbie | user | Examples |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `editlayers-info` | 60 | 120 | 240 | 60 | 240 | `layersread`, `layersinfo`, `layerspdfcreationview` |
| `editlayers-list` | 30 | 60 | 120 | 30 | 120 | `layerslist`, `layersdrawings`, PDF Import catalogue |
| `editlayers-image-view-anon` | — | 120 | — | — | — | Anonymous saved wiki images per address |
| `editlayers-image-view` | — | 240 | 480 | 120 | 240 | Full saved wiki images |
| `editlayers-pdf-view` | 60 | 30 | 60 | 15 | 30 | Saved exact-source delivery (image, PDF and legacy source) |
| `editlayers-render` | 5 | 15 | 30 | 5 | 15 | `layerspdfcreationread`, creation file delivery, PDF Import preparation and legacy export |
| `editlayers-save` | 20 | 60 | 120 | 15 | 60 | Save and Restore of an earlier shared version |
| `editlayers-create` | 10 | 40 | 80 | 10 | 40 | Creation checks |
| `editlayers-delete` | 5 | 20 | 40 | 5 | 20 | Legacy delete |
| `editlayers-rename` | 5 | 20 | 40 | 5 | 20 | Legacy rename |

### Saved wiki images

Each full wiki-image request for an image layer counts, including repeated uses of
the same upload. Anonymous readers at one address share the first allowance.
MediaWiki also applies the second action's address and subnet limits to
anonymous and unconfirmed readers. Established accounts have their own limit.
Neither action sets a wiki-wide anonymous pool. Concurrent requests can
cross a threshold together. These limits count requests, not bytes.

Search, picker previews and permission checks still use `editlayers-info`.
After a private HTTP 429, wait a minute before retrying. Keep unsaved edits.
Restricting delivery does not disable reading the layer set. Ordinary file
embeds, imported image data and the separate saved exact-source allowance are unchanged.

### Saved PDF views

`editlayers-pdf-view` covers GET and HEAD on `/layers/v0/pdf`,
`/layers/v0/image` and `/layers/v0/legacy-source`. The first two deliver
the verified original PDF or raster image bound to an owner revision.
The legacy route delivers an authorized exact stored source. They share one
allowance and each file request counts. The PDF viewer normally opens the
document once, reuses it while turning pages, and requests it again after
closing and reopening. HTTP 429 means a limit was reached. Native exemptions
apply. Additional groups may have local overrides.

| MediaWiki key | Default requests per 60 seconds | Applied to |
| --- | ---: | --- |
| `anon` | 60 | All anonymous readers combined on this wiki |
| `ip` | 30 | Anonymous and unconfirmed readers sharing an IP |
| `subnet` | 60 | Anonymous and unconfirmed readers sharing a subnet |
| `newbie` | 15 | Each unconfirmed account |
| `user` | 30 | Each ordinary confirmed account |

Any applicable limit can stop delivery. A shared office address can reach
its IP limit before the wiki reaches the anonymous limit. A request can
transfer a whole original file. Check file sizes and peak traffic when sizing limits.

**Upgrading.** Custom `editlayers-render` limits no longer govern these saved originals.
Before deployment, review those overrides and any custom rate-limit hooks.
Set the complete policy in `LocalSettings.php` if this site needs other
values. For example, this reproduces the new defaults.

```php
$wgRateLimits['editlayers-pdf-view'] = [
    'anon' => [ 60, 60 ],
    'ip' => [ 30, 60 ],
    'subnet' => [ 60, 60 ],
    'newbie' => [ 15, 60 ],
    'user' => [ 30, 60 ],
];
```

Check the effective settings and aggregate 429 counts after rollout. To
undo a local adjustment, restore the previous PDF policy. To return to
the old shared counter, roll back the extension change. Copying the old
numbers creates two independent counters. No database update is needed.

See [[Permissions]] for owner-page rights. No setting above bypasses owner,
revision, source or CSRF checks. `LayersRejectAbortedRequests` is not a
registered server setting.

The legacy `layerslink=editor-modal` uses a same-origin iframe. Review the core
`$wgEditPageFrameOptions = 'SAMEORIGIN';` setting together with proxy/CSP
`frame-ancestors` rules if that mode is blocked. Do not disable framing
protection globally. The owner-page overlay remains the normal native entry.
