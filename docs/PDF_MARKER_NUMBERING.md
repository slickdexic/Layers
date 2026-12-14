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

## December 14 verification

Local `7defa8ee` changes seven runtime files, identical in the v1.83
backport and the 2.0 candidate. No database migration or Cargo dependency.
On two disposable MediaWiki 1.45.3 sites on `localhost:8080`, Chromium
reproduced the reset on stock `2f5511ce`. Placing two markers per page and
one on return produced **1, 2 → 1, 2 → 3**. The backport produced
**1, 2 → 3, 4 → 5**. A fresh login on page 2 placed **6**, then **7**
on page 1. The two saved revisions contained exactly these numbers.

| Fixture | Evidence |
| --- | --- |
| New PDF layer set | Revisions 40 → 41 → 42. Open page 2 after the first Save. |
| Existing PDF layer set | Revisions 6 → 43 → 44. Open page 1 after the first Save. |
| Auto-number off | Both builds placed 1 on each blank page, then returned to the pointer. |
| Legacy per-page storage | Three runs after the destination loaded gave 1, 2 → 3, 4 → 5. |
| Jest | 705 focused tests passed in each checkout. Controls include manual values, Undo, a cancelled placement, unrelated files and sets, and the first Save during a new session. |

The active canvas is authoritative. In a page-owned PDF the other pages
come from this set's working copy, including unvisited saved pages.
The creation path reads only a number during a gesture. It cannot capture
a partial stroke as a draft. The older per-page API loads one page at a
time, so the editor remembers numbers for **visited pages in this session**
only. A fresh legacy session cannot count a page it has never loaded.
No new requests run on placement. Existing duplicate numbers stay as saved.

## Page turns in the v2 candidate

The published v1.84 marker correction keeps the count across pages. The
following two changes are separate and approved for the v2 candidate.

- [Saved PDFs](PDF_PAGE_SELECTION_BEHAVIOUR_BRIEF.md) clear the old selection
  when a new page becomes active, even if the destination reuses a layer ID.
  A failed turn keeps the previous selection, Properties and edits.
- [Legacy PDFs](PDF_PAGE_LOADING_BEHAVIOUR_BRIEF.md) keep the active page
  until the requested data and decoded image are ready. Early marker clicks
  create no layer or Undo entry and use no number. Click again once ready.
  Returning while waiting cancels the turn. A failed turn leaves edits intact.

The original local comparison is in `tmp/m4-browser/marker-183/README.md`
and the adjacent `marker-legacy/` folder. The v2 evidence is in
`marker-v2-60d3/` and `marker-v2loading-60d3/` under the same parent.
No production testing or deployment.
