# Accessibility notes

## Automated (done)
axe-core 4.x, dark / light / high-contrast themes, 1280px and 390px, pages: home, journey, journey at last step (quiz open), challenge, incident journey. Remaining reported item: `label-content-name-mismatch` on `.node` (SVG hop buttons). Their names contain all visible text, in order, separated by spaces.

## Manual screen-reader script (NOT yet done: needs a human with NVDA + Firefox/Chrome on Windows, or VoiceOver + Safari on macOS/iOS)
1. Load the page. Expect the h1 "Hop by Hop" on home. Tab: skip link, header buttons, then "Start here".
2. Press Start here. Expect a toast and a journey. Move with Right/Left arrow or the Next/Back buttons. Each step should be announced once from the status region (no double reading of the caption).
3. Open Tools and Probes menus: Enter opens, Escape closes and returns focus to the button; arrows or Tab move through items.
4. Reach the last step. The "Check yourself" panel opens; answer with Enter. Result is announced ("Correct." / "Not quite."). Focus lands on the question after Next.
5. Hover a dotted term with the mouse or Tab to it: the definition is announced (aria-describedby) and Escape closes it.
6. Challenge mode: pick hops; after two wrong picks a coach hint appears; confirm it is announced.
7. Turn on View > Colour-blind safe, then High contrast, and repeat steps 2 and 4.
Record: anything read twice, anything not read, focus lost after closing a menu or the quiz.

## v11 additions

- Depth dial is a three-button group with `aria-pressed`; the scrubber exposes `aria-valuetext` with the chapter name.
- The "What changed" ribbon and the translated caption are live text; the caption carries a `lang` attribute (`te`, `hi`) so screen readers switch voice.
- The completion dialog traps focus, closes on Escape and returns focus to its opener. Confetti is skipped for reduced-motion and lite mode.
- Misconception animations are decorative (`aria-hidden`) with the wrong/right text always present.
- Axe over home, journey, incident, misconception, debug, CIDR and Hindi views in 3 themes x 2 widths: one known item remains (label-content-name-mismatch on map hop nodes, whose label contains all visible text). Not tested with a real screen reader.
