import { MOON_IMAGES } from 'const/citizenHomeContent'
import { WORLD_POINTS } from 'const/citizenWorld'
import Image from 'next/image'
import Reveal from './Reveal'
import w from './DaoWorld.module.css'

const VIEWS = {
  land: { width: 2200, height: 1100, moon: [1364, 60] },
  tall: { width: 1100, height: 1240, moon: [748, 90] },
} as const

type View = keyof typeof VIEWS

/** Leaves the ground straight up, then bends to the Moon. */
const beam = ([x, y]: [number, number], [mx, my]: readonly [number, number]) => {
  const rise = y - my
  return `M${x} ${y}C${x} ${Math.round(y - rise * 0.6)} ${mx} ${Math.round(
    my + rise * 0.45
  )} ${mx} ${my}`
}

function Beams({ view }: { view: View }) {
  const { width, height, moon } = VIEWS[view]
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`${w.beams} ${w[view]}`}
      aria-hidden
      focusable="false"
    >
      <defs>
        <linearGradient
          id={`beam-${view}`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          x2="0"
          y1={moon[1]}
          y2={height}
        >
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#ffdf94" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffb84a" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      {WORLD_POINTS.map((point, i) => (
        <g key={point.id} style={{ ['--i' as string]: i }}>
          <path d={beam(point[view], moon)} pathLength={1} stroke={`url(#beam-${view})`} />
          <circle className={w.ring} cx={point[view][0]} cy={point[view][1]} r={15} />
          <circle className={w.dot} cx={point[view][0]} cy={point[view][1]} r={5} />
        </g>
      ))}
    </svg>
  )
}

/** A beam rises to the Moon from every country where Citizens are known to live. */
export default function DaoWorld() {
  return (
    <Reveal className={w.world} data-testid="dao-world">
      <div className={w.frame}>
        <picture>
          <source media="(min-width: 768px)" srcSet="/assets/home-print/world-land.webp" />
          {/* next/image cannot swap crops; these files are pre-sized WebP. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/home-print/world-tall.webp"
            alt="A glowing map of the world at night, with beams of light rising to the Moon from the countries where Citizens live"
            loading="lazy"
            decoding="async"
            className={w.map}
          />
        </picture>
        <Beams view="land" />
        <Beams view="tall" />
      </div>
      <div className={w.moon}>
        <Image src={MOON_IMAGES.full.src} alt="" fill sizes="(min-width: 768px) 24vw, 40vw" />
      </div>
    </Reveal>
  )
}
