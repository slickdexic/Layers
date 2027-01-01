# Native source preview of page-owned layer sets

**Owner approved and implemented locally · December 15, 2026 · M4.4 · FEAT-9, SEC-2, HIST-6, CARGO-4.**

## Original issue

On a synthetic MediaWiki 1.45.3 installation with neither optional extension,
a saved slide showed 12 bar in the article. Changing the Inlet parameter
to 19 bar in **Edit source** and choosing **Show preview** produced
“Error rendering slide”. Restoring read access and trying again gave the
same result. The preview parse had no usable saved revision. The
[Page Forms decision](PAGE_FORMS_PREVIEW_BRIEF.md) expressly kept
ordinary source previews on their own path.

## Approved behaviour

- Keep **Edit source**, **Show preview**, **Show changes**, **Save changes**
  and Cancel as they are. In an ordinary whole-page source preview, show
  existing annotations read-only on the images, PDF pages and slides that
  this revision owns. Replace “Error rendering slide” in this specific
  case with the slide. No new wording, controls or editor entry points.
- Use the layer set from the exact readable revision on which the source
  editor opened. Resolve its linked fields against the submitted draft.
  Inlet shows 19 bar in the preview. The public page and the earlier
  revision still show 12 bar. Keep explicit template token support,
  formatting, original PDF page selection and existing view actions.
- Without a readable, matching base, leave ordinary media plain and use
  the declared empty slide canvas. Never guess another revision or step.
  Leave unrelated errors, legacy sets, new pages, section editing,
  VisualEditor and Page Forms on their existing paths.
- Preview does not publish, index, update Cargo or change the stored layer
  set. The same access checks apply before each view or export.

## Acceptance before release

On localhost:8080 only, repeat the two keyed steps with the same image,
a multipage PDF and a slide. Verify the actual text and styling after
two previews, reorder, Cancel, Save and historical reopen. Repeat with a
concurrent layer-only Save, a denied owner, an unavailable source and an
unrelated control owner. Verify both saved slots stay unchanged through
preview and Cancel. Start with neither optional extension installed and
repeat with Cargo alone. Confirm the Page Forms path stays independent.
Show the working screens to the owner before acceptance.

## December 15 engineering result

The [native browser case](M4_BROWSER_QUALIFICATION.md#m44-local-follow-up)
passed without either optional extension and with Cargo alone. Two
previews, the reordered photo, PDF turns, slide, Cancel, stale layer-only
base, Save and history passed. Refer to the [engineering record](IMPLEMENTATION_HANDOFF_PLAN.md#draft-previews-and-export-access)
for the access comparison and remaining checks. Owner screen review and
the unavailable file-pin case remain open.

## December 30 native Parsoid follow-up

The [native preview qualification](V2_PARSOID_FORM_PREVIEW_QUALIFICATION_2026_12_30.md) records the exact saved-base
handoff and native preview tests on MediaWiki 1.47.2. The approved
behavior and optional extension boundaries continue to apply.
