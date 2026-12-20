# Insert an image already on the wiki

**Approved December 20 · FEAT-3c, PERF-7, UI-3/7, HIST-4/6, SEC-2/3.**
The owner also approved native File usage after reviewing its privacy
boundary. MediaWiki can list the filename even if someone can no longer
read the upload. Layers withholds unavailable images, names and links
in its own views. The [engineering checks](WIKI_IMAGE_REFERENCE_PLAN.md)
govern activation.

## Example

An SOP page has three slides. On the first slide, insert the valve
photo already uploaded as `File:Inlet valve.jpg`. Draw an arrow and add
the instruction “Close before servicing”. Correcting a word tomorrow
should save the text and the same photo reference. The other two slides
stay independent. The file page should list the SOP under file usage.

## What an author does

- Keep **Import Image** for a file on the computer. Add **Insert wiki
  image** beside it in the page-owned editor. Give the new action the
  same keyboard and mobile access as the other image actions.
- Open **Insert wiki image**. Type part of the file name in **Find an
  image**. Show matching readable local images with thumbnails and
  names. A selection shows the chosen file and its upload date. Explain
  “This layer keeps the selected version, even if the file changes.”
- Choose **Insert** to place and select the image, or **Cancel** to
  leave the canvas unchanged. Moving, resizing, rotating, linking,
  Undo and Redo work like other image layers. The normal Save publishes
  the change. No permission to upload files is required to use an
  already readable image.
- When a newer upload exists, keep the saved version. To use the newer
  one, insert it explicitly and remove the old layer. A dedicated
  replacement control can be considered separately.
- Empty results say “No matching images.” A failed selection says
  “This image is unavailable. Choose another image or try again.”
  Do not add a blank layer.

## What a reader sees

The selected version appears wherever the layer set is displayed.
Uploading a replacement must never silently change a safety instruction
or an old revision. Clicking the inserted image follows the existing
viewer behaviour unless the author has added a link.

If the stored version cannot be shown, reveal no replacement, thumbnail,
file name or link for it. On the affected set say “An image is unavailable.
This layer set may be incomplete.” Keep unrelated sets usable. Block an
incomplete Print or Download with “An image is unavailable. Try again
before printing or downloading.” Preserve unsaved work and the reference
through failure. Do not silently publish a partial set. The separate
engineering review must settle access and history handling first.

Existing pasted images, local imports, parent media, legacy content,
field tokens and templates stay as saved. Neither Cargo nor Page Forms
is needed. No production data or site changes are part of this proposal.
