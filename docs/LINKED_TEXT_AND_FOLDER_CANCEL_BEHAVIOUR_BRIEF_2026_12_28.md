# Complete ordered reader text and safe folder Escape

**Approved · December 28, 2026 · UI-3/4/8/10 and DATA-1.** The owner approved complete reading order and safe folder confirmation before implementation.

## Reproduced current experience

The installed integration source `8df67d74d8020d4198a286d89bf0c98fa9f860d5` was loaded in a network-blocked Chromium fixture. The author selected first, second, third as the reading order for three actually painted, authorized text layers. The middle text contained a whole-layer wiki link. Chromium exposed `Layer text: First safety step Third safety step`, followed by the separately focusable link `Second linked step — Manual instructions`. The middle instruction is missing from the intended sequence. Existing M7 reader instructions permit the complete text and an independent link action when inline spoken order cannot be guaranteed.

For a folder containing one layer, the actual folder operation controller opens the existing `Delete Folder` alert dialog and focuses `Cancel`. The editor focus boundary successfully contains forward and reverse Tab. With `Delete folder and all layers inside` focused, Escape leaves the confirmation open. The global editor keyboard handlers correctly ignore dialog-owned keystrokes. Clicking Cancel closes the dialog and restores the exact opener without an editor mutation. The alert dialog exposes the title, but its existing child-count confirmation message has no programmatic description relationship to the dialog.

## Reader experience

- The existing localized `Layer text` group contains every eligible, actually painted and authorized text-bearing layer in the explicit saved author order or automatic spatial order. The linked middle instruction is included between the first and third instructions. Covered, invisible, off-canvas and otherwise ineligible text stays excluded under current visibility, coverage and authorization rules. This applies to the current image, slide or PDF page only.
- Existing native layer links and note actions keep their original labels, tooltips, targets, Tab positions, focus and pointer geometry, and the original media link and viewer controls remain available. A linked phrase can be encountered again as its existing independent action, following the complete readable sequence. It is still one action, with one keyboard stop. The reader group's text is noninteractive.
- The picture, layer stacking, saved order and values, media and export actions, print appearance and underlying source admission remain as currently implemented. There are no new visible labels or controls, and no wording changes.

## Editor experience

- Opening deletion for a nonempty folder still displays `Delete Folder`, `This folder contains $1 layer(s). What would you like to do?`, `Delete folder only (keep layers)`, `Delete folder and all layers inside`, and `Cancel` through the existing localized messages. Cancel remains the initial focused button and the existing count and question become the dialog's accessible description, giving assistive technology the consequence on entry.
- Escape inside this confirmation invokes its existing safe Cancel path once, regardless of which of its three available buttons has focus. The dialog closes and returns focus to the invoking control when it remains available. Existing editor shortcuts act only in their own contexts. Cancelling via Escape, Cancel or the existing overlay action retains the folder, descendants, selection, visible current tool and all work. It creates no Undo/Redo step and no saved change. The two explicit deletion choices retain their existing semantics and existing history transactions.
- The current title, message, choices, visual design, Tab/Shift+Tab containment and cancellation paths are all retained. No existing controls or options are removed or moved.

## Verification

1. Reproduce on a mixed linked/plain three-step layer set. Assert one complete ordered `Layer text` group, exact visible text and a single independent existing link with unchanged native href, label, geometry, focus and activation. Check a multi-line or partial link, automatic order, covered/hidden/offscreen cases, repaint focus retention, PDF page-local text and unchanged rendered output. Guard native reads and compare saved-slot witnesses.
2. With actual folder dialog, editor focus boundary and keyboard handlers, press Escape from each option, then confirm one dialog closed, no global cancellation, deletion, Save or history mutation, and opener focus restored. Exercise Enter/Space on Cancel and both existing deletion choices separately in synthetic working copies, confirming their exact undo semantics. Confirm the accessible description equals the existing localized child-count message. Test small viewport, light and dark themes, and existing forward/reverse focus loops.
3. Repeat in an actual installed editor/reader, retain the screenshots and AX output, and seek manual speech verification separately.

The semantic order repair follows [WCAG 2.2 SC 1.3.2](https://www.w3.org/WAI/WCAG22/Understanding/meaningful-sequence.html). The focused cancellation and description repair follows the [WAI-ARIA modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) and [alert dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/alertdialog/).
