#!/usr/bin/env node
// Records one explainer as a reader sees it: an MP4 and a screenshot of the first frame.
// Usage: node record.mjs <slug> <explainer> <width> <out-name> <step>...
// Steps run in order: "press:LABEL", "wait:MS", "slide:VALUE".
// Needs a running site. BASE_URL defaults to http://localhost:4321. Needs ffmpeg.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [slug, name, widthArg, outName, ...steps] = process.argv.slice(2);
if (!steps.length) {
  console.error('usage: record.mjs <slug> <explainer> <width> <out-name> <step>...');
  process.exit(1);
}

const base = process.env.BASE_URL ?? 'http://localhost:4321';
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'runs');
mkdirSync(out, { recursive: true });

// A frame of the real width, drawn at double size. Playwright records CSS pixels only,
// so a device scale factor would not make the video sharper.
const SCALE = 2;
const width = Number(widthArg);
const height = 932;
const size = { width: width * SCALE, height: height * SCALE };
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: size, recordVideo: { dir: out, size } });
const page = await context.newPage();
const started = Date.now();
await page.setContent(
  `<body style="margin:0;overflow:hidden"><iframe src="${base}/entries/${slug}/" style="border:0;width:${width}px;height:${height}px;transform:scale(${SCALE});transform-origin:0 0"></iframe>`
);

const figure = page.frameLocator('iframe').locator(`[data-explainer="${name}"][data-ready]`);
await figure.waitFor();
await figure.evaluate(() => document.fonts.ready);
await figure.evaluate((el) => {
  window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 24);
  // A mark where the pointer goes down. A video shows no cursor.
  document.addEventListener('pointerdown', ({ clientX, clientY }) => {
    const mark = document.createElement('div');
    mark.style.cssText = `position:fixed;left:${clientX - 16}px;top:${clientY - 16}px;width:32px;height:32px;border:2px solid #e4e2ea;pointer-events:none;z-index:9`;
    document.body.append(mark);
    setTimeout(() => mark.remove(), 350);
  });
});
await page.waitForTimeout(500);
const box = await figure.boundingBox();
await figure.screenshot({ path: join(out, `${outName}.png`) });
const from = (Date.now() - started) / 1000;

for (const step of steps) {
  const [kind, value] = [step.slice(0, step.indexOf(':')), step.slice(step.indexOf(':') + 1)];
  if (kind === 'press') await figure.getByRole('button', { name: value, exact: true }).click();
  else if (kind === 'wait') await page.waitForTimeout(Number(value));
  else if (kind === 'slide') await figure.getByRole('slider').fill(value);
  else throw new Error(`unknown step "${step}"`);
}

const video = page.video();
await context.close();
await browser.close();

// The figure alone, H.264, so it plays in a pull request and on a phone.
const cropHeight = Math.min(size.height, Math.ceil((box.height + 48 * SCALE) / 2) * 2);
const raw = await video.path();
execFileSync('ffmpeg', [
  '-v', 'error', '-y', '-ss', String(from), '-i', raw,
  '-vf', `crop=iw:${cropHeight}:0:0,fps=30`,
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart',
  join(out, `${outName}.mp4`),
]);
rmSync(raw);
console.log(join(out, `${outName}.mp4`));
