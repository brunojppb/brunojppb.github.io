import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4321' },
  projects: [
    // aspect.spec.ts is scoped out of the Chromium projects: it guards a
    // WebKit layout behaviour Chromium does not have, so there it would
    // pass whether the bug is present or not.
    { name: 'desktop', testIgnore: ['aspect.spec.ts'], use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile',  testIgnore: ['aspect.spec.ts'], use: { ...devices['Desktop Chrome'], viewport: { width: 390,  height: 844 } } },
    // The iPhone the growing-image bug came from. Scoped to the specs that
    // need a second engine: layout and animation. The rest is Chromium.
    { name: 'safari',  testMatch: ['aspect.spec.ts', 'explainers.spec.ts'], use: { ...devices['iPhone 14'] } },
    // docs/verification.md's sweep names 390/768/1024/1440. 768 and 1024
    // have no bespoke design and most specs assert against the two
    // primary widths above, so these two are scoped via testMatch to the
    // width-agnostic pass/fail checks only (overflow, console errors) —
    // running the whole suite here would either duplicate device-specific
    // assertions or skip on all of them, adding noise without coverage.
    { name: 'tablet',  testMatch: ['layout.spec.ts', 'console.spec.ts'], use: { ...devices['Desktop Chrome'], viewport: { width: 768,  height: 1024 } } },
    { name: 'laptop',  testMatch: ['layout.spec.ts', 'console.spec.ts'], use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 800 } } },
  ],
  webServer: {
    command: 'pnpm build && pnpm exec serve dist -p 4321',
    url: 'http://localhost:4321',
    // Never adopt a server already on 4321. Reusing one skips the build in
    // the command above, so the suite silently tests whatever `dist` that
    // process was started with — stale HTML fails assertions all over the
    // suite and reads as flakiness.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
