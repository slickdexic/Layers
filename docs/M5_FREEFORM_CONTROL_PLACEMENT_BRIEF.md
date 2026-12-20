# Keep freeform controls clear of the picture

**Owner approved · December 19, 2026 · M5 · FEAT-1/4/6/8, UI-3/10.**

On the 360 by 844 phone layout, the row of polygon buttons covered
88 of the slide's 176 visible pixels. A tap near the lower edge could
reach a button instead of a corner. The same layout can overlap a
canvas on a wider screen.

## What changes

Keep the freeform instructions and buttons together. When they would
cover the canvas, dock them in a separate strip outside the picture,
using the layer panel when it has room. If that panel is collapsed
or too short, reserve space next to the canvas for the controls.
Keep the picture and buttons reachable as the screen changes size.
Let the buttons wrap. Keep all current tools, labels and shortcuts.
The strip disappears when the author finishes or cancels. The layer
list stays scrollable. No changes to readers, stored points or links.

## Checks on localhost:8080

At 360 and 412 CSS pixels and at desktop width, add a point near each
corner on an image, slide and PDF, edit the two bottom points and
finish by touch. Confirm that hit testing reaches the canvas there.
Repeat at zoom and with the panel collapsed. Check Cancel, Undo, Redo,
Save and reopen. Verify unchanged link and destination behaviour.
