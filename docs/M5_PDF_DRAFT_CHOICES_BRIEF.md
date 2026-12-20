# Only offer PDF drafts that contain changes

**Owner approved · December 19, 2026 · DATA-1–3, UI-3/7, HIST-2.**

## What went wrong

On localhost:8080, an editor saved a PDF, reopened it and reloaded
without editing. The browser backed up that unchanged copy. The editor
then moved a rectangle and reloaded without saving. **Recover unsaved
changes?** offered two choices. Only one had the new position. The
unchanged copy came first in one replay and second in another.
The text preview could not distinguish a one-pixel movement.

## Approved experience

Keep the [approved recovery dialog](SIMPLIFIED_DRAFT_RECOVERY_BEHAVIOUR_BRIEF.md)
and all its wording. For an existing PDF layer set, skip a choice only
when we can prove the backup is exactly the freshly opened version,
including its other pages and recoverable history. Ignore only incidental
differences such as history timestamps and JSON key order.

- With one real draft, show **Recover changes**, **Discard changes**
  and **Cancel** for that draft immediately. Omit **Choose a draft**.
- With two different unsaved edits, keep **Choose a draft** and the
  preview for each. Keep drafts with distinct Undo or Redo history.
- With only unchanged copies, open the saved PDF as usual.

Never pick by date or list order. Keep all records in storage. Preserve
other tabs, earlier revisions, conflicting or uncertain Saves and any
copy we cannot prove unchanged. Keep existing error handling for invalid
records. No automatic recovery, deletion or publication. No change to
readers, first Save, images, slides or stored page history.

## Acceptance on localhost:8080

Repeat at 360 and 412 pixels with the unchanged record first and last.
Make the change on page 2 while page 1 is active. Verify recovery,
Undo, Redo, Cancel, Save and reopen. Repeat with two real drafts from
separate tabs, history-only changes and an uncertain Save. Verify that
no record is deleted by filtering the list.
