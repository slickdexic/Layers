# Full-size viewer visible-viewport layout

**Status:** Owner approved December 29, 2026, for UI-3, UI-8 and UI-10. The corrective scope is the existing full-size image, slide and PDF viewer on an expanded narrow mobile layout.

## Reproduced problem

On the exact installed integration `28dd1ea33a621f1705bfd803df4fb0af40843be9`, the existing synthetic 8083 reference article (page 6/revision 9) reproduces this in both installed Chrome 159.0.8154.110 and Edge 159.0.4402.78 with real Minerva markup, Android UA, 320 × 568 CSS-pixel touch emulation and device pixel ratio 2. At normal 16-pixel root text and browser scale 1, the layout viewport expands to 349 × 620 while the actual visual viewport remains 320 × 568. The viewer follows the larger layout rectangle; Close occupies x=305–341 with its centre outside the visible screen. Only 15 of its 36 CSS pixels appear. With doubled root text (32 px, existing toolbar text 28 px), the layout grows to 512 × 909, the visual viewport remains 320 × 568 and Close at x=468–504 is entirely off-screen. Zoom In's centre is then outside the screen too. Normal focused toolbar scrolling reveals Zoom In, and a correctly transformed real touch activates it. The earlier automated hit interception was a coordinate-observer limitation. The genuine defect is the off-screen viewer chrome and content placement at baseline browser scale.

The independently recorded native viewport, element rectangles, actual screenshots and hit-test results exist for both browser builds; all saved revision and main/layers slot witnesses are exact. The native pinch control on Chrome at 390 × 844 passed separately: a 60 CSS-pixel single-finger image pan handed off to two-finger browser magnification, retaining viewer translation and obtaining the same browser-scale change as the ordinary Minerva page. Physical-device acceptance remains separate.

## Approved reader behavior

- At normal browser magnification, centre the existing full-size reader in the actual visible viewport. Its existing Close, toolbar and Pan controls remain within the available rectangle, including when the underlying article's layout is wider or taller than the visible screen or the user enlarges text. Existing toolbar overflow remains scrollable and focus reveals a chosen action. Retain the existing safe-area margins, control sizes, names, sequence, shortcuts and format choices.
- Fit uses the actual viewer display area after measuring the existing toolbar and Pan. The complete eligible saved layer text, original image/slide/PDF geometry, current page, exact admitted source, layer set, history, Print and Download remain intact. Resize/reorientation or ordinary visual-viewport movement keeps existing zoom and pan state, with the normal pan-boundary/focus rules. The existing Fit or Reset Zoom actions explicitly recenter as before.
- Keep browser-native pinch magnification and its normal viewport movement. A two-finger interaction can magnify the document while single-finger viewer panning stops. While browser magnification is active, retain the last normal-scale stage geometry so it does not jump during the gesture; when the browser returns to normal magnification, remeasure it. An already magnified browser opening a viewer retains native browser behavior. The full-layout fading backdrop continues to protect the article and all active controls remain in the same modal until normal Close/Escape.
- The natural fixed-layout fallback remains available when the VisualViewport API is absent, invalid or the normal visible rectangle already matches the layout. Work across light/dark, RTL and current eligible skins. No new user-visible wording is needed. The editor and author workflows retain their existing behavior.

## Implementation and acceptance

Use the existing viewer's measured overlay as the logical display rectangle. At browser scale 1, valid `visualViewport.width`, `height`, `offsetLeft` and `offsetTop` identify the actual visible CSS-pixel rectangle. Scoped sized positioning and inherited dimensions keep toolbar, Pan and media bounds relative to it. Keep the original full-layout backdrop painted and hit-testable behind the corrected viewer rectangle. Coalesce native viewport resize/scroll and window resize; detach listeners/cancel pending work when closing, while a still-open revision-refusal message remains reachable. Keep viewport overrides local to the viewer and do not change article viewport metadata or its zoom settings. Native keyboard focus and exported source admission remain shared with current code.

Verify normal-sized desktop and narrow 320 × 568/390 × 844 phone at root text 16 and 32 pixels, landscape/tablet and RTL. Record actual visual/layout rectangles, native hit tests for Close and Zoom In/Reset/Fit, complete toolbar/Pan controls reachable by touch/keyboard and scroll, exact original source text and PDF pagination, actual Fit/pan bounds and modal focus return. Test opening with a nonzero unzoomed viewport offset, resizing while open, native 390/320 browser pinch and normal-scale return, unchanged manual layer viewer zoom/pan, backdrop click/fade protection, unsupported/invalid viewport fallback and listener/frame cleanup across close/reopen/refusal. Guard the actual installed cases against writes and verify unchanged fixture slots. Keep device emulation distinct from physical qualification.

The viewport API geometry and event lifecycle follow [CSSOM View VisualViewport](https://www.w3.org/TR/cssom-view/#visualviewport) and [MDN VisualViewport](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport). The prior [bounded toolbar text-layout brief](VIEWER_TOOLBAR_TEXT_LAYOUT_BEHAVIOUR_BRIEF.md) and [touch panning brief](VIEWER_TOUCH_PANNING_BEHAVIOUR_BRIEF.md) remain in force.

## Native RTL compatibility follow-up

The installed `1f6c4b524b278e491ccacdbc1be4b0289a104958` build corrected the
English Minerva image and PDF cases. The actual Arabic Minerva slide at the
same 320 × 568 viewport revealed two additional geometry conditions covered
by the approved RTL scope. MediaWiki ResourceLoader's CSSJanus transform
mirrored physical `left` and `right` declarations. Additionally, the mobile
fixed layout extended left of the RTL visual viewport as article text grew.
At layout width 349, the visual left offset was 12 while the original stage
left was −12. A physical-left correction alone still failed because the
fixed origin was −29, and that origin moved to −192 at doubled text without
a VisualViewport geometry change.

Calibrate the existing stage against the actual fixed inline-start edge
(left for LTR, right for RTL), accounting for its previous inset. Use scoped
logical CSS insets, protect the geometry rules during ResourceLoader's RTL
transform, and extend the single full-layout scrim to the union of the
layout and stage. In the guarded native browser diagnosis, the actual
Arabic slide stage remained x=12, y=52, width=320, height=568 through both
16 and 32 pixel root text, with layout width growing from 349 to 512.
Zoom In, Reset, Fit, Close and focus return were activated by actual touch;
all four Pan controls remained 44 × 44 and both exact saved slots matched.
The final installed revision must repeat these cases, including backdrop
edge/fade protection and native pinch, without relying on screenshot
geometry alone. [ResourceLoader CSS flip behavior](https://www.mediawiki.org/wiki/ResourceLoader/Architecture#RTL_flipping)
documents the narrow `@noflip` annotation.
