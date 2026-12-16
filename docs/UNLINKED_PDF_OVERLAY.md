# PDF controls on unlinked thumbnails

**Owner approved December 16, 2026 · UI-10, HIST-4, TYPES-2, OPS-3/4**

In a saved article, a template can produce
`[[File:Procedure.pdf|x500px|link=|layerset=001]]`. The thumbnail stays
unlinked. Readers see **View full size** and eligible editors see
**Edit layers** under the same rules as a linked thumbnail. The controls
target the original PDF, requested page and exact layer set, even before
the first Save. No link, button, permission or wording changes. No
template edit, data migration, Cargo or Page Forms installation is needed.

When Layers has marked a thumbnail for lookup, use its PDF filename from
`data-file-name`. A URL ending in `.pdf.jpg` describes the preview image.
A filename alone never requests an overlay.

## Regression check

On a synthetic wiki, display a single-page PDF twice without a file link,
once with `001` and once with `default`. Check the actual file and set in
each API request. Open the viewer and editor and verify each destination.
Repeat with a multi-page PDF and a linked thumbnail. Keep a plain copy
and an explicit `off` copy on the page. Neither should acquire controls.
Retain ordinary image and page-owned PDF coverage.
