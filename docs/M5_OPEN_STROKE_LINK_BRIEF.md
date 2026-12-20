# Links on lines and Pen strokes

**Owner approved · December 19, 2026 · FEAT-8, UI-3/10, SEC-5.**
Applies to page embeds only.

## What is wrong

A blue line crosses a green tank. Point to the green tank well below
the line and the browser offers the pipe link. A click or tap follows
the wrong destination. The entire rectangle between the line endpoints
is clickable. An L-shaped Pen stroke has the same problem. A Pen stroke
with just two points can put its link in the wrong corner. A perfectly
horizontal or vertical Pen stroke can lose both its link and its Tab stop.

## What the reader would see

Follow the visible line or Pen stroke with a narrow clickable strip,
including rounded ends and turns. Use at least 12 CSS pixels across for
a mouse and 24 on a touch-first screen, or the painted width if wider.
Keep the strip centred at any scale or rotation. Never join the last
point to the first or fill the empty area. Highlight the stroke itself
on hover or focus. Show the same destination and missing-page indication.
Where strips overlap the top visible link wins. Elsewhere the next link
or ordinary media action remains available. Keep one Tab stop per link
in layer order, Enter, click, tap and the native link menu.

## What an editor does

Set **Link** in Properties as today. No new controls, settings or wording.
Existing links use the corrected area when viewed. No re-save or migration.
For a large clickable area use a closed shape with **Highlight only on
hover or focus**. The editor, arrows, dimensions, freeform polygons,
other closed shapes, full-size viewer, Print and Download stay unchanged.

## How to verify

On localhost:8080 use a linked line over a linked rectangle. Check the
stroke and both empty corners. Repeat with a bent Pen stroke, two points,
horizontal and vertical strokes, rotated layers, a hidden group and a
plain background. Test thumbnail size and 3× magnification, keyboard,
mouse and touch. Include an underlying file link and the viewer controls.
Keep the original screenshots and repeat after the repair. Check rendered
screens with the owner before M5 acceptance.
