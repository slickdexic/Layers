# Embedded image storage review

## December 17 · prototype only

**PERF-7, DATA-1, SEC-2, FEAT-3c.** The owner authorized an isolated
compatibility test. The reader optimization does not change how the
extension saves images. Keep existing saves and their history intact.
No upgrade, background conversion or third slot is enabled.

A typical edit changes a label next to an image. Today's Layers snapshot
stores the image again. MediaWiki can instead inherit a separate slot
containing the image while writing a small new layer description. Each
page revision would still identify the complete state needed for history.

## What was established

The CLI-only fixture used MediaWiki 1.45.3, SQLite, two synthetic JSON
slot roles and a synthetic PNG on the local 8080 test installation.
Cargo and Page Forms were absent. This isolated native PageUpdater
experiment did not exercise Layers publication or change the shared wiki.

| Action on one synthetic page | Readback from the primary |
| --- | --- |
| Save X, then change text only | Revisions 2 and 3 shared content 4, origin 2 and address `tt:4`. |
| Replace X with Y, then change text only | Revisions 4 and 5 shared content 6, origin 4 and address `tt:6`. |
| Remove Y | The asset slot disappeared. Older versions still resolved. |
| Restore the original pair | The PNG returned as new content 11. No global deduplication claim. |

The asset occupied 200,517 bytes. The small descriptions containing a
digest and text occupied 108–110 bytes. The full benchmark uses a
different image and the real schema. It still found 200,034 repeated
bytes per edit. Database reuse says nothing about browser upload size.

A stale base failed. Six malformed pairs failed in memory. An ordinary
reader could no longer read either part after the test marked revision
2's text hidden. The separately readable child still resolved its own
slots. That was a direct fixture flag change. Real visibility hooks,
admission and every delivery path still require testing.

## Recovery finding

A cold database copy preserved all six revisions and slot identities.
Both native XML exports contained six versions and repeated image data.
Import into an independently named fresh wiki preserved all six and
slot inheritance when timestamps were separated. A trial that reused
a wiki identity across directories had unreliable role mappings and
was discarded.

When the first Save and final identical Restore shared a second, import
kept only five. Both XML revision records had the same page, timestamp
and revision SHA-1. Those are the duplicate keys checked by the installed
1.45.3 `includes/import/ImportableOldRevisionImporter.php` before it
skips an existing revision. The final state can therefore be wrong even
when XML contains every revision. Retain a complete consistent backup
and check the restored tip and all historical states. Never use XML
alone to qualify recovery. Do not change user timestamps to avoid this.

## Next isolated checks and stop conditions

1. On empty test databases, repeat the six steps with 1.44 and MySQL.
   Compare a standard single-slot XML control with the same last Restore
   and record the actual imported tip. Keep any upstream report separate
   from the Layers proposal and follow the charter reporting procedure.
2. Use a real legacy inline snapshot as the control. Read it unchanged.
   For a synthetic candidate with multiple images, change one image,
   remove the last reference and repeat a text Save. Check content IDs,
   inserted bytes, full backups and raw revision tools. A single asset
   slot could rewrite all images when one changes.
3. Before requesting a live format decision, specify atomic pair validation
   for every writer, including import, Undo, Restore, rollback and migration.
   Check the base and the owner. Reject dangling or surplus data, bad
   hashes, invalid media and size-limit bypasses before publication.
   Read only slots of the requested, authorized revision. Never fetch
   arbitrary content by hash, follow an earlier revision for missing
   bytes or expose restricted data in previews, caches or exports.
4. Include search, history comparison, edit recovery, older software
   compatibility, operator rollback and backup instructions in the
   behaviour brief. Stop before adding any live slot, writer or conversion
   until the owner approves that brief.

**Separate feature.** A file already on the wiki needs file usage tracking,
version pinning and access checks under FEAT-3c. The embedded PNG experiment
does not implement wiki-file insertion. Neither path requires Cargo.
