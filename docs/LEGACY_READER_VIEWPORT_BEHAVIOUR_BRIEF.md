# Viewport loading for witnessed legacy article layer sets

**December 27, 2026 · Owner approved · PERF-6, PERF-2, UI-3/8/10, SEC-2, OPS-4.**
The owner approved the viewport admission behavior and whole-article print
limitation, including retaining the existing exact full-size Print and
Download actions.

## Finding

The secured legacy reader fetches each thumbnail's authorized layer set when the page initializes, irrespective of its location. `ViewerManager.initializeLayerViewers()` enumerates every deferred marker and starts the requests. `LegacyDeferredReader` limits concurrency to five, but drains the entire queue. In a network-blocked Chromium control with actual candidate viewer modules, three of 20 distinct thumbnails were initially visible. Before scrolling, all 20 issued requests and rendered canvases. Each returned 100 synthetic rectangles after a simulated 30 ms server response. Seventeen offscreen requests were unnecessary at that time and failed PERF-6. The first sampled pixel was correct, peak concurrency was five and no task exceeded 50 ms in this synthetic run. The retained local evidence is `tmp/draft-pdf-followup-20261227/deferred-reader-performance.json`.

This proposal concerns legacy article and gallery thumbnails with exact-upload witnesses. Page-owned binding reads, explicit historical IDs and unsupported old inline markup need their own qualification. The witnessed File-page view remains immediate.

## Approved behaviour

- Load a valid witnessed thumbnail when it enters the viewport. One shared viewport observer admits existing and newly inserted thumbnails. Keep the current source, page, selected set, subset, five-request limit and unsettled-request deduplication. Leaving the viewport preserves an admitted viewer. No observer support falls back to the present eager behaviour.
- Keep the original image and its existing link available during loading. A keyboard user can reach the media and can request its controls without first scrolling by mouse. Focus, deliberate interaction and opening a full-size view admit that thumbnail immediately. Preserve the existing authorized Edit layers and View full size controls, `noedit`, named-set creation and the gallery-only restriction. No new control may imply that a private set exists before authorization. Plain cards must stay plain when only an explicitly opted-in gallery card enabled Layers.
- Authorization refusal, malformed markers, changed uploads and requests for removed or replaced DOM nodes must never display stale layers or offer a stale privileged action. Preserve the existing generic failure and missing-set behavior. Permit another explicit attempt after a recoverable failure. Rescans and focus after intersection must not duplicate an admitted or pending read. Modal-close refresh rechecks hydrated viewers and leaves untouched offscreen thumbnails deferred; a later viewing request always uses the current authorized data.
- The existing full-size viewer Print and Download continue to wait for their own exact, authorized media and layer set. On native article `beforeprint`, start all remaining witnessed thumbnails because print may include offscreen figures. Browser-owned print preview cannot reliably wait for asynchronous network work. Native article printing immediately after load may render original media where layer hydration has not completed. Full-size viewer Print remains the reliable annotated-media output. The owner explicitly approved this article-print limitation on December 27, 2026.
- Keep observer/interaction registrations bounded, release removed nodes on content rescans, and avoid storing private payloads across requests or page lifetimes. Old cached inline payload remains inadmissible on witnessed nodes. Do not relax backend permissions, source witnesses, API admission, selectors or explicit historical-ID safeguards.

## Acceptance

Use an actual browser rendering 20 distinct witnessed layer sets with three initially visible. Before interaction, only visible thumbnails are fetched or painted. Scroll, keyboard traversal and deliberate full-size entry start the relevant deferred thumbnail. Repeat the page-content hook during a pending request; verify one request and viewer, pixel fidelity, correct subset/selected name, and a maximum of five active requests. Exercise named missing sets, denied and revoked access (including after refresh), changed source or markup while pending, nested links, removed nodes, gallery-only activation, no observer support and the witnessed File-page fallback. Check both pointer and keyboard operation at desktop and phone widths. Trigger native `beforeprint` to verify pending admission, and the full-size Print workflow to verify authorized output. Re-run the actual PERF-6 article benchmark on the reviewed package; synthetic timing is diagnostic evidence only. Record owner-approved native article print behavior and complete manual and 1.44 compatibility acceptance separately.

Implementation uses a shared asynchronous intersection observer rather than
polling scroll positions. Focus and deliberate reader actions retain
immediate admission. [Intersection Observer API](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API)
· [Browser lazy-loading guidance](https://web.dev/learn/performance/lazy-load-images-and-iframe-elements)
