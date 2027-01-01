# Preset dropdown keyboard and accessibility follow-up

**Approved, December 28, 2026 · UI-3, UI-6, UI-7, UI-8, UI-9.** The owner approved the documented Presets keyboard and focus repair. This follow-up extends the verified native editor keyboard and virtual-navigation repair.

## Concrete findings

`resources/ext.layers.editor/presets/PresetDropdown.js` creates an unnamed `role=listbox` at line 146, gives preset rows `role=option` at line 465, and appends Default/Delete native buttons inside each custom option at lines 495–530. Those row elements have no keyboard tab stop or selection semantics. The Save current style action and separator are also inside the listbox outside an option. `open()` (lines 225–239) does not move focus into the choices. The sole `handleKeyDown()` (lines 654–659) closes on Escape using a document listener registered when the dropdown opens, after the editor global listener. It does not prevent that key from closing the editor first.

Network-blocked Chromium loaded the actual PresetDropdown, ToolbarKeyboard and EventManager sources with one synthetic built-in and one custom preset. Enter opened the menu but focus stayed on its trigger. Arrow Down still stayed on the trigger. Tab skipped both applying choices and focused the custom default-star button. Both preset rows had `tabIndex=-1` and no selected state; the custom option contained two interactive descendants. Escape from the open trigger called the editor's global cancellation callback before closing the preset disclosure and returning focus. Axe reported one critical `aria-required-children` violation on the listbox and two serious violations (`aria-input-field-name` on the listbox and `nested-interactive` on the custom option). There were zero page errors or network calls, no actual preset mutation and no wiki writes.

Evidence: `tmp/startup-accessibility-20261228/editor/preset-keyboard-probe.cjs` and `preset-keyboard-before.json`.

## Proposed behavior for owner approval

- Keep the existing Presets trigger, swatches, displayed preset names, default star, custom Default and Delete controls, Save current style, current positions, existing click behaviors and dialogs. The user can apply any displayed built-in or custom preset with Enter or Space on its own native button. The preview remains decorative to assistive technology; it must not add extra glyphs or shape names to the button's name.
- The trigger keeps its visible name and exposes disclosure state with `aria-expanded` and `aria-controls`. Inside the existing dropdown, use a labelled list/region with each preset as a list item containing an independent Apply button and, when present, separate Default and Delete buttons. Use each existing preset name for Apply. Use the existing translated action labels followed by the preset name for the action controls; retain the visible star and cross. Expose the existing localized Default text with the default preset, without treating a saved style as the current selected option.
- Enter or Space on the closed trigger opens the choices and focuses the first Apply button, or Save current style if no preset exists. Down from the trigger does the same. Up/Down between Apply buttons walks the actual displayed preset order; Home/End reach the first/last. Tab and Shift+Tab reach all existing Apply, Default, Delete and Save current style buttons, then naturally leave the disclosure. When focus leaves its trigger and content, dismiss the dropdown without moving focus from the next control. Pointer outside dismissal remains available.
- Escape while the disclosure is open consumes the key before any global editor cancellation and closes only the dropdown, returning focus to Presets. Native default/delete/save dialogs retain their current text and decisions. After a successful management action which refreshes the dropdown, preserve focus on the corresponding surviving control (or its Apply button if the default action disappears). If a preset is removed, focus the next or prior remaining preset, or Save current style when none remain. Cancel restores the invoking control. Existing preset storage, application, history and confirmations retain their current behavior.
- Nothing goes away; the dropdown still occupies the same UI and presents the same localized visible labels. Newly spoken action labels compose existing translated strings and the associated preset name. They require no change to the existing stored preset names or selected drawing tools.

## Acceptance

1. Use actual PresetDropdown with a built-in style and custom style. Open by pointer, Enter, Space and Down. Apply each with keyboard and verify the same style change as pointer activation. Cover no presets and one/multiple presets.
2. Exercise Tab and Shift+Tab across each independent button, Default/Deletion confirmation and Cancel, focus restoration after any rendered refresh and Save current style. Verify pointer click still applies a row outside its separate actions, existing permissions and preset defaults are unchanged except the explicit test-management action, and no unintended editor/tool change occurs.
3. Open via trigger and test Escape with focus on trigger, Apply and both custom actions. Assert a single dismissal, correct focus, and zero editor close/cancel/Save calls. Confirm a second Escape follows the existing editor behavior. Test a short viewport, theme, RTL, zoom and keyboard focus outlines using the maintained guarded synthetic workflows; no unrequested preset persistence on the actual owner test account.
4. Require no scoped axe critical/serious findings when the dropdown is open, readable accessible names and independent controls in the browser accessibility tree. Verify manual screen reader and physical input separately.

Design follows the [WAI-ARIA disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/) and its [listbox interaction guidance](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/) for independently interactive items. WCAG 2.2 keyboard operation, name/role/value, focus order and visible focus guide this repair.

## Implementation and qualification

The existing Presets dropdown now exposes a named disclosure region and list
containing independent native Apply, Default and Delete buttons. Opening moves
focus to the first available operation, and internal key handling owns Escape
and prevents editor shortcuts while choices are focused. Changes from the
preset manager restore the corresponding surviving action, or Apply on the
next or prior row. Confirmation Cancel restores Delete. Save prompt Cancel
restores the Save current style button and the successful Save still closes
the disclosure and returns focus to Presets.

The shared name prompt previously submitted on every Enter, even while Cancel
was focused. It now submits Enter only from its input, allows the native
Cancel/OK buttons to activate, ignores composition Enter/Escape and uses the
existing prompt message as the input's accessible name. The existing Rename
dialog receives the same native keyboard behavior.

The revealed management controls originally measured 20 by 20 CSS pixels,
below the WCAG 2.2 minimum target size when adjacent. The existing glyphs and
actions have 24-pixel targets, visible focused states and a dark focus color
with readable non-text contrast. The fixed popup uses the existing Arrange
viewport-fitting pattern. It stays within compact and RTL viewports, escapes
the toolbar's overflow clip, retains its DOM Tab order and tracks scroll and
resize while open. Toolbar scrolling remains available.

Focused Jest qualification passed 322 tests across PresetDropdown,
DialogManager, PresetManager and PresetStyleManager. Targeted JavaScript and
CSS lint passed. An independent network-blocked Chromium replay loaded the
real manager, storage, dialogs, toolbar and command handlers using synthetic
presets. All 17 keyboard, application, management, confirmation, cancellation,
focus and global-shortcut checkpoints passed. Light LTR and dark RTL passes
had zero scoped axe violations and accessibility snapshots showed independent
button names. Actual 420 by 300 and 768 by 420 toolbar cases kept long-list
End focus inside the popup, preserved focus through resize, tracked ancestor
scrolling, and showed the forced-colors outline. The browser recorded no
network requests or page errors. Private receipts are retained in
`tmp/startup-accessibility-20261228/reader/preset-independent-*`.

The installed 8080 no-write smoke, owner screen review and manual assistive
technology check remain separate qualification steps.
