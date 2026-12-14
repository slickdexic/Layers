# PDF marker numbering

**December 14, 2026 · Owner-directed v1.83 correction · TYPES-2, TYPES-4, FEAT-4, OPS-3/4**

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

Verify on the synthetic local wiki with Cargo absent. Check both directions,
first Save, reopen from a different page and the existing on/off behavior.
Keep before and after screens for owner review. Check older per-page storage
separately from the page-owned whole-document editor.
