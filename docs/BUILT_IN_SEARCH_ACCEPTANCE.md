# Built-in search acceptance

Verified November 29, 2026. This advances Milestone 2, SRCH-1, SRCH-2 and
SEC-2 for current page-owned layer text on MediaWiki's built-in database
search. The baseline is Layers v1.8 and its follow-up documentation on
`main` at `7e35dda4`.

## Browser journeys

| Wiki | Image | Slide | PDF page 2 |
| --- | --- | --- | --- |
| MediaWiki 1.44.6, installed Layers v1.8 | Passed | Passed | Passed |
| MediaWiki 1.45.3, maintained checkout | Passed | Passed | Passed |

On the test owner pages, the editor saved unique text on an image, a slide
and PDF page 2. The exact owning page appeared in `Special:Search` and both
native search API modes. `Special:Search` highlighted the layer term in its
snippet. A subsequent editor Save removed the term, and restoring the saved
revision through page history made it searchable again. Ordinary page text
and the independent layer text survived. Exact-revision cleanup cleared the
synthetic layer terms from the current pages and search results. On 1.45.3,
the harness waited for the editor to settle and opened the image and PDF
editors through the existing keyboard-accessible controls.

## Native index and visibility checks

| Native scope | MediaWiki 1.44.6 | MediaWiki 1.45.3 |
| --- | --- | --- |
| Search, migration and rebuild suite | 61 tests, 674 assertions | 61 tests, 691 assertions |
| Final owner lifecycle regression | 2 tests, 206 assertions | 2 tests, 217 assertions |

The isolated suites exercised obsolete-term cleanup, repeatable rebuilds,
ordinary page text, retained migration rows, both PDF member terms, old
revision suppression, the wiki's read permission, and the approved rule
for layer text on a readable page whose source file is suppressed.

The final lifecycle regression checks exact results in `Special:Search` and
both native search API modes, including list counts and continuation. It
checks regular and suppressed page deletion before deferred updates drain,
authorized restoration, and a page move to a new title. The matching
ordinary control stays discoverable. The move preserves the owner page ID
and layer-slot contents.

The 1.44.6 runtime was the installed v1.8 release. Its new test ran from a
temporary test suite against that same runtime. The 1.45.3 runtime was the
maintained working checkout. Both native lanes used isolated MediaWiki test
tables and temporary repositories. The rebuild operated on test data.

## Scope

The [approved migration boundary](RELEASE_1_8_MIGRATED_SEARCH_BOUNDARY.md)
and [visibility policy](SEARCH_SOURCE_VISIBILITY_BEHAVIOUR_BRIEF.md) govern
this result. It covers current page-owned text after migration on built-in
database search. Public legacy shared storage and its 500-page update
fan-out remain separate from this page-owned result. The `File:` search
snippet limitation remains as recorded in the [charter](PROJECT_CHARTER.md).
