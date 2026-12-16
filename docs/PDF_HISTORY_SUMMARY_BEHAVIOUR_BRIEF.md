# PDF page history summaries

**December 16, 2026 · Owner approved · HIST-1/2/4, SEC-2.**

## What readers and editors see

One Save of one PDF layer set produces one automatic edit description.
For a change to pages 1 through 6, including first annotations on pages
4 through 6, show **Edited layer set “001” on PDF pages 1–6**.
For gaps show **Edited layer set “001” on PDF pages 1, 3 and 6**.
For one page show **Edited layer set “001” on PDF page 3**.
List changed pages in numeric order. Keep the existing Added, Removed
and Renamed messages once per set for whole-set operations. An actual
edit alongside a rename still has its own description.

Keep the [parent media labels](HISTORY_PARENT_MEDIA_BEHAVIOUR_BRIEF.md)
beside View Layers and Undo on images, PDFs and slides. For example,
**View Layers: 001 (PDF “Inspection.pdf”)**. Each action keeps its
destination and permission checks. Never put filenames in permanent
automatic comments. Two different files can each have a set called 001.

## What changes and how to verify

Only repeated per-page automatic messages go away. Keep typed summaries,
old comments, revision data, tags and MediaWiki rollback intact. Test
mixed new and existing pages, gaps, equal names on different parents,
rename and removal, and inspect the actual history links on 8080.
