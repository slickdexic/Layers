# Filtered and virtual layer-list keyboard navigation · behaviour brief

**Owner-approved · December 28, 2026 · UI-3, UI-4, FEAT-6.** The December 28
keyboard audit found a second accessibility defect in the existing layer list.
The owner approved the filter-aware and virtualized keyboard navigation repair. The original layer stack and keyboard controls remain protected.

## Reader and editor experience

Editors keep the existing layer list, search, folders, selection, rename,
reorder and all visible labels. Arrow Up/Down and Home/End while navigating
the list follow the same visible layer rows as the list on screen. A collapsed
folder's hidden children and nonmatching search rows are skipped. Home and
End reach the first and last displayed row. If a row is virtualized and not
yet mounted, the editor reveals it using the existing virtual list scroll
mechanism and focuses the same existing row control. Navigation alone does
not change the selected layer, layer stack, geometry, saved data or history.
The existing grab-area Arrow keys retain their stack-reorder action, with its
current placement, locks, folder rules and history. Editing the layer name
keeps native caret and text navigation behavior. No new label or control is
proposed.

## Evidence and verification

A controlled Chromium fixture using actual LayerItemEvents, LayerListRenderer
and VirtualLayerList reproduces the raw-index/visible-row mismatch. Collapsing
a folder leaves focus stuck before or after its hidden child. Searching two
matches with unmatched rows between them makes Down/Up/Home/End stop on the
initial match. On a 100-layer virtual list, End from the first row cannot
reach row 99 because it has not yet mounted. The existing renderer can reveal
that row with its own lookup mechanism. The grab-area arrow still fires the
actual stack-reorder callback once, independently of displayed-row navigation.
Evidence remains in `tmp/startup-accessibility-20261228/editor/layer-navigation-before.json`.

Verify filtered and collapsed visible order bidirectionally, first and last
row, bounded virtual DOM, focus after scrolling, existing grab-area reorder,
unchanged selection and history for focus movement, editable names, and
original keyboard actions. Confirm WCAG 2.2 keyboard accessibility and
meaningful focus order in the existing editor.
[WCAG 2.2](https://www.w3.org/TR/WCAG22/).
