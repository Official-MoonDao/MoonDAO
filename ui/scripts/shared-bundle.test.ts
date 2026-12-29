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

/** Each static import of ethers under `entry`, as the chain of files that leads to it. */
function ethersImports(entry: string): string[] {
  const start = path.join(ROOT, entry)
  const importedBy = new Map<string, string | undefined>([[start, undefined]])
  const chains: string[] = []
  for (const file of importedBy.keys()) {
    for (const specifier of staticImports(file)) {
      if (/^(ethers|@ethersproject)(\/|$)|^thirdweb\/adapters\/ethers5$/.test(specifier)) {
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

// ethers is about 135 KB compressed, and little beyond a connected wallet needs it. One
// import anywhere below brings it back, so a failure names the files that lead there.
describe('ethers stays out of', () => {
  for (const [name, entry] of [
    ['the script every page loads', 'pages/_app.tsx'],
    ['the home page', 'pages/index.tsx'],
    ['the dashboard', 'pages/dashboard.tsx'],
    ['the marketplace', 'pages/marketplace/index.tsx'],
    ['citizen profiles', 'pages/citizen/[tokenIdOrName].tsx'],
  ]) {
    it(name, () => {
      expect(ethersImports(entry)).to.deep.equal([])
    })
  }
})
