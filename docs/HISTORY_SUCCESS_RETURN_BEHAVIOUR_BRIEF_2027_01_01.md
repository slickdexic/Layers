# Confirmed-success Adoption and Copy return navigation

**Owner approved January 1, 2027 UTC. Implement and qualify this exact confirmed-success native return behaviour.**

## Charter criteria and observed defect

HIST-4/5/6/8 and DATA-1 require an editor who confirms a successful native page-owned publication to see the current authorized page, preserve exact historical views, and avoid an unintended repeated submission. UI-10 requires current binding identity.

Public candidate 91df8167, GitHub Actions 53160055479, exact history/Copy job 164618345039, attempted all 28 cases. Twenty-six passed. Both failed cases independently demonstrated a native revalidation returning HTTP 304 while the acknowledged native revision had advanced: repeated inline slide owner page 12 showed revision 48 instead of 49, and direct adoption owner page 8 showed revision 32 instead of 33. The Chromium Document response exposed status 200 at the browser API but CDP responseReceivedExtraInfo recorded wire 304, with no prefetch, service worker or disk-cache flag. An independent authorized HTTP 200 document and Action API each showed the exact newer owner/revision. A fenced, native, private SQLite CLI read confirmed the same page heads, page_touched, MainCacheType=CACHE_NONE and ParserCacheType=CACHE_NONE. Copy and the separate file adoption case passed this run. The original assertions failed and known-head cleanup was retained. The precise If-Modified-Since value was not captured by the prior browser probe; the observed wire 304 is established.

Official MediaWiki 1.44.3 ViewAction (lines 53–78) and 1.47.2 ViewAction (44–69) pass the page's touched timestamp into OutputPage::checkLastModified before generating article content. Both versions compare integer-second page/user/epoch timestamps with If-Modified-Since and return 304 for equality or later client timestamps. The observed stale document is consistent with a native validator collision at one-second precision. Both versions' implementation has the same relevant behavior. An arbitrary Action API edit followed by an ordinary browser navigation is also affected; changing Layers-owned return navigation cannot correct MediaWiki's generic conditional-validation semantics.

Sources:
- https://github.com/wikimedia/mediawiki/blob/1.44.3/includes/actions/ViewAction.php#L53-L78
- https://github.com/wikimedia/mediawiki/blob/1.44.3/includes/Output/OutputPage.php#L890-L975
- https://github.com/wikimedia/mediawiki/blob/1.47.2/includes/Actions/ViewAction.php#L44-L69
- https://github.com/wikimedia/mediawiki/blob/1.47.2/includes/Output/OutputPage.php#L853-L941
- https://www.rfc-editor.org/rfc/rfc9110.html#name-last-modified

## Approved visible behavior

When the registered, same-wiki Adoption or Copy confirmation form successfully creates its native page revision, it redirects to the same authorized owner and default current article view using MediaWiki's Title::getFullURL with one fresh, non-secret random return query marker. The marker gives that first navigation a new HTTP cache key. It carries no permissions, source identifiers, stored content, or historical revision selection. The latest native view and ordinary history/edit controls apply, including when a newer legitimate revision intervened.

Affected routes are only Special:AdoptLayersDrawing (direct shared adoption) and Special:CopyLayersDrawing (direct embed and editor-list Copy confirmations). The existing successful HTMLForm redirect is the sole behavior change. Cancel, validation errors, rejected/stale submissions, confirmation content, labels, native publication, no-retry semantics and owner edit authorization continue via their established routes. Normal reader navigation, explicit oldid, version history, API callers and their cache policy retain existing native behavior.

## Source design

In each validated HTMLForm callback, prepare a fresh 128-bit hexadecimal marker using PHP random_bytes before any publication, retaining it only for the successful return; entropy failure must enter the existing safe failure path before mutation. Following the existing successful callback result, pass the marker as a single query item (proposed key layerspostsave) to the owner's native Title::getFullURL. Preserve the existing HTTP redirect status and active owner. Do not accept or interpret a client-provided marker; native view routing ignores it. The marker is unique on every success, independent of revision ID prediction, and grants no access. It is never used to fetch an older revision.

The native article's canonical link, as enabled by the wiki configuration, still comes from Title::getCanonicalURL; its normal view action omits arbitrary query fields. This is source-confirmed in both pinned OutputPage::getHeadLinksCanonicalURLArray implementations (1.44.3 lines 4533–4572; 1.47.2 lines 4436–4473). Native permalink, history and edit links keep their default destinations. Leave the harmless marker in the successful return URL unless the owner explicitly requests browser URL cleanup; automatic follow-up network navigation would repeat the native conditional-revalidation risk.

This is a targeted HTTP cache-key distinction after an acknowledged write. Do not modify page_touched or HTTP timestamp values, use oldid as a current-page substitute, add global no-cache policy, alter CDN/parser-cache settings, inject browser cache disabling, or use delays. Native ordinary revalidation remains an independently recorded compatibility issue and should be investigated upstream with a minimal core reproducer.

## Qualification

- Native success and failure tests for direct adoption and both Copy selection methods verify exact owner, one newly published native revision, and a distinct correctly shaped marker only on each successful redirect; error/cancel/stale routes retain their original semantics.
- Hosted ordinary browser runs retain the first actual network request, with no pre-emptive cache clearing or retry. Explicitly verify the marker query resolves to the native current article, actual displayed identity matches the current native owner/head, and original binding geometry, pixels, links, revision permissions and known-head cleanup pass. For a concurrent later edit, verify the current-view behavior rather than historical rollback.
- Verify the native canonical link when enabled, only one random marker query, no oldid, no permission effect from arbitrary marker, and no change to cache headers for ordinary current or historical pages.
- The generic explicit repeated-inline navigation remains a distinct conditional validator case. Preserve its original failure and diagnostic if reproduced; do not claim it fixed by the two success redirects.

## Reviewed native implementation and focal qualification

The two existing SpecialPages now prepare the exact owner `Title::getFullURL` with a fresh 128-bit non-secret return marker inside their existing failure-handling scope before invoking native publication. The existing successful HTMLForm callback retains the prepared URL only after the publication returns, and the form's existing success redirect uses that URL. Tests execute the actual native direct Adoption and direct/list Copy forms, check a distinct marker on each successful return, exact owner and publication revision, original GET/cancel/invalid CSRF token/stale behavior, and fault-inject the return-URL construction before a native write. The reviewed four-path isolated overlay of the exact 4b5d0a42 installed base passed 21 native tests and 202 assertions on MediaWiki 1.47.2 with the legacy parser. Full installed candidate and hosted first-document qualification remain separate.

The exact integrated candidate `346eb8c6` is installed on 8080 with verified preservation of the existing saved data and all media. The installed native default-Parsoid focus independently passed all 21 tests and 202 assertions, including the additional mandatory success/fault cases, with exact before/after data, source and runtime identity. All 29 served ResourceLoader script modules passed. The reviewed public equivalent `bcbcad5d` exercises the actual browser first-return qualification in [the current hosted run](https://github.com/slickdexic/Layers/actions/runs/53194806619).

The actual fourteenth hosted history suite passed all 28 cases. The new first-return witness passed eight genuine native form success redirects across Adoption (including the broad three-media journey), direct Copy and editor-list Copy. Every return used the matching HTTP302 Location and actual native owner/current revision, and repeat successful forms in one journey had distinct markers. Exact independent readback passed all 34 synthetic owner pages, including their revision chains, permissions, media and saved slots. The ordinary inline API-edit navigation passed this run as well. The prior intermittent generic MediaWiki conditional-validator behavior remains independently documented.

The next exact-runtime-equivalent hosted run `519b7a87` attempted the same 28 cases with 25 passes. All seven reached approved form-success redirects again passed their first-return marker and current-revision assertions. A later ordinary canonical navigation after the successful image Adoption and two other ordinary native current/history navigations showed preceding revisions, including the separate immediate inline fixture. The full 28-case and eight-marker proof in the preceding run remains valid for the identical runtime. No change to ordinary native cache semantics has been made.
