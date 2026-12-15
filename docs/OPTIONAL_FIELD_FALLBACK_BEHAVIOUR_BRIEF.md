# Optional Cargo inputs after a configuration change

**Approved for M4.4 · December 15 · CARGO-2/3/4, FEAT-9, HIST-6.**
The owner approved the saved-token fallback under charter Rule 1.

## Reproduction on the local synthetic SOP

A template supplies a Cargo reading to the saved token `{{reading}}`.
A second, independent field shows 12 bar. With Cargo installed the
current image shows 12 bar and 51 psi. After disabling Cargo and running
the normal updater, a warm anonymous visit still showed 51 psi. A fresh
parse painted the unexpanded query including its table and filter.
The historical view already shows 12 bar and `{{reading}}`.

## Approved display

| State | Native field | Query-backed token |
| --- | --- | --- |
| Current, Cargo available | 12 bar | 51 psi |
| Cargo disabled, first or repeated read | 12 bar | `{{reading}}` |
| Cargo restored and query again returns 51 psi | 12 bar | 51 psi |
| Historical revision without its own reading | 12 bar | `{{reading}}` |

Keep the same result inline, full size, in Print and in Download.
When a supplied field still contains an unexpanded Cargo query because
Cargo is absent, leave that field's saved token visible. Preserve
explicit blank values, ordinary template parameters, literals, other
fields on the same set, saved layers, editing and all existing actions.
Never write the fallback into a revision. The picker still lists only
eligible page fields. No new controls, messages or required extensions.

Refresh affected Layers parser output on an extension change. Preserve
normal cache hits while the configuration is unchanged. A Cargo gallery
follows the wiki's own fresh parse when Cargo is absent. Layers cannot
render Cargo's gallery independently or change how MediaWiki displays
unknown syntax in ordinary page text. A site changing extensions must
also invalidate any independent HTML or proxy caches.

## Checks before acceptance

Switch Cargo off and back on without editing the SOP. Compare first,
repeat, fresh and historical reads, with and without Page Forms.
Check both gallery orders when available, ordinary native controls,
editor targets, PDF page turns and exports. Confirm no raw query or old
reading in the Layers field map when unavailable. Keep unrelated pages
cached. Test pre-change cached output as well as newly warmed output.
