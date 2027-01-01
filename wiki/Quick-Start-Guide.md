# Quick start

## Import requirements

Import reuses a saved layer set from another readable wiki page as an independent
copy. Later source edits do not update it, and editing the copy does not change
the source. Enter the beginning of the source **page title**, not a layer-set
name. Sources on the current page are not offered.

- Images: the source must use the same image file and matching layer-set name.
- Slides: the source must have the same slide name.
- PDFs: the source must use the same PDF and layer-set name. Import copies the
  whole set and matches pages by page number.

Arbitrary other files, names and media types are not supported by this dialog.
The matching name uses the saved source-filter identity while a rename is pending.
An empty target imports immediately. Otherwise choose Append or Replace all
layers. Undo reverses the import; Save publishes the result. Import Image and
editable-layer JSON import/export are separate controls.

This guide describes the page-history candidate after migration completion.
First follow [[Installation]] and the [upgrade guide](https://github.com/slickdexic/Layers/blob/main/docs/UPGRADING.md), and
confirm your account has page-edit and layer-edit permission. Legacy 1.5.x shared
editing uses a different workflow.

## Annotate an image

1. Save this embed on the wiki page that will own the layer set:

```wikitext
[[File:Diagram.png|600px|layerset=annotations]]
```

2. Hover, focus or tap the embed and choose **Edit layers**.
3. Add a textbox, callout or shape, then Save. The change belongs to this page's
   native history.
4. Return to the owning page, reopen the overlay and check the saved layers.

## Create a standalone slide

1. Save this embed on the owning page:

```wikitext
{{#Slide: SafetyProcedure | size=800x600}}
```

2. Choose **Edit layers** on the slide, add content and Save.
3. Check the owning page's history and reopen the slide.

Add `canvas=1200x800` to specify creation dimensions. `size=800x600` controls
display size; it does not change canvas coordinates. Slides need no placeholder
image. The slide name is scoped to its owning page.

## Annotate a PDF

The wiki must first display PDF thumbnails correctly. Save this embed on the
owning page, choose its **Edit layers** overlay and navigate inside the editor:

```wikitext
[[File:Manual.pdf|page=2|600px|layerset=annotations]]
```

All PDF members share the visible name `annotations`; `page=2` selects the
displayed PDF page. Each member retains its own page geometry internally.
Page turns preserve pending work. Save publishes the complete owner snapshot in
one native revision. If Save refuses, keep the editor open and resolve the
reported condition. Review local drafts before explicitly restoring them.

## Recover local layer edits

If the editor offers recovery, review the backup and choose **Continue draft**,
**Discard draft and open saved version**, or **Cancel**. Continuing keeps the
edits local until Save succeeds. Confirmed Discard removes only the reviewed
backup after the saved editor opens. Cancel preserves the backup and returns
to the page.

Save requires a verified backup. If localStorage cannot hold it even after
compaction, Layers uses IndexedDB. Keep the same browser profile and wiki
origin. If storage fails, leave the editor open and read the warning.

## Edit a folder together

To move one selected layer or folder into another folder, open **Layer actions**
or the layer's context menu, choose **Move to folder…**, and pick an eligible
destination. **Remove from folder** moves that branch to the top level. Both
actions keep layer coordinates and are undoable.

Select the folder row to show one box around
its layers, including nested folders. Drag inside the box to move them together,
use the rotation handle to rotate about their shared center, or drag a corner to
scale proportionally. Shift snaps rotation to 15 degrees; Alt scales about the
center. Expanded and collapsed folders behave alike.

Hidden members participate and remain hidden. Unlock the folder, its ancestors
and every member first. An empty folder has no handles. Scaling beyond a member's
supported limits rejects the whole gesture. Escape cancels a gesture; Undo
reverses one completed gesture. Select a child row to edit it independently.
Save publishes the result through the owning page's normal revision history.
For PDFs, the operation affects the active page's folder only.

## Set reading order and export images

In an editable page-owned image or slide with the native working-copy history
and draft recovery enabled, open **Layer actions** and choose **Reading order…**.
Select a text layer, move it earlier or later, and select **Apply**. The reader
uses the logical sequence independently of visual stacking. **Use automatic
order** returns to spatial order. Undo, Redo and Save also cover this change.

The toolbar's PNG action downloads an image immediately. Choose the adjacent
**JPEG** button for a quality from 1 to 100 percent and a 50%, 100% or 200% size
where supported. The dialog displays the dimensions and replaces transparent
pixels with white. JPEG exports the current image, slide or PDF page, retaining
the current visibility. Save is separate from downloading an image.

## View and share

Choose **View full size** on the overlay. Images/slides offer **Download PNG**
and **Download PDF**; PDFs offer **Download PDF** only. Print and PDF Download
include the document's saved layers. Verify exported layout when distributing it.
To copy from another owner, use the editor's Import or Copy controls; equal
names do not merge different owners' layer sets.

## Before using slides for controlled SOPs

Confirm migration completion, a native owner revision for each successful Save,
historical viewing, recovery and permissions on your wiki. Then complete the
[candidate acceptance checklist](https://github.com/slickdexic/Layers/blob/main/docs/MILESTONE_1_RELEASE_CHECKLIST.md).
Current page-owned layer text is searchable after migration and cleanup.
Broader search and Cargo acceptance remain separate charter work.
