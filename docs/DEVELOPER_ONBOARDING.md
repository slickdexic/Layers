# Layers Extension Developer Onboarding & Architecture Overview

> **Current guidance — September 6, 2026:** Use [current status](CURRENT_STATUS.md), [API contracts](API.md) and [the testing guide](../wiki/Testing-Guide.md) for the current main branch. Images, slides and PDF pages are equal test targets. Line counts and metrics below are older orientation snapshots, not current release gates.

**Last Updated:** March 2026

## Introduction
This document provides an overview of the Layers extension architecture and onboarding steps for new developers.

## Architecture
- **Backend (PHP):** Handles MediaWiki integration, API endpoints, and database logic. Entry point: `extension.json`.
- **Frontend (JS):** Canvas-based editor for image annotations. Entry: `resources/ext.layers.editor/LayersEditor.js`.
- **Database:** SQL schema in `sql/`, logic in `src/Database/LayersDatabase.php`.

### Key Modules

| Module | Purpose | Lines |
|--------|---------|-------|
| `LayersEditor.js` | Main orchestrator | ~1,888 |
| `CanvasManager.js` | Canvas facade (delegates to controllers) | ~2,110 |
| `LayerPanel.js` | Layer list UI component | ~2,166 |
| `SelectionManager.js` | Selection state management | ~1,467 |
| `ToolManager.js` | Tool state and switching | ~799 |
| `ArrowRenderer.js` | Arrow rendering (curved support) | ~932 |
| `ShapeRenderer.js` | Shape rendering (shared) | ~959 |
| `LayerRenderer.js` | Shared rendering engine | ~999 |
| `TransformController.js` | Resize, rotate, drag operations | ~1,221 |
| `DialogManager.js` | Modal dialogs with ARIA | ~626 |
| `ShadowRenderer.js` | Shadow effect rendering | ~635 |
| `RevisionManager.js` | Revision and named set management | ~500 |
| `EditorBootstrap.js` | Initialization, hooks, cleanup | ~504 |
| `AccessibilityAnnouncer.js` | Screen reader support | ~264 |

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full module dependency graph.

## Getting Started
1. Clone the repo and install dependencies:
   - `composer install`
   - `npm install`
2. Set up MediaWiki and enable the extension in `LocalSettings.php`.
3. Run DB migrations: `php maintenance/update.php` from MediaWiki root.
4. For JS dev: `npm test` for linting, `npm run test:js` for Jest unit tests.
5. For PHP dev: `composer test` for code style.


### Dockerized MediaWiki Environment

- MediaWiki, MySQL, and supporting services run inside Docker. The `extensions`, `LocalSettings.php`, `images`, and `mysql` directories are bind-mounted onto the host (for example `F:/Docker/mediawiki/extensions/Layers`).
- Always run MediaWiki-facing commands (maintenance scripts, PHPUnit, manual testing) inside the container so required PHP extensions and services are available. Example:
   - `docker compose exec mediawiki bash -lc "cd /var/www/html/extensions/Layers && php vendor/bin/phpunit"`
   - `docker compose exec mediawiki php maintenance/update.php`
- The host filesystem copy remains convenient for editing, but the running MediaWiki instance and database only see changes through the container mount, so keep Docker up while developing and testing.


### Windows: `git add` fails with "Permission denied" / "unable to index file"

On some Windows volumes, commits that touch many files fail intermittently:

```
error: unable to write file .git/objects/xx/yyyy…: Permission denied
error: unable to index file 'resources/…'
fatal: adding files failed
```

This is a **git object-creation problem, not an antivirus problem.** Git for
Windows is built with `OBJECT_CREATION_USES_RENAMES`, so a new loose object is
written to a temp file and then *renamed* into `.git/objects`. On some volumes —
reproducibly on an external USB drive here, never on the internal system disk —
that rename intermittently fails. It scales with the number of objects created
by a single git process, so small commits look fine and large ones fail. It also
explains `git stash` appearing broken.

**Fix — tell git to create objects by hardlink instead:**

```
git config core.createObject link
```

Measured on this repo, six interleaved rounds staging 250 new files each:

| `core.createObject` | Failures |
| ------------------- | -------- |
| `link`              | 0 / 6    |
| `rename`            | 5 / 6    |
| unset (default)     | 5 / 6    |

Antivirus is a plausible-sounding cause and was investigated first: disabling
Norton Auto-Protect entirely changed nothing (still 5/5), and path exclusions
changed nothing. Do not spend time there.

**Fallback** — if the failure ever recurs, a retry wrapper is bundled:

```
npm run git:add -- -A
npm run git:add -- path/to/file.js
```

It runs the normal bulk `git add` first and then retries only the requested
paths, for up to six passes while progress continues. The final check repeats
the original invocation to detect persistent Git errors. A failed invocation
with other Git options is returned to the caller so its original semantics
are preserved. The explicit `-A` form still stages all unignored changes.


## Key Conventions

- **i18n:** All user-facing strings must use `mw.message()` or `window.layersMessages.get()`.
- **State:** Managed in the frontend StateManager and saved as JSON via the API.
- **Accessibility:** Use ARIA attributes, support keyboard navigation, announce changes via `window.layersAnnouncer`.
- **ES6:** New code should use ES6 classes (see existing utilities as examples).
- **Testing:** Add Jest tests for new modules (target 90%+ coverage).

## Accessibility

The editor supports keyboard navigation and screen readers:

- **Keyboard shortcuts:** Press `Shift+?` to see all shortcuts
- **Layer panel:** Arrow keys, Home/End, Enter to select, V/L for visibility/lock
- **ARIA live regions:** Tool changes, selections, saves, and errors are announced

See [ACCESSIBILITY.md](./ACCESSIBILITY.md) for full accessibility documentation.


## Slide Mode Development

Slide Mode (v1.5.22+) allows creating standalone graphics without a parent image.

### Key Files

| File | Purpose |
|------|---------|
| `src/Api/ApiLayersInfo.php` | GET slide data (via `slidename` param) |
| `src/Api/ApiLayersSave.php` | POST save slide (via `executeSlideSave()`) |
| `src/SpecialPages/SpecialSlides.php` | Management dashboard |
| `src/SpecialPages/SpecialEditSlide.php` | Direct editor access |
| `resources/ext.layers.slides/SpecialSlides.js` | Special:Slides page UI logic |
| `resources/ext.layers.editor/ui/SlidePropertiesPanel.js` | Canvas size/background UI |

### Creating a Test Slide

```wikitext
{{#Slide: TestDiagram
 | canvas = 800x600
 | background = #f0f0f0
}}
```

### API Testing

```bash
# Get slide info (uses layersinfo with slidename param)
curl "http://localhost/api.php?action=layersinfo&slidename=TestDiagram&format=json"

# Save slide (uses layerssave with slide params, requires CSRF token)
curl -X POST "http://localhost/api.php" \
  -d "action=layerssave" \
  -d "slidename=TestDiagram" \
  -d "canvaswidth=800" \
  -d "canvasheight=600" \
  -d "data=[]" \
  -d "token=YOUR_CSRF_TOKEN"
```

See [SLIDE_MODE.md](./SLIDE_MODE.md) for complete specification and [ARCHITECTURE.md](./ARCHITECTURE.md#slide-mode-architecture) for architecture details.


## Useful Links

- [ARCHITECTURE.md](./ARCHITECTURE.md) - Technical architecture details
- [SLIDE_MODE.md](./SLIDE_MODE.md) - Slide Mode specification
- [ACCESSIBILITY.md](./ACCESSIBILITY.md) - Accessibility guide
- [NAMED_LAYER_SETS.md](./NAMED_LAYER_SETS.md) - Named sets feature
- [MediaWiki Extension Manual](https://www.mediawiki.org/wiki/Manual:Developing_extensions)
- [copilot-instructions.md](../.github/copilot-instructions.md) - Contributor guide

---

For questions, contact the project maintainer.
