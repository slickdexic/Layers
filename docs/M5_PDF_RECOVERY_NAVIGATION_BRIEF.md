# Protect PDF recovery during a page turn

**Owner approved · December 19, 2026 · DATA-1–3, UI-3/7, HIST-2, SEC-2.**

## What an author can run into

You open a PDF on page 1 and choose **Recover changes** for work on
page 2. The prompt closes. The editor still needs to restore your local
changes and check the saved version. If you tap Next immediately,
page 2 can open before the work is ready. Recovery can then fail even
with a successful server response. In a second test, turning the page
during the following version check blocked Save until **Try again**.
The original backup survived both tests.

## What changes

For an existing page-owned PDF, keep the current page visible and
briefly disable the page controls after **Recover changes** while the
editor restores the draft and checks the version. Use the existing
busy indication. Keep the same button positions, labels and shortcuts.
Cover mouse, keyboard and touch. Do not queue or replay navigation
behind the author's back. A page turn after the check works normally.

Restore the usual controls when the operation finishes or fails.
Preserve the existing Save safeguards, recovery choices and error text.
A failed check still offers **Try again** where it does today. Do not
automatically Save, delete a backup or skip a permission check. Keep
Close available. No changes to other media, ordinary viewing, the
legacy editor or PDF output.

## Test before acceptance

On a disposable localhost:8080 fixture, edit page 2, return to page 1,
reload and recover. Hold a successful response first during restoration
and then during the version check. Try Next, a shortcut and a direct
page number while waiting. Verify the picture, URL, draft and history
stay on the same page. Release the response. Turn to page 2, check the
edit, Undo, Redo, Save once and reopen. Repeat without delay, with a
failed read and with Close. Confirm no automatic publication, unchanged
sibling layers, a recoverable draft on failure and no permanent lock.
