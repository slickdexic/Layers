# M5 behaviour for shape links, freeform polygons and linked words

**Owner approved · December 19, 2026 · FEAT-1/2/4/6/8/9, UI-3/10, HIST-2, SRCH-3, SEC-3/5.**
The owner requested these interactions. This extends the
[approved whole-layer link brief](M5_LAYER_LINK_BEHAVIOUR_BRIEF.md).
The owner approved A, B and C and specified that linked shapes must show the destination alongside the hover text.

## A. Make an area of a picture clickable

Select one editable closed shape. Enter a destination in **Link**, plain **Hover text** (up to 500 characters), or both.
Show the text and destination together on hover and keyboard focus, including when highlight-only is off.
With text alone, show a focusable note and keep the ordinary media action. With a link alone, show its destination.
Add **Highlight only on hover or focus** below the field, off by default.
Help reads “Hide this shape on the page until someone points to it or focuses it.”
The editor shows the outline while selected. Keep the original
fill, stroke and effects so clearing the option or both fields restores them.
A hidden layer, a hidden group or zero overall opacity always disables the link.

On the article, show only the underlying picture until hover or keyboard
focus. Then outline the actual shape with a contrasting highlight and
show the destination without covering the target. Keep missing destinations
distinguishable on focus. Give each area an accessible link name from
the layer name and destination. Tab reaches each link. Enter, click and
a single tap follow it. Native copy-link and open-in-new-tab actions stay.
The top linked area wins where areas overlap. Empty corners, holes and
concave cutouts pass through to the underlying link or ordinary media.
When this option is on, the shape and its highlight stay out of the
full-size viewer, Print and exports. Editor selection and moving never navigate.

## B. Add Freeform polygon to Shape Tools

Keep **Polygon**, its side count and shortcut. Add **Freeform polygon**
beside it. While placing points, show “Click to add a point. Select the
first point or press Enter to close. Esc cancels.” Each click or tap adds
a corner. Show a live closing edge. After three distinct, non-collinear
points, selecting the first point, double-clicking, pressing Enter or
choosing **Finish** closes the shape without adding a duplicate point.
**Undo point** removes the last point. **Cancel** abandons only the unfinished shape.
Do not preselect a side count. At the existing 1,000-point limit, say “Point limit reached. Finish the shape or undo a point.”
Keep the points editable. Never silently drop points.

Move, resize and rotate normally. Choose **Edit points** to select and
drag corners independently. Select an edge and choose **Add point** to
insert a corner there. **Delete point** requires at least three corners
to remain. Tab cycles points, arrows nudge, Delete removes the selected
point, **Done** commits and Esc cancels the point edits. Offer the same
actions by touch. Support the usual shape styling, corner rounding,
grouping, locking, snapping, duplication, Undo, Redo and Link.
The points determine the side count.

Allow edges to cross. Crossings do not create points or split the layer.
Use **even–odd** fill for crossed or retraced edges. A bow tie fills both
lobes. A five-point star traced with five crossing lines has a hollow centre.
A doubled-back edge adds no filled area. Stroke follows the traced edges.
Rendering, point selection and clickable interiors must agree at any zoom
or rotation, including on export. Overlaps between separate layers retain
normal stacking order.

## C. Link selected words in a textbox

Select words while typing in a textbox and choose **Link** in the text
formatting bar. Show **Link**, the existing destination help, **Apply**,
**Remove link** and **Cancel**. Preserve all other formatting. A text
selection may contain an entire inserted field, never part of one.
Use the displayed field value for layout. Keep its saved binding intact.
A phrase link takes priority inside the phrase. An existing whole-box
link applies elsewhere. Never nest anchors. A wrapped phrase has one
keyboard stop, with only its visible fragments active. Underline linked
words on the article and show the destination on hover or focus.
Formatting, reflow and changing a field must not move the link onto
unrelated words. Keep the existing wiki validation and refusal text.

**Acceptance.** The owner accepted `94cfa54f`. Review the subsequent
[polygon control placement](M5_FREEFORM_CONTROL_PLACEMENT_BRIEF.md) separately.
Keep image, slide and PDF examples on localhost:8080 for regression checks.
Check keyboard and touch, access changes, Save, reopen, history, Restore,
link tracking and search, plus a plain embed. No Cargo or Page Forms required.
No existing tool, button, property, link or shortcut is removed.
