# Configuration reference

Reviewed October 24, 2026 against the candidate's `extension.json` and callers.
These are extension defaults, not MediaWiki defaults. Set overrides after
`wfLoadExtension( 'Layers' );` in `LocalSettings.php`.

Layers 1.8 uses manifest 1.8.0. Tagged 1.5.95
uses the older shared model. Follow the
[upgrade guide](https://github.com/slickdexic/Layers/blob/main/docs/UPGRADING.md), including migration completion on an empty
new wiki. Changing a setting does not record completion or migrate content.

## Native page ownership and caching

| Setting | Default | Scope |
| --- | --- | --- |
| `$wgLayersPageDrawingNamespaces` | `null` | Namespaces where new ownership may start. `null` means content namespaces and File; `[]` admits no new owners. Existing owners retain their content in any namespace, subject to permissions. |
| `$wgLayersBindingReadMaxAge` | `300` | Retained compatibility setting. All binding reads remain private with maximum age zero regardless of this value. |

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
| `$wgLayersDefaultFonts` | `36 font names; listed below` | Editor font choices: 32 self-hosted fonts plus four system fonts. Adding a name does not install the font. |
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
| `$wgLayersPdfExportWidth` | `1600` | Raster width for cached legacy server PDF export. |
| `$wgLayersPdfExportMaxPages` | `100` | Legacy server export page cap; `0` disables that cap. It does not remove native document bounds. |
| `$wgLayersExportDirectory` | `""` | Legacy export cache. Empty uses `$wgTmpDirectory/layers-export`; a configured directory must be writable and outside the document root. |

Serve legacy cached exports through `Special:LayersExport`, which checks source
access; do not expose the cache directory directly. Old filenames from before
the source-title binding fix need regeneration. Inspect critical legacy output
rather than treating it as a native historical export.

## Slides

| Setting | Default | Scope |
| --- | --- | --- |
| `$wgLayersSlidesEnable` | `true` | Slide parser/management entry points. Does not delete stored native history. |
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

MediaWiki applies the defaults in `extension.json` under `RateLimits`.
The actions are `editlayers-save`, `editlayers-render`, `editlayers-pdf-view`,
`editlayers-list`, `editlayers-info`, `editlayers-delete`, `editlayers-rename`
and `editlayers-create`. Page-owned metadata uses `editlayers-info`. Exports
through the render API and missing-PDF preparation and delivery retain
`editlayers-render`. See [native HTTP acceptance](https://github.com/slickdexic/Layers/blob/main/docs/MILESTONE_1_HTTP_PRIVACY_ACCEPTANCE.md).

### Saved PDF views

`editlayers-pdf-view` covers GET and HEAD on `/layers/v0/pdf` for a saved PDF
bound to an owner revision. It counts file requests. The viewer normally
opens the document once, reuses it while turning pages, and requests it
again after closing and reopening. HTTP 429 means a limit was reached.
Native exemptions apply. Additional groups may have local overrides.

| MediaWiki key | Default requests per 60 seconds | Applied to |
| --- | ---: | --- |
| `anon` | 60 | All anonymous readers combined on this wiki |
| `ip` | 30 | Anonymous and unconfirmed readers sharing an IP |
| `subnet` | 60 | Anonymous and unconfirmed readers sharing a subnet |
| `newbie` | 15 | Each unconfirmed account |
| `user` | 30 | Each ordinary confirmed account |

Any applicable limit can stop delivery. A shared office address can reach
its IP limit before the wiki reaches the anonymous limit. A request can
transfer a whole PDF. Check file sizes and peak traffic when sizing limits.

**Upgrading.** Custom `editlayers-render` limits no longer govern saved PDFs.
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
