/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import { existsSync } from 'fs'
import path from 'path'
import { CAPABILITY_LADDER } from '../lib/deprize/capabilityLadder'
import { STAGE_MARKS } from '../lib/home/moonBaseStage'
import { projectById, SEED_ATLAS } from '../lib/lunar-atlas'
import { MOON_BASE_STEPS } from '../const/citizenHomeContent'
import MARKS from '../const/homeMoonBaseMarks.json'

const ART = path.join(__dirname, '../public/assets/home-base')
const marks = MARKS as Record<string, { x: number; y: number }>

describe('homepage Moon base', () => {
  it('climbs the capability ladder in order and ends on the base', () => {
    const races = MOON_BASE_STEPS.map((step) => step.race)
    assert.deepStrictEqual(races, [...CAPABILITY_LADDER.map((rung) => rung.key), undefined])
  })

  it('stages only machines that are in the atlas', () => {
    for (const { projectId } of STAGE_MARKS) {
      assert.ok(projectById(SEED_ATLAS, projectId), projectId)
    }
  })

  it('labels machines that are standing in that step, inside the picture', () => {
    const order = ['land', 'drive', 'water', 'night']
    MOON_BASE_STEPS.forEach((step, i) => {
      for (const { projectId } of step.labels) {
        const staged = STAGE_MARKS.find((mark) => mark.projectId === projectId)
        assert.strictEqual(staged?.step, order[i], projectId)
        const { x, y } = marks[projectId]
        assert.ok(x > 0 && x < 95 && y > 0 && y < 95, projectId)
      }
    })
  })

  it('has every picture the section loads', () => {
    const lines = ['land', 'drive', 'water', 'night'].map((step) => `lines-${step}`)
    for (const name of ['ground', 'land', 'drive', 'night', 'base', ...lines]) {
      assert.ok(existsSync(path.join(ART, `${name}.webp`)), name)
    }
  })
})
