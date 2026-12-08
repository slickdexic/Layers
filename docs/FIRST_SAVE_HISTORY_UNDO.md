# Undo the first Save of a layer set

The owner requested first-save Undo for images, PDFs and slides in v1.83.
This advances HIST-2 (native history), HIST-4 (whole-set identity) and DATA-1
(preservation of unrelated work).

An editor opens the owning page’s history and clicks **undo layer set: <name>**.
If the edit created the set, the viewer shows the first saved version and the
following confirmation before publishing anything.

> Undo the first save of “<name>”? This removes the saved layer set from the current page. Its earlier revision stays in history.

The button reads **Undo first save**. Confirmation creates one new page revision.
It removes exactly that saved set, including its stored PDF pages. The page
text, its embed declarations, the uploaded file and other sets survive. A
later edit to another set or to page text is preserved. If the selected set
now differs from its first save, or the page changes after the form opens,
submission refuses to overwrite that work.

When a PDF already had a saved set and the edit first added layers on another
page, the same history link opens its preceding whole-set version. An editor
uses the existing **Restore this version** button. A change to several pages
of one PDF produces one Undo link. Two files with the same set name remain
independent.

Readers keep the historical viewer. Undo requires permission to edit the
owning page and its layers. Following a history link alone never publishes an
edit. Text-only edits keep MediaWiki’s normal Undo action.
