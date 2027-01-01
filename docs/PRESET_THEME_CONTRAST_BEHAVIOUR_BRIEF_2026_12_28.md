# Presets button theme-transition contrast

December 28, 2026 · UI-3 (WCAG 2.2 AA text contrast)

## Finding

The live dark editor axe check flagged the existing **Presets** control when
switching theme. A separate network-blocked Chromium probe using the shipped
styles measured 15.30:1 in settled light and 12.32:1 in settled dark. During
the theme change, however, the foreground changes immediately while the
background interpolates over 100 ms. Contrast drops to 1.12:1 on entering
dark (1.37:1 at 25 ms) and 1.11:1 on returning to light. Both themes are
readable once the transition completes.

## Proposed behaviour

- Reader experience stays as currently approved.
- The editor retains the same Presets button, label, icon, dropdown,
  placement, actions, keyboard/focus behaviour, and existing theme colours.
- At theme change the button's background and foreground switch together,
  retaining legibility throughout. Its border transition remains. The
  background colour responds immediately to hover as well.
- The only removed effect is the 100 ms interpolation of this one button's
  background colour. All existing editor controls remain available.
- No wording changes.

Qualify the actual shipped styles through both theme transitions and settled
light/dark axe checks, with a minimum text contrast ratio of 4.5:1 under
[WCAG 2.2 SC 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). Review
the editor screens and repeat the installed check. The saved content and
editor state remain protected.

**Approval:** December 28, 2026. The owner approved the immediate theme
contrast correction as described above.

## Corrected source evidence

The trigger's background now switches immediately and its border keeps the
100 ms transition. A network-blocked Chromium replay of the corrected editor
CSS measured 12.32:1 on entering night mode, on the next frame, at 25 ms and
after settling. Returning to light measured 15.30:1 immediately and after
settling. All measured frames exceed the 4.5:1 text requirement. The settled
night trigger reported zero color-contrast axe violations. The independent
open-dropdown light and RTL night audits also reported zero scoped axe
violations. Private before/after evidence is retained in
`tmp/startup-accessibility-20261228/editor/preset-contrast-result.json` and
`preset-contrast-after.json`. Actual installed theme replay and manual visual
review remain separate qualification steps.
