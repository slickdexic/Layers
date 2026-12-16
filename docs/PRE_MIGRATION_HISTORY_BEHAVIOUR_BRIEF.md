# Earlier shared layer history

**December 15, 2026 · Owner approved the revised behaviour. Implemented
locally for 2.0. [Screen review](UPGRADE_PATH_ACCEPTANCE.md#shared-history-acceptance) remains open.** HIST-2/4/8, OPS-1,
DATA-1, SEC-2, UI-3, TYPES-4 and S7. This extends the File page and shared slide
routes. No preparation of individual files or pages is required.

## From a page's history

Open **View history** on any page that inherited a layer set. On its
existing migration entry, choose **Show earlier layer history**. Keep
the original comment, date, author and actions. Group the results by
file or slide and layer set, for example **A.jpg · 001**. Show
**These versions were shared before migration. Restoring a version
changes only this page.**

**Example.** A.jpg had three shared saves before Page E was created.
Page E shows one entry, **Inherited layer set · A.jpg · 001**.
**View shared versions** opens the three original saves. None appears
as an edit to Page E or has an Undo link. The other four pages using
the same set can reach the same originals independently.

If only some saves predate the page, group those saves together.
Show later shared saves separately inside the expanded history.
A date alone cannot establish when a page started using a set.
If the creation date is uncertain, keep the shared versions together
without claiming when the page used them.

## View and Compare

Include the final shared save. List readable saves newest first with **Version**, **Saved** and
**Author** where available. **View** opens the original upload or
slide canvas. Identify PDF pages and upload dates. Show saved field
tokens without substituting today's values. Select two versions of
the same set and choose **Compare** for a side-by-side view labelled
**Earlier** and **Later**. **Back to versions** returns to the list.

Offer **Versions before migration** on eligible File pages and shared
slides in **Special:Slides**, including sources with no remaining
article. These routes offer View and Compare. Restore requires a
verified destination on an owning page.

## Restore to this page

An eligible editor selects one version and chooses **Restore**.
Preview the current and selected versions. Ask **Restore version $1
of $2 on $3?** Show the layer set and parent in $2 and the destination
page in $3. **This will save a new revision of this page only.**
For PDFs add **This replaces the entire PDF layer set.** Offer
**Restore this version** and **Cancel**.

Confirming a change saves one revision under the editor's name with
normal Undo. Preserve page text, unrelated layers, other owners and
every original save. Cancel saves nothing. If the page changed, show
**The page has changed. Review the latest version and try again.**
Only offer Restore for a verified, compatible set. Never guess missing
PDF pages or use a replacement upload.

## What stays the same

Existing controls, editing and native history stay available. Migration
keeps one edit per affected page. Browsing creates no revisions. Hide
inaccessible entries and details. Recheck access on each action. On an unavailable direct link show
**This version is unavailable. Return to the list and choose another
version.** See the [S7 checks](UPGRADE_PATH_ACCEPTANCE.md#shared-history-acceptance)
before sign-off.
