# Accessibility Guide

> **Current guidance:** This describes implemented controls and design practices, not a complete accessibility certification. Canvas rendering does not automatically provide a readable or searchable transcript. Current page-owned layer-text search is included after migration and cleanup; accessible transcript acceptance remains separate work; see the [charter](PROJECT_CHARTER.md).

**Last Updated:** January 1, 2027

The owner-approved [stable editor repair](V2_STABLE_REPAIRS_BEHAVIOUR_BRIEF_2027_01_01.md) addresses the advertised Marker M shortcut and inline layer-name keyboard focus on the post-Beta1 integration. Marker M selects the existing tool with ordinary editor command focus. Enter or Escape on the existing rename textbox returns to its visible layer-name action, or the existing Search layers field when the active filter no longer matches. Native Tab and pointer blur are retained, composition keys stay with the input method, and each accepted rename has one named Undo/Redo action. Actual Windows Narrator native Edge checks of M4 resolved slide fields and the rename focus defect are recorded in the [stable qualification](V2_STABLE_QUALIFICATION_2027_01_01.md).

The owner-approved [visible-viewport full-size viewer repair](VISIBLE_VIEWPORT_VIEWER_BEHAVIOUR_BRIEF_2026_12_29.md)
addresses existing controls falling beyond the visible 320-pixel Minerva
phone viewport when the article layout expands at normal browser scale.
The same full-size viewer uses the actual visible rectangle, retains all
existing controls and native browser pinch, with bounded toolbar scrolling,
focus reveal and close/refusal lifecycle cleanup. The dated qualification
records exact native browser/emulation evidence and device retest separately.
The owner selected available desktop/mobile emulation; physical hardware
qualification remains pending.

The [broader qualification](SCREEN_READER_PERFORMANCE_QUALIFICATION_2026_12_28.md)
now includes actual Windows Narrator speech on the native image link and
viewer actions, PDF page change and return focus, and editor entry and layer
count. Browser checks separately qualify keyboard author reading order and
drag-free folder transfers with Undo/Redo. The approved reader-text repair
keeps complete ordered authorized instructions, including linked text,
and the original native action. The nonempty-folder Delete dialog uses the
existing count/question as its accessible description and supports Escape
as safe Cancel. The dated record distinguishes spoken scope, remaining
device/assistive-technology workflows, and installed qualification.

The [approved initial saved-layer announcement](INITIAL_LAYER_COUNT_BEHAVIOUR_BRIEF_2026_12_28.md)
uses the aggregate count for admitted saved content entering the editor. Real
layer additions and removals, draft recovery and PDF page status keep their
existing announcements. WCAG 2.2 status-message evaluation includes checking
the accuracy of the message as well as its live-region semantics. The exact
installed 71464fbb image and PDF journeys verified the real live-region
messages for startup totals, unchanged/changed page counts and actual
first additions/removals, including a saved empty page. The subsequent
actual Windows Narrator/Edge replay confirmed the corrected 100-layer
startup, independent Presets actions and safe dialog cancellation, the
nonempty-folder question and complete authored linked reader transcript.
The supplemental actual speech replay also verified Highlight, Save current
style, its named input, Cancel and invoking/disclosure focus restoration.
Wider device/AT qualification retains its separate scope.

Deleting a selected nonempty folder by keyboard or its row action opens the same accessible Delete Folder question. If independent folders are selected, each is named in turn and Cancel or Escape preserves the whole selection. A completed set of choices records one Undo/Redo action. Keeping children of a nested folder retains them in its enclosing folder. See the [approved folder integrity repair](FOLDER_DELETE_INTEGRITY_BEHAVIOUR_BRIEF_2027_01_01.md).

The owner-approved [folder disclosure-state repair](FOLDER_DISCLOSURE_STATE_BEHAVIOUR_BRIEF_2027_01_01.md) synchronizes an existing folder row’s announced expanded state, tooltip and icons with its actual current hierarchy. A folder whose saved expansion state is omitted follows the editor’s existing expanded default. The [pending property history repair](PENDING_PROPERTY_UNDO_BEHAVIOUR_BRIEF_2027_01_01.md) settles the current property edit before an admitted Undo/Redo command while preserving native field editing and publication guards. These repairs were reproduced in the expanded browser qualification; the dated [qualification record](V2_HOSTED_BROWSER_EXPANSION_2027_01_01.md) records actual source and installed verification.

The Layer actions menu supports **Move to folder…** and **Remove from folder**
with one layer or folder selected. Use the named destination list, then **Move**.
Eligible page-owned image and slide editors expose **Reading order…** through
the same menu, including with no layer selected. Move text layers earlier or
later and apply the sequence, or restore automatic spatial order. The editor
also provides a labelled JPEG export dialog with quality, size, dimensions,
keyboard focus return and cancellation. These controls advance UI-3/4/5/6/8.
See the [follow-up review](REMAINING_REVIEW_RESULTS_2026_12_27.md) for the
qualification scope and remaining manual acceptance.

The [approved PC repair](PC_EDITOR_ACCESSIBILITY_BEHAVIOUR_BRIEF.md) now isolates
editor focus while retaining body-mounted dialogs/menus, exposes separate named
layer controls with selection/toggle states, and corrects PDF counter contrast.
Eight native editor theme/media/skin cases pass in the recorded scope, including
Undo/Redo, Cancel/Discard and reopen. Manual screen-reader acceptance remains
open. Historical checklists and counts later in this guide retain their dates;
they are not current certification.

This document describes the accessibility features of the Layers extension and provides guidance for contributors to maintain and improve accessibility compliance.

## Current Accessibility Features

### ARIA Live Regions (NEW)

The `AccessibilityAnnouncer` module provides centralized screen reader announcements:

```javascript
// Available via global singleton
window.layersAnnouncer.announce('Status message');
window.layersAnnouncer.announceError('Error message');
window.layersAnnouncer.announceSuccess('layers-saved');
window.layersAnnouncer.announceTool('rectangle');
window.layersAnnouncer.announceLayerSelection(layer, index, count);
```

**Integration Points:**
| Module | Announcement Type |
|--------|-------------------|
| ToolManager | Tool selection changes |
| SelectionManager | Layer selection changes |
| APIManager | Save success |
| ErrorHandler | All errors |

### ARIA Attributes

The editor implements ARIA (Accessible Rich Internet Applications) attributes throughout the UI:

| Element | ARIA Attribute | Purpose |
|---------|---------------|---------|
| Main container | `aria-label="Layers Image Editor"` | Identifies the editor region |
| Title | `aria-level="1"` | Semantic heading level |
| Zoom readout | `aria-label="Current zoom level"` | Describes zoom display |
| Decorative separators | `aria-hidden="true"` | Hides non-content elements |
| Set selector | `aria-label` (i18n key) | Describes the layer set dropdown |
| Revision selector | `aria-label` (i18n key) | Describes revision dropdown |
| Close button | `aria-label` (i18n key) | Describes close action |
| Spinner/loading | `aria-live="polite"` | Announces loading state changes |
| Icons (decorative) | `aria-hidden="true"` | Hides decorative SVG icons |
| Range sliders | `aria-label` | Describes slider purpose |
| Layer list | `role="list"` | Groups rows containing independent controls |
| Layer items | `role="listitem"`; selection button `aria-pressed` | Keeps the controls and selection state accessible |
| Modal dialogs | `role="dialog"`, `aria-labelledby` | Identifies accessible dialogs |

### Keyboard Navigation

#### Tool Shortcuts

| Shortcut | Action |
|----------|--------|
| `V` | Select pointer/selection tool |
| `T` | Select text tool |
| `X` | Select text box tool |
| `P` | Select pen/path tool |
| `R` | Select rectangle tool |
| `C` | Select circle tool |
| `E` | Select ellipse tool |
| `Y` | Select polygon tool |
| `S` | Select star tool |
| `A` | Select arrow tool |
| `L` | Select line tool |
| `B` | Select callout tool |
| `M` | Select marker tool |
| `D` | Select dimension tool |
| `Shift + D` | Select angle dimension tool |

#### View Shortcuts

| Shortcut | Action |
|----------|--------|
| `+` / `=` | Zoom in |
| `-` | Zoom out |
| `0` | Fit to window |
| `;` | Toggle smart guides (snap to objects) |
| `'` | Toggle canvas snap |
| `Shift + B` | Toggle background visibility |

#### General Shortcuts

| Shortcut | Action |
|----------|--------|
| `Delete` / `Backspace` | Delete selected layer(s) |
| `Escape` | Cancel current operation / deselect |
| `Shift + ?` | Show keyboard shortcuts help dialog |

#### Transform Shortcuts (v1.5.87)

Keyboard equivalents for the selection handles. Before these, resize and
rotation were reachable only by dragging with a mouse.

| Shortcut | Action |
|----------|--------|
| `Arrow` keys | Move selection 1 px (`Shift` for 10 px) |
| `Ctrl` + arrows | Resize selection 1 px (`Shift` for 10 px) |
| `Alt + ←` / `Alt + →` | Rotate 1° (`Shift` for 15°) |
| `Alt + ↑` / `Alt + ↓` | Move layer up / down the stack |

Each transform is announced through the ARIA live region, because a
keyboard transform moves no focus and would otherwise be silent.

#### Layer Panel Navigation (NEW)

| Shortcut | Action |
|----------|--------|
| `Arrow Up` | Move focus to previous layer |
| `Arrow Down` | Move focus to next layer |
| `Home` | Jump to first layer |
| `End` | Jump to last layer |
| `Enter` / `Space` | Select the focused layer |
| `V` | Toggle visibility of focused layer |
| `L` | Toggle lock of focused layer |
| `Delete` / `Backspace` | Delete focused layer |

#### With Ctrl/Cmd Modifier

| Shortcut | Action |
|----------|--------|
| `Ctrl+Z` | Undo |
| `Ctrl+Shift+Z` / `Ctrl+Y` | Redo |
| `Ctrl+S` | Save |
| `Ctrl+D` | Duplicate selected |
| `Ctrl+C` | Copy selected |
| `Ctrl+V` | Paste |
| `Ctrl+A` | Select all layers |
| `Ctrl++` / `Ctrl+=` | Zoom in |
| `Ctrl+-` | Zoom out |
| `Ctrl+0` | Reset zoom to 100% |

#### Selection Nudging

| Shortcut | Action |
|----------|--------|
| `Arrow Keys` | Nudge selected layer(s) by 1px |
| `Shift + Arrow Keys` | Nudge selected layer(s) by 10px |

#### Dialog Navigation

- `Escape` - Close dialogs
- `Tab` / `Shift+Tab` - Navigate between dialog controls
- Focus trapping is implemented in modal dialogs

### Focus Management

- Modal dialogs implement focus trapping to prevent focus from escaping
- When dialogs open, focus moves to the first focusable element
- When dialogs close, focus returns to the triggering element
- Input fields properly receive focus when needed (e.g., new set name input)

### Keyboard command ownership and media links

The [December 28 approved behavior](STARTUP_ACCESSIBILITY_BEHAVIOUR_BRIEF_2026_12_28.md)
assigns focused layer-list keys to that row. The [approved visible-list
navigation](LAYER_LIST_FILTER_KEYBOARD_BEHAVIOUR_BRIEF_2026_12_28.md) follows
filtered, expanded and virtual rows while preserving grab-area stack reorder.
The editor leaves native text/selection
editing to its own controls and routes global Delete/Escape exactly once.
In the reader, the original media link and authorized hover/focus controls
must each be independently reachable. When a focused full-size pan direction
becomes unavailable at its boundary, focus stays with a usable control
inside the viewer. Current regression and performance evidence is in the
[startup and accessibility review](STARTUP_ACCESSIBILITY_REVIEW_2026_12_28.md).

### Screen Reader Support

The extension uses MediaWiki's internationalization system (`mw.message()`) for all user-facing text, ensuring:
- All text can be translated
- Text is provided as proper strings rather than images
- Dynamic content updates use `aria-live` regions

## Known Accessibility Gaps

### High Priority

1. **Canvas content and text alternatives (partial)**
   - The rendered canvas needs separate accessible content. The reader exposes
     eligible, actually painted and authorized text in a localized Layer text
     group, ordered by the saved author reading order or the automatic visual
     reading order. Hidden or inaccessible text and other PDF pages are
     excluded. See the [current reader accessibility evidence](STARTUP_ACCESSIBILITY_REVIEW_2026_12_28.md).
   - Page-owned image, slide and PDF editors provide Reading order… where
     writable native working-copy history and draft recovery are qualified.
     The layer list exposes named editor controls, selection and status.
   - Non-text graphics still require meaningful text alternatives from the
     surrounding content or the author. Complete independent keyboard-only
     authoring and manual screen-reader qualification remain separate gates.

2. ~~**No Skip Links**~~ ✅ RESOLVED (December 2025)
   - ~~Users cannot quickly skip to main content areas~~
   - **Resolution**: Added skip links to toolbar, canvas, and layers panel
   - ⚠️ **Regression, fixed in v1.5.80**: the skip-link and landmark labels
     (`layers-skip-to-toolbar`, `layers-skip-to-canvas`, `layers-skip-to-layers`,
     `layers-toolbar-region`, `layers-canvas-region`, `layers-main-region`,
     `layers-panel-region`) existed in `en.json` and `qqq.json` but were never
     declared in the ResourceLoader module's `messages[]` array, so they never
     reached the browser. Screen-reader labels fell back to the inline English
     strings in every language. `scripts/verify-i18n-wiring.js` now blocks this
     class of defect.

3. ~~**Color Contrast Not Verified**~~ ✅ RESOLVED (December 2025)
   - ~~CSS colors have not been audited for WCAG 2.1 AA contrast ratios~~
   - **Resolution**: Audited and fixed low-contrast colors:
     - Replaced `#999` (2.84:1 ratio) with `#767676` (4.54:1 ratio - WCAG AA compliant)
     - Verified `#666` text colors (5.74:1 ratio - passes WCAG AA)

4. ~~**Missing Landmarks**~~ ✅ RESOLVED (December 2025)
   - ~~No ARIA landmark roles (`main`, `navigation`, `region`)~~
   - **Resolution**: Added landmark roles to all major sections:
     - Header: `role="banner"`
     - Toolbar: `role="navigation"`
     - Main content: `role="main"`
     - Canvas: `role="region"`
     - Layers panel: `role="complementary"`
     - Status bar: `role="contentinfo"`
   - ⚠️ The `aria-label` values on these landmarks were affected by the same
     v1.5.80 i18n wiring regression described under item 2.

### Medium Priority

5. ~~**Visual-Only Feedback**~~ ✅ RESOLVED (December 2025)
   - ~~Some operations only provide visual feedback~~
   - **Resolution**: Added `AccessibilityAnnouncer` with ARIA live regions for tool changes, layer selection, save success, and errors

6. **Mouse-Dependent Interactions** (partially resolved v1.5.87)
   - ~~Resize and rotate handles are only mouse-accessible~~
   - **Resolution**: `Ctrl`+arrows resize, `Alt`+`←`/`→` rotate and
     `Alt`+`↑`/`↓` restack, all announced to screen readers. Resize adapts
     to the layer type (box, radius, ellipse radii, line end point, or font
     size for plain text).
   - **Still open**: freehand drawing tools require mouse or touch. There is
     no keyboard path to *create* a shape, only to transform one.

7. ~~**Color Picker Accessibility**~~ ✅ RESOLVED (January 2026)
   - ~~Color picker relies heavily on mouse interaction~~
   - **Resolution**: Added hex color text input alongside the native color picker
     - Users can type hex values directly (e.g., `#FF5500`)
     - Auto-adds `#` prefix when typing without it
     - Real-time validation with visual feedback for invalid values
     - Syncs bidirectionally with native color picker
     - Live preview updates as you type valid colors
     - Proper ARIA labels and keyboard focus management
   - 11 new tests added for hex input functionality

### Low Priority

8. ~~**Animation/Motion**~~ ✅ RESOLVED (December 2025)
   - ~~No `prefers-reduced-motion` media query support~~
   - **Resolution**: Added `@media (prefers-reduced-motion: reduce)` rules to all CSS files:
     - `editor-fixed.css`: Disables slide-in animation, removes all transitions
     - `LayersLightbox.css`: Disables fade transitions, stops spinner animation
     - `presets.css`: Disables button/menu transitions
     - `modal.css`: Already had support (disables fade-in animation)

9. ~~**High Contrast Mode**~~ ✅ RESOLVED (January 2026)
   - ~~Not tested with Windows High Contrast Mode~~
   - **Resolution**: Added `@media (forced-colors: active)` rules to all CSS files:
     - `editor-fixed.css`: Full high contrast support for toolbar, layer panel, inputs, buttons, dialogs
     - `LayersLightbox.css`: Lightbox overlay, close button, loading states
     - `modal.css`: Modal overlay, header, close button
     - `presets.css`: Preset dropdowns, items, actions
   - Uses system colors (ButtonText, Highlight, Canvas, etc.) for automatic adaptation

## Guidelines for Contributors

### Adding New UI Elements

1. **Always add ARIA attributes**
   ```javascript
   element.setAttribute('aria-label', this.msg('layers-element-label'));
   ```

2. **Use semantic HTML when possible**
   ```javascript
   // Prefer <button> over <div> for clickable elements
   const btn = document.createElement('button');
   btn.setAttribute('type', 'button');
   ```

3. **Ensure keyboard accessibility**
   ```javascript
   // Add tabindex if element should be focusable
   element.setAttribute('tabindex', '0');
   
   // Handle both click and keyboard activation
   element.addEventListener('click', handler);
   element.addEventListener('keydown', (e) => {
       if (e.key === 'Enter' || e.key === ' ') {
           handler(e);
       }
   });
   ```

### Adding New Keyboard Shortcuts

1. Check for conflicts with existing shortcuts in Toolbar.js and EventHandler.js
2. Avoid conflicts with browser/OS shortcuts
3. Document shortcuts in this file
4. Make shortcuts discoverable (tooltips with shortcut hints)

### Testing Accessibility

Before submitting changes:

1. **Keyboard Navigation**: Navigate the entire UI using only keyboard
2. **Screen Reader**: Test with NVDA (Windows) or VoiceOver (macOS)
3. **Zoom**: Test at 200% browser zoom
4. **Color**: Test with grayscale filter to check contrast

### i18n Messages for Accessibility

All ARIA labels should use i18n keys:

```javascript
// Good - uses translation system
element.setAttribute('aria-label', this.msg('layers-save-button'));

// Bad - hardcoded string
element.setAttribute('aria-label', 'Save');
```

Add message definitions to `i18n/en.json`:
```json
{
    "layers-save-button": "Save layers",
    "layers-save-button-description": "Save your layer annotations"
}
```

Document messages in `i18n/qqq.json`:
```json
{
    "layers-save-button": "Accessible label for the save button in the layers editor"
}
```

## Historical accessibility implementation checklist

This checklist records earlier implementation assessments. It is not a current conformance audit or certification.

| Criterion | Level | Status | Notes |
|-----------|-------|--------|-------|
| 1.1.1 Non-text Content | A | ⚠️ Partial | Canvas content not accessible (inherent HTML5 limitation) |
| 1.3.1 Info and Relationships | A | ✅ Pass | Landmark roles added (December 2025) |
| 1.4.3 Contrast (Minimum) | AA | ✅ Pass | Audited December 2025 - all text meets 4.5:1 ratio |
| 1.4.11 Non-text Contrast | AA | ✅ Pass | High contrast mode support added (January 2026) |
| 2.1.1 Keyboard | A | ⚠️ Partial | Transform, selection, navigation and all commands are keyboard accessible (resize/rotate added v1.5.87). Creating a shape still requires a pointer. |
| 2.1.2 No Keyboard Trap | A | ✅ Pass | Focus trapping properly implemented |
| 2.3.3 Animation from Interactions | AAA | ✅ Pass | prefers-reduced-motion support |
| 2.4.1 Bypass Blocks | A | ✅ Pass | Skip links added (December 2025) |
| 2.4.4 Link Purpose | A | ✅ Pass | Links have descriptive text |
| 2.4.7 Focus Visible | AA | ✅ Pass | All interactive elements have visible focus indicators (January 2026) |
| 4.1.2 Name, Role, Value | A | ✅ Pass | Layer list and dialogs fully labeled |
| 4.1.3 Status Messages | AA | ✅ Pass | ARIA live regions for announcements |

**Additional Accessibility Support:**
- ✅ Windows High Contrast Mode (forced-colors) - January 2026
- ✅ Reduced Motion preference - December 2025
- ✅ Dark theme support (presets dropdown) - December 2025

Legend: ✅ Pass | ⚠️ Partial | ❌ Fail | ❓ Unknown

---

## Automated Accessibility Testing (NEW - December 2025)

The extension includes automated accessibility testing using [jest-axe](https://github.com/nickcolley/jest-axe), which runs the Deque axe-core engine against rendered UI components.

### Running Accessibility Tests

```bash
npm run test:js -- AccessibilityAudit
```

### What's Tested

| Category | Tests | Description |
|----------|-------|-------------|
| Toolbar Buttons | 3 | Tool buttons, action buttons, toggle buttons |
| Layer Panel | 3 | Listbox structure, layer controls, visibility/lock |
| Form Controls | 4 | Color pickers, sliders, selects, number inputs |
| Dialogs | 2 | Modal dialogs, confirmation dialogs |
| Status Bar | 1 | Live region for status updates |
| Canvas | 1 | Application role, keyboard focus |
| Landmarks | 1 | Main, navigation, complementary regions |
| Focus | 1 | Focus visible indicators |

### Adding New Tests

When adding new UI components, create accessibility tests that verify:

1. **ARIA labels** - All interactive elements have accessible names
2. **Roles** - Correct ARIA roles for custom widgets
3. **Keyboard access** - Elements are focusable and operable
4. **Parent-child relationships** - ARIA relationships are valid
5. **Live regions** - Status updates are announced

Example test structure:

```javascript
const { axe, toHaveNoViolations } = require( 'jest-axe' );
expect.extend( toHaveNoViolations );

it( 'should be accessible', async () => {
    const container = document.createElement( 'div' );
    // ... add UI elements
    const results = await axe( container );
    expect( results ).toHaveNoViolations();
} );
```

---

## Resources

- [WCAG 2.1 Guidelines](https://www.w3.org/TR/WCAG21/)
- [ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)
- [MediaWiki Accessibility](https://www.mediawiki.org/wiki/Accessibility)
- [Canvas Accessibility](https://www.w3.org/WAI/tutorials/images/complex/#accessible-svg)

## Future Improvements

1. **Screen Reader Layer List**: Create an accessible, screen-reader-only list of layers that updates as the canvas changes
2. **Keyboard Drawing**: Allow creating simple shapes via keyboard (position, dimensions)
3. **Audio Feedback**: Optional audio cues for actions
4. **High Contrast Theme**: Dedicated high-contrast CSS theme
5. **Voice Control**: Integration with voice control APIs
