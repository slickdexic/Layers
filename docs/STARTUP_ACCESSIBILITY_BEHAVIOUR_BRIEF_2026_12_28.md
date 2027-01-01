# Keyboard command ownership and reader focus · behaviour brief

**Owner-approved · December 28, 2026 · DATA-1, FEAT-4, UI-3/4/8/10.**
The owner requested reader startup performance and accessibility work and
approved all documented accessibility repairs. The
following repairs address reproduced keyboard and accessibility defects and
retain the existing actions, visible labels and media presentation. The
approved [PC accessibility brief](PC_EDITOR_ACCESSIBILITY_BEHAVIOUR_BRIEF.md)
and [legacy viewport brief](LEGACY_READER_VIEWPORT_BEHAVIOUR_BRIEF.md) remain
the basis for reader and editor operation.

## Editor keyboard ownership

- A key handled by the focused layer row acts on that row alone. Delete or
  Backspace opens its existing confirmation for the focused layer; the globally
  selected layer cannot be deleted by the same keystroke. Cancelling the
  confirmation retains both layers. V and L toggle the focused row's existing
  visibility/lock controls without selecting the Pointer or Line tool or
  changing the selected layer. The existing canvas/toolbar shortcuts remain
  available when their own context has focus.
- Native input, textarea and select controls, layer name editing and editable
  text retain normal keyboard editing, option selection and cursor movement.
  Home, End and arrow keys in a name being edited move its caret and do not
  navigate layers or prematurely commit the rename. A handled local event or
  active IME composition cannot trigger a second global editor action.
- The global Delete/Backspace command for a selection and Escape command each
  run once. Escape first cancels any in-progress angle/drawing operation or
  returns an active drawing tool to Pointer, preserving the editor and its
  work. Escape in Pointer mode uses the existing selection/close and unsaved
  decision behavior appropriate to that editor. Menus and dialogs retain their
  approved Escape handling and return focus.

## Reader image links and viewer focus

- A linked image retains its original native link, accessible image name,
  activation, position and ordinary keyboard navigation. Its existing
  Edit layers (where allowed) and View full size controls remain visually
  overlaid on hover/focus/tap, with their existing names and permissions.
  The overlay actions are independently focusable siblings outside the native
  link so assistive technology no longer announces them as part of the link.
  Keyboard focus reveals the actions and traverses the native link then the
  admitted controls, without a redundant unnamed host stop. Reverse Tab can
  reach admitted actions from the following stop and reveal the focused action;
  deliberate Escape dismissal retains its existing behavior until a fresh
  interaction. Moving a currently focused link into its owned host must
  keep focus on that link. For unlinked
  media, preserve the existing intentional keyboard entry. This applies to
  witnessed legacy and equivalent page-owned linked media. Retain exact source,
  selection, noedit, gallery, cleanup, refusal and full-size focus return.
- In the full-size viewer, panning can disable the control at its movement
  boundary. If that button had keyboard focus, move focus to the enabled
  opposite direction; otherwise choose an available pan control or existing
  zoom/reset control inside the viewer. This matches the existing principle
  for PDF page navigation. No toolbar button, label or pan/zoom behavior changes.

## Acceptance

Reproduce the previously failing cases first. Test focused row vs selected
other layer with Delete, Backspace, V and L; cancellation, Undo/Redo and
selection/tool preservation; native select keyboard type-ahead; rename caret
keys; IME and consumed events; global canvas keyboard operations, angle
cancellation, Pointer Escape, dialogs and tool shortcuts. Exercise both legacy
and page-owned editor paths. Check original link target and accessible name,
real DOM and browser accessibility tree for independently reachable controls,
keyboard and pointer/tab sequence, viewport admission, current-source and
named/noedit/gallery guards, refresh and teardown. Test every pan direction
and a pan edge followed by Tab/Escape. Inspect actual browser screens in light
and dark, retain page content and check focus restoration and read permissions.

WCAG 2.2 keyboard access, focus order, focus visible, name/role/value and
status feedback guide qualification. Manual assistive-technology and actual
device acceptance remain separate from browser automation.
[WCAG 2.2](https://www.w3.org/TR/WCAG22/) ·
[ARIA APG modal dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
