# Shipped asset and notice audit

## December 31 candidate security review

**SEC-6/7, OPS-3.** The [native expansion and beta readiness qualification](V2_BETA_READINESS_AND_SECURITY_2026_12_31.md) records the fresh shipped-asset inventory, current public advisory review, production and development dependency checks and compatible high-severity lockfile corrections. Pinned PDF.js 4.10.38 is a production dependency. All 273 ResourceLoader references, 106 fonts, 1,385 symbols and 2,817 emoji passed the shipped verifier. The corrected npm high/critical gate and official Composer advisory checks passed. Eight moderate development dependency entries remain documented for compatible upstream toolchain updates. All shipped asset bytes are unchanged.

## December 30 independent SEC-7 review

The shipped PDF.js API, worker and package lock still identify 4.10.38.
Mozilla's published [CVE-2024-4367](https://github.com/mozilla/pdf.js/security/advisories/GHSA-wgrm-67xf-hhpq)
affects versions through 4.1.392; the [CVE-2026-16633](https://github.com/advisories/GHSA-hq66-cqwq-w95j)
advisory affects versions from 5.6.83 through versions before 6.2.108. Neither
range includes 4.10.38. The renderer disables evaluation for untrusted PDFs.
The [current upstream release](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438)
is 6.5.438; a separately qualified major upgrade remains appropriate.

The asset guard checks 269 ResourceLoader references, 106 WOFF2 files, 1,385
symbols, 2,817 emoji, notices and locked PDF.js hashes. The fresh review decoded
all font tables with checksums and examined the original SVGs and emoji data.
The font catalog lacks immutable upstream revision references per file, and
the emoji NOTICE records the missing original import revision. These remain
provenance limitations. Browser and operating-system font-parser advisories
are distinct from issues in the passive bundled font binaries.

The prior API bundle reproduced only at the original build location because
webpack substituted the absolute checkout file URL in two Node-only
createRequire arguments. The vendor configuration now uses the CommonJS
runtime filename, leaving all other API bytes identical and the worker and
license byte-exact. The package guard and bundle test check for build file
URLs. The exact lock is 4.10.38 and its npm entry is already a regular
dependency so the runtime-only audit covers it. Installed browser PDF and
worker-fallback qualification plus the final exact-candidate audit remain
release gates.

## December 27 independent review

**SEC-6/7, OPS-3.** The exact integration lockfile audit found zero runtime
vulnerabilities and 16 moderate development-tool entries, with zero high or
critical entries. The three `glob`/`minimatch` advisories match the earlier
review. An independent Packagist and Composer Semver check covered 66 local
Composer development packages and nine advisory ranges with zero matches.
The asset guard verified 265 ResourceLoader file references, 106 fonts, 1,385
symbols, 2,817 emoji and pinned PDF.js. See the [fresh review](FRESH_CODEBASE_REVIEW_2026_12_27.md#dependency-and-operational-review).

Recorded October 25, 2026 for Milestone 1 / OPS-2 / OPS-3 and SEC-7 inventory.
Baseline: public source `dea0aba`; application runtime and artwork remain
unchanged. This closes the package's asset-presence and notice review; it does
not constitute the full release security review or owner acceptance.

| Component | Bounded result |
| --- | --- |
| ResourceLoader | All 222 registered local file references and relative stylesheet assets resolve within the package. |
| Fonts | All 106 WOFF2 files remain byte-exact; their 32 family copyright records are included. 102 files use OFL-1.1; four Ubuntu files use UFL-1.0. Full license texts ship beside them. |
| Symbols | All 1,385 raw SVGs and all 1,385 unique indexed/rendered shapes remain. All matching Commons file descriptions were checked. The eleven attribution-bearing sources match after the existing sanitizer, including M002's historical source. Credits and applicable GPL/CC terms accompany the raw and embedded copies. |
| Emoji | All 2,817 indexed SVGs resolve through 19 unchanged category shards. The Apache SVG notice and regional-flag notice are included; the font's OFL is not substituted for the image notice. Original import revision is unrecorded, as disclosed in the inventory. |
| pdf.js | Locked version 4.10.38: API bundle reproduces exactly, worker and license match upstream package bytes. Bundle/version/hash checks run without rebuilding or downloading code. |

The corrected [attribution index](../THIRD_PARTY_LICENSES.md) links individual
copyrights and legal texts. The [file/hash catalog](../resources/asset-licenses.json)
records source-license claims and distinguishes exact source comparison from
filename/metadata provenance. It is not a warranty of copyright status in every
jurisdiction. Source/reference links and change notices are retained; the
software license and product interface are unchanged.

## Current candidate refresh

The `e9ecad5` candidate's successful exact-commit CI runs the same package guard
with **223 ResourceLoader file references**. The additional reference is the
approved viewer's `ViewerPanController.js`, extension code rather than a new
third-party dependency. Its four decorative direction icons are inline SVG
control geometry; the external font, symbol, emoji and pdf.js inventory stays
unchanged. The earlier 222-reference review above remains a dated record.

This carries the inventory forward without repeating unchanged artwork/source
reviews or treating it as a complete security audit. Recheck advisories at the
release cut as described below.

The subsequently approved bounded-toolbar implementation adds
`ViewerToolbarController.js`, bringing the checked registration count to **224**.
It adds extension UI code and small inline direction cues, with no new third-party
dependency or external artwork. The same package guard checks this candidate;
the dated inventory and source/notice review above remain intact.

The October 27 early-read scheduling change adds one first-party JavaScript
file, `PageOwnedInlineRead.js`, and its ResourceLoader registration. The package
guard now checks 225 registered references. The 106 font files, 1,385 shape
symbols, 2,817 emoji, notices and pinned pdf.js files remain unchanged. This
introduces no new third-party asset or runtime dependency; the earlier dated
inventory remains evidence of its own checkpoint.

## Repeatable package guard

```sh
npm run check:assets
```

This read-only development check is also included in `npm test`. It verifies
registered files, CSS assets, font/SVG inventory, indexed shape/emoji coverage,
notice/license hashes and the pinned pdf.js files/version. It requires Node.js
for development checks, not as a Layers runtime dependency. `--root path` checks
an extracted artifact using the same guard. No wiki connection is needed.

On an asset update, retain source URLs/revisions and copyright notices, review
the actual license, regenerate affected data with the existing generators and
update the catalog deliberately. Do not refresh hashes to conceal an unexplained
change. Keep required fonts, artwork, workers and licenses in release archives.

## Security scope

The GitHub global advisory API was queried for `pdfjs-dist@4.10.38` on this date;
it returned no published affected-version matches. This explicitly includes the
vendored runtime library even though its npm entry is a development dependency.
[Affected-version query](https://api.github.com/advisories?ecosystem=npm&affects=pdfjs-dist%404.10.38&per_page=100).
That result is time-bound and does not establish absence of unknown issues or
complete SEC-6/SEC-7 qualification. Recheck advisories at the release cut.

The October 26 [candidate security review](PAGE_HISTORY_SECURITY_REVIEW.md)
repeats the exact-version pdf.js query with no affected matches and preserves
all shipped assets. It separately patches the documentation generator's
Handlebars dependency from 4.7.9 to 4.7.10, resolving its critical advisories.
The follow-up compatible development-tool updates resolve the remaining 21
warnings; the full locked npm audit now reports zero vulnerabilities. Grunt's
direct pin moves to 1.6.3, while other declared ranges and the pdf.js/Handlebars
entries stay unchanged. No runtime assets are rebuilt. A runtime-only audit is
not used to dismiss the vendored PDF library or the build toolchain.

The retained native/browser/security results remain in the
[1.8 acceptance ledger](RELEASE_1_8_ACCEPTANCE.md). Missing supported-scope
acceptance, intended-wiki upgrade/restore, final artifact/version/tag and owner
sign-off remain separate release actions. No later milestone feature is added.

Copied license texts normalize trailing spaces and terminal blank lines only;
all non-whitespace characters are preserved.

## December 16, 2026 development tooling review

**SEC-6, SEC-7 and OPS-3.** On [2136a80f](https://github.com/slickdexic/Layers/commit/2136a80f75e5fa2a37121db6947c83b4d4e2f5d0),
npm reported 34 affected package entries across the complete lockfile.
The production subset was clear. We checked the public lockfile against
[OSV data](https://google.github.io/osv.dev/data/) and repeated both npm
audits on the candidate. Counts below are npm package entries, including
packages affected through their dependencies.

| Scope | Critical | High | Moderate |
| --- | ---: | ---: | ---: |
| Baseline with development tools | 1 | 1 | 32 |
| Updated with development tools | 0 | 0 | 30 |
| Updated production subset | 0 | 0 | 0 |

The critical [Windows process invocation](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)
finding affected `cross-spawn` 7.0.6 in the development tools.
The high [WebSocket resource limit](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)
finding affected `ws` 8.22.0 through jsdom. The lock now selects 7.1.2 and
8.23.3 respectively. It also updates `terser` to 5.51.4 and all three
`semver` lines to 5.7.3, 6.3.2 and 7.8.6. Only versions, download URLs
and integrity hashes changed on 18 development entries. The manifest,
all 13 non-development entries, vendored PDF files and wiki runtime
remain identical. No change to Cargo or Page Forms is needed.

### Remaining moderate findings

Four advisories account for the remaining 30 entries. The affected
tools match paths and test files during development. Run them on
reviewed sources in a controlled checkout. Keep user uploads and
user-supplied path patterns out of build and test inputs.

- `glob` 7.1.7 and 10.5.0 are used through Grunt, coverage and Jest.
  Review [absolute ignore paths](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g)
  and [cancellation](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4).
  Version 14.0.6 includes both fixes.
- `minimatch` 9.0.9 is used through the TypeScript lint parser and
  `glob`. Review [pattern expansion](https://github.com/advisories/GHSA-g3hv-75wg-m249)
  and [literal escaping](https://github.com/advisories/GHSA-c859-jr93-m5j4).
  Covering both requires at least 11.0.8.

The installed parents constrain those major versions. Separate trials of Jest
30.5.2 and the standard `npm audit fix` both left 30 moderate entries
and introduced another affected `glob` line. npm also suggested forcing
a downgrade of Grunt to 0.3.17. We kept the targeted updates. Revisit with compatible parent releases or
backports. Check discovery, lint, coverage and package contents before
adopting any change. Do not override incompatible major versions to
reduce the count.

### Recheck at the release cut

1. In a clean source checkout, run `npm ci --ignore-scripts --no-audit`
   and `npm ls --all`. Run `npm audit --omit=dev --audit-level=high`
   and `npm audit --include=dev --audit-level=high`. Inspect the full
   output even on success. The latter now writes to both the build log
   and job summary. A high or critical finding or a failed audit breaks
   the job. Investigate registry failures separately.
2. Compare the production entries to the last reviewed lockfile. Run
   `npm test` and `node scripts/verify-shipped-assets.js`. This pass
   checked 238 ResourceLoader references, 106 fonts, 1,385 symbols,
   2,817 emoji, notices and the vendored PDF library.
3. Repeat both hosted workflows on the exact candidate. Record any
   changed findings and the release decision. Dependency checks alone
   leave the full SEC-6 review and owner acceptance open.
