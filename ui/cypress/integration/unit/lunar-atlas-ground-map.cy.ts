/**
 * Moon Base Zero — the craters around the base (headless, mocha + chai).
 *
 * A crater under a road or a competitor's lot, or a map whose edge shows as a line
 * across the plain, would both look like terrain in a screenshot.
 */
import { expect } from 'chai'
import {
  ROAD_HALF_M,
  SOLAR_ARRAYS,
  distToRoadM,
  withinDistrictGround,
} from '../../../lib/lunar-atlas/baseplan'
import {
  GROUND_MAP_CENTRE,
  GROUND_MAP_SIDE_M,
  buildGroundMap,
  craterHeight,
  scatterCraters,
} from '../../../lib/lunar-atlas/groundMap'

describe('moon base zero ground map', () => {
  const craters = scatterCraters()

  it('scatters the same field every time', () => {
    expect(craters.length).to.be.greaterThan(500)
    expect(scatterCraters()).to.deep.equal(craters)
  })

  it('digs no crater under a road, a district or a solar array', () => {
    for (const c of craters) {
      const where = `crater at ${c.east.toFixed(0)}, ${c.north.toFixed(0)}`
      expect(distToRoadM(c.east, c.north), `${where} in the road`).to.be.greaterThan(
        ROAD_HALF_M + c.r
      )
      expect(withinDistrictGround(c.east, c.north, c.r), `${where} on a district`).to.equal(false)
      for (const a of SOLAR_ARRAYS) {
        expect(
          Math.hypot(a.east - c.east, a.north - c.north),
          `${where} under array ${a.field}/${a.row}:${a.bay}`
        ).to.be.greaterThan(c.r)
      }
    }
  })

  it('is mostly small craters, with a few large ones', () => {
    const small = craters.filter((c) => c.r < 3).length
    const large = craters.filter((c) => c.r > 10).length
    expect(small).to.be.greaterThan(craters.length * 0.6)
    expect(large).to.be.within(3, craters.length * 0.05)
  })

  it('shapes a bowl, a rim, and a blanket that ends without a step', () => {
    for (const fresh of [0, 0.5, 1]) {
      expect(craterHeight(0, fresh)).to.be.lessThan(0)
      expect(craterHeight(1, fresh)).to.be.greaterThan(0)
      expect(craterHeight(0.999, fresh)).to.be.closeTo(craterHeight(1.001, fresh), 0.01)
      expect(craterHeight(2.29, fresh)).to.be.closeTo(0, 1e-4)
      expect(craterHeight(3, fresh)).to.equal(0)
    }
  })

  it('is flat and neutral all the way round its edge, so the map has no seam', () => {
    const { size, data } = buildGroundMap(256)
    const neutral = [128, 128, 128, 0]
    for (let i = 0; i < size; i++) {
      for (const [x, y] of [
        [i, 0],
        [i, size - 1],
        [0, i],
        [size - 1, i],
      ]) {
        const at = (y * size + x) * 4
        expect(Array.from(data.slice(at, at + 4)), `${x}, ${y}`).to.deep.equal(neutral)
      }
    }
  })

  it('puts the west wall of a bowl downhill to the east', () => {
    // The sign the shader depends on: R is the slope toward east. A crater lit from
    // the wrong side reads as a dome.
    const [east, north] = GROUND_MAP_CENTRE
    const size = 512
    const { data } = buildGroundMap(size, [{ east, north, r: 20, fresh: 1, seed: 0.3 }])
    const px = GROUND_MAP_SIDE_M / size
    const mid = size / 2
    const off = Math.round(14 / px)
    expect(data[(mid * size + mid - off) * 4]).to.be.lessThan(128)
    expect(data[(mid * size + mid + off) * 4]).to.be.greaterThan(128)
    expect(data[((mid - off) * size + mid) * 4 + 1]).to.be.lessThan(128)
    expect(data[((mid + off) * size + mid) * 4 + 1]).to.be.greaterThan(128)
  })
})
