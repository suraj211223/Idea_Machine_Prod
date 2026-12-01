# frontend.md — Idea Machine Visual Design Specification

This file is the **source of truth for the frontend's visual design**. Apply it to the existing Idea Machine interface without changing the product's layout, content, information hierarchy, controls, interactions, routes, API contracts, or functionality.

## 1. Design Direction: Memphis Design

Use a playful, postmodern Memphis-inspired visual language influenced by the 1980s Memphis Group:

- Bold geometric forms, irregular shapes, dots, stripes, squiggles, and simple abstract patterns.
- Confident blocks of color with deliberate, lively contrast.
- Thick black outlines and hard, offset shadows instead of soft, blurred elevation.
- Occasional small rotations and asymmetry to create energy, while keeping the reading flow and controls stable.
- A warm off-white paper-like canvas that keeps the interface readable.
- Overall feel: creative, optimistic, youthful, expressive, and polished—not chaotic or childish.

The visual style is a skin for the existing product. Do not introduce new product sections or features to justify the aesthetic.

## 2. Color System

Define these colors as CSS custom properties and reuse them consistently:

```css
:root {
  --memphis-pink: #FF71CE;
  --memphis-yellow: #FFCE5C;
  --memphis-teal: #86CCCA;
  --memphis-periwinkle: #6A7BB4;
  --memphis-coral: #FF6B6B;
  --memphis-aqua: #4ECDC4;
  --memphis-paper: #FFFEF7;

  --memphis-ink: #111111;
  --memphis-white: #FFFFFF;
  --memphis-line: #111111;
}
```

Usage guidance:

- Use `--memphis-paper` as the main page background.
- Use `--memphis-ink` for body text, labels, headings, and icons when placed on light palette colors.
- Use pink, yellow, teal, periwinkle, coral, and aqua for cards, badges, borders, decorative shapes, and large display areas.
- Use black outlines to define cards, buttons, fields, and key interactive surfaces.
- Do not use bright palette colors as small text on a light background. Preserve the palette for surfaces and accents; use dark text for legibility.
- Check actual foreground/background pairs against WCAG AA. Normal text needs at least 4.5:1 contrast; large text needs at least 3:1. Do not assume a color pair passes—verify it.
- Avoid making every element a different color. Use a consistent, restrained rotation of the palette so the page remains scannable.

## 3. Typography

- Prefer `Futura`, then `Jost`, `League Spartan`, and `Avenir Next`, with a generic sans-serif fallback.
- Use a bold, geometric display face for headings and a highly readable sans-serif for body copy and form labels.
- Main headings may be uppercase, heavy-weight, and tightly line-spaced. Keep long explanatory text in normal sentence case.
- Maintain clear type hierarchy and comfortable line lengths.
- Do not sacrifice readability for novelty. Avoid overly condensed or decorative fonts for input labels, helper text, generated descriptions, or error messages.
- If loading a web font, use a reliable font-loading method already compatible with the project and provide sensible fallbacks.

## 4. Backgrounds and Patterns

The default page canvas should resemble warm printed paper with a subtle confetti-dot pattern. A suitable CSS treatment is:

```css
body {
  background-color: var(--memphis-paper);
  background-image: radial-gradient(var(--memphis-periwinkle) 1.5px, transparent 1.5px);
  background-size: 32px 32px;
  color: var(--memphis-ink);
  font-family: "Futura", "Jost", "League Spartan", "Avenir Next", sans-serif;
}
```

Pattern rules:

- Keep background patterns low-density and visually subordinate to content.
- Use repeating dots, diagonal stripes, checker fragments, small zigzags, and simple squiggles as accents.
- Patterns may appear in decorative panels, card corners, section backplates, or small background zones.
- Never place busy patterns directly behind dense body text or generated copy.
- Decorative layers must not intercept clicks; use `pointer-events: none` where appropriate.
- Ensure patterns do not create horizontal overflow or obscure focus indicators.

## 5. Surfaces, Cards, and Borders

Use clearly defined surfaces with a crafted, tactile quality:

- Use strong black borders, typically 2–4px depending on component size.
- Use hard offset shadows, e.g. `6px 6px 0 var(--memphis-ink)` or `8px 8px 0 var(--memphis-ink)`.
- Use larger offsets only for prominent hero or primary panels; avoid making every card visually heavy.
- Use moderate corner radii or slightly squared corners. Avoid generic, overly rounded SaaS cards.
- Use rotation sparingly: a prominent visual card may rotate by approximately `-1deg` or `1deg`; interactive form controls and text-heavy result panels should remain straight for readability.
- Do not use CSS selectors such as `:nth-child()` as the only way to assign meaningful component colors. Prefer explicit component classes or variants.
- Ensure shadows and transforms do not clip content or overlap adjacent controls.

Suggested surface pattern:

```css
.memphis-card {
  border: 3px solid var(--memphis-ink);
  background: var(--memphis-yellow);
  box-shadow: 8px 8px 0 var(--memphis-ink);
}

.memphis-card--teal {
  background: var(--memphis-teal);
}
```

## 6. Buttons and Interactive Controls

Buttons should feel bold and tactile while remaining easy to use:

- Primary actions may use Memphis pink or yellow with dark text, a thick dark outline, and a hard offset shadow.
- Secondary actions may use teal, aqua, periwinkle, or a neutral paper surface. Maintain clear visual priority.
- Use concise, action-oriented labels. Keep existing labels and behavior unchanged unless the existing implementation already defines otherwise.
- Provide clear hover, pressed, disabled, loading, and keyboard-focus states.
- Use a short press animation that moves the control toward its shadow; avoid springy or long animations.
- Never communicate state using color alone.

Example styling:

```css
.memphis-button {
  border: 3px solid var(--memphis-ink);
  background: var(--memphis-pink);
  color: var(--memphis-ink);
  font-weight: 800;
  box-shadow: 6px 6px 0 var(--memphis-periwinkle);
  transition: transform 100ms ease, box-shadow 100ms ease;
}

.memphis-button:active {
  transform: translate(3px, 3px);
  box-shadow: 3px 3px 0 var(--memphis-periwinkle);
}

.memphis-button:focus-visible {
  outline: 3px dashed var(--memphis-ink);
  outline-offset: 5px;
}
```

Form fields should remain straightforward and highly legible. Use a light/paper fill, dark text, a thick dark border, and a clear focus treatment. Do not rotate inputs or textareas.

## 7. Decorative Geometry

Use decorative elements as supporting visual accents, not as content:

- Triangles, circles, semicircles, arches, squiggles, zigzags, checker patterns, and stripe blocks.
- Use `clip-path` for simple triangles or polygon shapes when supported, with a graceful fallback if needed.
- Decorative elements may sit around the page title, behind a hero region, or at the edges of a card.
- Keep them away from text, controls, and generated results.
- Hide or simplify nonessential decoration on narrow screens when space is limited.
- Use CSS or lightweight inline SVG for simple geometry; do not add a large decorative-image dependency.
- Mark purely decorative SVGs with `aria-hidden="true"` and ensure they are not focusable.

Example triangle:

```css
.memphis-triangle {
  width: 64px;
  height: 56px;
  background: var(--memphis-aqua);
  clip-path: polygon(50% 0, 100% 100%, 0 100%);
}
```

## 8. Applying the Style to Idea Machine

Apply the visual language to the existing interface and preserve its current component structure and content:

- **Page canvas:** warm paper background with subtle dots.
- **Existing page heading:** bold uppercase display typography; add small geometric accents only where they do not compete with the heading.
- **Existing input area:** clear, high-contrast paper surface with dark borders. Keep fields, labels, helper text, and validation messages easy to read.
- **Existing generate action:** make the primary action visually prominent using a palette fill, dark outline, and hard offset shadow.
- **Existing result sections:** distinguish the YouTube Titles, YouTube Description, and Hashtags sections using a small, consistent palette rotation. Keep generated copy on quiet, light surfaces with dark text.
- **Existing copy controls:** retain their current labels and behavior; provide visible hover, focus, pressed, and copied states.
- **Existing loading, empty, validation, success, and error states:** style them consistently without changing their meaning or behavior. Do not use color as the only status indicator.

Do not add a dashboard, navigation, history, filters, tabs, settings, model selector, publishing tools, or any other feature not already present in the product.

## 9. Motion and Reduced Motion

- Use motion sparingly: brief button presses, subtle card entrance, and small decorative movement are sufficient.
- Avoid continuous animation, flashing, parallax, or large movement that distracts from writing and reading.
- Respect the operating system preference:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

- Do not make information or state changes dependent on animation.

## 10. Accessibility and Responsive Behavior

Accessibility is mandatory and takes precedence over decorative styling:

- Meet WCAG 2.2 AA contrast requirements for text and meaningful UI boundaries where applicable.
- Use semantic headings, labels, buttons, inputs, and status messages.
- Every icon-only control must have an accessible name via `aria-label` or an equivalent accessible label.
- Keep keyboard navigation logical and all interactive elements reachable.
- Preserve a highly visible `:focus-visible` indicator; decorative shapes and shadows must not cover it.
- Associate validation and error messages with the relevant field; announce asynchronous status updates appropriately.
- Do not convey error, success, loading, or copied state by color alone.
- Support narrow mobile viewports without horizontal scrolling. Reflow columns and reduce or hide decorative geometry rather than shrinking text or controls excessively.
- Keep touch targets comfortably sized and spaced.
- Do not use rotation or animation in ways that make content difficult to read or operate.

## 11. Implementation Guidance

- Inspect the existing frontend and component library before making visual changes.
- Prefer existing components and Tailwind utilities; create reusable Memphis variants or CSS classes rather than duplicating styles.
- Centralize palette values as CSS variables or design tokens.
- Keep design tokens and styling in the existing global stylesheet/theme setup where practical.
- Avoid long structural selectors; apply explicit classes to the relevant components.
- Do not add dependencies solely to draw simple geometric shapes or patterns.
- Do not alter API calls, data models, state management, validation rules, labels, content, routes, or business logic while applying this design.
- Verify the page at desktop and mobile widths, with keyboard navigation, visible focus, and reduced-motion enabled.
- If a design reference conflicts with contrast or usability, preserve the Memphis aesthetic through backgrounds, borders, large display surfaces, and decoration while choosing accessible foreground text and control treatments.

## 12. Visual Acceptance Checklist

Before considering the frontend complete, verify:

- [ ] Warm paper canvas and subtle Memphis dot pattern are present.
- [ ] The specified palette is used consistently through reusable tokens.
- [ ] Typography is bold and geometric for headings, while body and generated copy remain readable.
- [ ] Cards and primary actions use bold borders and hard offset shadows appropriately.
- [ ] Geometric accents, stripes, dots, or squiggles are present but do not interfere with content.
- [ ] Existing layout, wording, content, controls, and behavior are unchanged.
- [ ] YouTube Titles, YouTube Description, and Hashtags remain easy to distinguish and read.
- [ ] WCAG AA text contrast has been checked for actual color combinations.
- [ ] All controls have clear hover, disabled, pressed, and keyboard-focus states as applicable.
- [ ] Every icon-only control has an accessible name.
- [ ] `prefers-reduced-motion` is respected.
- [ ] Mobile layouts have no horizontal overflow and remain usable.
