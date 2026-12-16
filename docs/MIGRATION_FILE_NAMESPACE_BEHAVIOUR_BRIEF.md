# Keep image and PDF annotations during a custom namespace upgrade

**December 16, 2026 · Owner approved under Rule 1 · HIST-4/8,
DATA-1, OPS-1/4 · Local implementation tested**

## What an administrator could miss

An SOP page displays an annotated diagram, two annotated PDF pages and a
slide. The migration copies the shared image and PDF layer sets to their
File pages first. It then gives the SOP its own copies. A custom setting
of `$wgLayersPageDrawingNamespaces = [ NS_MAIN ];` allows the SOP but
excludes both File pages. On the earlier `109e0e2b` build the command warns about
the files, saves only the slide on the SOP and announces completion.
The original layer records survive. Once name lookup changes, the SOP
has no local copies of those image or PDF notes.

The default setting includes File. The [existing safeguard](MIGRATION_NAMESPACE_BEHAVIOUR_BRIEF.md)
checks the namespace of the page displaying the layers. This case requires
checking the File page it depends on as well.

## Approved change

**Readers and editors** keep their existing annotations and controls
while the administrator reviews an incomplete upgrade. No edits, buttons,
template rules, access rights or search results change as part of this check.

**Administrators** see each affected page and required File page during a
full migration preview. For example, the first affected title in the local test produced this line.

> <code>Station legacy example needs shared layers from File:Diagram.png. This File page cannot own layer sets in the enabled namespaces.</code>

Repeat for `File:Manual.pdf` once, even if it has several annotated pages.
Reuse the existing summary verbatim.

> Migration cannot finish. Review the listed pages and enabled owner namespaces, then run the preview again. Shared layer sets are still active.

A full commit stops with a nonzero status before writing. Check again
before switching lookup. A newly discovered problem then leaves earlier
writes available for review and retry. Keep the completion flag unset.
Preserve preview, scoped runs, Undo and resume. Never enable File or grant
rights automatically. The administrator may explicitly change the policy
or resolve the dependency and repeat the preview.

## Required checks

- Reproduce with an ordinary article and an enabled custom SOP namespace.
  Verify preview and refused commit preserve revisions, uploads, shared
  rows and lookup. Exercise a late change and retry.
- Use the primary database and actual recorded uses. Refuse only a
  required shared file copy blocked by namespace policy. Check existing
  eligible File owners, unrelated excluded pages, plain embeds, a name
  with no saved set, a slide-only site and an empty installation.
- Enable the required namespaces and compare every layer, file pin,
  PDF page and the original article text. A repeat adds no revision.
  Recheck Undo on an unedited copy and refusal after a later edit.
- Retain the previous excluded displaying-page checks. Show the command
  output to the owner before closing the issue. No production testing.

See the [test results and actual command output](IMPLEMENTATION_HANDOFF_PLAN.md#file-namespace-safeguard).
