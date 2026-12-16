# PDF editing limit before Save

**December 15 · Approved by the owner under charter Rule 1 · M4.4,
FEAT-9, TYPES-2/4, HIST-6, UI-3.** The earlier
[page-turn brief](PDF_CREATION_PAGE_TURN_BEHAVIOUR_BRIEF.md) covers
turning a page. This decision concerns pressing Save while creating a
page-owned PDF layer set, including after reopening a draft.

## Previous behaviour on efa3da5d

Save checks the PDF pages again. If MediaWiki refuses one of these
reads because the editing limit has been reached, no Save request
is sent. The editor displays `layers-editor-session-unavailable`.
That gives the author no useful next step.

On `efa3da5d` an ordinary editor on the disposable test wiki recovered
a mixed textbox on page two. One value was linked and one converted to
plain text. The check returned `ratelimited` and the owner stayed at
revision 802. The page, layers, image and Undo timeline matched before
and after the refusal. After 62 seconds the author pressed Save in the
same tab. Exactly one request created revision 803 with the same main
text, an empty first page and both formatted runs on page two.
The local evidence is under `tmp/m44-efa3-all/proof/output/`.

## Approved message

> Your changes haven’t been saved. The PDF editing limit has been reached. Keep this tab open, wait a moment, then try Save again.

Use the existing visible notice and announce the same localized text
to assistive technology. Keep the editor, Check saved page, Save,
drafts, selection and Undo history. No countdown, automatic retry,
reload or change to any limit. Cargo and Page Forms remain optional.

## Implementation and acceptance after approval

1. In `PageOwnedPdfCreationTransaction` preserve the specific refusal
   from `PageOwnedPdfCreationReadClient` only during the pre-publication
   reads. Keep the transaction ready and record a refused attempt.
   Never infer that a Save failed from a network timeout. Once
   dispatch begins, preserve uncertain-outcome and conflict handling.
2. Localize the message through the existing editor notification path.
   Keep page turns, viewer delivery, access denials and unrelated errors
   unchanged. Add regression tests covering the first and later member
   reads and a publisher error with the same code.
3. On a disposable localhost wiki use an ordinary editor. Recover the
   textbox, exhaust the real editing allowance and press Save. Assert
   the exact message above the editor and in the live region. Verify
   no publish, unchanged revision and exact page, layers, image,
   selection and Undo timeline. After cooldown require one manual
   Save, one child revision, unchanged main text and exact readback
   of both pages. Confirm with both optional extensions absent.
4. Give the normal editing tests a separate editor from the archive
   exercise. Make the helper surface a refused prerequisite immediately
   instead of waiting for a publish that cannot occur. Keep the real
   refusal in its own test. Requalify the revised commit.

## Verification on 9231514f

The [candidate record](IMPLEMENTATION_HANDOFF_PLAN.md#pdf-save-checkpoint-on-9231514f)
records the same-tab retry and independent saved-page check. See
`tmp/m44-save-9231514f/Review.html` for the previous and current notices.
