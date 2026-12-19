# Finding an earlier draft of an existing layer set

**Owner approved · implemented December 19, 2026 · DATA-1/2/3, HIST-2, SEC-2, UI-10.**
Applies to existing page-owned images,
slides and PDFs. Independent of Cargo, Page Forms and storage format.

> [Owner-approved simplified recovery and visual comparison](SIMPLIFIED_DRAFT_RECOVERY_BEHAVIOUR_BRIEF.md)
> replaces the prompt and manual comparison steps below. This document records the earlier build.

## Problem reproduced before this change

You move a note. Someone else saves a change on the page. Your browser
still holds your draft under the earlier revision. If you close the tab
before a successful **Check saved page**, a new editor can open the latest
revision without offering that draft. The original URL alone did not
recover it in our test. A successful Check on independent edits lets
**Continue draft** recover your work. An overlap stays unresolved.

## Approved experience

Keep today's exact-revision **Continue draft** first. If an eligible
earlier draft exists, offer **Review earlier draft** and **Keep editing
saved version** before the first edit. Say “This browser has an earlier
draft of this layer set. The saved page has changed.” If more than one
qualifies, show each local save time and base revision. A choice to
continue with the saved version leaves the earlier backup alone within
its existing retention period.

1. **Review earlier draft** opens the local work in a separate recovery
   state. Show its original revision and preserve its Undo history.
   No publication is possible until **Check saved page** succeeds.
2. Use the existing comparison rules. On independent changes, show the
   combined result for inspection. Keep the other person's edits.
   Verify the new backup before retiring the earlier copy. Only the
   editor's explicit **Save** can publish.
3. On overlap, keep the existing conflict guidance, local Undo and Redo,
   and a way back to the latest saved version. Keep the draft available
   for review. Do not offer to overwrite someone else's work. A failed
   check or failed backup leaves the original draft intact.

## Limits and tests

- Discover only local backups for this wiki, account, owner page ID and
  existing target. Verify current edit access, both readable revisions,
  stable layer set identity, media pin and relevant PDF members before
  offering details. Recheck before opening, reconciling or saving.
  Never fall back to a filename, label or another account. Exclude
  unverified, corrupt, expired, hidden and replaced targets. Preserve
  creation recovery and today's expiry and discard rules.
- Repeat the 18 fresh-tab cases. For each medium change either the
  same text or an independent target. Close after an unsaved edit,
  after a refused Save and after Check. Require exact local state,
  preserved sibling content, zero silent writes and an explicit Save
  only after a successful comparison. Also exercise two backups,
  another browser account, lost access, a hidden base, a replaced
  upload, quota failure, a new competing Save and closing review.

## Local qualification

On MediaWiki 1.45.3, all 18 fresh-tab cases passed with Cargo and
Page Forms absent. Readers see no change. Earlier backups created
before time recording began show their revision and a draft number.
New backups also show the browser's local time. If changes overlap,
keep the local work available. To return to the saved content, reopen
the latest editor and choose **Keep editing saved version**. Review
does not delete an earlier recovery source.

The new regression suite includes local and IndexedDB recovery, a
changed source record, multiple copies, exact-revision priority,
revoked access, mismatched page or media, a fresh competing revision
and failure to verify storage. Unverified drafts remain untouched.
The release still needs owner screen review.
