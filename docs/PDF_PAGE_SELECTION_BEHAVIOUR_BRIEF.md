# Selection when turning pages in a saved PDF

**December 14, 2026 · Approved by the owner · TYPES-2, FEAT-4, DATA-1, OPS-3/4**

## What happens now

On a saved PDF, select a marker on page 2 and set its **Value** to 20.
Turn to page 1. The list has no selected row, but the Properties panel can
still show an editable 20. Entering 77 looks successful. On return to
page 2 the marker still reads 20 and the panel can show 77. Neither
page received the attempted edit. This also risks confusing two layers
that happen to have the same ID on different pages. The first-Save
editor already clears the selection on a successful page turn.

## Approved behavior

Readers see no change. Editors use the same navigation buttons. When the
destination page is ready and becomes active, clear the previous page’s
selection on the canvas, in the layer list and in Properties. Show the
existing **No layer selected** state. Selecting a layer on the destination
then shows its own properties. Keep the active tool, Auto-number, all
committed property changes, unsaved layers and each page’s Undo history.

Do not clear a selection for a refused, failed or superseded page turn.
Keep the existing failure message. Do not change a same-page selection.
No button, tool, option or wording is removed or added. This does not
change how the legacy editor handles clicks while a page is loading.

## Verification after approval

Use two saved PDF pages with different markers. Test both directions,
a blank page, coincident layer IDs, a failed turn and a rapid return.
Check canvas selection, selected list rows, live Properties values,
and Undo and Redo after turning back. Set 20 on page 2, turn to page 1
and confirm the next Auto-number placement is 21. Save and reopen both
pages. Confirm no edit appeared on the wrong page. Keep the first-Save
and image/slide controls. Use only synthetic localhost:8080 fixtures.

The initial local comparison is under
`tmp/m4-browser/marker-v2-60d3/{savedpanel,newpanel}/`.
