# Editing mixed fields by touch

**December 15, 2026 · Owner approved · FEAT-9, UI-3/8, TYPES-2/4.**

## What readers see

No change to the article, viewer, saved page or exports. Cargo and Page Forms
remain optional.

## What an editor does

Tap a text layer, textbox or callout with linked fields. In Properties,
choose **Edit text** once above the field details. This opens the same
inline editor as a mouse double-click. The action works by touch, keyboard
and mouse and appears only for one editable, unlocked layer with links.
Focus goes to the inline text with the caret at the end so the next key
does not replace all the fields. Ordinary text stays editable. Linked
values stay read-only. Change Field and Convert to Plain Text stay available.
No additional message or shortcut.

Double-tapping the same spot on the canvas still zooms. Two quick taps
more than 30 CSS pixels apart select their respective targets without
triggering zoom. Keep one-finger editing, two-finger gestures, mouse
double-click and all other controls. Nothing is removed or renamed.

Keep the formatting bar clear of the rotated editor using its measured
size including Insert Field. Keep single-line linked text on one line
during typing. Textboxes and callouts still wrap.

## Verification

On the disposable native wiki use 85% and 125% zoom. Check both ends of
the three rotated layers, two distinct taps within 300 ms, a double-tap
in place, locked layers, Escape, edits beside both fields, Undo and
recovery. Show working screens before acceptance. Emulation alone cannot
verify the physical tablet keyboard.
