/// <reference types="node" />
import { expect } from 'chai'
import fs from 'fs'
import path from 'path'

const { affectedSpecs, allSpecs, browserSpecs, nodeUnitSpecs, toShards } =
  require('./component-specs.cjs') as {
    affectedSpecs: (files: string[], previousNodeSpecs?: string[]) => { specs: string[] }
    allSpecs: () => string[]
    browserSpecs: () => string[]
    nodeUnitSpecs: () => string[]
    toShards: (specs: string[]) => { shard: number; total: number; specs: string }[]
  }

const UI_ROOT = path.resolve(__dirname, '..')
const CARD_SPEC = 'cypress/integration/layout/card.cy.tsx'
const JOB_SPEC = 'cypress/integration/subscription/team-job.cy.tsx'

describe('component spec selection', () => {
  it('gives every spec exactly one runner', () => {
    expect([...browserSpecs(), ...nodeUnitSpecs()].sort()).to.deep.equal(allSpecs())
  })

  it('keeps specs that drive the browser out of the Node list', () => {
    const drivesBrowser = nodeUnitSpecs().filter((spec) =>
      /\bcy\.[a-z]\w*\(|\bCypress\./.test(fs.readFileSync(path.join(UI_ROOT, spec), 'utf8'))
    )
    expect(drivesBrowser).to.deep.equal([])
  })

  it('selects a spec for itself, its component, and its fixture', () => {
    expect(affectedSpecs([`ui/${CARD_SPEC}`]).specs).to.deep.equal([CARD_SPEC])
    expect(affectedSpecs(['ui/components/layout/Card.tsx']).specs).to.include(CARD_SPEC)
    expect(affectedSpecs(['ui/cypress/fixtures/jobs/job.json']).specs).to.include(JOB_SPEC)
  })

  it('follows imports of imports', () => {
    const viaConfig = affectedSpecs(['ui/const/config.ts']).specs
    expect(viaConfig).to.include(JOB_SPEC)
    expect(viaConfig.length).to.be.lessThan(browserSpecs().length)
  })

  it('selects nothing for files no component spec loads', () => {
    expect(affectedSpecs(['ui/README.md', 'ui/pages/api/tableland/query.ts']).specs).to.deep.equal(
      []
    )
  })

  it('selects everything for shared inputs and fixtures it cannot trace', () => {
    for (const file of [
      'ui/yarn.lock',
      'ui/next.config.js',
      'ui/styles/globals.css',
      'ui/cypress/support/commands.ts',
      'ui/cypress/fixtures/not-referenced.json',
      '.github/workflows/ci.yml',
    ]) {
      expect(affectedSpecs([file]).specs, file).to.deep.equal(browserSpecs())
    }
  })

  it('selects a spec that Mocha stopped running', () => {
    expect(affectedSpecs([], [CARD_SPEC]).specs).to.deep.equal([CARD_SPEC])
  })

  // browserstack.json leaves scripts/ out of the E2E upload.
  it('is not loaded at the top of the Cypress config', () => {
    const config = fs.readFileSync(path.join(UI_ROOT, 'cypress.config.js'), 'utf8')
    expect(config).not.to.match(/^(const|import)\b.*\.\/scripts\//m)
  })

  it('deals every spec into one shard', () => {
    const shards = toShards(browserSpecs())
    expect(shards).to.have.length(4)
    expect(shards.flatMap((shard) => shard.specs.split(',')).sort()).to.deep.equal(browserSpecs())
    expect(toShards([])).to.deep.equal([])
    expect(toShards([CARD_SPEC])).to.deep.equal([{ shard: 1, total: 1, specs: CARD_SPEC }])
  })
})
