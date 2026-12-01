import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function srgbToLinear(channel) {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function contrastRatio(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test('all Memphis UI foreground/background pairs meet WCAG 2.2 AA (>= 4.5:1)', () => {
  const pairs = [
    ['#111111', '#FFFEF7', 'Ink on paper'],
    ['#111111', '#FFFFFF', 'Ink on white'],
    ['#111111', '#FFCE5C', 'Ink on Memphis yellow'],
    ['#111111', '#86CCCA', 'Ink on Memphis teal'],
    ['#111111', '#4ECDC4', 'Ink on Memphis aqua'],
    ['#111111', '#FF71CE', 'Ink on Memphis pink'],
    ['#111111', '#FF6B6B', 'Ink on Memphis coral'],
    ['#111111', '#FFF3F3', 'Ink on invalid input fill'],
    ['#333333', '#FFFEF7', 'Helper text on paper'],
    ['#555555', '#FFFFFF', 'Placeholder text on white'],
  ];

  for (const [fg, bg, label] of pairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(
      ratio >= 4.5,
      `${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)}:1 is below 4.5:1`
    );
  }
});

test('globals.css defines all required Memphis tokens and reduced-motion guard', () => {
  const css = fs.readFileSync(
    path.resolve('src/app/globals.css'),
    'utf8'
  );

  const requiredTokens = [
    '--memphis-pink: #FF71CE',
    '--memphis-yellow: #FFCE5C',
    '--memphis-teal: #86CCCA',
    '--memphis-periwinkle: #6A7BB4',
    '--memphis-coral: #FF6B6B',
    '--memphis-aqua: #4ECDC4',
    '--memphis-paper: #FFFEF7',
    '--memphis-ink: #111111',
    '--memphis-white: #FFFFFF',
    '--memphis-line: #111111',
  ];

  for (const token of requiredTokens) {
    assert.ok(css.includes(token), `Missing token ${token} in globals.css`);
  }

  assert.ok(
    css.includes('@media (prefers-reduced-motion: reduce)'),
    'Missing prefers-reduced-motion media query in globals.css'
  );
  assert.ok(
    !css.includes('transition: all'),
    'Must not use transition: all in globals.css'
  );
});

test('rendered app HTML contains accessible landmarks and Memphis structure', () => {
  const htmlPath = path.resolve('.next/server/app/index.html');
  assert.ok(fs.existsSync(htmlPath), 'Run next build before running UI HTML check');
  const html = fs.readFileSync(htmlPath, 'utf8');

  assert.ok(html.includes('href="#main-content"'), 'Missing skip-to-main link');
  assert.ok(html.includes('<main id="main-content"'), 'Missing main landmark');
  assert.ok(html.includes('IDEA MACHINE'), 'Missing main page heading');
  assert.ok(html.includes('YouTube Titles'), 'Missing YouTube Titles section');
  assert.ok(html.includes('YouTube Description'), 'Missing YouTube Description section');
  assert.ok(html.includes('Hashtags'), 'Missing Hashtags section');
  assert.ok(html.includes('aria-live="polite"'), 'Missing aria-live status region');
});
