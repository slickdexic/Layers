# Marker clicks while a PDF page loads

**December 14, 2026 · Proposed for owner review · TYPES-2, DATA-1, FEAT-4, OPS-3/4**

## Reproduction

On local stock v1.83 in the legacy per-page editor, a slow page turn
advanced the page number to 2 while the landscape page 1 image was still
visible. Clicking placed a marker. When the portrait page 2 arrived, the
marker disappeared. This also occurred while testing the numbering change.
The number sequence works once the destination page is ready.

## Proposed behavior

Readers see no change. In the legacy PDF editor keep the Marker tool
selected and **Auto-number** as set. While a page turn is pending, keep
the existing loading indicator and do not start a marker on the outgoing
page image. A click in this interval places nothing, creates no Undo entry,
consumes no number and is never replayed on another page. Accept the next
click once the matching page data and background are both ready. A failed
turn must recover the previous page and its edits before accepting clicks.
Keep all controls, messages and labels in place. No new wording.

## Verification after approval

On a synthetic two-page PDF with different orientations, delay the data
response, then delay just the image. Check rapid forward and backward
turns, a failed request, a buffered return, and a stale response arriving
late. Confirm the next successful placement lands on the intended page
and survives Save. Test Auto-number on and off. Keep the page-owned PDF,
image and slide control cases unchanged. Do not use a fixed delay as a fix.
