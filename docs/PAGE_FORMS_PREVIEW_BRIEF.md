# Page Forms preview of layer sets

**December 14 · Owner approved the behaviour · FEAT-9, HIST-6, TYPES-2/4, UI-3, CARGO-4.**

## Original issue

In the [SOP trial](PAGE_FORMS_SOP_ACCEPTANCE.md#form-preview), an editor
typed 19 bar in a form and clicked **Show preview**. Both step images
lost their layers, both slide cells showed “Error rendering slide” and
the working PDF had no layer canvas. The saved article was unchanged.
The failure occurs with Cargo absent as well as installed.

## Approved behaviour

- **Editor.** Keep the same form, field values, preview notice, Save and
  Cancel controls. Display the layers belonging to the exact saved revision
  on which the form was opened. Fill text boxes with the unsaved form
  parameters. In the example show 19 bar on Outlet and 15 bar on Inlet.
  Do not publish, update search, change Cargo rows, or modify saved layers.
- **Preview.** Keep the preview read-only. Offer no new editor entry point.
  Use the existing slide dimensions and background for an empty new slide.
  Leave a plain PDF plain. Preserve the saved working PDF's page selection.
  Do not resolve an absent, ambiguous, stale or unreadable base by taking
  a different revision. Fall back to plain media and an empty slide where
  an exact match is unavailable. Replace the generic render error for this
  preview case only. Add no new wording.
- **Reader.** The published page, history, search, exports and ordinary
  viewing controls stay unchanged. Unsaved fields never appear to readers.
  Ordinary Cargo queries keep reading stored values until the form saves.

## Engineering checks before acceptance

1. Reproduce via Special:FormEdit on a synthetic 8080 site. The observed
   form supplied an edit timestamp and `editRevId=0`. The output used
   the special page and `wgRevisionId=0`. A timestamp alone cannot identify
   the base across same-second edits. Trace the form's actual revision
   context through MediaWiki's preview path. Require a supported mechanism
   and an exact, authorized base. Keep Page Forms and Cargo optional.
2. Cover a fresh page, edited steps, two sets on a repeated file, reordered
   steps, a removed step, multiple PDF pages, plain media, stale edits and
   Cancel. Compare saved slots, search and ordinary Cargo rows before and
   after preview. Exercise an ordinary source preview separately.
3. Repeat the form run with Cargo absent and present. Confirm inline,
   full-size and historical displays after Save. Present the preview
   screenshots to the owner before closing the issue.

## Local verification

**December 14, 2026 · Engineering passed. Owner screen review pending.**
Tested the local v2 worktree over `b23cf628` with the approved shared
report changes. Synthetic localhost:8080, MediaWiki 1.45.3, Page Forms
6.0.3 and Chromium 145. The second pass added stock Cargo 3.8.5.
Neither extension is required for installing Layers.

### How the preview finds its base

1. At `PageForms::SetTargetName`, record the original target revision
   before Page Forms reads the page. At `PageForms::EditFormInitialText`,
   compare the preload and revision to a readable primary record.
   `PageForms::HTMLBeforeForm` carries the verified ID in a hidden input.
   The author enters no IDs. Page Forms' Save and conflict fields stay intact.
2. On a posted preview, `PageForms::WritePageData` checks the original
   ID, target, latest primary revision, read permission and text visibility.
   Never repin on a repeat preview. Restrict the saved layer lookup to
   that target's migrated preview parser output and disable caching of
   that output. The unsaved parameters come from the preview parse.
3. The viewer reads only the preview area, passing the saved revision to
   `layersread` without requesting edit links. Leave file thumbnails and
   slide backgrounds in place until the read succeeds. Regular source
   previews, Save, history and published pages keep their own revision paths.

### Replay and evidence

Use [the form and templates](PAGE_FORMS_SOP_ACCEPTANCE.md) in a fresh
synthetic fixture. Compare entered fields, canvas text, layer bindings,
both slots, native search and any ordinary Cargo rows. Record the actual
revision IDs for each run. Local IDs below are evidence only.

| Exercise | Observed result |
| --- | --- |
| Change Outlet, then preview twice | At base 23 without Cargo and 26 with Cargo, Outlet showed 19 bar and Inlet 15. Reordering with Outlet at 23 bar moved both notes with the right photo. Removing one draft step showed just the other. |
| Check media and Cancel | Both saved slide cells and the page 2 rectangle appeared. Page 1 stayed plain. No edit or creation buttons. Cancel kept both slots, search results and the original 8 bar. The ordinary source preview did not load the form binding. |
| Open an old form after a concurrent Save | At 23 → 24 and 26 → 32, two previews in a row kept plain media and empty 360 × 220 slides with the template background. The native test also advanced only the layers slot with identical page text. |
| Remove, alter or substitute the base, or start a new page | No layer reads, slide error or unexpected Save. A simulated empty API reply retained the same fallback. A new unmatched step beside a saved step left the saved one intact. |
| Preview, then Save | Revision 25 displayed 10 bar without Cargo. After resetting to 8, revision 33 displayed 9 with Cargo. Both inline and full-size history kept the saved tokens. Removing and returning Inlet at 34–35 kept all five surfaces. |
| Preview 19 again at revision 35 | The full-size preview showed 19. A separate anonymous article response and Cargo API retained 9. All stored SOP columns matched before and after preview. |

The local packet `tmp/m4-pf-preview` contains `Preview-review.html`,
`proof/evidence.json`, `readback.json`, `runtime.json` and
`native/cipreview.xml`. Verified 1,967 runtime files, both revision
chains (24 SOP revisions and two card revisions), six template/form
texts and the stored rows. The separate native selection with neither
optional extension ran 589 tests, 9,195 assertions, 18 expected skips
and zero errors or failures. The focused suites passed 115 PHP unit
tests and 172 JavaScript tests. The preview regression is in
`tests/phpunit/ci-native.xml`. This was a targeted browser replay on
local changes. Repeat on the final commit before release.

## December 30 native Parsoid follow-up

The [native preview qualification](V2_PARSOID_FORM_PREVIEW_QUALIFICATION_2026_12_30.md) records the exact saved-base
handoff and native preview tests on MediaWiki 1.47.2. The approved
behavior and optional extension boundaries continue to apply.
