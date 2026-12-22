#!/usr/bin/env node
/**
 * Decides which Cypress component specs run in the browser.
 *
 *   node scripts/component-specs.cjs --base <git ref>   specs the diff can affect
 *   node scripts/component-specs.cjs --all              every browser spec
 *
 * Prints a JSON array of shards for the `component-tests` matrix in ci.yml.
 * Uses only Node built-ins so CI can run it before installing anything.
 */
const { execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const UI_ROOT = path.resolve(__dirname, '..')
const REPO_ROOT = path.resolve(UI_ROOT, '..')
const SUPPORT_FILE = 'ui/cypress/support/component.ts'

const MAX_SHARDS = 4
const SPECS_PER_SHARD = 25

// Mocha runs these in Node: `yarn test:cypress-unit` and `yarn test:deprize`.
// A spec listed there is not run a second time in Chrome.
const MOCHA_CONFIGS = ['scripts/.mocharc-cypress-unit.json', 'scripts/.mocharc-deprize-unit.json']

// Inputs to every spec that no import statement shows.
const RUN_EVERYTHING = [
  /^\.github\/workflows\/ci\.yml$/,
  /^\.github\/actions\//,
  /^ui\/(package\.json|yarn\.lock|\.yarnrc|tsconfig\.json|env\.d\.ts|i18n\.js)$/,
  /^ui\/(cypress|next|tailwind|postcss)\.config\.js$/,
  /^ui\/(styles|locales)\//,
  /^ui\/cypress\/(?!integration\/|e2e\/|fixtures\/|.*\.md$)/,
  /^ui\/scripts\/component-specs\.cjs$/,
]

const EXTENSIONS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.d.ts']
const INDEX_FILES = ['/index.ts', '/index.tsx', '/index.js', '/index.jsx']
const CODE_FILE = /\.(tsx?|jsx?|mjs|cjs)$/

const IMPORTS = [
  /\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*['"]([^'"]+)['"]/g,
  /\b(?:import|require)\s*\(\s*(?:\/\*[\s\S]*?\*\/\s*)?['"`]([^'"`$]+)['"`]/g,
]
const DYNAMIC_IMPORT = /\b(?:import|require)\s*\(\s*(?:\/\*[\s\S]*?\*\/\s*)?`[^`]*\$\{/
const FIXTURES = /\bfixture\s*[(:]\s*['"]([^'"]+)['"]/g

const toRepoPath = (file) => path.relative(REPO_ROOT, file).split(path.sep).join('/')

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(file) : [file]
  })
}

function globToRegExp(glob) {
  const source = glob
    .replace(/[.+^$()|[\]\\]/g, '\\$&')
    .replace(/\{([^}]*)\}/g, (_, options) => `(?:${options.split(',').join('|')})`)
    .replace(/\*\*\/|\*/g, (match) => (match === '*' ? '[^/]*' : '(?:.*/)?'))
  return new RegExp(`^${source}$`)
}

function allSpecs() {
  return walk(path.join(UI_ROOT, 'cypress/integration'))
    .map((file) => toRepoPath(file).slice('ui/'.length))
    .filter((file) => /\.cy\.(js|ts|jsx|tsx)$/.test(file))
    .sort()
}

const readFromDisk = (file) => fs.readFileSync(path.join(UI_ROOT, file), 'utf8')

/** Specs that Mocha already runs in Node, relative to ui/. */
function nodeUnitSpecs(readConfig = readFromDisk) {
  const patterns = MOCHA_CONFIGS.flatMap((file) => JSON.parse(readConfig(file)).spec).map(
    globToRegExp
  )
  return allSpecs().filter((spec) => patterns.some((pattern) => pattern.test(spec)))
}

/** Specs that need the browser runner, relative to ui/. */
function browserSpecs() {
  const node = new Set(nodeUnitSpecs())
  return allSpecs().filter((spec) => !node.has(spec))
}

const isFile = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false

function importTarget(specifier, fromFile) {
  if (specifier.startsWith('.')) return path.resolve(path.dirname(fromFile), specifier)
  if (specifier.startsWith('@/')) return path.join(UI_ROOT, specifier.slice(2))
  // tsconfig's baseUrl is ui/, so `const/config` is a local import.
  const local = path.join(UI_ROOT, specifier)
  return fs.existsSync(path.join(UI_ROOT, specifier.split('/')[0])) ? local : null
}

/** Every path an import could name. Missing ones matter when a file is deleted. */
function candidates(target) {
  return [...EXTENSIONS.map((ext) => target + ext), ...INDEX_FILES.map((file) => target + file)]
}

function dependenciesOf(file) {
  const source = fs.readFileSync(file, 'utf8')
  const found = []
  const missing = []

  for (const pattern of IMPORTS) {
    for (const [, specifier] of source.matchAll(pattern)) {
      const target = importTarget(specifier, file)
      if (!target) continue
      const resolved = candidates(target).find(isFile)
      if (resolved) found.push(resolved)
      else missing.push(...candidates(target))
    }
  }
  for (const [, name] of source.matchAll(FIXTURES)) {
    const target = path.join(UI_ROOT, 'cypress/fixtures', name)
    const resolved = [target, `${target}.json`].find(isFile)
    if (resolved) found.push(resolved)
    else missing.push(target, `${target}.json`)
  }
  return { found, missing, dynamic: DYNAMIC_IMPORT.test(source) }
}

function createGraph() {
  const cache = new Map()
  const read = (file) => {
    if (!cache.has(file)) {
      cache.set(
        file,
        CODE_FILE.test(file) ? dependenciesOf(file) : { found: [], missing: [], dynamic: false }
      )
    }
    return cache.get(file)
  }

  /** Repo paths `entry` depends on, plus whether any import can't be read statically. */
  return function reach(entry) {
    const visited = new Set()
    const paths = new Set()
    let dynamic = false
    const queue = [path.join(REPO_ROOT, entry)]
    while (queue.length) {
      const file = queue.pop()
      if (visited.has(file)) continue
      visited.add(file)
      paths.add(toRepoPath(file))
      const node = read(file)
      dynamic = dynamic || node.dynamic
      node.missing.forEach((missing) => paths.add(toRepoPath(missing)))
      queue.push(...node.found)
    }
    return { paths, dynamic }
  }
}

/**
 * Browser specs that can be affected by `changedFiles` (repo-relative paths).
 * Anything it can't trace selects every spec. `previousNodeSpecs` is what Mocha
 * ran before the change: a spec it no longer runs is new to the browser.
 */
function affectedSpecs(changedFiles, previousNodeSpecs = []) {
  const specs = browserSpecs()
  const reach = createGraph()
  const support = reach(SUPPORT_FILE)

  const global = changedFiles.find(
    (file) => RUN_EVERYTHING.some((pattern) => pattern.test(file)) || support.paths.has(file)
  )
  if (global) return { specs, reason: `${global} can affect every spec` }

  const reached = new Set()
  const movedToBrowser = new Set(previousNodeSpecs)
  const selected = specs.filter((spec) => {
    const { paths, dynamic } = reach(`ui/${spec}`)
    const hits = changedFiles.filter((file) => paths.has(file))
    hits.forEach((file) => reached.add(file))
    return dynamic || hits.length > 0 || movedToBrowser.has(spec)
  })

  const orphan = changedFiles.find(
    (file) => file.startsWith('ui/cypress/fixtures/') && !reached.has(file)
  )
  if (orphan) return { specs, reason: `no spec names the fixture ${orphan}` }

  return { specs: selected, reason: 'specs that import a changed file' }
}

/**
 * Neighbouring specs load similar code and cost about the same, so deal them
 * out one at a time instead of cutting the sorted list into blocks.
 */
function toShards(specs) {
  const total = Math.min(MAX_SHARDS, Math.ceil(specs.length / SPECS_PER_SHARD))
  return Array.from({ length: total }, (_, index) => ({
    shard: index + 1,
    total,
    specs: specs.filter((_, position) => position % total === index).join(','),
  }))
}

const git = (...args) => execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8' })

function changedSince(base) {
  // --no-renames lists a moved file under both its old and its new path.
  return git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD').split('\0').filter(Boolean)
}

function nodeUnitSpecsAt(base) {
  return nodeUnitSpecs((file) => {
    const existed = git('ls-tree', '--name-only', base, '--', `ui/${file}`).trim()
    return existed ? git('show', `${base}:ui/${file}`) : '{"spec":[]}'
  })
}

function main([flag, base]) {
  let selection
  if (flag === '--all') selection = { specs: browserSpecs(), reason: 'full run' }
  else if (flag === '--base' && base)
    selection = affectedSpecs(changedSince(base), nodeUnitSpecsAt(base))
  else throw new Error('Usage: component-specs.cjs --all | --base <git ref>')

  console.error(
    `Running ${selection.specs.length} of ${browserSpecs().length} browser specs: ${
      selection.reason
    }.`
  )
  selection.specs.forEach((spec) => console.error(`  ${spec}`))
  console.log(JSON.stringify(toShards(selection.specs)))
}

if (require.main === module) main(process.argv.slice(2))

module.exports = { affectedSpecs, allSpecs, browserSpecs, nodeUnitSpecs, toShards }
