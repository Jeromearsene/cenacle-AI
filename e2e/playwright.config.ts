import { defineConfig } from '@playwright/test';

// The tests launch the built app (`yarn build`): see the `test:e2e` script.
//
// To go faster, split the suite across machines (`--shard=n/total`, see ci.yml), never across
// several workers on one machine: the app windows are real OS windows that compete for the
// screen focus (the `blur` and `focus` handlers of src/main/index.ts), and some tests read and
// clear the system clipboard.
export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir: '../test-results',
  workers: 1, // a single Electron app at a time
  // Every test is its own group, so `--shard` splits the suite per test and not per file (some
  // files launch the app far more often than others). Every test launches its own app, with its
  // own data folder and its own fake service, so none depends on another; with a single worker
  // this changes nothing about how the tests run.
  fullyParallel: true,
  reporter: [['list']],
});
