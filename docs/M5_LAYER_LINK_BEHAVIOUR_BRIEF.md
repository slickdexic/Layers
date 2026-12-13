# M5 proposal for links on layers

**Owner review requested · December 13, 2026 · FEAT-8, UI-3/10, HIST-2, SRCH-3, SEC-5, CARGO-1/4.**
This describes the proposed interface. Implementation waits for owner approval and M4 exit.
The [October 11 scope](PROJECT_CHARTER.md#31-owner-prioritized-delivery-milestones--october-11-2026)
takes precedence over the earlier [link design](LINKS_FROM_LAYERS_DESIGN.md).

## What the editor sees

Select one shape, text layer or image layer in a page-owned layer set.
At the end of **Properties**, add a field labelled **Link**.
Its help text reads “Enter a wiki page, section or web address. Leave blank to remove the link.”
For example, an editor can enter `CC:Pump setup#Checks`, `#Checks` or `https://example.org/manual`.
A plain title uses the main namespace. A section alone refers to the current article.

Editing the field changes the draft. Clearing it removes the target.
Undo and Redo work before Save. Existing Save publishes the change in the owning page revision.
Selecting or moving a linked layer in the editor never follows the link.
For an invalid destination, show “Check the link. Enter a wiki page, section or web address allowed by this wiki.”
Keep the value editable and the draft intact. Preserve any existing wiki refusal message.
A failed Save leaves both stored slots unchanged.

## What the reader sees

On an embedded image, slide or the displayed PDF page, a linked layer acts as a normal link.
Hover or keyboard focus outlines it and shows its destination. A screen reader announces the
destination as a link. Click, tap or press Enter to follow it. The wiki controls external-link
behaviour and the missing-page indication. Standard browser actions such as copying a link still work.

Existing viewer, editor and PDF controls take priority. Outside a linked layer, clicking the
media works as today. Where linked layers overlap, the top visible link receives the tap.
Tab reaches each visible link in layer order, including overlapping targets.
Switching PDF pages replaces the links with the new page's links. A historical page uses that
revision's targets. A change to the link alone must be apparent in the revision comparison.

## What stays the same

No control, wording or entry point is removed or moved. No link is added by default.
The full-size viewer keeps its existing pan, navigation, Print and Download actions.
Layer links are inactive there. Exported PDFs gain no clickable annotations.
Legacy layer sets and unlinked media keep their current behaviour. No Cargo setup is needed.

**Decision requested.** Approve this field and the on-page interaction, or identify the change
needed before implementation. Review the finished screens separately on all three media,
including keyboard focus, touch, a missing page, an invalid value and an unchanged plain embed.
