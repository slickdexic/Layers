# Recovery after Check saved page

**Owner approved December 17, 2026 · DATA-1/2/3, HIST-2, SEC-2, UI-10.**
Implemented and tested independently of the storage prototype.
The approved late Save notice stays.

## What the editor sees

Two people change the same instruction on the same PDF page. The first
saves. The other still sees their own draft, the conflict notice and
**Check saved page**. The following changes make the next step
consistent with images and slides.

1. When the saved page was read and the changes overlap, show the
   existing translated message “This content changed on the server;
   keep your draft and resolve differences before saving.” Previously
   the PDF path said “Could not check the saved page; the local draft
   remains available.” Keep that second message for an actual failed
   check, including an unreadable or unverified revision. Only a
   confirmed overlap from the trusted comparison can select the first.
2. Let local Undo and Redo step through retained edits to a slide or
   image during an unresolved conflict, as they already do on a PDF.
   Previously the buttons could appear available and do nothing. Changing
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

## Verification on December 17

On disposable localhost:8080 MediaWiki 1.45.3 with SQLite, Chromium
tested five cases on each of a slide, image and PDF. Cargo and Page
Forms were absent. A fixture hook released the SQLite transaction to
let a second authenticated editor save during preparation. MediaWiki
generated the actual conflict. Network and misleading error controls
used simulated read failures.

- An early or late collision preserved the draft. A verified overlap
  displayed the translated conflict explanation. Failed checks kept
  the general failure explanation. An extra PDF trace captured another
  Save between discovery and validation. Verification refused the
  obsolete revision and a fresh Check identified the real overlap.
- During Save, revision discovery and Check, Undo could not step.
  After an unresolved collision, Undo and Redo moved 1 → 0 → 1 with
  Save still blocked. The first run caught ordinary PDF edits falling
  through the grouped history guard. Both paths now guard those steps.
- A denied write displayed the permission explanation. After access
  returned, reopening the same base and choosing Continue draft restored
  the edit and history index. Only deliberate Save wrote a revision.
  Opening a newer winner in another tab preserved the original backup.
  This does not prove replay of an overlapping draft onto a newer base.
- With an independent set or different PDF page, Check allowed review,
  Undo and Redo. One explicit retry retained both changes.

The local test record includes fifteen scenarios, a separate PDF trace
and 88 screenshots. The existing saved-page, Undo and Redo controls
remain in place. The trial changed no production wiki or storage format.
