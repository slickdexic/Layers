# Recovering edits and resolving conflicts

**Owner approved · December 19, 2026 · M4 · DATA-1–3, UI-3/7, SEC-2.**
Existing page-owned image, slide and PDF layer sets. Readers see no change.
This revises the [earlier review flow](EXISTING_SET_DRAFT_REVIEW_BEHAVIOUR_BRIEF.md). First saves, legacy editing and page history stay as they are.

## Reopen the editor

> **Recover unsaved changes?**
>
> You have unsaved changes to “Manual” from yesterday at 3:42 PM in this browser.
>
> **Recover changes** · **Discard changes** · **Cancel**

Use the actual layer set name and local time. Omit unknown times. Keep the
preview. Show **Choose a draft** only for multiple copies. Put the revision
number under **Details**. If the page changed, add “The page has changed.
We’ll check your edits against the latest version.” For earlier drafts keep
**Open saved version** as a secondary link with “Your draft stays in this browser.”

- **Recover changes** opens your edits with Undo and Redo. It automatically
  checks for newer edits. If combined, say “Your changes and the latest
  edits are ready to review. Choose Save when you’re ready.” Recovery never saves.
- **Discard changes** asks “Discard these unsaved changes? This deletes only
  this draft from this browser.” **Discard draft** opens the saved version
  after removal. **Keep draft** returns to the prompt.
- **Cancel**, Escape or closing the prompt keeps all drafts and returns to the page.

## Save as usual

You add a marker on PDF page 1. A colleague saves an arrow on page 3.
Choose **Save** once. Layers checks automatically, preserves both and says
“Saved your changes together with the latest edits.” **Check saved page**
remains optional. The mandatory check warning and separate earlier-draft step go away.

## When both edits affect the same layer

> **Editing conflict**
>
> This layer changed in both versions. Review the differences before saving.
>
> **Review changes** · **Cancel**

Show **My changes** and **Saved changes** side by side, stacked on narrow screens.
Highlight each affected layer in context, with its name, PDF page if applicable
and a text description. Label a deletion **Removed**. Choose **Use mine** or
**Use saved** for each difference. Nothing is preselected. Once all differences are resolved,
**Apply choices** returns to the editor for inspection. Only **Save** writes to the wiki.
**Cancel** keeps the draft and returns to the editor with **Review changes** available.
Save stays blocked while any difference is unresolved.

For a failed read, say “Couldn’t check the latest version. Keep this editor open
and try again.” Offer **Try again** to repeat the check.
If the versions cannot be safely compared, say “These changes can’t be
combined safely. Keep this editor open and review the saved version.”
Offer **View saved version** in a separate tab only with verified access.
Keep existing access, storage and uncertain Save notices. Block unsafe saves.
Never show internal codes or offer to overwrite the whole layer set.
