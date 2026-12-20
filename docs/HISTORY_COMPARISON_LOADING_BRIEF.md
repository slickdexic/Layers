# Comparing saved versions on a page with many layer sets

**Owner approved · December 19, 2026 · HIST-2/6, UI-7, SEC-2.**

## What goes wrong

When both versions of 51 slides changed, the history comparison showed
50 pairs. The last pair said “This Layers revision is unavailable.”
Both versions of slide 51 opened individually. Nothing was lost. The
browser asked for only the first 50 items on each side.

Even a single changed slide briefly shows the same error before both
versions appear. The same happened with images and PDFs.

## What the reader sees

From page history choose the same two revisions and compare them as
today. Each changed item keeps its place in the list. A pending side
shows “Loading layers...” until the comparison is ready. It shows
the exact saved version for that side, including items 51 through
100 when present. The first group can appear while the rest load.

If a version is missing, refused or fails to load, keep “This Layers
revision is unavailable.” for that side. Keep the existing render
failure message for a failed canvas. Leave successful comparisons
visible. Keep the existing fallback without JavaScript. Never fill a
missing side with the current version or show restricted details.

## What stays the same

No change to Save, history entries, Undo, Restore, added or removed
labels, comparison order, stored versions or permissions. Keep links
inactive in the comparison. No additional setup or optional extensions.

## Verification on localhost:8080

Use disposable owners and compare 1, 50, 51 and 100 changed slides.
Fetch up to 50 distinct targets per call per revision under the same
access checks. Confirm all first and last values and both revision IDs.
Hold and then fail a later request. The first 50 pairs must remain
usable. Verify refusal, missing data, added or removed sides, no script,
image and PDF controls. Supply before and after screenshots.
