# Layers documentation

Destination: the [project charter](PROJECT_CHARTER.md) defines what Layers 2.0 contains and what must be true to declare it finished.

[December 28 screen-reader and broader performance qualification](SCREEN_READER_PERFORMANCE_QUALIFICATION_2026_12_28.md)
records the native reference workloads, accessibility verification and the
[approved linked-text and folder-confirmation repairs](LINKED_TEXT_AND_FOLDER_CANCEL_BEHAVIOUR_BRIEF_2026_12_28.md).

[December 28 startup and accessibility review](STARTUP_ACCESSIBILITY_REVIEW_2026_12_28.md)
records the server latency and reader/editor keyboard work. The approved
[Presets disclosure](PRESET_DROPDOWN_KEYBOARD_BEHAVIOUR_BRIEF_2026_12_28.md)
and [theme contrast](PRESET_THEME_CONTRAST_BEHAVIOUR_BRIEF_2026_12_28.md)
briefs cover independent preset actions, native dialog decisions and readable
theme transitions.

[December 27 engineering review](FRESH_CODEBASE_REVIEW_2026_12_27.md) and [approved behaviour repairs](FRESH_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md) record the fresh security, data integrity, UX and performance findings.

[Remaining review results](REMAINING_REVIEW_RESULTS_2026_12_27.md) and the
[owner-approved follow-up behaviours](REMAINING_REVIEW_BEHAVIOUR_BRIEF_2026_12_27.md)
cover source-bound legacy access, recovery, renderer optimizations, folder
transfers, reading order and JPEG export.

[Legacy security follow-up](LEGACY_SECURITY_FOLLOWUP_2026_12_27.md) records
the approved retained-export and ordinary cached-embed authorization repairs.

[Source-bound drafts, PDF and release qualification](DRAFT_PDF_QUALIFICATION_FOLLOWUP_2026_12_27.md)
records the [approved legacy recovery behavior](LEGACY_SOURCE_DRAFT_RECOVERY_BEHAVIOUR_BRIEF.md),
native page publication checks, expanded Cargo-free gates and the controlled
accessibility and deferral investigation. See the
[reader-module qualification](READER_MODULE_QUALIFICATION_2026_12_27.md)
for the redundant module repair and measured server response bottleneck.

[Reader viewport and supported-version qualification](READER_VIEWPORT_COMPATIBILITY_2026_12_27.md)
records the [approved viewport and article print behavior](LEGACY_READER_VIEWPORT_BEHAVIOUR_BRIEF.md),
the server performance investigation and the 1.44 compatibility installation.

**Layers 2.0 Beta1 · staging prerelease.** Read the [Beta1 release notes](RELEASE_NOTES_2_0_BETA1.md)
for the qualified native changes, staging upgrade paths and remaining limits.
Layers works without Cargo or Page Forms. Read the [shared report hold](SHARED_REPORT_UPGRADE.md)
before changing an installation that uses shared Layers reports. The
[1.8 checklist](MILESTONE_1_RELEASE_CHECKLIST.md) and
[documentation audit](DOCUMENTATION_1_8_AUDIT.md) cover earlier builds.

## Find the right guide

| Audience/task | Start here |
| --- | --- |
| Understand current behavior and limitations | [Beta1 release notes](RELEASE_NOTES_2_0_BETA1.md) · [Current status](CURRENT_STATUS.md) · [Known limits](KNOWN_ISSUES.md) |
| Install, configure and upgrade | [Installation](../wiki/Installation.md) · [Upgrade and recovery](UPGRADING.md) · [Configuration](../wiki/Configuration-Reference.md) · [Permissions](../wiki/Permissions.md) |
| Create diagrams, presentations and annotations | [Quick start](../wiki/Quick-Start-Guide.md) · [Slides](../wiki/Slide-Mode.md) · [Tools](../wiki/Drawing-Tools.md) |
| Embed content and choose sets | [Wikitext](../wiki/Wikitext-Syntax.md) · [Named sets](../wiki/Named-Layer-Sets.md) |
| Integrate with the current API | [Actions and PDF routes](ACTION_API_INDEX.md) · [API entry point](API.md) · [Native API guide](PAGE_OWNED_API_GUIDE.md) · [Legacy API reference](../wiki/API-Reference.md) |
| Contribute code | [Contributing](../CONTRIBUTING.md) · [Architecture](ARCHITECTURE.md) · [Onboarding](DEVELOPER_ONBOARDING.md) · [Testing](../wiki/Testing-Guide.md) |
| Assign implementation work | [Ordered junior/lead task packets](IMPLEMENTATION_HANDOFF_PLAN.md) · [Junior implementation review](JUNIOR_IMPLEMENTATION_REVIEW.md) · [Product roadmap](../improvement_plan.md) |
| Investigate a defect | [Troubleshooting](../wiki/Troubleshooting.md) · [R6 review](../codebase_review.md) · [Security](../SECURITY.md) |
| Plan revision-controlled visual content | [Current native API guide](PAGE_OWNED_API_GUIDE.md) · [Internal document format](PAGE_OWNED_DOCUMENT_FORMAT.md) · [Dated implementation log](PAGE_OWNED_HISTORY_IMPLEMENTATION.md) · [Dated API design contract](PAGE_OWNED_API_CONTRACT.md) · [Dated admission design](PAGE_OWNED_ADMISSION_DESIGN.md) · [Internal read contract](PAGE_OWNED_READ_CONTRACT.md) · [Private delivery design](PAGE_OWNED_ASSET_DELIVERY_DESIGN.md) · [Historical history/search/Cargo proposal](proposals/CARGO_SEARCH_PAGE_HISTORY.md) |
| Maintain/publish docs | [Maintenance guide](DOCUMENTATION_UPDATE_GUIDE.md) · [Release guide](RELEASE_GUIDE.md) · [Wiki publishing](../wiki/README.md) |
| Review documentation scope | [Inventory](DOCUMENTATION_INVENTORY.md) · [Documentation review](DOCUMENTATION_REVIEW_REPORT.md) |

## Specialized references

[Accessibility](ACCESSIBILITY.md), [CSP](CSP_GUIDE.md), [foreign files](INSTANTCOMMONS_SUPPORT.md), [refactoring](REFACTORING_PLAYBOOK.md), and [branch policy](LTS_BRANCH_STRATEGY.md) describe specific implementation concerns. Design-era documents such as [Slide Mode](SLIDE_MODE.md) explicitly distinguish their original proposal from current user behavior.

## Publication surfaces

- `wiki/` is the maintained source for the separate [GitHub wiki](https://github.com/slickdexic/Layers/wiki).
- [Mediawiki-Extension-Layers.mediawiki](../Mediawiki-Extension-Layers.mediawiki), [LayersGuide.mediawiki](../LayersGuide.mediawiki), and [Mediawiki-layer_sets-table.mediawiki](../Mediawiki-layer_sets-table.mediawiki) are source documents for MediaWiki publication. Editing them does not automatically update mediawiki.org.
- [CHANGELOG.md](../CHANGELOG.md) and [Current status](CURRENT_STATUS.md) have exact wiki mirrors.

## Historical material

[archive/](archive/) contains dated analyses, bug reports and completed design work. Other historical documents carry a notice at the top. Their metrics, file paths and resolved/open labels refer to their original investigation; use the current status and R6 review for present decisions. Historical records are preserved rather than rewritten to appear current.

License notices and the code of conduct are policy/attribution documents, not changing release metrics. Their substance is preserved.
