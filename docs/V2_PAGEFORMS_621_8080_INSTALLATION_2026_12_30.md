# Page Forms 6.2.1 on the main development wiki

December 30, 2026 · Owner approved · SEC-2/6, DATA-1, HIST-6, FEAT-9,
CARGO-4, UI-8/10, OPS-1–4.

The owner approved the separate dependency upgrade on 8080. The installed
6.0.3 release called MediaWiki's removed `Parser::replaceLinkHolders()` API.
The [official 6.2.1 release](https://www.mediawiki.org/wiki/Extension:Page_Forms/Download_and_installation)
was already qualified by the [native form preview follow-up](V2_PARSOID_FORM_PREVIEW_QUALIFICATION_2026_12_30.md).
The official [extension documentation](https://www.mediawiki.org/wiki/Extension:Page_Forms)
requires no Page Forms database change. The existing 8080 maintenance
sequence was still run and verified.

## Installed identity and preservation

- Main site `my_wiki-T01`, MediaWiki 1.47.2 and Apache PHP 8.3.38.
- Official Page Forms tag `3382a282e725c71b7011dbb7803dc926908a1559`
  and ZIP SHA-256 `2f2bd99ef1d1a182a557eab74d89bbb6c5d55b31a4fa189811d3d28bd0121b81`. The
  installed package matched all 459 files and directories' modes.
- Layers integration SHA at upgrade `07ad1affca0dae082bb35358c2a1185b6453c102`.
  The approved temporary legacy article parser setting remains active.
- The backup captured the original Page Forms package, the main database,
  and 7,515 original and archived media files.
  Saved rows, table inventory, historical test tables, media hashes,
  settings hash and unrelated extension roots matched after deployment.
  Compatibility services and databases retained their original identities.

The first dependency switch stopped at the strict manifest comparison.
The receipt had recursively sorted JSON keys while the guest inventory
used its insertion order. An independent read-only inventory confirmed the
old tree was still live and the complete new tree was staged. The same
8080 reader restarted under its proven edit lock. Both sides then used
canonical key order while retaining exact type, file-mode, size and SHA-256
checks, and the protected switch completed. The verified original package
remains backed up. The temporary stage and rollback wrappers were removed
only after schema, links, job drain, search reindex and final verification.

## Installed form proof

The root API and Special:Version identified Page Forms 6.2.1. A guarded
Edge GET of an existing named form for a nonexistent synthetic target
returned 200 and rendered the form without page errors. That target was
absent before and after the read-only browser session. The retired SOP
submitted-preview fixture is absent from the maintained wiki. The guarded
smoke therefore made no form POST. The actual native FormEdit GET/POST,
exact saved revision, role and stale-base checks remain qualified in
MediaWiki's isolated synthetic tables on the same official 6.2.1 package.

The independent local Layers verifier reported zero runtime mismatches,
matching Special:Version, completed maintenance, migrated history and a
zero job queue. Operator receipts and the verified original package are
retained outside the web root. The installed dependency upgrade does not
remove the remaining native Parsoid release gates.
