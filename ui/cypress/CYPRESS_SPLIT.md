# How component tests run

`scripts/component-specs.cjs` decides which specs run in the browser and how CI
splits them.

## Two runners

- **Mocha (Node):** specs listed in `scripts/.mocharc-cypress-unit.json` or
  `scripts/.mocharc-deprize-unit.json`. They test logic and never call `cy`.
- **Cypress (Chrome):** every other spec in `cypress/integration`.

Each spec has one runner. If a new spec doesn't mount a component or call `cy`,
add it to `.mocharc-cypress-unit.json`: Mocha runs that whole list in seconds,
while each Chrome spec reloads the full bundle.

## What CI runs

- **Pull requests:** Cypress specs that import a changed file, directly or
  through other files. Shared inputs such as `package.json`, `next.config.js`,
  `styles/`, and `cypress/support/` run every spec. The full list is
  `RUN_EVERYTHING` in the script.
- **Pushes to `main`:** every spec.

Selected specs are dealt across up to 4 jobs. `MAX_SHARDS` and
`SPECS_PER_SHARD` in the script control the split. The Mocha suites always run
in full.

To see what a branch would run:

```
node scripts/component-specs.cjs --base origin/main
```

## Running locally

```
yarn cy:run-ct                    # every browser spec
yarn cy:run-ct --spec <path>      # one spec
yarn cy:run-ct:fast               # 4 workers, using cypress-split
bash scripts/test-parallel.sh 8   # 8 workers
```

CI turns webpack source maps off to load specs faster. Failures there show
compiled code, so run the spec locally for original line numbers.
