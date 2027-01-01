# Reader module qualification · December 27, 2026

PERF-1/2, UI-10, SEC-2, OPS-4. The guarded read-only native reader benchmark on the maintained MediaWiki 1.45.3 site used the existing 100-layer synthetic image fixture (page 282, revision 2987) with integration build `0eb41b92c6364d2f3e9944c4970e1113d5d440f5`. All six fresh browser contexts rendered the expected pixel and reported no request or page errors. The scored image-to-layer paint intervals were **7,980.9, 7,837.8, 8,807.7, 8,624.9 and 8,763.1 ms**, each above the 300 ms target. The first independent run also missed the target. This is the maintained Windows-backed development wiki, outside the charter's local-disk reference qualification environment.

The replay recorded 11 resources per sample. The median startup ResourceLoader request took 5,681.9 ms, the combined module request took 2,415.5 ms, and the single authorized `layersread` request took 710.6 ms. Median waits to first byte were 5,680.8, 2,397.8 and 710.2 ms respectively. The image rendition request took 25.6–32.3 ms. The browser reached the correct pixel 9–17 ms after that rendition completed. The critical path is dominated by server response wait, including MediaWiki startup. The local JSON report retains all timing samples.

The combined module request unnecessarily included `ext.layers` and `ext.layers.modal` on an owner-page reader. The candidate now reserves broad registration for the shared legacy path before migration and the explicit legacy ID path afterwards. An owner-only page uses the existing `ext.layers.history` dependencies, which include the full-size viewer and overlay. File pages, actual legacy markup and explicit legacy requests retain their module. The page-owned reader keeps its Layers configuration. The public legacy selectors, layer authorization, viewer actions and missing named-set creation are preserved.

The current-parser cache rejection targets only an old migrated entry containing both modules with no detectable legacy markers. The existing security cache epoch remains unchanged. Affected entries are reparsed once when next read. Genuine mixed-reader entries and unrelated pages remain eligible for cache reuse. Old historical revision-output entries may retain the extra module until normal expiration. This avoids a broad cache purge. The static unminified JavaScript payload of the two redundant modules is 154,774 bytes, about 36 KB gzipped before ResourceLoader processing. The actual minified transfer savings and reader timing still require measurement on the installed exact candidate. Removing redundant code cannot by itself resolve the observed server startup delay.

The final Cargo-free native qualification confirms all 97 mandatory cases,
including the new owner-only, pure and mixed module registration, legacy
media-link flags, exact historical row and preserved JS configuration checks.
The affected native classes passed 179 cases with 12 expected Cargo skips.
All 49 affected gallery and named-selection cases pass with Cargo enabled
(1,675 assertions). The current parser cache test proves old owner-only
entries are rejected once, and genuine mixed-reader entries are retained.
