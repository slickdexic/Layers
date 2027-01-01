# Legacy access and export security follow-up · December 27, 2026

**Baseline:** `10c3b0b3ff8cf2d7024671ed84490c332ae20841`, Layers
2.0.0-alpha.1 and MediaWiki 1.45.3. This continues the [engineering review](FRESH_CODEBASE_REVIEW_2026_12_27.md)
and the [remaining review results](REMAINING_REVIEW_RESULTS_2026_12_27.md).
The [owner-approved export behavior](LEGACY_EXPORT_REAUTHORIZATION_BEHAVIOUR_BRIEF.md)
requires exact delivery admission and regeneration of unverifiable older URLs.

## Security repairs

| Finding and criteria | Implementation |
| --- | --- |
| R27-24 · SEC-2/6, HIST-6, PERF-2 | Ordinary native legacy image/PDF embeds emit an identity, selector and opaque upload witness. Fresh private API requests verify the current source and retrieve the selected saved row from the primary database. Older shared markup is rejected by the current-page parser-cache hook and a historical revision-cache epoch. The reader coalesces identical pending requests while preserving independent per-viewer data, gallery, subset, background, empty-set and existing controls. |
| R27-25 · SEC-2/6, DATA-1/3, FEAT-3d | Generated legacy PDFs carry a versioned private manifest binding the wiki, source identity and exact contributing retained rows, including explicit blank-page positions. Generation resolves rows by ID and validates their identity. Delivery and cache hits recheck source and retained rows, and the delivery stream is opened before the final admission check. Unverifiable old URLs receive the existing generic error and regenerate using the existing action. |
| Export cache privacy · SEC-2/6, OPS-2 | Intermediate composited pages and generated exports use a protected private directory. The cache rejects known public upload/document-root paths and symlink escapes. POSIX storage is owner-restricted. The cache key includes wiki identity. Manifest sidecars participate in cleanup. |
| Opening-source integrity · SEC-2, DATA-1/3, HIST-6 | Cached links carry a witness for the rendered upload. The legacy editor reauthorizes it before opening, includes it in initial, named, revision and PDF page reads, and carries it in Save, Rename and Delete. A source mismatch refuses the operation before editing the replacement. A witness cannot bypass the existing refusal for repeated-hash ambiguous legacy rows. |

The upload witness binds the canonical title, repository, upload timestamp and
source hash. Authorization is evaluated on the server and checked again around
rendering and delivery. This follows [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).
MediaWiki shares parsed HTML across requests, so the design keeps stored layer
payloads in the per-reader authorized response. See the core
[parser-cache model](https://www.mediawiki.org/wiki/Manual:Parser_cache) and
[cache rejection hook](https://www.mediawiki.org/wiki/Manual:Hooks/RejectParserCacheValue).

The two critical security boundaries are shared server output and reuse of a
derived document. The source witness carries identity and the source and title
permission checks remain in force for cached and newly generated assets.

## Qualification scope

The isolated MediaWiki 1.45.3 native test process loads the exact candidate's
extension manifest through its own registry queue. Synthetic uploads use
isolated repository fixtures and native test tables. The maintained 8080
database and uploads are preserved. Controlled browser fixtures exercise the
actual JS viewer, renderers and overlay controls with synthetic private API
responses. They complement the native parser/API admission tests.

- Complete JavaScript replay: 20,291 tests in 374 suites. Coverage is 93.87%
  statements, 87.33% branches, 94.95% functions and 95.11% lines.
- Complete standalone PHPUnit: 1,803 tests and 4,581 assertions. PHP syntax,
  style and executable-permission checks pass. Release packaging safety:
  23 tests.
- The installed MediaWiki 1.45.3 minifier and JavaScript parser accept all
  249 registered JavaScript sources. Grunt completes ESLint, stylelint and
  Banana with the existing five JavaScript warnings. Type, i18n wiring,
  compatibility, architecture, shipped-asset and reviewed growth checks pass.
- A controlled Chromium run with two different short-ID subsets of the same
  source made a single private witnessed request. The two actual canvases
  painted different intended colors and retained their controls. A denied
  refresh made one new request and removed both canvases/viewers. The
  File-page regression also refuses stale and malformed witnessed URLs,
  preserving literal names and existing unwitnessed behavior.
- Native focused export qualification passed 24 tests and 116 assertions
  before the additional protected-parent-directory check. Native focused
  deferred embed, stale editor/Save and historical epoch qualification
  passed 10 tests and 100 assertions. Gallery, PDF metadata, migration names
  and legacy boundary qualification passed 68 tests and 2,098 assertions.
  The combined final replay includes the later permission and metadata cases.
- The broad native replay ran 224 tests and 4,635 assertions. Its sole failure
  was a gallery regression that expected saved Beta and Alpha text inside
  shared parser HTML. The regression is updated to require private reader
  admission, identity-only markup and the same selectors before and after
  page-history migration. Legacy `on` retains recency selection before
  completion; the migrated shortcut retains its exact Default binding. The
  final affected native gallery and deferred security replay passed all
  18 tests and 399 assertions. The correction changed the regression test
  only, and retained all the pre-migration and migrated behavior checks.

## Remaining release gates

Subsequent owner approval and qualification are recorded in the
[draft and PDF follow-up](DRAFT_PDF_QUALIFICATION_FOLLOWUP_2026_12_27.md).

- External reverse-proxy caches need the deployment operator's normal purge on
  upgrade. A previous authorized response may have delivered bytes to the
  reader. Old public files created by a historically misconfigured export
  location require operator review and normal cache cleanup. Arbitrary
  web-server aliases and Windows directory ACLs remain deployment
  responsibilities. The private export location rejects known public
  filesystem paths on new generation and delivery.
- Ordinary inline thumbnails retain MediaWiki's native media rendition. The
  source witness binds the authorized layer request at admission, and supported
  local full-size assets use the private exact-byte route; immutable transformed
  derivatives and foreign repository assets have their existing qualification
  limits. The migration/search property for implicit legacy gallery occurrences
  retains its established inventory semantics. Its presence can indicate an
  existing annotation occurrence, while the displayed private layer payload
  is subject to fresh reader authorization.
- Historical localStorage drafts without upload pins still need the proposed
  source-bound recovery flow and legacy review acceptance. A modern editor's
  opening-source witness prevents accidental publication or mutation on a
  replacement upload. Historical draft bytes lack a verified identity.
- Native PDF reading-order authoring needs complete per-page history, first
  Save, undo/redo, whole-PDF Import and draft-recovery support before enabling
  the control. The remaining touch, assistive-technology and representative
  performance acceptance still applies, as does the existing MediaWiki 1.44
  and Cargo-free release qualification.
