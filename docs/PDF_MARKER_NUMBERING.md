# PDF marker numbering

**December 14, 2026 · v1.84 · Correction to v1.83 · TYPES-2, TYPES-4, FEAT-4, OPS-3/4**

With **Auto-number** checked, place two markers on page 1, turn to page 2
and place another, then return to page 1. Expect **1, 2 → 3 → 4**. Turning
pages in either direction must keep the sequence in this PDF layer set.
This restores the [marker rule](../wiki/Drawing-Tools.md) for a whole PDF.
Use the highest existing numeric marker plus one, including unsaved work.
Do not fill gaps, renumber earlier markers or count a cancelled placement.
Use the live page after Undo, removal or a manual value change.

Readers see the numbers the author saved. Nothing goes away. There are no
new controls, wording changes or changes to stored data, history, Auto-number
off, images or slides. Another file, owner or layer set has its own sequence.

## Verification and limits

On synthetic MediaWiki 1.45.3 sites without Cargo, the v1.83 baseline
placed **1, 2 → 1, 2 → 3** when switching pages. The seven-file correction
placed **1, 2 → 3, 4 → 5** on both new and existing page-owned layer sets.
After Save and a fresh login, **6** and **7** continued the sequence.
With Auto-number off, both versions placed **1** on each blank page
and returned to the pointer.

The page-owned editor uses the complete working copy of the PDF layer set.
The legacy editor loads one page at a time and remembers only pages visited
in the current session. A fresh legacy session cannot include unseen pages.
Wait for the destination image to load before clicking. A marker placed on
the previous image during a legacy page turn can disappear on load.

The v1.84 patch changes no stored data or permissions. No Cargo installation
or schema update is required to upgrade from v1.83.
