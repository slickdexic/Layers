# Using Layers in Wiki Articles

> **Page-history candidate:** After migration completion, a bare set name selects the owning page's layer set for that file or slide, and `layerset=on` selects `Default`. A PDF uses the same visible name on every page. See the maintained [Wikitext syntax](../wiki/Wikitext-Syntax.md) and [upgrade guide](UPGRADING.md).

The examples below document the **legacy shared-storage behavior**. They do not
override the page-owned selection and history rules in the maintained guide.

## Layer Control in File Syntax

The Layers extension supports controlling which layers are displayed using the `layerset=` parameter in standard MediaWiki file syntax:

```text
[[File:Example.jpg|500px|layerset=on|Your caption]]
```

> **Note:** `layers=` is also supported for backwards compatibility. Both parameters work identically; `layerset=` is preferred as it's more descriptive.

Note: Overlays are opt-in. Layers are rendered only when the `layerset` parameter is present and set to a supported value (e.g., `on`, a named set, or a list of layer IDs). If `layerset` is omitted or set to `none`/`off`, only the original image is shown.

## Layer Parameter Options

### Show Current Layer Set

```text
[[File:MyImage.jpg|500px|layerset=on|Caption]]
```

### Show a Named Layer Set

If you have multiple named layer sets for an image (e.g., "anatomy", "labels"), specify the set name:

```text
[[File:MyImage.jpg|500px|layerset=anatomy|Caption]]
[[File:MyImage.jpg|500px|layerset=labels|Caption]]
```

If the named set doesn't exist, no layers are displayed (the image shows without any overlays).

### Hide All Layers (Normal Image)

```text
[[File:MyImage.jpg|500px|layerset=none|Caption]]
```
or:
```text
[[File:MyImage.jpg|500px|layerset=off|Caption]]
```
or simply omit the layerset parameter:

```text
[[File:MyImage.jpg|500px|Caption]]
```

### Show Specific Layers by ID
Use short layer IDs (first 4 characters) separated by commas:

```text
[[File:MyImage.jpg|500px|layerset=4bfa,77e5,0cf2|Caption]]
```

## File: Pages

Layers are **not** automatically displayed on File: pages. To show layers on a file page, you must explicitly add the `layerset=on` or `layerset=setname` parameter in the wikitext.

## Getting Layer IDs

When editing layers in the MediaWiki editor:

1. Open any file page and click "Edit Layers"
2. In the layer panel on the right, you'll see a "Wikitext Code" section
3. Toggle layer visibility to see different code examples
4. Click "Copy" to copy the layerset parameter to your clipboard
5. Use this in your wikitext

## Editor Features for Wikitext

The layer editor automatically shows you the correct wikitext code:

- **All layers visible**: Shows `layerset=on`
- **Some layers visible**: Shows `layerset=4bfa,77e5,0cf2` (example IDs)
- **No layers visible**: Shows message to enable layers

Click the "Copy" button next to any code sample to copy just the `layerset=` parameter.

## Examples

Display a technical diagram with only annotation layers:

```text
[[File:Circuit-Board.jpg|800px|layerset=anno,labels|PCB with annotations]]
```

Show layers from the default set:

```text
[[File:My-Artwork.png|thumb|layerset=on|Complete layered artwork]]
```

Show layers from a specific named set:

```text
[[File:Anatomy-Diagram.jpg|600px|layerset=organs|Organ overlay]]
[[File:Anatomy-Diagram.jpg|600px|layerset=skeleton|Skeletal overlay]]
```

Display base image without any layers:

```text
[[File:Photo.jpg|600px|layerset=none|Original photo without annotations]]
```

## Using layerset= in Templates

`layerset=` works inside MediaWiki templates, including complex structures like
PageForms multi-instance templates. As of v1.5.66, template-embedded file
references are fully supported.

### Simple template usage

In the **v1.81-r2 testing release**, the saved form page can also open a new layer set on a local PDF or a standalone slide. For example:

~~~wikitext
[[File:Procedure.pdf|thumb|page=2|layerset=001]]
[[File:Procedure.pdf|thumb|page=2|layerset=001|noedit]]
[[File:LegacyProcedure.pdf|thumb]]
{{#Slide:Workstation|layerset=Review|noedit}}
~~~

The first PDF offers **Edit layers** to an authorized editor. The second offers **View full size** for the same set. The legacy PDF has no Layers overlay. A missing, empty or whitespace-only template file option leaves a thumbnail plain. Use `off` to explicitly suppress the overlay. The first Save creates a revision of the displaying article. PDF pages share the set name and retain their own layers.

From version 1.8.1, a template that emits a local image with an explicit named option such as `layerset=001` can offer **Edit layers** before the first Save. The page displaying the template owns the layer set. Opening the editor leaves page history intact. Saving creates the set in one page revision. The option is evaluated after template parameters expand. A template that supplies its own default name is opting that image in, even when the caller omits the parameter. To opt in only selected rows, emit the named option only for those rows.

```wikitext
{{MyTemplate|image=Example.jpg|caption=Annotated diagram}}
```

Where the template contains:

```wikitext
[[File:{{{image|}}}|500px|layerset=on|{{{caption|}}}]]
```

### PageForms multi-instance template pattern

A common pattern is a manager/row template pair where the row template
contains the `[[File:...|layerset=...]]` reference:

**Row template** (`Template:MyImageRow`):
```wikitext
<includeonly>[[File:{{{image|}}}|x300px|layerset={{{layerset|on}}}]]</includeonly>
```

**Manager template** (`Template:MyImageTable`):
```wikitext
{{{instances|}}}
```

**Page wikitext:**
```wikitext
{{MyImageTable|instances=
  {{MyImageRow|image=Diagram1.jpg|layerset=default}}
  {{MyImageRow|image=Diagram2.jpg|layerset=anatomy}}
}}
```

The manager passes the rows through once. Keep the same spelling and case
for `instances` in both places. For example, a form which writes `Instances`
needs `{{{Instances|}}}` in the manager template.

### Insert a page field in text (v2.0 candidate)

You can use a value from the saved page in a layer without typing a token.
This works with a page-owned image, slide or PDF. Cargo and Page Forms
are optional. For example, a form might save these two rows using the
templates above.

```wikitext
{{MyImageTable|instances=
  {{MyImageRow|image=Pump.png|layerset=A|StepKey=in|Station=Inlet|Pressure=12 bar}}
  {{MyImageRow|image=Pump.png|layerset=B|StepKey=out|Station=Outlet|Pressure=8 bar}}
}}
```

1. Open **Edit layers** on the first photo. Choose **Insert Field** in
   the main toolbar. Search for `Pressure` and check the station before
   selecting **12 bar** under **Inlet**. Choose **Insert**, then click
   or tap the image. Enter places the value at the centre of the visible canvas.
2. For a sentence, double-click existing text, a textbox or a callout.
   Put the cursor after your words and use **Insert Field** in the text
   toolbar. Double-click the value to format it as a unit.
   For an unlocked layer that already has linked text, select it and
   choose **Edit text** in Properties to start typing at the end.
   Double-tapping the canvas still zooms.
3. Check **Source**, **Field** and **Value** in Properties. Use **Change
   Field** to choose a different source. Save the layer set.
4. To change the pressure, edit the source page or form. Reopening the
   page shows the new reading. **Convert to Plain Text** keeps the
   displayed value as editable text and ends the link.

**Identify the layer set in page history.** When several media items
share a set name, look beside **View Layers** or **undo layer set** for
the image, PDF or slide. A PDF has one action per set. A standalone slide
uses its own name. The filename is omitted when the saved upload cannot
be read. If a template slide title cannot be verified, only “(slide)”
appears after the set name. Saved edit comments stay unchanged.

**Check a draft before saving.** On an existing page, choose **Show
preview** in Edit source for the whole page or in Page Forms. Changing
Inlet from 12 bar to 19 bar shows 19 bar on the linked layer in the
preview. Readers still see 12 bar. Cancel leaves the page untouched.
If someone saved a new revision while you were editing, the preview
can show plain files and an empty slide. Keep your draft text and check
the current revision before continuing.

**For template authors.** A stable, unique `StepKey`, `StepID` or
`InstanceKey` lets the link follow a row when someone reorders the steps.
Never reuse a key for a different step. Without a stable key, a repeated
row may need to be selected again after the page changes. The filename
and layer set alone cannot tell the picker which row you want.
Only eligible named, plain-text values on the saved page are listed.
An empty source displays a blank to readers. A missing or ambiguous
link displays an em dash until you repair it using **Change Field**.

### Legacy template rendering

- Each `[[File:...|layerset=...]]` call in a template is matched to its layer
  data by render order per file. If the same image appears multiple times on
  a page (both inside and outside templates), the overlays are matched by the
  order in which MediaWiki processes them.
- Template-embedded files are not visible to the wikitext pre-scan hook
  (which fires before template expansion). The extension handles this via a
  fallback registration in `onParserMakeImageParams`.

## Gallery Support (v1.5.73–1.5.75)

Named layer sets can be displayed in both native MediaWiki `<gallery>` blocks
and Cargo `format=gallery` queries using per-image `layerset=` options.

A gallery can be the only content on the page. For an existing legacy layer
set, specify its name on the gallery line, in the Cargo row or with a
matching `#layers_hint`. Readers get **View full size** and permitted editors
also get **Edit layers**. Both actions start on the displayed PDF page.

Naming a set on one card does not turn on other plain cards, even if they
use the same file. If a separate embed already loads the viewer, the
existing gallery behavior still applies. You don't need to add a second
copy of the file to activate a named gallery.

### Native `<gallery>` Blocks (v1.5.75)

Add `|layerset=setname` to any image line inside a `<gallery>` block:

```text
<gallery mode="packed" widths=200>
File:Anatomy-Diagram.jpg|layerset=anatomy|Anatomical labels
File:Physiology-Chart.jpg|layerset=physiology
File:Plain-Image.jpg|No layerset — shows latest available set
</gallery>
```

- Images with `|layerset=setname` show the named set.
- Images with no `layerset=` fall back to `layerset=on` semantics (latest
  available set, if any).
- The `layerset=` option is stripped before rendering so it does not appear
  as visible caption text.

### Cargo `format=gallery` (v1.5.74)

If your Cargo table has a `layerset` field, include it in your `format=gallery`
query and the correct named set is shown per image automatically — no template
changes required:

```text
{{#cargo_query:tables=MyImages
 |fields=Image, layerset, Caption
 |where=_pageName='{{PAGENAME}}'
 |format=gallery|mode=packed|image width=200|image height=200}}
```

Each row selects its own layer set. Two SOP steps can use the same image or
PDF with different layer sets. Changing the sort order moves each layer set
with its card. **View full size** keeps that selection as you turn PDF pages.
A row without a selection follows the usual gallery fallback rules.

**If your set-name field has a different name**, add `layerset field=yourfield`:

```text
{{#cargo_query:tables=MyImages|fields=Image, setname
 |format=gallery|layerset field=setname|...}}
```

### Pre-registering Hints: `{{#layers_hint:}}` (v1.5.73)

For custom gallery sources or other edge cases, you can pre-register a
per-image hint manually using the `{{#layers_hint:}}` parser function:

```text
{{#layers_hint:Foo.jpg|anatomy}}
```

Place the hint before the gallery. It has no visible output. It supplies a
fallback for the named file. An explicit native gallery line or Cargo row
takes precedence for that card only.

### Recognising earlier shared reports (`#layers_cargo_store`)

**Stop before upgrading a wiki that has published these reports.** Follow the
[shared report inventory](SHARED_REPORT_UPGRADE.md) on the old installation.
The M4 trial publishes no rows through either declaration, including on
Save and rebuild. With Cargo present it warns once in preview. Previously
stored rows and cached reports may remain accessible after a permission
change. Disabling the writer cannot retract them.

These examples identify old templates during inventory. Do not install
them as part of the trial. Ordinary SOP templates using `#cargo_store`,
gallery selection and displaying existing values are separate workflows.

The older surface projection used one row per surface, including one per
annotated PDF page. A template could look like this:

```text
<noinclude>{{#cargo_declare:_table=Page_layer_sets
 |surface_id=String
 |surface_label=String
 |surface_kind=String
 |source_file=Page
 |source_page=Integer
 |drawing_text=Text}}</noinclude><includeonly>{{#layers_cargo_store:}}</includeonly>
```

The legacy column `drawing_text` contained visible text from text, text box
and callout layers. Image and PDF rows could identify the source. Look for
a second table if a template specifies `_rows=layers`. This projection used
the owner page key, revision and the individual layer’s text or link.

```text
<noinclude>{{#cargo_declare:_table=Page_layer_rows
 |page=String
 |revision=Integer
 |layer_set=String
 |kind=String
 |layer=String
 |type=String
 |text=Text
 |link_target=Text}}</noinclude><includeonly>{{#layers_cargo_store:_table=Page_layer_rows|_rows=layers}}</includeonly>
```

Existing owner or query pages might contain calls like these:

```text
{{Page_layer_sets}}
{{Page_layer_rows}}

{{#cargo_query:tables=Page_layer_rows
 |fields=page, revision, layer_set, kind, layer, type, text, link_target
 |where=text LIKE '%valve%'}}
```

Inventory both kinds of table even if the current query returns no rows.
The shared-report hold also covers layers containing saved field tokens.

### Supplying values to existing text tokens with `#layers_fields`

For new content, use [Insert Field](#insert-a-page-field-in-text-v20-candidate).
The picker shows page values directly. The following is a separate workflow
for template authors who maintain existing text placeholders or supply a
value from a Cargo query. A missing manual value leaves its token visible.
An unresolved editor-linked field shows an em dash.

For a [worked Page Forms example](PAGE_FORMS_SOP_ACCEPTANCE.md), type
`Pressure: {{Pressure}}` in the image layer set's text box. Supply
`Pressure={{{Pressure|}}}` from the step template in `#layers_fields`.
Use both the file and layer set as the target when the same image occurs
twice. Cargo is optional.

For an existing layer set keyed `presentation`, type `{{pressure}}` or
`{{status}}` in a text, text box or callout layer. Supply the matching
names on the page. This example expects one Pumps row for P-101:

```text
{{#layers_fields: presentation
 | pressure = {{#cargo_query:tables=Pumps|fields=pressure|where=tag='P-101'|no html}}
 | status = Running
}}
```

- For a page-owned image, use the file and layer set selector in the
  [reusable template example](#page-owned-image-fields-in-a-reusable-template).
  Older calls can target a shared file with `File:Pump.png`, a slide with
  `Slide:Line_overview`, or an existing surface key. Keep page IDs and
  internal binding strings out of author wikitext.
- Each `name = value` is expanded like any wikitext and shown as plain text:
  links keep their text, formatting and tags are dropped. Names use letters,
  digits, spaces, dots, `-` and `_`; values are cut at 1,000 characters.
  Several calls may supply the same layer set. If one name gets two
  different values, its token stays as typed.
- If Cargo is disabled, a field supplied by an unexpanded
  `#cargo_query` keeps its saved token, such as `{{reading}}`. Ordinary
  page values still work. Layers refreshes affected parser output when
  Cargo availability changes. This does not replace invalidation of an
  external HTML cache or recreate a gallery provided by Cargo.
- On the current article, values update when MediaWiki renders the page again.
  On an ordinary historical article, a layer shows a value only when that
  readable revision establishes it. A saved literal such as `station=Slide bench A`
  can still fill the layer. A live Cargo query or transcluded value without
  revision-bound evidence leaves its saved token visible, for example `Pressure {{pressure}}`.
  The historical full-size view, Print and Download use the same field values.
- A manual token remains stored as typed. The article, its full-size
  viewer, Print and Download use the resolved display value when available.
  The editor, dedicated history viewer and visual diffs retain the token.
  Keep the whole token in one formatted run. This display feature publishes
  no data to shared Cargo tables.
- A valid call adds no visible element. Malformed parameters can produce
  an error. The limits are 100 fields per target and 50 targets per page.

#### Page-owned image fields in a reusable template

Use the image's local file title in `file=` and its layer-set name in the
next argument, `layerset=`. Reuse the inputs from the image embed. For example,
a step template can place its existing `SOPStep` value into a layer saved
with the token `{{step}}`.

```wikitext
[[File:{{{StepImage}}}|layerset={{{layerset|CCSOPImg1}}}]]
{{#layers_fields:file=File:{{{StepImage}}}
 |layerset={{{layerset|CCSOPImg1}}}
 |step={{{SOPStep|}}}
}}
```

Two files can use the same set name and receive different values. A valid
selector with no saved match adds no fields, including before the first layer
Save. Repeated references to the same saved image and set share its fields.
Historical articles apply the same revision-bound rules described above.

---

## How It Works

On a migrated page the viewer binds a layer set to the owning revision.
The source file stays separate. Layers loads the permitted snapshot and
paints the annotations over the media. A plain embed and a named embed of
the same file can therefore look different. Legacy server-rendered
thumbnails have their own separate path.

## Deep Linking with layerslink

*New in v1.2.2, improved in v1.2.5*

Control what happens when users click on layered images:

```text
<!-- Click opens the layer editor with the specified set -->
[[File:Diagram.png|layerset=anatomy|layerslink=editor]]

<!-- Click opens fullscreen lightbox viewer -->
[[File:Diagram.png|layerset=anatomy|layerslink=viewer]]
```

| Value | Effect |
|-------|--------|
| (none) | Standard link to File: page |
| `editor` | Opens layer editor; closes back to originating page |
| `viewer` | Opens fullscreen lightbox viewer |
| `lightbox` | Alias for `viewer` |

> **Note:** `layerslink` requires `layerset=on` or `layerset=<setname>` to be present.

> **v1.2.5 Change:** When using `layerslink=editor` from an article page, closing the editor now returns you to the article (not the File: page). This is now the default behavior.

### Advanced Editor Link Modes (v1.2.5+)

For additional control over editor behavior:

```text
<!-- Opens editor in a new browser tab -->
[[File:Diagram.png|layerset=anatomy|layerslink=editor-newtab]]

<!-- Opens editor in a modal overlay without navigating away -->
[[File:Diagram.png|layerset=anatomy|layerslink=editor-modal]]
```

| Value | Effect |
|-------|--------|
| `editor-newtab` | Opens editor in new browser tab (original page preserved) |
| `editor-modal` | Opens editor in an iframe overlay on top of current page |

**Modal Mode Benefits:**
- **No page navigation** - Perfect for Page Forms or complex editing workflows
- **Preserves form data** - Your unsaved form data is protected
- **Inline editing** - Edit layers without leaving your current context
- **Keyboard support** - Press Escape to close the modal
- **Accessible** - Full ARIA support for screen readers

**JavaScript Events (Modal Mode):**

When using `layerslink=editor-modal`, your page can listen for these events:

```javascript
// Fires when the modal closes (saved or cancelled)
document.addEventListener('layers-modal-closed', function(e) {
    console.log('Modal closed, saved:', e.detail.saved);
    if (e.detail.saved) {
        // Optionally refresh layered image preview
    }
});

// Fires whenever layers are saved (can fire multiple times)
document.addEventListener('layers-saved', function(e) {
    console.log('Layers saved:', e.detail.filename);
});
```

You can also link directly to the editor via URL:
```
/wiki/File:Example.jpg?action=editlayers&setname=anatomy
```

## Performance Notes

- Layered thumbnails are cached just like normal thumbnails
- Only images with layer data are processed
- Fallback to normal images if layer rendering fails
- Specific layer selection is more efficient than `layerset=all`
