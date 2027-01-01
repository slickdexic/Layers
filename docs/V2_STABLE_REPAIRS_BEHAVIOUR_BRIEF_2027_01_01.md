# Approved stable 2.0 editing and Print behaviour repairs

**January 1, 2027 UTC. Owner approval recorded before implementation.** The owner approved the documented Marker shortcut repair, focus and autosave/Save reliability repairs, and proportional one-page-per-sheet Print repair. This follows actual Beta1 reproductions and advances UI-3/4/7/8/10, FEAT-6, DATA-1–3, HIST-1/2, TYPES-2/3/4 and OPS-2/3/4. The exact tests and evidence are in the [stable qualification record](V2_STABLE_QUALIFICATION_2027_01_01.md).

## Marker shortcut consistency behaviour brief

**UI-3/4/10, FEAT-6, OPS-2/4.** Beta1 currently advertises `M` in the existing Marker tool's toolbar tooltip. The editor shortcut dispatcher does not implement `M`, and the Help dialog lists Marker with an em dash. The accessibility guide historically lists `M`.

### Proposed reader and editor behaviour

Readers retain their existing page, overlay, viewer and controls. Editors retain the existing Marker action, toolbar position, groups, icon, label and tooltip. With ordinary editor command focus, pressing **M** selects Marker once, using the same selection path as clicking the Marker action. Keyboard focus follows the existing tool-switch behaviour. No layer is created merely by choosing the tool. Editing native inputs, text, menus, dialogs, modifier combinations and input-method composition continues under the existing command ownership rules. No other tool shortcut changes.

The existing Help row reads **M · Marker**, with the existing localized Marker label and unchanged placement. The existing shortcut configuration and accessibility documentation include Marker and the already-working Dimension and angle Dimension actions. No new shortcut is proposed for Shape Library or Emoji.

### Acceptance

Test an ordinary M keypress and native field input with the same key, modified/composing input, existing D and Shift+D, correct Help/tooltip, exactly one tool selection and no data or Undo history change from choosing Marker. Use guarded installed browser evidence and retain screenshots for the owner. Preserve all existing controls, actions, labels, saved data and other keyboard behaviour.

## Stable-release editing reliability behaviour brief

**DATA-1/2/3, HIST-1/2, UI-3/4/7/10, OPS-3/4.** Two reproducible Beta1 defects affect existing editing actions. Their current behavior is documented in the protected accessibility and reliability receipts.

### Layer rename keyboard focus

When a layer-name textbox is active, Enter commits the existing rename action once and Escape cancels it. After either keyboard action, focus returns to that same visible layer-name button by exact layer identity even if the list rerenders or is virtualized. If the new name no longer matches the active filter, focus moves to the existing Search layers field, preserving the filter and selected layer. Pointer and Tab blur keep their ordinary destination. Reactivating the same layer name by Enter or Space opens the existing editable textbox once, including after prior cancellation. A composing input method retains Enter/Escape. The existing layer name, controls, selection, history, labels and editable value semantics stay as approved. No extra revision or Undo entry is created by focus or cancellation, and a changed accepted name keeps its existing single Undo action.

### Overlapping autosave and explicit Save

When a valid draft backup is still completing in the editor's existing browser storage, an explicit Save waits for that bounded transaction before attempting its own fresh, guarded saving-phase backup. The Save then follows its normal existing publication and verification path exactly once. If the older backup genuinely fails, the current backup is attempted independently; a genuine current storage refusal retains the existing diagnostic and unsaved work. Pending Close, duplicate Save protection, existing permissions, source checks, uncertainty/recovery, draft quota and current/latest edit retention remain in force. A disposed editor may not capture or write queued work. The reader presentation and all editor controls and wording stay as approved.

### Acceptance

Verify keyboard Enter/Escape, repeated activation, unchanged/cancelled versus changed names, exact layer identity, filtering and native field/IME keys, next Tab and history. Reproduce actual IndexedDB autosave/Save overlap, assert no premature native publish, capture fresh saving-phase work after the older transaction settles, check genuine refusal and disposal, preserve newer edits, and assert one publication. Retain before/after browser and focused automated regression receipts plus the live 8080 integration check.

## Fit complete viewer pages on printed sheets

**UI-7/8/10, TYPES-2/3/4, DATA-1, OPS-3/4.** The existing full-size viewer Print action promises one composed image per printed sheet, with native paper/orientation choice and zero page margins. The exact Beta1 print HTML only fits the image to paper width. An independent Chromium print-to-PDF replay with synthetic 416 × 208 and 208 × 416 images produced three sheets on A4 and Letter portrait and four sheets on A4 and Letter landscape instead of two. The printed portrait image crosses sheet boundaries. This is browser print-layout evidence; actual physical printing remains separate.

### Proposed behavior

The existing Print button opens the same browser print workflow for the same authorized composed image, slide or exact PDF pages, in the original order. Each complete source page fits onto one sheet at the selected paper size and orientation, proportionally scaled and centered, with whitespace where aspect ratios differ. Keep the existing zero page margins, no browser URL/date header/footer furniture, exact content, all viewer controls and labels, error/cancellation/authorization behavior, and native print settings. There is no change to Download file generation or whole-article browser printing.

### Acceptance

Use a mixed-aspect synthetic two-page fixture with observable colors at both ends. Verify Chromium actual output for A4 and Letter in portrait/landscape, and single image/slide and extreme aspect ratio controls. Require one composed complete image per sheet, visible end markers, source order, proportional sizing, no overlapping/cropping and no trailing sheet. Test the installed full-size viewer Print preparation/authorization path and preserve its existing error and cleanup tests. Physical printer verification remains owner/device dependent.

### Application to initial PDF Save

The approved durable Save behaviour also applies when an editor is creating a layer set for a PDF. An identical failure was subsequently reproduced in that existing creation path, with no publication before the valid draft backup settled. The same approved wait, fresh capture, genuine refusal, explicit Save and disposal contract governs the new-PDF case and its established creation and exit-storage guards.
