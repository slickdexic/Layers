# Same-second page edits can make a changed article return HTTP 304

Local draft for MediaWiki core · Unsubmitted · December 14, 2026 · OPS-2, HIST-6

## Impact

An anonymous reader who opened an article between two rapid text edits
can see the earlier revision on a repeat visit, even after both edits
succeeded. The API and unconditional article reads show the new text.
The issue reproduced with **no extensions installed**.

## Reproduction

1. Use a local MediaWiki 1.45.3 installation, SQLite, Vector 1.0 and a
   normal editable main-namespace page. Keep Chromium's HTTP cache enabled.
2. Start close to the beginning of a UTC second. Use the ordinary
   `action=edit` API to save `Clock marker ALPHA` as revision A. Open
   the normal article URL in a cookie-free browser. Record Last-Modified,
   `wgRevisionId` and the visible paragraph.
3. Before the second changes, use `action=edit` again with
   `baserevid=A` to save `Clock marker BRAVO` as B. Verify the two
   IDs and matching timestamps with `action=query&prop=revisions`.
   If they differ by a second, retain that as a control and try a new page.
4. Revisit the identical article URL in the same browser immediately
   and again about 1.1 seconds after B. Inspect the actual network
   response to `If-Modified-Since` and compare the displayed revision
   and paragraph with an independent unconditional GET. No purge or
   forced reload is needed.
5. Repeat with B saved in a later second.

## Actual and expected

Two same-second pairs (6 → 7 and 15 → 16) each yielded HTTP 304 on
both anonymous repeat visits. Chromium reused A's `wgRevisionId` and
ALPHA paragraph. The GET sent A's exact Last-Modified timestamp in
If-Modified-Since. No ETag was present. The response used
`Cache-Control: private, must-revalidate, max-age=0`.

The representation changed. The first repeat should deliver B and
BRAVO. That occurred for both delayed controls and both attempts
that crossed a second boundary. Unconditional GETs and anonymous
and editor API reads all agreed on B. The signed-in browser sent no
conditional validator on the first repeat and received B, then
correctly reused B on a 304.

## Environment and open question

This was a direct local HTTP origin. The installer selected
`CACHE_ACCEL` for the main cache and `CACHE_ANYTHING` for parser
and session caches. CDN and file caching were disabled. The site
used a private SQLite database and script subdirectory. Only Vector
was registered. No cache settings were overridden.

Could article revalidation distinguish different revisions within
one timestamp second? The maximum stale interval and other MediaWiki
versions have not been tested.
