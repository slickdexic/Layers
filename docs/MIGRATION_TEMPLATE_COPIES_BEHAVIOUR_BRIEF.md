# Keep shared layers visible on SOPs built with templates

**December 16, 2026 · Owner approved · HIST-4/8, DATA-1,
OPS-1/4, TYPES-1/2, CARGO-4.** This concerns the one-time switch from
shared sets to page history. It does not change normal Saves.

## What can go wrong

An SOP can show a note on PDF page 2 when page 1 is blank. Before the
switch a template asks for page 2. The migration looks for page 1 and
can skip the copy. The PDF still opens, but its instruction disappears.

A long SOP can also show more shared layer sets than Layers records for
search. That list keeps 50 distinct references in sorted order. A visible
layer set outside it can be missed even in the first row of the form.
The shared originals survive. The affected SOP has no copy to display
once it switches to its own history.

## Approved behaviour

**Readers and editors** see the same instructions on the same media and
PDF pages before and after the switch. Keep the forms, template syntax,
overlay controls, permissions, current history actions and search limits.
Nobody has to edit an SOP, annotate a blank cover or split the form.

**Administrators** use the same preview and migration commands. Discover
the complete references from the expanded page, including PDF page numbers.
Show each missing copy in the existing preview format once it is resolved.
Copy each needed set once, including the other annotated pages of a PDF.
Keep a genuinely empty selection empty. Never substitute a different set.

If discovery is incomplete or the copies cannot safely fit, name the page
and stop the full migration before writing. Check again before switching.
For example, show

> Station inspection cannot be migrated safely. Layers could not verify all shared layer sets shown on this page. Review the page and run the preview again.

Keep shared lookup active and report a nonzero exit on a refused commit.
If the last check fails, preserve completed work for review, retry or Undo.
Do not change namespaces, grant rights, rewrite earlier revisions or run
automatic repairs on a wiki that already switched.

## Acceptance

Use fresh local fixtures without Cargo or Page Forms. Cover 49, 50 and
51 distinct references, duplicates, reversed order, direct embeds,
a PDF with notes only on page 2, and a multipage set. Verify ownership,
pins, page numbers, text, annotations and browser output. Test a genuine
over-limit case, interrupted work, late changes, repeat, Undo and edits
after migration. Retain both namespace safeguards. Review actual command
output and screens with the owner before closing this issue.
