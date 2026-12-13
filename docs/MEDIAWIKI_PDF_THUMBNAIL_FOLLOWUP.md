# Plain PDF thumbnails during file replacement

**December 12, 2026 · OPS-2, TYPES-4, UI-10 · Local draft, unsubmitted.**
The Layers lead owns follow-up with MediaWiki file handling and PdfHandler
maintainers on Wikimedia Phabricator. A public search found a related
[browser cache report](https://phabricator.wikimedia.org/T38380).
This test requested the old URLs afresh and received no image bytes.
No exact duplicate was identified. Check again before posting. External
submission needs the owner's authorization.

## Suggested report

**Cached articles can request missing PDF thumbnails until file update jobs run**

On a wiki that generates thumbnails during parsing and serves them as
static files, can MediaWiki keep the cached article's preview usable
while the file update is pending? Is there a recommended configuration
for this interval? A fallback serving HTML on a missing image path is
specific to the local server. The underlying observation is that a
reader of the cached page no longer gets either PDF thumbnail.

### Minimal reproduction

1. Use a disposable local MediaWiki installation with PdfHandler. We
   reproduced this with stock 1.44.6 and 1.45.3, PHP 8.3.31, SQLite,
   database parser cache, Vector 2022 and Chromium. Leave Layers and
   Cargo uninstalled. Set the fixture's job run rate to zero and run
   jobs explicitly to observe both sides of the update.
2. Upload a two-page PDF as `Station manual.pdf` and a small PNG as
   `Station sample.png`. Use pages with visibly different contents.
   Save an ordinary article containing

   ```wikitext
   [[File:Station manual.pdf|page=2|177px|alt=Plain page two]]
   [[File:Station manual.pdf|page=1|177px|alt=Plain page one]]
   [[File:Station sample.png|41px|alt=Plain PNG]]
   ```

3. Drain setup jobs. Visit twice anonymously, requesting the actual
   images each time. Record the two PDF URLs, response types and
   decoded image dimensions. Upload a one-page replacement under
   the same title. Check the new page count and archived hash with
   `action=query&prop=imageinfo&iiprop=size|sha1`.
4. Before running the pending jobs, open the unchanged article twice
   anonymously with the browser cache disabled. Check both images and
   the PNG. Run the normal MediaWiki jobs to completion, then check
   twice again without purging or editing the article.

### Results and limits

| Stage | Plain PDF previews | PNG control |
| --- | --- | --- |
| Original | Page 2 at 177 × 355 and page 1 at 177 × 88 | 41 × 21 |
| After replacement, jobs pending | Both old URLs still in use, both decoded at 0 × 0 | 41 × 21 |
| Queue drained | Both positions use the one available page at 177 × 89 | 41 × 21 |

On the local static route the two obsolete requests received HTTP 301
to the main page, then HTTP 200 with HTML. A separate temporary static
route returned 404. The anonymous reader saw broken images in both
positions on the normal local route. We expected decodable previews
throughout the change. We did not measure an ordinary queue delay.
The test isolates the transition and does not establish its duration,
the behaviour of an on-demand thumbnail service or a universal server
fault.

## Layers regression control

Repeat with Layers enabled and the two-page upload pinned in a saved
layer set. Add a direct page-2 selection, two identical template
selections for page 2 and a saved page-1 control. The plain previews
failed in the same interval. All three selected copies kept the
page-2 background and note, and their full-size views opened page 2.
The saved first page remained distinct. Check this again after any
upstream change. Keep ordinary media free of new Layers controls.
