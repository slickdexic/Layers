# Recovery after Check saved page

**Proposed · DATA-1/2/3, HIST-2, SEC-2, UI-10.** This is a separate
decision under charter Rule 1. The approved late Save notice stays.
Nothing on this page is enabled by that change.

## What the editor sees

Two people change the same instruction on the same PDF page. The first
saves. The other still sees their own draft, the conflict notice and
**Check saved page**. The following changes would make the next step
consistent with images and slides.

1. When the saved page was read and the changes overlap, show the
   existing translated message “This content changed on the server;
   keep your draft and resolve differences before saving.” Currently
   the PDF path says “Could not check the saved page; the local draft
   remains available.” Keep that second message for an actual failed
   check, including an unreadable or unverified revision. Only a
   confirmed overlap from the trusted comparison can select the first.
2. Let local Undo and Redo step through retained edits to a slide or
   image during an unresolved conflict, as they already do on a PDF.
   Today the buttons can appear available and do nothing. Changing
   a local edit cannot clear the conflict or grant permission to Save.
   Keep the saved revision, draft, active layer set and checkpoints.
   Block local changes while a check or publication is in progress.
3. When Save is refused for lack of permission, replace the visible
   code “permissiondenied” with the existing translated message
   “You do not have permission to publish Layers on this page.”
   Do not display raw server details. Keep the draft and require an
   explicit Save after access and the current revision are verified.

Readers, history Undo, Restore and the first editor's revision are
unchanged. No automatic merge, submission, discard or reload.

## Acceptance on localhost:8080

Repeat early and late races on one image, one slide and the same PDF
page. Compare with edits on different sets and different PDF pages.
Inspect notices, draft contents after reopening, Undo and Redo indices,
and revision counts. A failure to read, an unrelated error with a
similar message, a denied write and a second edit during review must
never unlock publication. Include a successful manual retry from
the verified latest revision. Show screenshots before sign-off.
