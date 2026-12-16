# A Page Forms SOP with pressure text boxes

**December 14, 2026 · FEAT-9, TYPES-2/4, HIST-2/6, SRCH-1/2, CARGO-2/3/4.**

This exercise tests **manual tokens** supplied by the template. For
[Insert Field](WIKITEXT_USAGE.md#insert-a-page-field-in-text-v20-candidate),
give each repeated row a stable, unique `StepKey`, `StepID` or `InstanceKey`.
Keep it with that row when reordering and never reuse it. Without one,
a change to the page text can require selecting the field again.
Two images using distinct layer set names demonstrate manual selection
but do not provide stable row identities for the picker.

## For the SOP author

The administrator sets up the templates once. Open the **CC SOP** form.
Use **Add step** twice. Enter these synthetic values and save the form.

| Station | Pressure | Layer set | Instruction | Step image |
| --- | --- | --- | --- | --- |
| Inlet | 12 bar | Inlet marks | Check the inlet gauge. | StationPhoto.png |
| Outlet | 8 bar | Outlet marks | Record the outlet reading. | StationPhoto.png |

On the saved SOP, open the first image's Layers editor. Choose the text
box tool, drag out a box and enter this line exactly.

```text
Pressure: {{Pressure}}
```

Keep the token together in a single formatting run. Commit the text,
save the layer set, and close the editor. Repeat for the second image.
The editor keeps the token. The reader sees **Pressure: 12 bar** and
**Pressure: 8 bar**. To change the first reading, edit **Pressure** in
Page Forms and save. You do not need to edit or reposition the text box.

Keep the file and layer set name stable when changing a value or order.
These two images share a filename, so their set names must be distinct.
Conflicting values for a single target can leave the token unresolved.
Removing a step hides that occurrence. Its saved layers are still part of
the page and searchable. Reuse the names to display them again.
Use [Show preview](#form-preview) to check unsaved fields on existing
layer sets. Save the page before creating a new layer set.

## How the template connects a field

The three braces in `{{{Pressure|}}}` read a template parameter with an
empty fallback. The two braces in `{{Pressure}}` mark a Layers replacement
inside the text box. The names must agree, including case. In the step
template use this mapping alongside the matching file embed.

```wikitext
{{#layers_fields:file=File:{{{StepImage}}}|layerset={{{layerset}}}|Pressure={{{Pressure|}}}|Station={{{Station|}}}}}
[[File:{{{StepImage}}}|400px|link=|layerset={{{layerset}}}]]
```

The first argument and the following `layerset=` select an image on the
owning page. This example uses the v2 trial with page history migration
complete. Keep all three image parameters mandatory. Use the image's
filename without the `File:` prefix. Never use one shared layer set name
as a step number or rely on the order of the form rows.

## Reproduce on a clean synthetic wiki

Use an isolated site on localhost:8080 with the tested v2 checkout,
Page Forms, ParserFunctions, a PDF handler, slides enabled and the CC
namespace enrolled in page history and search. Use an ordinary editor
with the Layers editing right. First leave Cargo absent. Upload the
synthetic panel as `StationPhoto.png` and a two-page PDF as `Station.pdf`.
Use that PDF for both document fields. Use an empty fixture namespace
and fresh template names. Do not overwrite a real SOP template.

### Template:CC-SOPMain

```wikitext
<includeonly>'''{{{SOPTitle}}}'''
<div class="cc-steps">{{{Instances|}}}</div>
<div style="display:flex;gap:32px;align-items:flex-start">
<div class="cc-pdf">'''Working PDF · page 2'''<br>[[File:{{{WorkingPDF}}}|page=2|250px|layerset=Checks]]</div>
<div class="cc-legacy">'''Legacy copy'''<br>[[File:{{{LegacyPDF}}}|page=1|115px]]</div></div>
</includeonly>
```

### Template:CC-SOPStepTR

```wikitext
<includeonly><div class="cc-step" style="border:1px solid #a2a9b1; margin:12px 0; padding:14px">
<div style="font-size:1.18em; color:#164360">'''{{{Station}}}''' · {{{SOPStep}}}</div>
{{#layers_fields:file=File:{{{StepImage}}}|layerset={{{layerset}}}|Pressure={{{Pressure|}}}|Station={{{Station|}}}}}
<div style="display:flex; align-items:center; gap:18px; flex-wrap:wrap">
<div class="cc-photo">[[File:{{{StepImage}}}|400px|link=|layerset={{{layerset}}}]]</div>
<div class="cc-cell">{{#Slide:{{{Station}}}|layerset={{{Station}}}|canvas=360x220|background=#f3f8fa}}</div>
</div>
</div></includeonly>
```

Here Station doubles as the unique slide name. Use an immutable, unique
identifier instead in a workflow where station labels can repeat or change.
Template slides explicitly request their sets. The legacy PDF omits the
selector. Only the working PDF gets Layers controls.

### Form:CC SOP

```wikitext
<noinclude>{{#forminput:form=CC SOP|namespace=CC}}</noinclude><includeonly>
{{{for template|CC-SOPMain}}}
'''Procedure''' {{{field|SOPTitle|mandatory|size=46}}}

'''Steps'''
{{{field|Instances|holds template}}}

'''Working PDF''' {{{field|WorkingPDF|size=26}}}
'''Legacy copy''' {{{field|LegacyPDF|size=26}}}
{{{end template}}}
{{{for template|CC-SOPStepTR|multiple|embed in field=CC-SOPMain[Instances]|add button text=Add step}}}
'''Station''' {{{field|Station|mandatory|size=15}}}
'''Pressure''' {{{field|Pressure|mandatory|size=12}}}
'''Layer set''' {{{field|layerset|mandatory|size=14}}}

'''Instruction''' {{{field|SOPStep|mandatory|size=50}}}

'''Step image''' {{{field|StepImage|mandatory|size=38}}}
{{{end template}}}
{{{standard input|save}}} {{{standard input|preview}}} {{{standard input|cancel}}}
</includeonly>
```

Use `Special:FormEdit/CC SOP/CC:Station Seven` for creation and subsequent
edits. No source editing is needed by the author. The test uses preuploaded
filenames, not a file upload widget inside Page Forms.

## Optional Cargo reference card

Use this only when a different page needs to read a stored SOP value.
On the SOP itself the direct parameter is simpler. The author still types
`Pressure: {{Pressure}}` in a text box. The template supplies the replacement.
No shared Layers report table or `#layers_cargo_store` call is involved.

On the optional fixture enable Cargo. Replace the **test** step template
with the version below and create or populate `CC_SOPSteps` using normal
Cargo tools. It adds an ordinary Cargo declaration and store. Verify one
row per station before testing the reference card.

```wikitext
<noinclude>{{#cargo_declare:_table=CC_SOPSteps|Station=String|StepImage=File|layerset=String|SOPStep=Wikitext|Pressure=String}}</noinclude><includeonly><div class="cc-step" style="border:1px solid #a2a9b1; margin:12px 0; padding:14px">
<div style="font-size:1.18em; color:#164360">'''{{{Station}}}''' · {{{SOPStep}}}</div>
{{#layers_fields:file=File:{{{StepImage}}}|layerset={{{layerset}}}|Pressure={{{Pressure|}}}|Station={{{Station|}}}}}
<div style="display:flex; align-items:center; gap:18px; flex-wrap:wrap">
<div class="cc-photo">[[File:{{{StepImage}}}|400px|link=|layerset={{{layerset}}}]]</div>
<div class="cc-cell">{{#Slide:{{{Station}}}|layerset={{{Station}}}|canvas=360x220|background=#f3f8fa}}</div>
</div>
</div>{{#cargo_store:_table=CC_SOPSteps|Station={{{Station}}}|StepImage={{{StepImage}}}|layerset={{{layerset}}}|SOPStep={{{SOPStep}}}|Pressure={{{Pressure}}}}}</includeonly>
```

### Template:CC Pressure card

```wikitext
<includeonly><div class="cc-card" style="border:1px solid #99b1c3;padding:18px;width:650px;max-width:92%">
'''{{{Caption}}}'''
{{#layers_fields:file=File:{{{StepImage}}}|layerset=Outlet card|Pressure={{#cargo_query:tables=CC_SOPSteps|fields=Pressure|where=_pageName='CC:Station Seven' AND Station='Outlet'|format=list|no html}}}}
<div class="cc-photo">[[File:{{{StepImage}}}|620px|link=|layerset=Outlet card]]</div>
</div></includeonly>
```

The query is intentionally fixed to one SOP and station. Use a unique,
stable key in your schema. Check zero and duplicate matches before extending
this example. Do not interpolate arbitrary form text into a query. A Cargo
input is evaluated when the article is rendered. This single-row result
does not establish immediate refresh for cached lists or grouped reports.

### Form:CC Pressure card

```wikitext
<includeonly>{{{for template|CC Pressure card}}}
'''Caption''' {{{field|Caption|mandatory|size=50}}}

'''Step image''' {{{field|StepImage|mandatory|size=33}}}
{{{end template}}}
{{{standard input|save}}} {{{standard input|cancel}}}</includeonly>
```

Create `CC:Outlet pressure` via this form with `StationPhoto.png` and a
caption. Save a text box containing the same token on **Outlet card**.
Change the outlet field on the original SOP from 8 to 9 bar. Run normal
jobs and reload the card. Expect 9 bar without another card Save.

## Acceptance record

Synthetic MediaWiki 1.45.3, Page Forms 6.0.3 and Chromium 145. The local
runtime included the approved shared-report hold over `b23cf628`.
The optional phase used stock Cargo 3.8.5 with separate SQLite storage.

| Check | Result |
| --- | --- |
| Form creation and editing | Revision 7 came from two nested instances. The same filename produced distinct saved text boxes at 8 and 9. |
| Slides and PDF | Two slide text boxes saved at 11 and 12. Navigation 2 → 1 → 2 saved the rectangle only on page 2 at 13. The legacy copy had no Layers controls. |
| Undo and Restore | After formatting both text boxes, Undo at 16 matched 14. Restore at 17 matched 15. |
| Form edits without Cargo | Changing 12 to 15 bar, dragging Outlet first, removing Inlet and adding it back at 18–21 kept the layers slot identical to 17. Inline and full-size values matched. |
| Search | Explicit full-text searches in CC found the owning page for both synthetic slide terms, including the removed step while its layers remained saved. |
| History | Ordinary oldid 17 after later edits showed the saved pressure tokens inline and full-size. Current values did not leak into the historical view. This is not a frozen copy of the old pressure. |
| Cargo | The reference card stayed at 26. SOP revision 27 changed its rendered value from 8 to 9 bar. Removing and returning Inlet at 28–29 took the SOP table from two rows to one to two. Five saved surfaces remained unchanged. |
| Show preview | Failed in the original trial. The approved repair passed the separate replay below. |

Keep the original screenshots, SQL and revision readback in the private
local packet `tmp/m4-form-pressure`. Open `Station-7.html` offline for
the guided comparison.

## Form preview

In the [approved preview replay](PAGE_FORMS_PREVIEW_BRIEF.md#local-verification),
open the existing SOP and set Outlet to **19 bar**. Click **Show preview**.
Check the image text boxes, both slide notes, the rectangle on PDF page 2
and the plain page 1 backup. The same photo shows **19 bar** on Outlet
and **15 bar** on Inlet. Reordering the steps keeps the values with
their own layer sets. The preview provides viewing only. Use **Cancel**
to leave the saved SOP unchanged.

A field passed directly from the form can show draft values. A separate
template using an ordinary Cargo query still sees the stored value until
the SOP is saved. The reference card remained at 9 bar during the final
19 bar draft. If the page changes while the form is open, the preview
shows plain media and empty slides. Preserve your draft inputs before
reopening the form to work from the new revision.

The earlier failure showed bare photos and two slide errors. Page Forms
supplied revision 0 and no reliable saved base. The local fix carries the
verified base across previews, with no change to the template or form
definition.

[Optional Cargo checks](OPTIONAL_CARGO_ACCEPTANCE.md)
