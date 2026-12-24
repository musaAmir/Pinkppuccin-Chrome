'use strict';
// Loads the theme in a real Chromium and reads the colors from a picture of the screen.
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const { colors } = require(path.join(ROOT, 'manifest.json')).theme;

// The top of the window: tabs, toolbar and address bar.
function photographTopOfWindow() {
  const image = execFileSync('import', ['-window', 'root', '-crop', '1280x90+0+0', '-depth', '8', 'ppm:-'], {
    maxBuffer: 1e7
  });
  const [header] = /^P6\s+\d+\s+\d+\s+255\s/.exec(image.toString('latin1', 0, 40));
  const pixels = [];
  for (let i = header.length; i + 2 < image.length; i += 3) pixels.push([image[i], image[i + 1], image[i + 2]]);
  return pixels;
}

const countNear = (pixels, color, distance) =>
  pixels.filter((pixel) => Math.hypot(...pixel.map((value, i) => value - color[i])) <= distance).length;

test('Chromium accepts the theme and shows its colors', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: false,
    viewport: null,
    args: [
      `--disable-extensions-except=${ROOT}`,
      `--load-extension=${ROOT}`,
      '--window-position=0,0',
      '--window-size=1280,860'
    ]
  });
  try {
    for (const page of [context.pages()[0], await context.newPage()]) await page.goto('data:text/html,<title>MMMMMMMMMMMM</title>');
    let pixels;
    let common;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      pixels = photographTopOfWindow();
      const counts = new Map();
      for (const pixel of pixels) counts.set(pixel.join(), (counts.get(pixel.join()) ?? 0) + 1);
      common = [...counts].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([color, n]) => `${color} x${n}`);
      if (counts.size > 20) break;
    }

    assert.ok(countNear(pixels, colors.frame, 2) > 5000, `the frame color, saw ${common.join('; ')}`);
    assert.ok(countNear(pixels, colors.toolbar, 2) > 5000, 'the toolbar color');
    assert.ok(countNear(pixels, colors.tab_text, 12) > 20, 'the title of the active tab');
    assert.ok(countNear(pixels, colors.tab_background_text, 12) > 20, 'the title of the inactive tab');
  } finally {
    await context.close();
  }
});
