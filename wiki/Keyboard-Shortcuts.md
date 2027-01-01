# Keyboard Shortcuts

> **Current guidance — September 6, 2026:** Commands apply to the editor canvas; typing in text fields may consume the same keys. Use the in-editor shortcut help for context. Browser/OS shortcuts may take precedence.

Master keyboard shortcuts for faster, more efficient editing.

---

## Quick Reference Card

Press **`Shift+?`** at any time to display the keyboard shortcuts help dialog.

---

## Tool Shortcuts

| Key | Tool | Description |
|-----|------|-------------|
| `V` | Pointer | Select, move, resize, rotate layers |
| `T` | Text | Add single-line text labels |
| `X` | Text Box | Add multi-line text with container |
| `B` | Callout | Speech bubbles with draggable tail |
| `P` | Pen | Freehand path drawing |
| `R` | Rectangle | Draw rectangles |
| `C` | Circle | Draw circles |
| `E` | Ellipse | Draw ellipses |
| `Y` | Polygon | Draw polygons |
| `S` | Star | Draw stars |
| `A` | Arrow | Draw arrows |
| `L` | Line | Draw straight lines |
| Toolbar | Marker | Numbered/lettered markers |
| `D` | Dimension | Measurement annotations |
| `Shift+D` | Angle Dimension | Angle measurement annotations |
| Toolbar | Shape Library / Emoji / Import Image | Open the corresponding control |

> **Note:** The Zoom tool (`Z`) has been removed. Use the zoom controls in the View shortcuts instead.

---

## Edit Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `Ctrl+Shift+Z` | Redo (alternative) |
| `Ctrl+C` | Copy selected layers |
| `Ctrl+X` | Cut selected layers |
| `Ctrl+V` | Paste layers |
| `Ctrl+D` | Duplicate selected layers |
| `Delete` | Delete selected layers |
| `Backspace` | Delete selected layers (alternative) |
| `Ctrl+A` | Select all layers |
| `Escape` | Cancel the active operation or dismiss the open dialog. In the editor, returns to Pointer or starts Close when Pointer is active. |

---

## Transform Shortcuts

Keyboard equivalents for the selection handles, so resizing and rotating do
not require a mouse. All require at least one selected, unlocked layer.

| Shortcut | Action |
|----------|--------|
| `←` `↑` `→` `↓` | Move selection by 1 px |
| `Shift` + arrows | Move selection by 10 px |
| `Ctrl` + arrows | Resize selection by 1 px |
| `Ctrl+Shift` + arrows | Resize selection by 10 px |
| `Alt+←` / `Alt+→` | Rotate selection by 1° |
| `Alt+Shift+←` / `Alt+Shift+→` | Rotate selection by 15° |
| `Alt+↑` / `Alt+↓` | Move layer up / down the stack |

> **Resize adapts to the layer type:** boxes change width/height, circles and
> stars change radius, ellipses change the matching radius, lines and arrows
> move their end point, and plain text changes font size.

> Each transform is announced to screen readers, since a keyboard transform
> moves no focus and would otherwise give no feedback.

---

## View Shortcuts

| Shortcut | Action |
|----------|--------|
| `Shift+B` | Toggle background visibility |
| `;` | Toggle smart guides (snap to objects) |
| `0` | Fit to window |
| `+` or `=` | Zoom in |
| `-` | Zoom out |
| `Space+Drag` | Pan canvas (while holding Space) |

> **Note:** `Ctrl+0` resets zoom to 100%. `Ctrl++`, `Ctrl+=` and `Ctrl+-` also zoom in or out.

---

## Selection Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+A` | Select all layers |
| `Ctrl+Click` | Add/remove layer from selection |
| `Shift+Click` | Range select (select all between) |

---

## File Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+S` | Save layer set |

---

## Full-Screen Viewer Shortcuts

These apply in the full-screen viewer opened from an image's **View full size**
overlay, not in the editor.

| Shortcut | Action |
|----------|--------|
| `Escape` | Close the viewer |
| `+` / `=` | Zoom in |
| `-` / `_` | Zoom out |
| `0` | Reset zoom to 100% |
| `F` | Fit the image to the window |
| `←` / `→` | Previous / next page (multi-page files only) |

The mouse wheel zooms anywhere in the viewer, and dragging pans once you are
zoomed past 100%.

---

## Drawing Modifiers

These modifiers work while drawing shapes:

| Modifier | Effect |
|----------|--------|
| `Shift` | Constrain proportions (square, circle) |
| `Alt` | Draw from center |
| `Shift+Alt` | Both: constrain proportions from center |

---

## Layer Panel Shortcuts

When a layer is selected in the Layer Panel:

| Shortcut | Action |
|----------|--------|
| `Arrow Up` | Select previous layer |
| `Arrow Down` | Select next layer |
| `Delete` | Delete selected layer |
| `Ctrl+G` | Group selected layers into folder |
| `Ctrl+Shift+G` | Ungroup selected folder |

Use Tab to reach **Layer actions**, then the arrow keys and Enter to choose
**Move to folder…** or **Remove from folder**. In qualified page-owned image
and slide editors, **Reading order…** also opens from this menu. Select a text
layer in the list and activate **Move earlier** or **Move later**. Tab reaches
Apply and Cancel. Escape dismisses the dialog and returns focus.

---

## Help Shortcuts

| Shortcut | Action |
|----------|--------|
| `Shift+?` | Show keyboard shortcuts help |

---

## Platform Differences

### macOS Users
Replace `Ctrl` with `Cmd (⌘)` for all shortcuts:

| Windows/Linux | macOS |
|---------------|-------|
| `Ctrl+Z` | `Cmd+Z` |
| `Ctrl+S` | `Cmd+S` |
| `Ctrl+C` | `Cmd+C` |
| etc. | etc. |

---

## Shortcut Conflicts

If shortcuts conflict with browser or MediaWiki shortcuts:

1. Click inside the editor canvas first to focus it
2. Editor shortcuts take precedence when focused
3. Click outside the editor to return to normal browser shortcuts

---

## Customization

Currently, keyboard shortcuts cannot be customized. This feature is planned for a future release.

---

## Tips for Efficiency

### Learn the Tool Shortcuts First
The single-key tool shortcuts (`V`, `T`, `R`, `A`, etc.) are the most valuable to memorize. They let you switch tools instantly without reaching for the mouse.

### Use Both Hands
- Left hand on keyboard for shortcuts
- Right hand on mouse for drawing/selecting

### Common Workflows

**Quick Annotation:**
1. `T` → Click → Type → Enter → `V`

**Shape with Arrow:**
1. `R` → Draw rectangle → `A` → Draw arrow pointing to it → `V`

**Duplicate and Modify:**
1. Select layer → `Ctrl+D` → Drag copy to new position → Modify

---

## See Also

- [[Drawing Tools]] — Complete tool reference
- [[Quick Start Guide]] — Getting started tutorial

## Toolbar-only tools

Older help advertises M for Marker, G for Shape Library and J for Emoji.
The shipped keyboard dispatcher does not implement these three shortcuts; use
the toolbar controls. Ctrl+G and Ctrl+Shift+G do implement grouping/ungrouping.
In RC2, open Emoji or Shape Library with Enter on its toolbar button. Tab and
Shift+Tab stay inside the picker, and Escape returns to the toolbar button.
