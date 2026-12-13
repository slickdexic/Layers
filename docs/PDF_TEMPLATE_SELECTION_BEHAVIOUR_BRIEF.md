# Keep a migrated PDF selected in a repeated template

**December 12, 2026 · HIST-8, HIST-6, TYPES-4, UI-10 · Proposed for owner review.**
No change to the extension has been made under this brief.

## What goes wrong

A page includes page 2 of a PDF directly and twice through the same SOP
template. The template asks for `layerset=Notes`. After migration, the
only matching saved layer set for that PDF on this page is `Notes 2`.
The direct copy selects it. Both template copies miss it. This reproduced
on local MediaWiki 1.44.6 and 1.45.3 without Cargo. The test checks the
saved selection in HTML. Browser behavior still needs confirmation.

## Proposed reader and editor experience

- A reader sees the same saved page 2 and its layers in all three places.
  Each keeps its own caption, link, size and position. Page 1 continues
  to show its own layers. An older revision uses its own saved version.
- **View full size** opens that page in the same saved PDF. An eligible
  editor clicking **Edit layers** edits that existing layer set on its
  owning page. A Save updates all three occurrences together. No duplicate
  `Notes` layer set is created by clicking a template copy.
- No buttons, tools or wording are added, moved or removed. The change
  corrects the target of these actions. Existing read-only and hidden
  controls stay that way. No template or form edits are required.

## Limits and proof before release

Use the existing migration name rule only for a bare named PDF reference
expanded by a template. An exact name wins. Accept a numbered match only
when it is unique for this owner, file and revision. Never guess between
two candidates, use a different file, fill in a missing page with a
different member or fall back from an inaccessible source. Preserve exact
owner-qualified references, ordinary first Save for missing sets, the
Default rule for `on`, and omitted, empty, off, disabled and view-only
options. Keep images, slides, gallery selection and unrelated sets unchanged.

Run all four cases of `WholeSetPageCopyMigrationTest::testDirectAndUnchangedTemplateMustResolveTheSameGroup`.
Check both page numbers, a second file and competing labels. Verify the
three page-2 targets on cold and cached articles, open both actions,
save once, reopen and inspect the previous revision. Repeat on 1.44
and 1.45 without Cargo, then check a form with Cargo present. Confirm
the template text and unrelated layers are unchanged.

**Decision requested** — Approve correcting these template targets under
the limits above. This decision covers no other display or editing change.
