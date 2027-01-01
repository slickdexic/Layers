# Remaining review repairs · proposed behaviour

**Owner approved December 27, 2026.** Continues the [December 27 review](FRESH_CODEBASE_REVIEW_2026_12_27.md) and its approved source and interaction requirements. Existing controls, tools, formats, history and entry points are protected.

## Recovery after a canvas error (R27-09, R27-12)

**DATA-3, HIST-4, UI-7.** An unexpected render failure keeps the editor open, retaining all in-memory layers, pages, Undo and Redo. Attempt the applicable existing durable draft writer. Do not automatically reload the browser, even when a backup appears successful. Display the localized message “The canvas could not be rendered. Keep this editor open and save your changes before reopening it.” Keep the normal Save and Close controls, recovery choices and browser navigation safeguards. Do not describe an uncertain or failed draft as saved.

Legacy startup and clean Close must not silently retire unrelated, aged or malformed drafts, or overwrite an unreviewed same-target backup. Offer a readable older exact-target draft through the existing recovery choices with its available date. Keep malformed storage bytes intact and display “A saved draft could not be read. Your existing draft has been kept.” Explicit reviewed Discard and confirmed supersession of the same editor's backup remain available. Verify denied storage, expired sessions, old drafts, corrupt data and multi-page work.

## Correct artwork and rendering (R27-03, R27-10, R27-11)

**PERF-4/6, FEAT-1/2/3b, HIST-6, UI-10.** A custom shape displays its exact sanitized artwork. Equal shape IDs with distinct stored SVG or path content must render their own artwork. A late image or shape decode requests a correctly ordered redraw and never paints another canvas or covers subsequent layers out of order. Zoom continues to respond immediately. Internally bound superseded PDF raster requests and retain correct resolution/navigation/export. Keep the current placeholders only while an image genuinely loads. Qualify supported layer limits and memory, source changes, visibility, rapid zoom, navigation and export across existing media.

## Folder transfers (R27-13)

**UI-3/6/8, FEAT-6, DATA-1.** Retain existing drag, group, ungroup and sibling reorder tools. The existing Layer actions menu and right-click menu gain “Move to folder…” for one selected layer or folder and “Remove from folder” when it belongs to a folder. The move dialog lists eligible named folders with their hierarchy, labels the destination, and offers “Move” and “Cancel.” It excludes the current parent, locked or invalid destinations, the selected folder and its descendants, and choices exceeding the nesting limit. Removing moves the selected item to the root, keeping its descendants. The operation preserves geometry and records one Undo step. Focus returns to the affected layer or the Layer actions button. If the destination changed, leave work intact and use the existing transfer-refused message. Verify keyboard, touch, nesting, locks, Undo/Redo, PDF page switching and Save/reopen.

## Author reading order (R27-13)

**UI-3/4/5, DATA-1/3, HIST-6.** Add “Reading order…” to the existing editor controls for editable page-owned media. A dialog shows the text-bearing layer names and text in their current explicit order or the same spatial default used by readers. Authors select an item and use “Move earlier” or “Move later,” with keyboard and touch access. “Use automatic order,” “Apply,” and “Cancel” are available. Applying stores order for the selected surface, without changing stacking order, geometry, text or visibility, and constitutes one Undo step. Automatic order remains the default for old documents, new items and surfaces without an explicit order. The reader still exposes only actually painted, authorized text. Existing PDF page and history behavior stays intact. Verify saved history, draft, undo, import, deletion and per-page preservation. The controls are offered only when complete native persistence and recovery are available.

## JPEG image export (R27-14)

**FEAT-3d, UI-3/6/8, TYPES-1.** Keep the existing one-click PNG and JSON Export controls. Add an adjacent “Export as JPEG…” author action. A keyboard-accessible dialog offers “Quality” (1–100%, default 92%), “Size” (50%, 100%, 200% dimensions, default 100%, with unsupported sizes disabled), “Download JPEG” and “Cancel.” Show the resulting pixel dimensions and “JPEG uses a white background for transparency.” Export the current image, slide or PDF page using the existing image-rendering and download path, with its current visibility, and no document edit. Cancel or a changed destination leaves work intact. Retain PNG transparency, exact reader export options and current whole-PDF behavior.

## Design basis

- [W3C WCAG 2.2 dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) supports a click-only alternative to dragging.
- [W3C meaningful sequence](https://www.w3.org/WAI/WCAG22/Understanding/meaningful-sequence.html) and [Adobe Acrobat reading order](https://helpx.adobe.com/ca/acrobat/using/touch-reading-order-tool-pdfs.html) support author-controlled logical order independently of visual arrangement.
- [Figma export settings](https://help.figma.com/hc/en-us/articles/13402894554519-Export-formats-and-settings-for-static-designs) offers format, quality and scale choices.
