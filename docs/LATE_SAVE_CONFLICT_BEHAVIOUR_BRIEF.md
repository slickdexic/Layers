# Late Save conflicts

**Approved December 17, 2026 · DATA-1/2/3, HIST-2, UI-10.**
Implemented independently of the isolated embedded image work.

## What the editor sees

Two people open the same SOP. One edits the first slide and the other
edits the next slide. The first editor saves while the second Save is
being processed. Only the first Save can become current.

If MediaWiki explicitly reports an edit conflict at that late stage,
use the existing Layers conflict response and its normal recovery path.
The English message for `layers-edit-conflict` is

> The page changed while you were editing. Reload its latest revision before retrying.

Before the repair this case could receive `layers-revision-save-failed` instead

> MediaWiki could not confirm that the Layers revision was saved. Check the latest page revision before retrying.

Keep the second message for unconfirmed outcomes. The repair changes
which existing response is returned for a confirmed late conflict. It
does not add a button, discard the draft, reload automatically, merge
changes or submit another Save. Readers see the winning revision.

## Implementation and acceptance

1. In PageRevisionWriter, preserve admission and slot-removal refusals.
   Map only MediaWiki's explicit `edit-conflict` status to the same
   domain conflict as an out-of-date base. Preserve all unknown outcomes.
   Do not infer a conflict from a later page ID or a timeout.
2. Use two editors with the same base. Pause one after preparation.
   Save the same set from the other session, then repeat with different
   sets. The late Save must return `layers-edit-conflict`. Confirm the
   winner's exact content, revision count, unrelated slots and main text.
   Repeat with a hook veto and an ambiguous failure as negative controls.
3. On synthetic localhost:8080 fixtures, inspect actual editor recovery
   for image, slide and PDF. Check draft retention, the existing conflict
   actions, Undo, permission loss and explicit retry after review.
   Include the historical Restore entry point. Provide screens before
   sign-off. The isolated PHP proof covers status mapping only.

[Isolated evidence](EMBEDDED_IMAGE_STORAGE_REVIEW.md#december-17--concurrent-saves-history-and-exports)

## Engineering replay on December 17

- The writer checks for a single MediaWiki error with key
  `edit-conflict`. Explicit Layers vetoes take precedence. A warning
  alone or an additional unknown error cannot select conflict recovery.
  The editor displays the localized message directly. The first browser
  pass caught the code-only toast despite a correct API response.
- Two independent MySQL processes on each of MediaWiki 1.44.6 and
  1.45.3 raced both identical and independent layer sets in both
  formats. Each losing request returned the conflict code. The checked
  revision chains contained only the winners. Separate veto and
  ambiguous-error controls kept their own outcomes.
- Chromium on an isolated 1.45.3 SQLite site exercised two signed-in
  users. A temporary hook released SQLite's request lock and waited
  before commit. Core supplied the actual conflict. Six late Saves,
  three historical Restores and three early stale controls retained
  the winning revisions. Image, slide and PDF all showed the approved
  notice and retained the losing draft. Three permission losses blocked
  publication. For independent edits, Check, Undo, Redo and a single
  explicit retry retained both edits. For overlaps, a fresh tab opened
  the winner and the user applied a new edit explicitly.
- Follow the [separate recovery proposal](CONFLICT_RECOVERY_BEHAVIOUR_BRIEF.md)
  for the existing Check, local Undo and permission notice issues.
  These follow-ups are outside the approved change.
