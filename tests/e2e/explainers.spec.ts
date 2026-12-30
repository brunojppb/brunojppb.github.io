import fs from 'node:fs';
import { test, expect, type Locator, type Page } from '@playwright/test';

const POSTS_DIR = 'src/content/posts';

/** Every explainer on the site, so a new one gets these checks without a change here. */
const EXPLAINERS = fs.readdirSync(POSTS_DIR).flatMap((file) =>
  [...fs.readFileSync(`${POSTS_DIR}/${file}`, 'utf8').matchAll(/<figure data-explainer="([^"]+)"/g)].map(
    ([, name]) => ({ slug: file.replace(/\.md$/, ''), name })
  )
);

async function open(page: Page, slug: string, name: string): Promise<Locator> {
  await page.goto(`/entries/${slug}/`);
  await page.evaluate(() => document.fonts.ready);
  const figure = page.locator(`[data-explainer="${name}"]`);
  await expect(figure).toHaveAttribute('data-ready', '');
  await figure.scrollIntoViewIfNeeded();
  return figure;
}

/** Properties of every animation a reader can see now. The reduced-motion rule in theme.css makes 0.001ms ones. */
const animated = (figure: Locator): Promise<string[]> =>
  figure.evaluate((el) =>
    el
      .getAnimations({ subtree: true })
      .filter((a) => Number(a.effect!.getTiming().duration) >= 1)
      .flatMap((a) => (a.effect as KeyframeEffect).getKeyframes())
      .flatMap((k) => Object.keys(k))
      .filter((key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key))
  );

/** Position of every control inside its figure. One decimal hides float noise from scrolling. */
const controlBoxes = (figure: Locator) =>
  figure.evaluate((el) => {
    const top = el.getBoundingClientRect().top;
    return [...el.querySelectorAll('button, input')].map((c) => {
      const box = c.getBoundingClientRect();
      return [box.x, box.y - top, box.width, box.height].map((n) => n.toFixed(1)).join(' ');
    });
  });

for (const { slug, name } of EXPLAINERS) {
  test.describe(`${slug}: ${name}`, () => {
    test('is still until the reader acts', async ({ page }) => {
      const figure = await open(page, slug, name);
      const count = await figure.evaluate((el) => el.getAnimations({ subtree: true }).length);
      expect(count).toBe(0);
    });

    test('animates only transform and opacity, and never moves a control', async ({ page }) => {
      const figure = await open(page, slug, name);
      const before = await controlBoxes(figure);
      for (const box of before) expect(Number(box.split(' ')[3])).toBeGreaterThanOrEqual(44);
      for (const button of await figure.getByRole('button').all()) {
        await button.click();
        for (let sample = 0; sample < 6; sample++) {
          for (const property of await animated(figure)) expect(['transform', 'opacity']).toContain(property);
          await page.waitForTimeout(120);
        }
        expect(await controlBoxes(figure)).toEqual(before);
      }
    });

    test('moves nothing under reduced motion', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const figure = await open(page, slug, name);
      for (const button of await figure.getByRole('button').all()) {
        await button.click();
        for (let sample = 0; sample < 4; sample++) {
          expect(await animated(figure)).toEqual([]);
          await page.waitForTimeout(60);
        }
      }
    });
  });
}

const LOCK_POST = 'distributed-lock-in-node-js';
const press = (figure: Locator, name: string) => figure.getByRole('button', { name, exact: true }).click();
const part = (figure: Locator, name: string) => figure.locator(`[data-part="${name}"]`);

test('a figure stops while it is off screen, and continues when it returns', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-pool:crash');
  await press(figure, 'PLAY');
  await expect(part(figure, 'clock')).toHaveText('T+01s');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  const left = await part(figure, 'clock').textContent();
  await page.waitForTimeout(1600);
  expect(await part(figure, 'clock').textContent()).toBe(left);
  await figure.scrollIntoViewIfNeeded();
  await expect(part(figure, 'clock')).not.toHaveText(left!);
});

test('pause freezes the clock', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-pool:shutdown');
  await press(figure, 'PLAY');
  await expect(part(figure, 'clock')).toHaveText('T+01s');
  await press(figure, 'PAUSE');
  const at = await part(figure, 'clock').textContent();
  await page.waitForTimeout(1600);
  expect(await part(figure, 'clock').textContent()).toBe(at);
});

test('a crash keeps the key until it expires, then another worker takes over', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-pool:crash');
  await press(figure, 'CRASH HOLDER');
  await expect(part(figure, 'holder')).toHaveText('"worker 4"');
  await expect(part(figure, 'holder')).toHaveText('"worker 1"', { timeout: 15_000 });
  await expect(figure.getByRole('button', { name: 'PLAY', exact: true })).toBeVisible();
  expect(Number(await part(figure, 'idle').textContent())).toBeGreaterThanOrEqual(10);
});

test('an expiry shorter than the renewal lets two workers run', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-pool:crash');
  await figure.getByRole('slider').fill('3');
  await press(figure, 'PLAY');
  await expect(part(figure, 'overlap')).not.toHaveText('0', { timeout: 10_000 });
});

test('the second server takes the lock after the first one stops', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-terminals');
  await press(figure, 'START :3001');
  await expect(part(figure, 'status')).toContainText('finds the lock taken');
  await press(figure, 'STOP :3000');
  await expect(part(figure, 'holder')).toHaveText('...P8GW', { timeout: 10_000 });
});

test('the machine follows its signals and ignores the ones a state does not list', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-machine');
  const active = figure.locator('[data-active="true"]');
  await press(figure, 'onDone');
  await expect(part(figure, 'status')).toContainText('idle does not list onDone');
  // Presses without a wait: each one must still count.
  for (const signal of ['TRY_ACQUIRE_LOCK', 'onDone', 'after 5000ms', 'onError']) await press(figure, signal);
  await expect(active).toHaveAttribute('data-state', 'pause_work');
  for (const signal of ['STOP', 'onDone', 'onDone']) await press(figure, signal);
  await expect(active).toHaveAttribute('data-state', 'idle');
});
