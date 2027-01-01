# Legacy export delivery and regeneration · owner approval December 27, 2026

**SEC-2/6, DATA-1/3, HIST-6, FEAT-3d.** The owner approved reauthorization
and regeneration of unverifiable exports after the remaining engineering
review. The existing reader and editor export actions, saved-page layers,
print and download behavior remain available.

Every newly generated legacy PDF export records the exact source upload and
the saved layer rows contributing to the PDF. An authorized viewer can
continue to open or download that complete export while its source and all
contributing retained rows remain authorized. A replacement or suppressed
upload, a deleted contributing layer row, an invalid manifest or an export
whose identity cannot be established results in the existing generic export
unavailable response. A previously generated URL without a trustworthy
manifest needs to be generated again using the existing export action.
Stored files and historical records are retained. No recovery decision is
inferred from a filename, layer-set name or cached PDF alone.

The existing `Special:LayersExport` entry point checks authorization before
returning bytes, including cache hits. Read and delivery failures use the
existing generic missing-export message without disclosing the rejected
record. Regeneration uses the normal export action, current verified source,
and admitted saved pages. The engineering design preserves private delivery
and atomic publication, including failure and concurrent-generation cases.

The ordinary legacy image/PDF cache repair implements the previously approved
exact-source rule through the existing reader-loading and API admission paths.
An authorized current reader sees the same layers and media, including gallery
selections, subsets, visibility and existing controls. Shared parser output
contains identity and selection information rather than saved layer content.
The cache cannot establish a reader's current permission. Saved data is
retrieved through authorized per-request admission, and an unavailable source
uses the approved refusal behavior.

Design basis: [OWASP access-control guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
and [MediaWiki parser-cache behavior](https://www.mediawiki.org/wiki/Manual:Parser_cache).
