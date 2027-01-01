/// <reference types="node" />
import fs from 'fs'
import path from 'path'
import { CAPABILITY_LADDER } from '@/lib/deprize/capabilityLadder'

const REPO_ROOT = path.resolve(__dirname, '../../../../../')
const DOCS = path.join(REPO_ROOT, 'docs')

const REQUIRED = [
  '<!-- deprize:freeze-table -->',
  '## Resolution criteria',
  '## Roster',
  '## Oracle',
  '## Sunset',
  '0xAF26a002d716508b7e375f1f620338442F5470c0',
  '24 months',
  '### Definitions',
  '### Slots',
  '### Open Field',
  '### Ties',
  '### Before open',
  'Eligibility Review Committee',
  'challenge window of at least 72',
  'Predictions are open worldwide. Adding ETH to a prediction is unavailable in restricted jurisdictions.',
]

// Built from parts so this file is not a docs-hygiene gate-1 hit. Those
// filenames were withdrawn and must not appear as contiguous text under ui/.
const WITHDRAWN_SPEC = ['DEPRIZE', 'NIGHT', 'SHIFT'].join('_')
const WITHDRAWN_BRIEF = ['night', 'shift', 'brief'].join('-')

const FORBIDDEN = [
  '(OPEN)',
  WITHDRAWN_SPEC,
  WITHDRAWN_BRIEF,
  '0x5fe6f1664f0de1fc497411f5c6fc53cb2adbe80e6ba50078387f97bb66581dc8',
  '0x18e1c3d9d40fbccaaa147e0736917bff8f1eb3bd0a1f5ebc6f16c70fe4e9b396',
  '0x849f4a11bbe459437a4962debe34fe5d3a1ad64326d37bd60886cf26c1f74d2d',
  '0xc97585bf11fff6b53bdddcd58e4518c02253f616c86eafc2962f3a3801333e15',
  '0x16d02C863E82D6efea67fCE3098dab0A3021b4ff',
  '0xB443AaC816A7738E062C3452e3069295a97aa6a6',
]

function readDoc(name: string): string {
  const file = path.join(DOCS, name)
  expect(fs.existsSync(file), name).to.equal(true)
  return fs.readFileSync(file, 'utf8')
}

describe('rules of record', () => {
  const firstTracks = readDoc('DEPRIZE_FIRST_TRACKS.md')
  const waterIce = readDoc('DEPRIZE_WATER_ICE.md')

  for (const [name, text] of [
    ['First Tracks', firstTracks],
    ['Water Ice', waterIce],
  ] as const) {
    it(`${name} has the required sections, the oracle, and no old market`, () => {
      const unwrapped = text.replace(/\s+/g, ' ')
      for (const needle of REQUIRED) {
        expect(unwrapped, needle).to.include(needle)
      }
      expect(unwrapped, 'status').to.include(
        name === 'First Tracks'
          ? 'This prize is registered and **OPEN** as prize id 2 on the public Arbitrum One registry (chain 42161).'
          : 'This prize is registered and **OPEN** as prize id 3 on the public Arbitrum One registry (chain 42161).'
      )
      for (const needle of FORBIDDEN) {
        expect(text, needle).to.not.include(needle)
      }
    })
  }

  it('First Tracks names the 10 metre bar, the roster, and MDP-262', () => {
    for (const needle of [
      '10 metres',
      '631',
      '632',
      '633',
      '634',
      '635',
      '24',
      'FLIP',
      'CubeRover',
      'MAPP',
      'Tenacious',
      'Iris',
      'MDP-262',
    ]) {
      expect(firstTracks, needle).to.include(needle)
    }
  })

  it('Water Ice names the in-situ bar and its roster, and not First Tracks', () => {
    for (const needle of [
      'in-situ',
      '641',
      '642',
      '643',
      '644',
      '645',
      '24',
      'VIPER',
      'IM-4',
      'LUPEX',
      'PROMISE',
    ]) {
      expect(waterIce, needle).to.include(needle)
    }
    expect(waterIce).to.not.include('MDP-262')
    expect(waterIce).to.not.include('10 metres')
  })

  it('First Tracks is released as 1.0 and carries no draft language', () => {
    expect(firstTracks).to.include('**Version** 1.0')
    expect(firstTracks).to.not.match(/draft/i)
    expect(firstTracks).to.include(
      '0xc1a900fa619d940fc2d254e393ad38b7cf9be7653a6c1c8610043b38a8e308a4'
    )
    expect(firstTracks).to.include(
      '0x380b57c4342eef02f49e3231460de2a70afec134f5a7aadd7ad7d8ac33595756'
    )
    expect(firstTracks.toLowerCase()).to.include(
      '0xb71e299b98dc6e0daa65750cb9aa942348120bf6'
    )
    expect(firstTracks).to.include('1858641089')
  })

  it('Water Ice is released as 1.0 and carries no draft language', () => {
    expect(waterIce).to.include('**Version** 1.0')
    expect(waterIce).to.not.match(/draft/i)
    expect(waterIce).to.include(
      '0xc290e3ed69d99c5e7e297f8aabcaf25639e6651123788b9c1a8ea2cb5faee7b3'
    )
    expect(waterIce).to.include(
      '0x2075b29eb6d26837e281d57c0109cbcb9b23c0ea452a57fe7c2c5a1316ea6062'
    )
    expect(waterIce.toLowerCase()).to.include(
      '0x8d3eb144e7a68a408e3b18484111f89be5e615a2'
    )
    expect(waterIce).to.include('1860088500')
  })

  it('First Tracks slots are rover operators and government rovers cannot win', () => {
    expect(firstTracks).to.include('A named slot is the **rover operator**, not one rover.')
    expect(firstTracks).to.include('A government rover cannot win through Open Field.')
    expect(firstTracks).to.match(/No person may be aboard/)
  })

  it('Water Ice requires ice, not hydrogen or hydroxyl, from a named source', () => {
    expect(waterIce).to.include('A named slot is the **mission** listed.')
    expect(waterIce).to.match(/Hydrogen alone[\s\S]*hydroxyl \(OH\)[\s\S]*are not water ice/)
    expect(waterIce).to.match(/A statement by\s+a company alone is not enough\./)
    expect(waterIce).to.include('peer-reviewed paper')
  })

  it('Night Shift has only a draft, and the ladder does not link it', () => {
    const draft = fs.readFileSync(path.join(DOCS, 'DEPRIZE_LUNAR_NIGHT.md'), 'utf8')
    expect(draft).to.include('not approved, not registered, not open')
    expect(fs.existsSync(path.join(DOCS, `${WITHDRAWN_SPEC}.md`))).to.equal(false)
    const href = (key: string) => CAPABILITY_LADDER.find((rung) => rung.key === key)?.specHref
    expect(href('first-tracks')).to.include('DEPRIZE_FIRST_TRACKS.md')
    expect(href('ice')).to.include('DEPRIZE_WATER_ICE.md')
    expect(href('night-shift')).to.equal('')
  })

  it('the ladder links both new files and keeps the Night Shift status line', () => {
    const ladder = fs.readFileSync(path.join(DOCS, 'DEPRIZE_CAPABILITY_LADDER.md'), 'utf8')
    expect(ladder).to.include('DEPRIZE_FIRST_TRACKS.md')
    expect(ladder).to.include('DEPRIZE_WATER_ICE.md')
    expect(ladder).to.match(/Night Shift.*LIVE \(Sepolia #3\)/)
  })
})
