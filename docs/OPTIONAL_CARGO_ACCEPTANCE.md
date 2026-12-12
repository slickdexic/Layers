# Optional Cargo acceptance for Layers 2.0

**December 12, 2026 · M4 · CARGO-1–4, FEAT-9, SRCH-1/2, TYPES-4, HIST-2/6, UI-10, SEC-2.**
[Charter §5.9](PROJECT_CHARTER.md#59-cargo-cargo) governs the scope.
Use synthetic fixtures on the existing local test installation only.
Record the candidate SHA, MediaWiki and extension versions, loaded extensions,
account role, revisions, browser, results, skips and cleanup for each run.

## What to use for an SOP

| Need | Where the value lives | How to check it |
| --- | --- | --- |
| Find a note typed in a slide cell | The owning page revision stores the layer text. | Use MediaWiki search. Expect a page hit. Multiple matching cells can share that hit. |
| Show the step or pressure already recorded by a form | The template passes a value to `#layers_fields`. It can come directly from a parameter or from an existing Cargo query. The layer stores a token such as `{{step}}`. | Check the rendered value and separately inspect the saved token. A dynamic value is not automatically indexed as saved layer text. |
| List or filter SOPs by area, equipment or approval | Keep structured fields in the wiki's existing SOP table if it uses Cargo. | Use the existing query. No Layers reporting table is needed. |
| Display the selected set on an image or gallery card | The embed or query row selects the file and layer set. | Check the particular card, full-size view and authorised editor, including a repeated file. |
| Group arbitrary notes typed on slides by page | This is an optional report over saved text. | Preserve existing declarations. Expanded reporting remains deferred. Native search does not provide grouped rows or a structured cell export. |

## Run in this order

1. **Core first · CARGO-4, SRCH-1/2, TYPES-4.** Start with Cargo absent,
   including its tables. Verify clean install and upgrade separately. Run the
   [native suite](NATIVE_REGRESSION_TESTING.md) and inspect skipped cases.
   Create an SOP with three independent slide cells and distinct invented
   words in visible text layers. Keep these words out of page text, titles
   and file names. Save and reopen. Search each word and check the exact
   owner. Change one word, then restore the earlier version. After normal
   indexing verify the new and retired words trade places each time and the
   other two still match. Record time to each result. Copy a cell to another
   page and prove later edits are independent. Check history, diff, viewer,
   Print and Download on the slide, an image and a two-page PDF.
2. **Template inputs · FEAT-9, CARGO-2/3.** Use a reusable template with
   two distinct files sharing one layer set name. Supply different
   instructions from ordinary template arguments. Edit and reorder the
   rows. Match by file and set, never by position. Include a literal slide
   value and different station labels on both PDF pages. Without adding
   any Layers store declaration, repeat with stock Cargo and the ordinary
   SOP table. Change a query result from 12 bar at A to 137 kilopascals
   at B. Current B must show B. In a fresh historical A after B the saved
   station stays A and an unresolved dynamic pressure stays the saved token.
   Reject B in A. Verify inline, full-size, page turns, exports, history and
   diff according to their respective display rules. Rendering must leave
   the saved slots unchanged.
3. **Generated media · CARGO-2/4, UI-10.** Check a template image and
   a standalone Cargo gallery with two rows selecting different sets on
   the same file. Reverse the rows. Repeat with a PDF and navigate 1 → 2 → 1.
   Check cold and warm reads, signed-out and authorised readers, overlay
   permissions and exact editor destination. Include native gallery and
   direct embeds without Cargo as controls. Keep an unmarked legacy backup
   PDF plain. Never introduce an edit action just because Cargo is loaded.
4. **Disable and return · CARGO-4, HIST-6.** In an isolated configuration
   restart with Cargo disabled against the same saved revisions. Compare
   both slot hashes before editing. Reopen, search, export, edit and restore
   the native controls. Verify template parameters still work. A template
   invoking Cargo needs Cargo for that part of its output. Check for no
   Layers exception, unwanted save or replacement of a stored token. Restore
   the original configuration and repeat the optional controls. Never remove
   an operator's tables to run this check.
5. **Existing reports · CARGO-1/3, SEC-2.** Separately compare the shipped
   and proposed versions with existing surface and `_rows=layers` declarations.
   Check column names, default granularity, eligible rows, links, ordinary
   rebuild and mixed templates. Require no conversion, silent drop, duplicate
   caused by upgrade or change to unrelated SOP fields. Test owner and source
   visibility across stored and cached output. Retain independently readable
   text when only the pinned source is unavailable. Withhold source identifiers.
   Unreadable owners must not surface. Escalate any unresolved exposure in a
   shipped path before sign-off. Do not deploy a prototype or mark a failure
   passed because the feature is optional.

## Decision at review

Hand in a row for each step with expected and actual observations and a
link to reproducible evidence. Separate baseline issues from regressions.
Keep release safety, compatibility and the two supported integrations in
scope. Reopen expanded reporting only for a demonstrated recurring need
that native search and the SOP table cannot answer, with a supported
design and an accepted upgrade and visibility plan. No automatic slide
mirroring, new table, private fork or background service is required.
