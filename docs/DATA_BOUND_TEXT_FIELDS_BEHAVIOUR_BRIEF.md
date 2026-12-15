# Data-bound text fields in Layers 2.0

**M4.4 · December 15, 2026 · FEAT-9, CARGO-2/4, HIST-6, UI-3, SEC-2.**
The owner approved this interaction, wording and one-way editing for v2.0.
Review the finished screens separately before closing M4.4.

## Insert a value

Open an image, PDF page or slide in the Layers editor. Choose **Insert Field**
in the main toolbar to place a new text layer, or in the text toolbar to
insert at the cursor in text, a textbox or a callout. Ordinary page fields work from the first edit without template changes,
typed tokens, Cargo or Page Forms.

The **Insert Field** dialog opens with focus in **Search fields**. Search by
name or value. Browse the current page's available fields, grouped by
source. Show the current step first when known. The same photo can appear in both steps.

| Source | Field | Value |
| --- | --- | --- |
| Page | Page title | Pump setup |
| Step 1 · Inlet | Pressure | 12 bar |
| Step 2 · Outlet | Pressure | 8 bar |

Use the arrow keys or tap a row, then choose **Insert**. For a new layer, click or tap to place
it, or press Enter to place it at the centre of the visible canvas.
**Cancel** or Escape returns to the previous selection without an edit.
Show “No fields available” or “No matching fields” when applicable.

## Select and format

Type “Operating pressure: ” and insert Inlet pressure. The editor shows
“Operating pressure: **12 bar**”. The field behaves as one selectable
part of the sentence. Double-click it or use Shift and an arrow key at
its edge to select the whole value. Format it, move through it or delete
it as a unit. Ordinary text on either side stays editable. A standalone
field moves and resizes like other text layers.

**Properties** shows **Source**, **Field** and **Value** for a selected
field. **Change Field** reopens the picker and preserves the formatting.
**Convert to Plain Text** freezes the displayed value as editable text.
Offer conversion only for a resolved value the editor may publish.
Undo and Redo cover insertion, formatting, replacement, deletion and conversion.

The linked value is read-only. For source fields, show “Edit the value on the source page.”
Changing Inlet to 15 bar there updates the linked text on the next load
and retains its styling. A converted copy stays at 12 bar. Layers Save
never edits a source parameter, form or Cargo row.

## What readers see

Readers see formatted text inline, full size, in Print and in Download.
Reordering steps keeps Inlet with Inlet. A historical view never borrows a newer value.

| Source state | Editor | Reader and export |
| --- | --- | --- |
| Empty | “Empty field” | Blank |
| Removed or ambiguous | “Field missing” or “Choose a source” | Em dash |
| Unavailable to this reader or revision | “Field unavailable” | Em dash |

The editor shows these indicators in place of the value. They are never saved as text. No
restricted name or value is shown. Unresolved fields retain their reference
for repair. Existing typed tokens, plain media, controls and entry points
keep their behaviour. Nothing is removed or moved.

See the [implementation and acceptance plan](IMPLEMENTATION_HANDOFF_PLAN.md#data-bound-text-fields).
