# Keep plain gallery cards plain during migration

**December 16, 2026 · Owner approved before implementation · M4 · UI-10, TYPES-1/2,
HIST-4/8, OPS-1, DATA-1, CARGO-4.** Applies to the one-time move to page
history. Existing page-owned galleries keep their current behaviour.

## What an author sees

An SOP contains a normal gallery card such as the following.

```wikitext
<gallery>
File:Valve.png|Valve
</gallery>
```

The author never selected a layer set. If somebody saved a layer set
on Valve.png elsewhere, its data can be present in the old article HTML
even though the card shows just the image. On `98ff56b2` a rehearsal
with the latest set named Default added the note and a View full size
button to this card during the upgrade. With the latest set named labels,
the preview instead blocked the upgrade. Both cases used identical
article text before and after the check. The migrated card also showed
the edit icon to the test account. Searching anonymously for the note
returned the previously plain page. A direct plain image and an
explicit `layerset=off` card stayed plain.

## Approved behaviour

- A card with no selector or helper that displayed only the media keeps
  showing only the media. Its hidden data alone must never create an
  owner copy, a search result, an overlay or a migration refusal.
- Keep real instructions visible. If a separate embed previously activated
  layers on this card, preserve the exact file, set and PDF page it
  displayed. Never infer that every omitted selector is empty.
- Honour explicit names, `#layers_hint`, Cargo selections and `layerset=on`
  as before. Preserve empty, off, disabled and view-only behaviour.
  Keep captions, links, ordering and permission checks.
- If another copy on this SOP would make a plain card display layers, or
  Layers cannot establish the original selection, stop before writing
  and check again before switching. Use the existing warning with the
  affected title. Never guess, rewrite the template or alter older history.

> Station inspection cannot be migrated safely. Layers could not verify all shared layer sets shown on this page. Review the page and run the preview again.

## Acceptance

Repeat the seven local controls with Default and a different latest
name. Add an unrelated viewer trigger, a helper, a template, a repeated
PDF and a gallery with both a named and a plain use of the same file.
Compare visible layers, controls, owner slots and search results on
first and cached reads. Verify preview, refusal, repeat and Undo without
Cargo or Page Forms first. Check optional Cargo cards separately.
Keep the existing sole-set fallback for already migrated owners.
Show the owner the actual screens before closing the issue.
