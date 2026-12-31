import fs from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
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

/** Stops the figure with nothing half-faded, because axe reads a faded name as low contrast. */
const freeze = (figure: Locator): Promise<void> =>
  figure.evaluate(async (el) => {
    // An animation that just ended is not in the list, but its next step can still start one.
    for (let quietFrames = 0; quietFrames < 2; quietFrames++) {
      for (const animation of el.getAnimations({ subtree: true })) {
        if (animation.playState !== 'running') continue;
        animation.pause();
        animation.currentTime = animation.effect!.getComputedTiming().endTime!;
        quietFrames = -1;
      }
      await new Promise(requestAnimationFrame);
    }
  });

/** Position of every control inside its figure. One decimal hides float noise from scrolling. */
const controlBoxes = (figure: Locator) =>
  figure.evaluate((el) => {
    const top = el.getBoundingClientRect().top;
    return [...el.querySelectorAll('button, input')].map((c) => {
      const box = c.getBoundingClientRect();
      return [box.x, box.y - top, box.width, box.height].map((n) => n.toFixed(1)).join(' ');
    });
  });

/** The start of every element that sticks out of its figure. */
const outside = (figure: Locator): Promise<string[]> =>
  figure.evaluate((el) => {
    const { left, right } = el.getBoundingClientRect();
    return [...el.querySelectorAll('.explain-stage *, input, button')]
      .filter((child) => {
        const box = child.getBoundingClientRect();
        return box.width > 0 && (box.left < left || box.right > right);
      })
      .map((child) => child.outerHTML.slice(0, 80));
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
      const seen = new Set<string>();
      for (const button of await figure.getByRole('button').all()) {
        await button.click();
        for (let sample = 0; sample < 6; sample++) {
          for (const property of await animated(figure)) seen.add(property);
          await page.waitForTimeout(120);
        }
        expect(await controlBoxes(figure)).toEqual(before);
      }
      expect(seen.size).toBeGreaterThan(0);
      expect([...seen].filter((property) => !['transform', 'opacity'].includes(property))).toEqual([]);
    });

    test('fits a 320px screen, and never moves a control there', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      const figure = await open(page, slug, name);
      const before = await controlBoxes(figure);
      for (const button of await figure.getByRole('button').all()) {
        await button.click();
        await page.waitForTimeout(300);
        expect(await controlBoxes(figure)).toEqual(before);
        expect(await outside(figure)).toEqual([]);
      }
    });

    test('has no accessibility violations after a press', async ({ page }) => {
      const figure = await open(page, slug, name);
      await figure.getByRole('button').first().click();
      await page.waitForTimeout(300);
      await freeze(figure);
      const { violations } = await new AxeBuilder({ page }).include(`[data-explainer="${name}"]`).analyze();
      expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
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

test('an expiry equal to the renewal never says that a held lock is free', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-pool:crash');
  await figure.getByRole('slider', { name: 'EXPIRE AFTER', exact: true }).fill('5');
  await press(figure, 'PLAY');
  await expect(part(figure, 'status')).toHaveText('Worker 4 set the key and has the lock.', { timeout: 10_000 });
  await expect(part(figure, 'holder')).toHaveText('"worker 4"');
});

test('a crash during motion keeps its message', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-pool:crash');
  await press(figure, 'CRASH HOLDER');
  // Worker 1 takes the key while its reply is still on the way.
  await expect(part(figure, 'holder')).toHaveText('"worker 1"', { timeout: 15_000 });
  await press(figure, 'CRASH HOLDER');
  const message = 'Worker 1 crashed. Its key is still in Redis. Worker 4 starts again.';
  await expect(part(figure, 'status')).toHaveText(message);
  await page.waitForTimeout(1000);
  await expect(part(figure, 'status')).toHaveText(message);
});

test('every fast press on +1S counts', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-pool:shutdown');
  for (let i = 0; i < 5; i++) await press(figure, '+1S');
  await expect(part(figure, 'clock')).toHaveText('T+05s');
  await expect(figure).toHaveAttribute('data-mode', 'idle');
  await expect(part(figure, 'clock')).toHaveText('T+05s');
});

test('PLAY continues after another press', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-terminals');
  await press(figure, 'PLAY');
  await press(figure, 'START :3001');
  await expect(part(figure, 'clock')).toHaveText('T+09s', { timeout: 12_000 });
});

test('reduced motion still shows the Redis commands', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const figure = await open(page, LOCK_POST, 'lock-pool:acquire');
  await press(figure, 'START ALL 4');
  await expect(figure.locator('.explain-packet')).toHaveText(['SET NX', 'SET NX', 'SET NX', 'SET NX']);
  await expect(figure.locator('.explain-packet[data-ok="true"]')).toHaveText('OK');
});

test('the slider and the simulation agree after the Back button', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-pool:crash');
  await figure.getByRole('slider').fill('3');
  await page.goto('/posts/');
  await page.goBack();
  await expect(figure).toHaveAttribute('data-ready', '');
  const value = await figure.getByRole('slider').inputValue();
  await expect(part(figure, 'expiry')).toHaveText(`${value}s`);
  await expect(part(figure, 'ttl')).toHaveText(`TTL ${value}s`);
});

test('a waiting server also logs the release when it stops', async ({ page }) => {
  const figure = await open(page, LOCK_POST, 'lock-terminals');
  await press(figure, 'START :3001');
  await press(figure, 'STOP :3001');
  await expect(figure.locator('[data-worker="2"]')).toContainText('Releasing lock');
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
  for (const signal of ['TRY_ACQUIRE_LOCK', 'onDone', 'after 5s', 'onError']) await press(figure, signal);
  await expect(active).toHaveAttribute('data-state', 'pause_work');
  for (const signal of ['STOP', 'onDone', 'onDone']) await press(figure, signal);
  await expect(active).toHaveAttribute('data-state', 'idle');
});

const HOMELAB_POST = 'https-for-your-homelab';

test('the photos stay in the house with split DNS, and leave it without', async ({ page }) => {
  const figure = await open(page, HOMELAB_POST, 'split-dns');
  await press(figure, 'OPEN THE PHOTOS');
  await expect(part(figure, 'answer')).toHaveText('?');
  await expect(part(figure, 'status')).toHaveText('At home, split DNS on: no message used the internet.', { timeout: 15_000 });
  await press(figure, 'TURN SPLIT DNS OFF');
  await expect(part(figure, 'answer')).toHaveText('CLOUDFLARE IP');
  await expect(part(figure, 'internet')).toHaveText('6');
});

test('a press during the walk leaves the phone at its new place', async ({ page }) => {
  const figure = await open(page, HOMELAB_POST, 'split-dns');
  await press(figure, 'GO OUT');
  await press(figure, 'OPEN THE PHOTOS');
  await expect(figure.locator('[data-node="phone"]')).toContainText('AWAY');
  const bottom = await figure.locator('[data-node="phone"]').evaluate((el) => el.getBoundingClientRect().bottom);
  const house = await figure.locator('.explain-house').evaluate((el) => el.getBoundingClientRect().top);
  expect(bottom).toBeLessThan(house);
  await expect(part(figure, 'status')).toContainText('The phone asks public DNS');
  await expect(part(figure, 'status')).toHaveText('Away, split DNS on: 6 of 8 messages used the internet.', { timeout: 20_000 });
});

test('every setting change says something new', async ({ page }) => {
  const figure = await open(page, HOMELAB_POST, 'split-dns');
  for (const [name, start] of [['TURN SPLIT DNS OFF', 'At home, split DNS off'], ['GO OUT', 'Away, split DNS off'], ['TURN SPLIT DNS ON', 'Away, split DNS on']]) {
    await press(figure, name);
    await expect(part(figure, 'status')).toContainText(start);
  }
});

test('the last message shows the result, and a late pause does not lose it', async ({ page }) => {
  const figure = await open(page, HOMELAB_POST, 'split-dns');
  for (let i = 0; i < 6; i++) await press(figure, '+1');
  await expect(part(figure, 'home')).toHaveText('6');
  await press(figure, 'PAUSE');
  await expect(part(figure, 'status')).toHaveText('At home, split DNS on: no message used the internet.');
  await press(figure, 'PLAY');
  await expect(figure).toHaveAttribute('data-mode', 'idle');
  await expect(part(figure, 'home')).toHaveText('6');
});

test('a longer setting name does not move the controls on a 345px screen', async ({ page }) => {
  await page.setViewportSize({ width: 345, height: 800 });
  const figure = await open(page, HOMELAB_POST, 'split-dns');
  const before = await controlBoxes(figure);
  await press(figure, 'TURN SPLIT DNS OFF');
  expect(await controlBoxes(figure)).toEqual(before);
});

test('a paused figure stays paused when the reader asks for less motion', async ({ page }) => {
  const figure = await open(page, HOMELAB_POST, 'split-dns');
  await press(figure, 'OPEN THE PHOTOS');
  await press(figure, 'PAUSE');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(400);
  await expect(part(figure, 'home')).toHaveText('0');
  await press(figure, 'PLAY');
  await expect(part(figure, 'home')).toHaveText('6', { timeout: 10_000 });
});

const REDIS_POST = 'how-to-use-redis-cluster-for-caching';

test('a replica takes over, and without one the cluster stays down', async ({ page }) => {
  const figure = await open(page, REDIS_POST, 'redis-cluster');
  await press(figure, 'STOP redis_1');
  await expect(part(figure, 'status')).toContainText('redis_1 stopped');
  await expect(part(figure, 'status')).toContainText('redis_5 took over after 7.5s', { timeout: 15_000 });
  await expect(part(figure, 'others')).toHaveText('1.0');
  await press(figure, 'TURN REPLICAS OFF');
  await expect(part(figure, 'status')).toContainText('No replica takes over');
  await expect(figure.locator('[data-node="replica"]').first()).toContainText('NO REPLICA');
});

test('each saved key arrives at its shard, also when the presses are fast', async ({ page }) => {
  const figure = await open(page, REDIS_POST, 'redis-cluster');
  for (let i = 0; i < 3; i++) await press(figure, 'SAVE A KEY');
  await expect(part(figure, 'status')).toHaveText('user:6 has hash slot 6909. It belongs to redis_2, in shard 2.');
  await expect(part(figure, 'keys')).toHaveText(['user:3', 'user:1user:2user:5user:6', 'user:4']);
  await expect(figure.locator('.explain-packet')).toHaveCount(0);
});

test('the trip of a key never runs beside the timeline', async ({ page }) => {
  const figure = await open(page, REDIS_POST, 'redis-cluster');
  for (let i = 0; i < 4; i++) await press(figure, 'SAVE A KEY');
  await expect(figure.locator('.explain-packet')).toHaveCount(1);
  await press(figure, 'PLAY');
  await expect(figure.locator('.explain-packet')).toHaveCount(0);
  await expect(part(figure, 'keys').first()).toHaveText('user:3user:7');
});

test('each step after a pause shows a new column', async ({ page }) => {
  const figure = await open(page, REDIS_POST, 'redis-cluster');
  await press(figure, 'STOP redis_1');
  await expect(part(figure, 'clock')).toHaveText('1.0s');
  await press(figure, 'PAUSE');
  const paused = Number.parseFloat((await part(figure, 'clock').textContent())!);
  for (const more of [0.5, 1]) {
    await press(figure, '+500MS');
    await expect(part(figure, 'clock')).toHaveText(`${(paused + more).toFixed(1)}s`);
    await expect(figure).toHaveAttribute('data-mode', 'idle');
  }
});

test('a full list of keys says that it starts again', async ({ page }) => {
  const figure = await open(page, REDIS_POST, 'redis-cluster');
  for (let i = 0; i < 7; i++) await press(figure, 'SAVE A KEY');
  await expect(part(figure, 'status')).toContainText('The list starts again.');
});

const FAIL2BAN_POST = 'hardening-your-server-security-with-fail2ban';

test('recidive stops a fast attacker, and a slow one gets no ban', async ({ page }) => {
  const figure = await open(page, FAIL2BAN_POST, 'fail2ban');
  await press(figure, 'START THE ATTACK');
  await expect(part(figure, 'status')).toContainText('Ban 1.', { timeout: 10_000 });
  await expect(part(figure, 'status')).toHaveText('8 bans in 2 hours. Still, 3,360 passwords arrive in a week.', { timeout: 25_000 });
  await press(figure, 'TURN RECIDIVE ON');
  await expect(part(figure, 'week')).toHaveText('25');
  await expect(part(figure, 'firewall')).toHaveText('BLOCKS FOR 1 WEEK');
  await figure.getByRole('slider', { name: 'ONE TRY EVERY', exact: true }).fill('3');
  await expect(part(figure, 'status')).toHaveText('No ban, also with recidive. 3,360 passwords arrive in a week.');
  await press(figure, 'TURN RECIDIVE OFF');
  await expect(part(figure, 'status')).toHaveText('No ban at this speed. 3,360 passwords arrive in a week.');
});

test('each step moves the attack by one minute', async ({ page }) => {
  const figure = await open(page, FAIL2BAN_POST, 'fail2ban');
  for (let i = 0; i < 5; i++) await press(figure, '+1 MIN');
  await expect(part(figure, 'clock')).toHaveText('0H 05M');
  await expect(part(figure, 'firewall')).toHaveText('BLOCKS 10 MIN MORE');
  await expect(part(figure, 'passwords')).toHaveText('5');
});

const RETRY_POST = 'retrying-api-calls-with-exponential-backoff';

test('an outage without backoff fails every call, and with backoff it ends', async ({ page }) => {
  const figure = await open(page, RETRY_POST, 'retry:backoff');
  await press(figure, 'BREAK THE API');
  await expect(part(figure, 'status')).toContainText('App 1 waits 400ms');
  await expect(part(figure, 'answered')).toHaveText('4', { timeout: 10_000 });
  await press(figure, 'TURN BACKOFF OFF');
  await expect(part(figure, 'answered')).toHaveText('0');
  await expect(part(figure, 'status')).toHaveText('All 158 calls failed. The API never had 300ms without a call.');
});

test('a longer outage uses up the retries', async ({ page }) => {
  const figure = await open(page, RETRY_POST, 'retry:backoff');
  await figure.getByRole('slider', { name: 'QUIET NEEDED', exact: true }).fill('2000');
  await expect(part(figure, 'status')).toHaveText('Every app gave up after 5 tries. The API needs 2000ms without a call.');
});

test('the timeline steps, plays to its end, and starts again', async ({ page }) => {
  const figure = await open(page, RETRY_POST, 'retry:immediate');
  for (let i = 0; i < 3; i++) await press(figure, '+100MS');
  await expect(part(figure, 'clock')).toHaveText('0.3s');
  await press(figure, 'PLAY');
  await expect(part(figure, 'clock')).toHaveText('4.0s', { timeout: 15_000 });
  await expect(figure.locator('.explain-drop')).toHaveCount(0);
  await press(figure, '+100MS');
  await expect(part(figure, 'clock')).toHaveText('0.1s');
});

const GITLAB_POST = 'allowing-more-connections-on-self-hosted-gitlab';

test('the default drops connections at random, and the fix takes the same jobs', async ({ page }) => {
  const figure = await open(page, GITLAB_POST, 'max-startups');
  await expect(part(figure, 'dropped')).not.toHaveText('0');
  await press(figure, 'TRY 60:60:300');
  await expect(part(figure, 'status')).toHaveText('All 4 jobs got every repository. The server dropped nothing.');
  await figure.getByRole('slider', { name: 'PARALLEL JOBS', exact: true }).fill('10');
  await expect(part(figure, 'status')).toContainText('jobs failed');
});

test('the builds play to their end, and one job is always safe', async ({ page }) => {
  const figure = await open(page, GITLAB_POST, 'max-startups');
  await figure.getByRole('slider').fill('1');
  await press(figure, 'START THE BUILDS');
  await expect(part(figure, 'waiting')).toHaveText('10');
  await expect(part(figure, 'status')).toHaveText('The job got every repository. The server dropped nothing.');
});

const HOOKS_POST = 'using-custom-react-hooks-to-handle-components-external-events';

test('a tap closes the modal only from outside, and removes its listener', async ({ page }) => {
  const figure = await open(page, HOOKS_POST, 'click-away:target');
  const box = (name: string) => figure.locator(`[data-box="${name}"]`);
  await box('ok').click();
  await expect(part(figure, 'result')).toHaveText('NOT CALLED');
  await expect(part(figure, 'target')).toHaveText('button');
  await expect(part(figure, 'listener')).toHaveText('1 LISTENER');
  // The listener hears `pointerdown`, so a drag that ends outside started inside.
  await box('body').dragTo(box('overlay'), { targetPosition: { x: 8, y: 200 } });
  await expect(part(figure, 'target')).toHaveText('.modal-body');
  await expect(part(figure, 'result')).toHaveText('NOT CALLED');
  await box('overlay').click({ position: { x: 8, y: 200 } });
  await expect(part(figure, 'listener')).toHaveText('0 LISTENERS');
  await expect(box('modal')).toBeHidden();
  await press(figure, 'TAP OUTSIDE');
  await expect(part(figure, 'status')).toContainText('its listener is gone');
  await expect(part(figure, 'result')).toHaveText('CALLED');
  await press(figure, 'OPEN AGAIN');
  await expect(box('modal')).toBeVisible();
  await expect(part(figure, 'clock')).toHaveText('onClose() CALLS 1');
});

test('only the first version calls an old onClose', async ({ page }) => {
  const figure = await open(page, HOOKS_POST, 'click-away:callback');
  const calls = (id: string) => figure.locator(`[data-calls="${id}"]`);
  // Fast presses all count.
  for (let i = 0; i < 3; i++) await press(figure, 'RENDER PARENT');
  await press(figure, 'TAP OUTSIDE');
  await expect(calls('first')).toHaveText('CALLED onClose #15 RENDERS OLD');
  await expect(calls('hook')).toHaveText('CALLED onClose #6CURRENT');
  await press(figure, 'OPEN AGAIN');
  await press(figure, 'TAP OUTSIDE');
  await expect(calls('first')).toHaveText('CALLED onClose #8CURRENT');
});

test('a hotfix goes to an open release, and reaches develop with it', async ({ page }) => {
  const figure = await open(page, '2-arquitetura-de-branching-para-desenvolvimento-com-git', 'git-flow');
  await press(figure, 'CRIAR RELEASE');
  await press(figure, 'CRIAR HOTFIX');
  await press(figure, 'MERGEAR RELEASE');
  await expect(part(figure, 'status')).toContainText('Mergeie hotfix-1.2.2 primeiro');
  await press(figure, 'MERGEAR HOTFIX');
  await expect(part(figure, 'status')).toContainText('hotfix-1.2.2 entrou em master e em release-1.3, mas não em develop');
  await expect(part(figure, 'missing')).toHaveText('1');
  await press(figure, 'MERGEAR RELEASE');
  await expect(part(figure, 'missing')).toHaveText('0');
  await expect(part(figure, 'clock')).toHaveText('PRODUÇÃO 1.3');
  await press(figure, 'RECOMEÇAR');
  await press(figure, 'CRIAR RELEASE');
  await expect(part(figure, 'status')).toContainText('não tem feature nova');
  await expect(figure.locator('.explain-commit')).toHaveCount(2);
});

test('the separate apps wait for each fix, and the monorepo apps do not', async ({ page }) => {
  const figure = await open(page, 'typescript-monorepo-series-what-is-a-monorepo', 'monorepo');
  const totals = (setup: string) => figure.locator(`[data-totals="${setup}"] span`);
  await press(figure, 'RESET');
  await press(figure, 'RENAME A PROP');
  await expect(totals('separate')).toHaveText(['1 PULL REQUEST', '2 APPS BEHIND', '2 FIXES WAITING']);
  await expect(totals('monorepo')).toHaveText(['1 PULL REQUEST', '0 APPS BEHIND', '0 FIXES WAITING']);
  await press(figure, 'UPGRADE WEB');
  await press(figure, 'UPGRADE ADMIN');
  await expect(totals('separate')).toHaveText(['3 PULL REQUESTS', '0 APPS BEHIND', '0 FIXES WAITING']);
  await press(figure, 'UPGRADE ADMIN');
  await expect(part(figure, 'status')).toContainText('already has 2.0.0');
  await expect(totals('separate').first()).toHaveText('3 PULL REQUESTS');
});

test('a code change installs the packages again only when the code is copied first', async ({ page }) => {
  const figure = await open(page, '12-dockerizing-react-apps', 'docker-layers');
  const column = (order: string) => figure.locator(`[data-order="${order}"]`);
  const install = (order: string) => part(column(order).locator('[data-step="install"]'), 'result');
  const total = (order: string) => part(column(order), 'total');
  await press(figure, 'BUILD AGAIN');
  await expect(total('code')).toHaveText('TOTAL <1s');
  await expect(install('code')).toHaveText('CACHED');
  await press(figure, 'EDIT App.js');
  await expect(total('packages')).toHaveText('TOTAL 3s');
  await expect(total('code')).toHaveText('BUILDING');
  await expect(total('code')).toHaveText('TOTAL 23s');
  await expect(install('packages')).toHaveText('CACHED');
  await press(figure, 'ADD A PACKAGE');
  await expect(total('packages')).toHaveText('TOTAL 23s');
  await expect(part(figure, 'clock')).toHaveText('CHANGED package.json');
  await expect(part(figure, 'status')).toContainText('Both orders install');
  // A press during a build ends it, and starts the next one.
  await press(figure, 'EDIT App.js');
  await press(figure, 'BUILD AGAIN');
  await expect(total('code')).toHaveText('TOTAL <1s');
  await expect(total('packages')).toHaveText('TOTAL <1s');
  await expect(figure.locator('[data-state="waiting"], [data-state="running"]')).toHaveCount(0);
});
