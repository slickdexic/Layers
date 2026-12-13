# Cargo draft · Saved SOP values stay stale with a shared SQLite file

**Status on December 13, 2026 · OPS-2, CARGO-2/4.** Local draft.
The lead found no confirmed duplicate in a limited public search.
Check the [Cargo project](https://phabricator.wikimedia.org/tag/mediawiki-extensions-cargo/)
again and ask the maintainer whether this combination is supported before filing.
No issue or email has been sent. Keep this separate from long Text comparison
and from private report discussions.

## Suggested title

Cargo 3.8.5 on MediaWiki 1.45.3 · A successful edit can leave previous values in the same SQLite file

## Summary for the maintainer

A normal wikitext edit saved the new instruction. The Cargo table and
anonymous query still contained the previous instruction after jobs ran.
MediaWiki logged a database lock in the Cargo save path. The edit reproduced
with Layers unloaded. A comparison using a separate SQLite file for Cargo
stored the new value without manual population after the edit.

Is sharing one SQLite file between Cargo and MediaWiki supported on this
version? Is this a known issue, or should the SQLite setup guidance recommend
a separate file? We can retest a suggested fix.

## Reproduction

Use a disposable local wiki. The observed versions were PHP 8.3.31,
MediaWiki 1.45.3 and unmodified Cargo 3.8.5. Use SQLite with Cargo's
default database location. The trial used database caching and ran jobs
explicitly. Do not install Layers for the independent control.

1. Upload an ordinary synthetic PNG named `M4trialPhoto.png`. Create
   `Template:M4S13Steps` with this content.

```wikitext
<noinclude>{{#cargo_declare:_table=M4S13Steps|StepKey=String|StepImage=File|layerset=String|SOPStep=String}}</noinclude><includeonly>{{#cargo_store:_table=M4S13Steps|StepKey={{{StepKey|}}}|StepImage={{{StepImage|}}}|layerset={{{layerset|}}}|SOPStep={{{SOPStep|}}}}}</includeonly>
```

2. Create the table. Save an ordinary article with these two calls.

```wikitext
{{M4S13Steps|StepKey=k0|StepImage=M4trialPhoto.png|layerset=Alpha|SOPStep=Close inlet}}
{{M4S13Steps|StepKey=k1|StepImage=M4trialPhoto.png|layerset=Beta|SOPStep=Open outlet}}
```

3. Establish the two-row baseline using Cargo's ordinary population
   command for this table. Verify the two rows directly and via
   `action=cargoquery&tables=M4S13Steps&fields=StepKey,StepImage,layerset,SOPStep&order_by=StepKey%20ASC&format=json`.
4. With a normal editor use `action=edit` to change only the second
   instruction to `Verify outlet` and then `Check outlet`. Read the saved
   article back after each Save. Drain the ordinary jobs. Compare both
   stored rows and the query before any rebuild or purge.
5. As a comparison in a disposable setup, use a dedicated SQLite file
   and database name for Cargo. Populate the table once from the current
   article. Edit the second instruction back to `Open outlet` and then to `Check outlet`. Compare
   the article, SQL and query before rebuilding again.

## Observations and limits

| Configuration at Save | Confirmed saved value | Cargo result after Save |
| --- | --- | --- |
| Shared file, Layers loaded | Verify outlet | Open outlet |
| Shared file, Layers unloaded | Check outlet | Open outlet |
| Separate file, Layers unloaded | Open outlet | Open outlet |
| Separate file, Layers loaded | Check outlet | Check outlet |

The first row remained `Close inlet` throughout this comparison. In the two
shared-file edits the isolated log recorded one additional
`database is locked` exception per edit. The count stayed constant in
the separate-file comparison. The original initial Save also left the table
empty until population. That initial Save occurred with Layers present.

## Fresh Cargo-only repeat

A second disposable installation on the same local service never loaded
Layers. The initial Save left zero rows. After population, the article
saved Verify outlet and then Check outlet. Both times SQL and the anonymous
query still returned Open outlet. The isolated lock count rose from one
after the initial Save to three after those two edits.

For the comparison, a separate SQLite file was selected with
`$wgCargoDBfilePath` and a distinct `$wgCargoDBname`. A single population
read Check outlet from the saved page. Two ordinary edits to Open outlet
and then Check outlet each updated SQL and the anonymous query exactly.
The lock count stayed at three. The other instruction remained Close inlet.
No rebuild occurred between those edits. Both disposable installations
were removed and the shared site's original extension list was verified.

No conclusion about other versions, MySQL, MariaDB or
the exact cause follows from these results. A separate file was a diagnostic
control. No deployment or configuration change is proposed for Layers.
