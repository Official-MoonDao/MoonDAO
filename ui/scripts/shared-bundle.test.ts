import { expect } from 'chai'
import fs from 'fs'
import path from 'path'
import ts from 'typescript'

const ROOT = path.resolve(__dirname, '..')
const SUFFIXES = ['', '.tsx', '.ts', '.js', '/index.tsx', '/index.ts', '/index.js']

function resolveLocal(from: string, specifier: string): string | undefined {
  const base = specifier.startsWith('.')
    ? path.resolve(path.dirname(from), specifier)
    : specifier.startsWith('@/')
      ? path.join(ROOT, specifier.slice(2))
      : specifier.startsWith('const/')
        ? path.join(ROOT, specifier)
        : undefined
  if (!base) return undefined
  return SUFFIXES.map((suffix) => base + suffix).find(
    (file) => fs.existsSync(file) && fs.statSync(file).isFile()
  )
}

/** What a file imports when it loads. Types and `import()` don't count. */
function staticImports(file: string): string[] {
  if (!/\.(tsx?|js)$/.test(file)) return []
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest)
  return source.statements.flatMap((node) => {
    if (!ts.isImportDeclaration(node) && !ts.isExportDeclaration(node)) return []
    if (!node.moduleSpecifier || !ts.isStringLiteral(node.moduleSpecifier)) return []
    const typeOnly = ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly : node.isTypeOnly
    return typeOnly ? [] : [node.moduleSpecifier.text]
  })
}

/** Each static import matching `banned` under `entry`, as the chain of files that leads to it. */
function importsOf(banned: RegExp, entry: string): string[] {
  const start = path.join(ROOT, entry)
  const importedBy = new Map<string, string | undefined>([[start, undefined]])
  const chains: string[] = []
  for (const file of importedBy.keys()) {
    for (const specifier of staticImports(file)) {
      if (banned.test(specifier)) {
        const chain = [specifier]
        for (let at: string | undefined = file; at; at = importedBy.get(at)) {
          chain.push(path.relative(ROOT, at))
        }
        chains.push(chain.join(' <- '))
      }
      const next = resolveLocal(file, specifier)
      if (next && !importedBy.has(next)) importedBy.set(next, file)
    }
  }
  if (importedBy.size < 20) throw new Error(`Only followed ${importedBy.size} files from ${entry}`)
  return chains
}

const PAGES = [
  ['the script every page loads', 'pages/_app.tsx'],
  ['the home page', 'pages/index.tsx'],
  ['the dashboard', 'pages/dashboard.tsx'],
  ['the marketplace', 'pages/marketplace/index.tsx'],
  ['citizen profiles', 'pages/citizen/[tokenIdOrName].tsx'],
]

// ethers is about 135 KB compressed, and little beyond a connected wallet needs it. One
// import anywhere below brings it back, so a failure names the files that lead there.
describe('ethers stays out of', () => {
  for (const [name, entry] of PAGES) {
    it(name, () => {
      expect(
        importsOf(/^(ethers|@ethersproject)(\/|$)|^thirdweb\/adapters\/ethers5$/, entry)
      ).to.deep.equal([])
    })
  }
})

const WALLET_PACKAGES = /^@privy-io\/react-auth(\/|$)|^thirdweb\/react$/

// Privy and thirdweb's React code come to about 350 KB compressed. They load when someone
// signs in or already is, so pages use the hooks in lib/wallet/hooks.ts instead.
describe('Privy stays out of', () => {
  for (const [name, entry] of PAGES) {
    it(name, () => {
      expect(importsOf(WALLET_PACKAGES, entry)).to.deep.equal([])
    })
  }

  it('every file but the ones that load with the wallet', () => {
    const files = ['components', 'const', 'lib', 'pages'].flatMap((dir) =>
      (fs.readdirSync(path.join(ROOT, dir), { recursive: true }) as string[]).map((file) =>
        path.join(dir, file)
      )
    )
    const users = files
      .filter((file) => /\.tsx?$/.test(file) && fs.statSync(path.join(ROOT, file)).isFile())
      .filter((file) => staticImports(path.join(ROOT, file)).some((name) => WALLET_PACKAGES.test(name)))
    expect(users.sort()).to.deep.equal([
      'components/privy/EmbeddedWalletWatcher.tsx',
      'components/wallet/WalletRuntime.tsx',
      'lib/privy/PrivyThirdwebV5Provider.tsx',
      'lib/privy/WalletChainSync.tsx',
      'lib/wallet/WalletBridge.tsx',
    ])
  })
})
