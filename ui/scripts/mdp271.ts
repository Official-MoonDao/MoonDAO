/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { evaluateMdp271 } from '../lib/treasury/mdp271'

function readExport(): unknown {
  if (process.argv.length !== 3)
    throw new Error('Usage: yarn -s ts-node scripts/mdp271.ts <export.json>')
  try {
    return JSON.parse(readFileSync(process.argv[2], 'utf8'))
  } catch {
    throw new Error('Cannot read or parse close export JSON')
  }
}

try {
  const report = evaluateMdp271(readExport())
  if (report.asOf > new Date().toISOString().slice(0, 10))
    throw new Error('asOf cannot be in the future')
  console.log(JSON.stringify(report, null, 2))
  if (report.issues.length) process.exitCode = 2
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Invalid close export')
  process.exitCode = 1
}
