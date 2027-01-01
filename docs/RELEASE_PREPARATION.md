# Layers release preparation

## Beta1 published · January 1, 2027 UTC

**OPS-1–4, SEC-1–7, DATA-1/3, HIST-6/8, UI-4/10, FEAT-9, CARGO-4, PERF-6.** [Layers 2.0 Beta1](https://github.com/slickdexic/Layers/releases/tag/v2.0.0-beta.1) was published at 04:35:18 UTC from exact public commit `e4475141e240810a6601ad45a89b9996a52ec21e`, manifest `2.0.0-beta.1`, tag `v2.0.0-beta.1`. All four exact versioned hosted workflows passed, including 46 browser cases with no failures, retries or skips. The independently verified installation archive, checksum and both generated source archives passed public download readback. The GitHub wiki sync passed for all 22 maintained pages. Stable v1.8 remains the latest release. Use Beta1 for fresh private testing and backed-up, rehearsed staging upgrades. See the [Beta1 release notes](https://github.com/slickdexic/Layers/blob/v2.0.0-beta.1/docs/RELEASE_NOTES_2_0_BETA1.md) for migration scope and remaining stable acceptance.

## Layers 2.0 Beta1 · January 1, 2027 UTC

The owner approved the first beta, manifest `2.0.0-beta.1`, tag
`v2.0.0-beta.1`, for fresh private test wikis and backed-up, rehearsed staging
upgrades. Follow the [release guide](RELEASE_GUIDE.md), [Beta1 release notes](RELEASE_NOTES_2_0_BETA1.md)
and [final hosted qualification](V2_HOSTED_COMPATIBILITY_QUALIFICATION_2027_01_01.md).
Verify the exact public versioned snapshot, all four hosted workflows and
the extension-only archive and checksum before publishing the prerelease.
Stable acceptance remains separate.

## Layers 1.8 / Milestone 1 historical preparation

The [RC2 release notes](RELEASE_NOTES_1_8.md) describe the second public
testing candidate. The [acceptance ledger](RELEASE_1_8_ACCEPTANCE.md) tracks
the remaining stable 1.8 checks.

## Published v1.8rc1 checkpoint — November 8, 2026

The owner-authorized testing prerelease [v1.8rc1](https://github.com/slickdexic/Layers/releases/tag/v1.8rc1)
was published from `cfdf8f2bd31b1d9616871e769317b52c64aba0bd` (manifest
`1.8.0-rc.1`). Publication was November 7 locally / November 8 UTC.
[CI](https://github.com/slickdexic/Layers/actions/runs/42446168558),
[native MediaWiki](https://github.com/slickdexic/Layers/actions/runs/42446168520),
[browser tests](https://github.com/slickdexic/Layers/actions/runs/42446168517),
[lint/style](https://github.com/slickdexic/Layers/actions/runs/42446168555) and
[release wiki sync](https://github.com/slickdexic/Layers/actions/runs/42446565479)
passed. The downloaded package and checksum were verified; the maintained 1.44.6
wiki runs its 2,941 verified files with content/uploads preserved.

Migration and search cleanup must finish before readers regain access.
The 59-test search/migration group passed on 1.44.6 and 1.45.3. Public unmigrated
legacy operation and arbitrary search backends are outside qualification.
Final stable acceptance still includes reference performance disposition and
applicable physical-device, accessibility and Print checks. RC publication does
not waive those checks. Later main documentation/help corrections are Unreleased.

**Reading the dated records below:** internal rc.1–rc.3 labels were local test
builds. Statements that publication, exact-release CI or installed rc.3
replacement were pending describe those earlier checkpoints and are superseded
by this result. Their failures, test scopes and limits remain evidence.

This is delivery work for the existing charter, advancing OPS-1, OPS-2 and
OPS-3. It adds no feature or runtime dependency. The
[release checklist](MILESTONE_1_RELEASE_CHECKLIST.md) remains the acceptance
boundary. Under the October 25 owner amendment, page ownership/history ships
independently, with **1.8** as the working version. Use the
[acceptance ledger](RELEASE_1_8_ACCEPTANCE.md) for the remaining checks; later
search, Cargo and link milestones do not delay this release.

## Code and workspace cleanup

- Keep generated test reports, coverage, caches, logs and temporary output out
  of published source. The generated `test-results/.last-run.json` is removed
  from the public tree; future test reports are ignored.
- Bound Jest project discovery to maintained tests and shipped resources.
  Preserve test patterns, assertions and coverage settings, and compare the
  complete suite list with the preceding run. Temporary evidence must not make
  ordinary test discovery scan copied repositories.
- Include the [portable native regression package](NATIVE_REGRESSION_TESTING.md)
  and its maintained helper/media fixtures. The candidate CI job covers a
  selected native slice; hosted verification and broader coverage remain open.
- Run `npm run check:assets` on the final artifact; preserve the
  [asset inventory and individual notices](SHIPPED_ASSET_AUDIT.md) on updates.
- Preserve maintained test fixtures, committed runtime assets, fonts, licenses
  and vendored PDF support. A generated file can still be a required asset;
  classify it through its callers before removing it.
- Inventory local acceptance evidence separately. Archive it with a verified
  manifest and a recovery location before removing working copies. Keep data,
  credentials, logs, database exports, private PDFs and local Git ancestry local.
  Do not erase retained failures or rebaseline them to make cleanup pass.
- Review unused production helpers only after checking registration and callers.
  Removing a supported control, entry point or behavior still needs the owner's
  prior approval under the charter. Historical prototypes do not authorize a
  replacement runtime architecture.

The public report removal does not delete the private working copy. Bulk local
evidence archival and unused-code removal remain separate reviewable steps.

## Documentation review

| Area | Release requirement and current scope |
| --- | --- |
| Primary entry guides | README, installation, quick start and configuration introductions now describe owner-page overlays, migration completion, shared PDF naming and native atomic publication. They distinguish the candidate from the old tagged release. |
| Upgrade and recovery | Follow [UPGRADING.md](UPGRADING.md): exact versions, consistent backup, rehearsal, update/discovery, dry run, unscoped completion, verification, safe rerun and rollback. The retained migration rehearsal covers 1.5.95/MySQL on MediaWiki 1.44.6. The [intended-wiki recovery checkpoint](INTENDED_WIKI_RECOVERY_CHECKPOINT.md#application-level-restore--october-26-2026) also qualifies application startup and representative native/HTTP image, slide and PDF reads with restored data on 1.45.3. It uses reconstructed test settings, not the site's private configuration; preserve that limit and reconcile sources with the final artifact. |
| APIs, permissions and author syntax | The [native API guide](PAGE_OWNED_API_GUIDE.md), API entry/reference, permissions, named sets, embed syntax and slide workflow now distinguish native ownership from legacy shared storage, including Default selection, PDF naming, history and caching. Source/schema and maintained regressions were checked; no runtime behavior changed. |
| Settings and user help | Configuration defaults/callers, native versus legacy bounds, FAQ, troubleshooting and the wiki home now follow the owner-page workflow. Guidance preserves uncertain Saves/drafts and distinguishes physical-device/Print acceptance. Candidate wiki-to-repository links use full source URLs. |
| MediaWiki publication sources | All three source documents now describe native ownership/history, atomic PDF Save, overlays, upgrade completion and the required milestone order. The extension page checks manifest metadata/settings; the table page is explicitly legacy storage. Updating these files does not publish to mediawiki.org. |
| Specialized/developer examples | Review remaining specialized examples against the final candidate when they affect release instructions. Preserve dated records and qualify deployment claims; the primary guides and publication sources are refreshed. |
| Status and known issues | Public status and known limits now summarize the existing release matrix, current integrated behavior and remaining qualifications. Prior public records remain in Git history; private investigation prefixes remain exact and local. |
| Published documentation | Repository/wiki sources and the three MediaWiki source documents are refreshed. Separate GitHub-wiki/mediawiki.org publication and remote verification remain release actions; this source update performs neither. |
| Release notes and version | Describe the final accepted behavior, supported versions, measured limits and migration requirements. Assign the release version/tag only at the agreed acceptance checkpoint. |

## Reviewed candidate archive — October 27, 2026

The public snapshot at `ff57fa0ece2d9275deb9ef7f70b877c17c63dc44` has a
verified clean archive containing 2,859 regular files under `Layers/`:

```sh
git archive --format=tar --prefix=Layers/ --output=Layers-candidate-ff57fa0.tar ff57fa0ece2d9275deb9ef7f70b877c17c63dc44
```

Archive size: **74,905,600 bytes**. SHA-256:

```text
43f4c93559af2ba18266348f6ff08b469a0889ed3d7bf85fbd9ab6d97005ebf9
```

The extracted files match the public Git blobs. Non-guide files match the
installed, tested candidate; the asset guard verifies all 225 registered file
references and retained fonts, shapes, emoji, notices and pdf.js files. The
26 migration, schema, maintenance and native composition sources in the retained
application-recovery snapshot remain exact in the checkout and equivalent in
the archive after Git's line-ending normalization. This carries forward the
documented upgrade/recovery scope; it is not another fresh upgrade rehearsal.

This is a source snapshot, **not the versioned 1.8 release**. Its manifest still
says 1.5.95, as required before the release cut. The archive comes from the
reviewed public commit, never private working HEAD. A later inspection found
that the commit also contains historical `docs/acceptance` archives, including
test screenshots and logs. The earlier statement that the snapshot contained no
captures or logs was incorrect. The presence of those test artifacts does not by
itself establish that they contain private information. They are removed from the
current public candidate tree while their local copies are retained. They remain
in public Git history; removing them from the current tree cannot erase that
history. Local privacy guards remain
development setup, not files to copy into the release.

The four previously tracked ZIPs contain 104 entries in total. A limited text scan found no
matches for common credential labels or Windows user paths; one screenshot
reviewed depicts a synthetic test fixture. This is not a complete review of the
images or a guarantee that every historical artifact is free of private data.

An unversioned trial package from public commit `e7e7fea` excludes the four
archives and their four manifests. Its six affected historical documents replace
12 links with an omission notice. Independent comparison verified the remaining
2,847 files against their public Git blobs and the six rewritten documents
against the stated transformation. The shipped-asset check passed, as did a
package-local link check of 179 maintained documents. This is a trial, not the
versioned release; the final package must be rebuilt from its accepted commit.

At the final version/tag cut, build from that exact accepted public commit with
the historical evidence excluded, verify the package's contents and documentation
links as well as its runtime assets, publish its new checksum, and reconcile any
changed sources. Verify that the chosen commit's tree excludes the evidence before
using any source-archive route. This dated snapshot and its checksum do not
automatically qualify a later artifact. Remaining performance, manual/device,
owner and release actions stay in the [acceptance ledger](RELEASE_1_8_ACCEPTANCE.md).

The release builder uses Git and Python 3.8 or newer on the release workstation;
neither is a Layers runtime dependency. Select the reviewed public commit or tag
explicitly and supply a new output path. It refuses to overwrite an existing file:

```sh
python3 scripts/build-release-package.py --commit REVIEWED_COMMIT --output Layers-release.tar
```

The builder emits the source commit, archive SHA-256, excluded evidence paths and
rewritten documentation links as JSON. Run `python3 -m unittest discover -s
tests/release` to check its safety boundaries. Independently inspect the final
archive and verify its assets and documentation; the builder's filename checks
are not a complete privacy review. The source commit must contain the builder,
and a trial package does not replace final version/tag acceptance.

The builder resolves the Git repository root before creating an archive and
refuses an empty result. A nested-checkout rehearsal previously produced an empty
archive without an error; the corrected builder produced the same 2,883-file
candidate and checksum from the nested location as from the repository root.

**Distribution limitation:** Historical evidence has been removed from the current
candidate tree, but remains in older public commits. Before creating a release,
verify the actual published artifacts from every download route, including
automatically generated source archives. This change does not remove old history.

## Before the milestone commit/tag

1. Finish the existing native/browser, security/data and performance matrix.
2. Verify the outgoing source tree excludes private data and generated reports
   while retaining every required runtime asset and license.
3. Complete the documentation review above and rehearse the upgrade/recovery
   instructions on the intended wiki copy.
4. Run required gates on the exact reviewed commit and record its CI result.
5. Have the project owner complete acceptance on the intended wiki. Only the
   owner declares Milestone 1 accepted and its independent release ready.
   Confirm the final 1.8 version/tag at that cut; the complete 2.0 sign-off
   remains separate.
