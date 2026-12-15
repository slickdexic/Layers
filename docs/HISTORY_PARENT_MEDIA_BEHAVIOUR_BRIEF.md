# Identify the parent media in page history

**December 15, 2026 · Owner approved · HIST-2/4, SEC-2.**

Two files on an SOP can both have a layer set called 001. The current
history links and automatic edit summary all identify only 001.

## What readers and editors see

Keep the existing layer set name in the link. Add the parent alongside
each relevant action in page history. Examples in English

- View Layers: 001 (image “Inlet valve.jpg”)
- View Layers: 001 (PDF “Inspection.pdf”)
- View Layers: 001 (slide “Station A”)
- undo layer set: 001 (image “Outlet valve.jpg”)

The short parent labels are **(image “$1”)**, **(PDF “$1”)** and
**(slide “$1”)**. A standalone slide has its own name as the set name.
Use that name once with **(slide)**. For a named template slide use
only a verified title from the relevant revision. If its title cannot
be recovered use **(slide)**, never an invented name. A PDF still
has one action per set, including when several pages changed.

## What stays the same

Keep editor notes, automatic summaries, citations, change tags, links
and destinations. The added context appears on existing and future
page history rows. No revision is rewritten. The context belongs to
the rendered row, keeping filenames out of permanent edit comments,
Recent Changes and API comments. Recheck access to the saved revision
and exact upload for the current reader. Omit the filename when it is
unavailable. No new link or edit permission is granted.

## Acceptance

Use two files with the same set name, a multipage PDF, a standalone
slide and two named slides. Verify the text and destinations on first
Save, edit, removal and Undo. Check a restricted upload, hidden parent,
read-only reader, special characters, and unchanged ordinary page edits
on synthetic local fixtures with neither optional extension.
