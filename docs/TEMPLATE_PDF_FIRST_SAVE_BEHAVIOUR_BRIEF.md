# Editor overlays on images, PDFs and slides rendered by form templates

Owner direction, December 3, 2026. Use the expanded embed on the saved form page to opt into editing for all three media types. Omitted, empty and whitespace-only values give the template occurrence no new overlay. The SOP legacy PDF is a backup and has no layer set option. This brief advances UI-10 (editor entry from the page), HIST-1 (Save in the owning page's history) and HIST-4 (owner, media and set identity).

## What someone using the form sees

The project owner reported that v1.81-r2 resolved the form-template overlay issue on the remote Linux wiki and requested integration into `main`. [Tested release](https://github.com/slickdexic/Layers/releases/tag/v1.81-r2)

An author saves the form and sees its rendered article. For example, a work-instruction PDF might render as `[[File:Procedure.pdf|thumb|page=2|layerset=001]]`. The same PDF can also appear as an ordinary backup thumbnail. Each occurrence uses its own expanded options. The upload widget, unsaved form and Cargo storage fields do not grant editing.

| Expanded template option | Agreed behavior on the saved article |
| --- | --- |
| Option omitted | No new Layers controls. The legacy backup PDF remains ordinary media. Existing standalone slide syntax retains its current behavior. |
| `layerset=001` or another valid name | Offer the overlay for that page, media item and named layer set, including before the first Save. Preserve leading zeros. |
| `layerset=on` or the affirmative spellings `true`, `all`, `1` | For this template rule, select the page-owned default set. Preserve the existing identity of a slide selected by its title. |
| Explicit `layerset=` with an empty or whitespace-only value | Show no Layers overlay, even for an editor. |
| `layerset=off`, `none`, `false` or `0` | Suppress the Layers overlay for that template occurrence, including when a saved set exists. |

Use `off` as the documented switch. In v1.81, `disabled` can be a literal set name. Reserving it as an off switch would require a compatibility decision for pages already using that name. A template that supplies `layer` as its fallback has explicitly selected a set named `layer`.

For `{{#Slide:Layout|layerset=Review}}`, an existing saved slide selected as `Layout` continues to open its saved layers. A new template slide honors the explicit name `Review`. Verify both after the first Save and on reopen.

## View-only choice for form authors

Offer **View only** in the form and have the template emit the selected set plus the existing `noedit` flag, for example `[[File:Procedure.pdf|thumb|page=2|layerset=001|noedit]]`. For the default set, emit `layerset=on|noedit`. This keeps the name available independently of the display choice, including for an existing set literally named `viewonly`.

The proposed form choice exposes **View full size** to someone who can read the media and layer set. It keeps the usual lightbox features, including PDF page navigation, and offers no editor from that occurrence, even to an editor. If the selected set has never been saved, open the readable media or configured slide canvas with no layers and no write. Test both thumbnail and lightbox, then test a second, editable occurrence of the same set on the same page. The choice controls this embed only. Page and source permissions continue to govern access.

## What readers and editors can do

- A reader who can view the source gets the existing **View full size** control on the opted-in thumbnail. An authorized editor also gets **Edit layers**, even before the first layer is saved. The existing `noedit` option suppresses the pencil for that occurrence.
- The editor opens on the page shown by the thumbnail, or page 1 when the embed omits `page=`. The PDF uses one visible layer set name across its pages. Each layer belongs to the PDF page on which the editor placed it.
- Opening, navigating and cancelling leave the SOP history intact. The first **Save** records the edited pages in one revision of the SOP. Reopening a saved set uses the existing PDF viewer and editor.

## What must pass before release

1. Use a nested form template with a local image, a two-page PDF and a standalone slide. For each, verify named, default, blank, omitted and off options before and after Save. Keep a legacy backup PDF on the same page. Verify a signed-out reader, a reader without edit rights, and a named occurrence with `noedit`. Verify the original slide syntax and an existing slide whose target differs from the explicit set name.
2. Open on page 2, add distinguishable layers on pages 1 and 2, and Save once. Check the SOP revision's parent, unchanged main wikitext, exact PDF source version, and each page's layers after reopening. Check cancel before Save and confirm the plain copy stays plain after Save.
3. While the editor has unsaved layers, retarget the template to a different file, set or initial page. Also test a changed upload and loss of permission. Verify the stale editor cannot publish against the changed target and the existing draft recovery remains available where authorized.
