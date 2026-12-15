/**
 * Draws the animated SVG figures and the hero image for
 * content/updates/2026-12-14-peer-evaluation.md.
 *
 *   node scripts/updates/peer-evaluation-figures.js
 *
 * Each figure is CSS-animated and loops. Its resting styles are the final
 * state, so readers with reduced motion (and the static hero render) see the
 * finished picture.
 */
const fs = require('fs')
const path = require('path')
const sharp = require('sharp')

const OUT = path.join(__dirname, '..', '..', 'public', 'assets', 'updates', 'peer-evaluation')
fs.mkdirSync(OUT, { recursive: true })

const FONT = "Lato,'Segoe UI',system-ui,-apple-system,Roboto,sans-serif"
const MONO = "'Roboto Mono',ui-monospace,Consolas,monospace"
const BLUE = '#60a5fa'
const PURPLE = '#a78bfa'
const AMBER = '#fbbf24'

function svg(w, h, css, body, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label}">
<defs>
<linearGradient id="bar" x1="0" x2="1"><stop offset="0" stop-color="${BLUE}"/><stop offset="1" stop-color="${PURPLE}"/></linearGradient>
<radialGradient id="glow"><stop offset="0" stop-color="${BLUE}" stop-opacity=".55"/><stop offset="1" stop-color="${BLUE}" stop-opacity="0"/></radialGradient>
</defs>
<style>
text{font-family:${FONT};fill:#e2e8f0}
.mono{font-family:${MONO};letter-spacing:.16em;font-size:12px;fill:#93c5fd}
.muted{fill:#94a3b8}
.h{font-weight:700;fill:#fff}
${css}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}
</style>
${body}
</svg>
`
}

const write = (name, content) => fs.writeFileSync(path.join(OUT, name), content)

const ring = (cx, cy, r, n, offset = -Math.PI / 2) =>
  Array.from({ length: n }, (_, i) => {
    const a = offset + (i / n) * Math.PI * 2
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  })

const f = (n) => Math.round(n * 10) / 10

/* ---------- Figure 1: who decides ---------- */

function whoDecides(narrow) {
  const pw = narrow ? 380 : 370
  const panels = narrow
    ? [
        [0, 0],
        [0, 420],
      ]
    : [
        [0, 0],
        [390, 0],
      ]
  const W = narrow ? 380 : 760
  const H = narrow ? 820 : 400
  let body = ''

  // Before: everything funnels into two reviewers.
  {
    const [px, py] = panels[0]
    const cx = px + pw / 2
    const cy = py + 225
    const reviewers = [
      [cx - 20, cy],
      [cx + 20, cy],
    ]
    body += `<rect x="${px}" y="${py}" width="${pw}" height="400" rx="16" fill="#0b1226" stroke="#ffffff" stroke-opacity=".08"/>`
    body += `<text x="${px + 24}" y="${py + 38}" class="mono" style="fill:${AMBER}">BEFORE</text>`
    body += `<text x="${px + 24}" y="${py + 66}" class="h" font-size="19">A few people judged everyone</text>`
    const nodes = ring(cx, cy, 115, 12)
    nodes.forEach(([x, y], i) => {
      const [rx, ry] = x < cx ? reviewers[0] : reviewers[1]
      body += `<line x1="${f(x)}" y1="${f(y)}" x2="${rx}" y2="${ry}" stroke="#fff" stroke-opacity=".1"/>`
      body += `<circle cx="${f(x)}" cy="${f(y)}" r="8" fill="#475569" class="wait" style="animation-delay:${(i * 0.45).toFixed(2)}s"/>`
      body += `<circle cx="${rx}" cy="${ry}" r="4" fill="${AMBER}" class="travel" style="--dx:${f(x - rx)}px;--dy:${f(y - ry)}px;animation-delay:${(i * 0.9).toFixed(2)}s"/>`
    })
    reviewers.forEach(([x, y]) => {
      body += `<circle cx="${x}" cy="${y}" r="17" fill="${AMBER}" fill-opacity=".18" stroke="${AMBER}" stroke-width="2"/>`
    })
    body += `<text x="${cx}" y="${py + 380}" text-anchor="middle" class="muted" font-size="15">Every submission waits on the same reviewers</text>`
  }

  // Now: any Citizen can compare any pair.
  {
    const [px, py] = panels[1]
    const cx = px + pw / 2
    const cy = py + 225
    body += `<rect x="${px}" y="${py}" width="${pw}" height="400" rx="16" fill="#0b1226" stroke="${BLUE}" stroke-opacity=".25"/>`
    body += `<text x="${px + 24}" y="${py + 38}" class="mono">NOW</text>`
    body += `<text x="${px + 24}" y="${py + 66}" class="h" font-size="19">Every Citizen can evaluate</text>`
    const nodes = ring(cx, cy, 115, 12)
    const pairs = [
      [0, 5],
      [3, 9],
      [7, 1],
      [10, 4],
      [2, 8],
      [6, 11],
      [9, 0],
      [5, 10],
      [1, 6],
      [8, 3],
      [11, 4],
      [2, 7],
    ]
    pairs.forEach(([a, b], k) => {
      const [x1, y1] = nodes[a]
      const [x2, y2] = nodes[b]
      body += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${PURPLE}" stroke-width="2" stroke-linecap="round" class="chord" style="animation-delay:${(k * 0.5).toFixed(1)}s"/>`
    })
    nodes.forEach(([x, y], i) => {
      body += `<circle cx="${f(x)}" cy="${f(y)}" r="22" fill="url(#glow)" class="halo" style="animation-delay:${(i * 0.37).toFixed(2)}s"/>`
      body += `<circle cx="${f(x)}" cy="${f(y)}" r="8" fill="${BLUE}"/>`
    })
    body += `<text x="${cx}" y="${py + 380}" text-anchor="middle" class="muted" font-size="15">Many small judgments, no bottleneck</text>`
  }

  const css = `
.travel{opacity:0;animation:travel 10.8s linear infinite}
@keyframes travel{0%{transform:translate(var(--dx),var(--dy));opacity:0}5%{opacity:1}70%{transform:translate(0,0);opacity:1}75%,100%{transform:translate(0,0);opacity:0}}
.wait{animation:wait 5.4s ease-in-out infinite}
@keyframes wait{0%,100%{fill:#475569}50%{fill:#64748b}}
.chord{opacity:.35;animation:chord 6s ease-in-out infinite both}
@keyframes chord{0%{opacity:.06}6%{opacity:1}22%{opacity:.06}100%{opacity:.06}}
.halo{opacity:.4;animation:halo 4.4s ease-in-out infinite both}
@keyframes halo{0%,100%{opacity:.15}50%{opacity:.9}}
`
  return svg(
    W,
    H,
    css,
    body,
    'Before: twelve submissions all funnel into two reviewers. Now: twelve Citizens connected by many comparison lines, with no center.'
  )
}

/* ---------- Figure 2: a matchup ---------- */

const CARDS = [
  {
    area: 'RESEARCH',
    title: ['Published an open-source', 'lunar timekeeping library'],
    desc: 'Adopted by two student CubeSat teams',
    proof: 'github.com/…/lunar-time',
    handle: 'by @selene.builds',
    initials: 'SB',
  },
  {
    area: 'COMMUNITY',
    title: ['Ran a space-careers night', 'for 40 high-school students'],
    desc: 'Talks from two aerospace engineers',
    proof: 'photos and recap post',
    handle: 'by @orbit.kai',
    initials: 'OK',
  },
]

function card(x, y, w, h, c, side) {
  let s = `<g class="${side === 'A' ? 'cardA' : 'cardB'}">`
  s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="#0f172a" stroke="#fff" stroke-opacity=".12"/>`
  s += `<text x="${x + 22}" y="${y + 32}" class="mono">${side} · ${c.area}</text>`
  s += `<text x="${x + 22}" y="${y + 66}" class="h" font-size="20">${c.title[0]}</text>`
  s += `<text x="${x + 22}" y="${y + 92}" class="h" font-size="20">${c.title[1]}</text>`
  s += `<text x="${x + 22}" y="${y + 122}" class="muted" font-size="15">${c.desc}</text>`
  s += `<text x="${x + 22}" y="${y + 146}" font-size="14" style="fill:#93c5fd">${c.proof}</text>`
  const ay = y + h - 38
  s += `<line x1="${x + 22}" x2="${x + w - 22}" y1="${ay - 26}" y2="${ay - 26}" stroke="#fff" stroke-opacity=".08"/>`
  s += `<g class="hidden">`
  s += `<circle cx="${x + 38}" cy="${ay}" r="15" fill="#1e293b" stroke="#fff" stroke-opacity=".2"/>`
  s += `<text x="${x + 38}" y="${ay + 5}" text-anchor="middle" font-size="15" class="muted">?</text>`
  s += `<text x="${x + 62}" y="${ay + 5}" font-size="15" class="muted">Author hidden until you pick</text>`
  s += `</g><g class="revealed">`
  s += `<circle cx="${x + 38}" cy="${ay}" r="15" fill="url(#bar)"/>`
  s += `<text x="${x + 38}" y="${ay + 5}" text-anchor="middle" font-size="12" class="h">${c.initials}</text>`
  s += `<text x="${x + 62}" y="${ay + 5}" font-size="15" style="fill:#fff">${c.handle}</text>`
  s += `</g></g>`
  if (side === 'A') {
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="none" stroke="${BLUE}" stroke-width="3" class="pickedRing"/>`
  }
  return s
}

function chip(x, y, text, cls, color) {
  const w = text.length * 8.6 + 26
  return `<g class="${cls}"><rect x="${x - w / 2}" y="${y - 17}" width="${w}" height="30" rx="15" fill="${color}" fill-opacity=".18" stroke="${color}"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="14" style="fill:${color};font-weight:700">${text}</text></g>`
}

function button(x, y, w, h, label, cls = '') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#ffffff" fill-opacity=".04" stroke="#fff" stroke-opacity=".2" class="${cls}"/><text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" font-size="15" style="fill:#fff;font-weight:700">${label}</text>`
}

function matchup(narrow) {
  let body = ''
  let W, H, target, chipA, chipB
  if (!narrow) {
    W = 760
    H = 400
    body += card(20, 30, 320, 240, CARDS[0], 'A')
    body += card(420, 30, 320, 240, CARDS[1], 'B')
    body += `<circle cx="380" cy="150" r="26" fill="#0b1226" stroke="#fff" stroke-opacity=".2"/><text x="380" y="155" text-anchor="middle" class="mono" style="letter-spacing:.08em">VS</text>`
    body += `<text x="380" y="314" text-anchor="middle" class="h" font-size="17">Which one had more impact?</text>`
    body += button(20, 334, 220, 46, 'A had more impact', 'btnA')
    body += button(252, 334, 120, 46, 'Neither')
    body += button(384, 334, 124, 46, 'Skip')
    body += button(520, 334, 220, 46, 'B had more impact')
    target = [130, 362]
    chipA = [270, 24]
    chipB = [660, 24]
  } else {
    W = 380
    H = 700
    body += card(20, 20, 340, 240, CARDS[0], 'A')
    body += card(20, 300, 340, 240, CARDS[1], 'B')
    body += `<circle cx="190" cy="280" r="24" fill="#0b1226" stroke="#fff" stroke-opacity=".2"/><text x="190" y="285" text-anchor="middle" class="mono" style="letter-spacing:.08em">VS</text>`
    body += `<text x="190" y="578" text-anchor="middle" class="h" font-size="17">Which one had more impact?</text>`
    body += button(20, 596, 165, 44, 'A had more impact', 'btnA')
    body += button(195, 596, 165, 44, 'B had more impact')
    body += button(20, 648, 165, 44, 'Neither')
    body += button(195, 648, 165, 44, 'Skip')
    target = [102, 620]
    chipA = [296, 16]
    chipB = [282, 296]
  }
  body += chip(chipA[0], chipA[1], '+1 win', 'chipA', '#34d399')
  body += chip(chipB[0], chipB[1], '+1 matchup', 'chipB', '#94a3b8')
  // Cursor: tip at the origin, moved by CSS.
  body += `<g class="cursor" style="--tx:${target[0]}px;--ty:${target[1]}px;--sx:${W - 60}px;--sy:${H + 30}px"><path d="M0 0 L0 22 L6 17 L10 26 L14 24 L10 15 L18 15 Z" fill="#fff" stroke="#0b1226" stroke-width="1.5"/></g>`

  const css = `
.cursor{opacity:0;animation:cursor 9s ease-in-out infinite}
@keyframes cursor{0%{transform:translate(var(--sx),var(--sy));opacity:0}6%{opacity:1}26%{transform:translate(var(--tx),var(--ty)) scale(1)}29%{transform:translate(var(--tx),var(--ty)) scale(.85)}32%{transform:translate(var(--tx),var(--ty)) scale(1)}62%{transform:translate(var(--tx),var(--ty));opacity:1}70%,100%{transform:translate(var(--tx),var(--ty));opacity:0}}
.btnA{fill:#3b82f6;fill-opacity:.9;animation:btnA 9s ease infinite}
@keyframes btnA{0%,28%{fill:#fff;fill-opacity:.04}31%,88%{fill:#3b82f6;fill-opacity:.9}94%,100%{fill:#fff;fill-opacity:.04}}
.pickedRing{animation:ring 9s ease infinite}
@keyframes ring{0%,30%{opacity:0}34%,88%{opacity:1}94%,100%{opacity:0}}
.cardB{opacity:.55;animation:dim 9s ease infinite}
@keyframes dim{0%,30%{opacity:1}35%,88%{opacity:.55}94%,100%{opacity:1}}
.hidden{opacity:0;animation:hide 9s ease infinite}
@keyframes hide{0%,36%{opacity:1}42%,88%{opacity:0}94%,100%{opacity:1}}
.revealed{animation:reveal 9s ease infinite}
@keyframes reveal{0%,38%{opacity:0}44%,88%{opacity:1}94%,100%{opacity:0}}
.chipA,.chipB{animation:chip 9s ease-out infinite}
@keyframes chip{0%,40%{opacity:0;transform:translateY(14px)}48%,84%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(-8px)}}
`
  return svg(
    W,
    H,
    css,
    body,
    'A matchup: two contributions side by side with authors hidden. The evaluator picks A, A gains a win, B gains a matchup, and both authors are revealed.'
  )
}

/* ---------- Figure 3: picks become standings ---------- */

const ROWS = [
  { label: 'Lunar timekeeping library', w: [0.5, 0.74, 0.82], pos: [2, 0, 0] },
  { label: 'Space-careers night', w: [0.75, 0.62, 0.68], pos: [0, 2, 1] },
  { label: 'Rover telemetry dashboard', w: [0.33, 0.66, 0.61], pos: [4, 1, 2] },
  { label: 'Weekly launch newsletter', w: [0.67, 0.48, 0.44], pos: [1, 3, 3] },
  { label: 'Attended a town hall', w: [0.5, 0.2, 0.12], pos: [3, 4, 4] },
]
const PHASES = ['AFTER 10 PICKS', 'AFTER 120 PICKS', 'END OF QUARTER']
// Keyframe stops for phase 1, 2, 3 (start..end), then back to phase 1.
const STOPS = [
  [0, 26],
  [34, 58],
  [66, 90],
]

function standings(narrow) {
  const W = narrow ? 400 : 760
  const top = narrow ? 64 : 76
  const rowH = narrow ? 70 : 58
  const H = top + 5 * rowH + (narrow ? 52 : 44)
  const barX = narrow ? 20 : 300
  const barW = narrow ? 300 : 380
  const barY = narrow ? 32 : 8
  const labelY = narrow ? 20 : 26
  const pctX = W - 20
  const pctY = narrow ? 50 : 26
  const y = (p) => top + p * rowH
  let css = ''
  let body = ''

  PHASES.forEach((label, i) => {
    body += `<text x="20" y="34" class="mono ph${i}">${label}</text>`
  })
  body += `<text x="${W - 20}" y="34" text-anchor="end" class="mono" style="fill:#94a3b8;letter-spacing:.1em">WIN RATE</text>`

  ROWS.forEach((r, i) => {
    const kf = (fn) =>
      `0%,${STOPS[0][1]}%{${fn(0)}}${STOPS[1][0]}%,${STOPS[1][1]}%{${fn(1)}}${STOPS[2][0]}%,${STOPS[2][1]}%{${fn(2)}}100%{${fn(0)}}`
    css += `.row${i}{transform:translateY(${y(r.pos[2])}px);animation:row${i} 13s ease-in-out infinite}@keyframes row${i}{${kf((p) => `transform:translateY(${y(r.pos[p])}px)`)}}\n`
    css += `.bar${i}{transform:scaleX(${r.w[2]});animation:bar${i} 13s ease-in-out infinite}@keyframes bar${i}{${kf((p) => `transform:scaleX(${r.w[p]})`)}}\n`
    body += `<g class="row${i}">`
    body += `<text x="20" y="${labelY}" font-size="${narrow ? 17 : 18}">${r.label}</text>`
    body += `<rect x="${barX}" y="${barY}" width="${barW}" height="22" rx="11" fill="#fff" fill-opacity=".06"/>`
    body += `<rect x="${barX}" y="${barY}" width="${barW}" height="22" rx="11" fill="url(#bar)" class="bar bar${i}"/>`
    if (i === 4) {
      body += `<rect x="${barX}" y="${barY}" width="${barW}" height="22" rx="11" fill="#475569" class="bar cutbar" style="transform:scaleX(${r.w[2]})"/>`
    }
    r.w.forEach((w, p) => {
      body += `<text x="${pctX}" y="${pctY}" text-anchor="end" font-size="16" class="ph${p}" style="font-family:${MONO};fill:#fff">${Math.round(w * 100)}%</text>`
    })
    body += `</g>`
  })

  const cutY = y(4) - (narrow ? 6 : 8)
  body += `<g class="cut"><line x1="20" x2="${W - 20}" y1="${cutY}" y2="${cutY}" stroke="${AMBER}" stroke-dasharray="6 6" stroke-opacity=".8"/>`
  body += `<text x="${W - 20}" y="${cutY - 6}" text-anchor="end" font-size="13" style="fill:${AMBER};font-weight:700">Bottom 25% earn nothing</text></g>`
  body += `<text x="20" y="${H - 16}" font-size="14" class="muted">${narrow ? 'Each bar: share of matchups won.' : 'Each bar is the share of its matchups a contribution has won so far.'}</text>`

  // Phase labels and the cut line.
  const vis = (p) => {
    const parts = []
    STOPS.forEach(([a, b], k) => {
      const v = k === p ? 1 : 0
      parts.push(`${a}%,${b}%{opacity:${v}}`)
    })
    parts.push(`100%{opacity:${p === 0 ? 1 : 0}}`)
    return parts.join('')
  }
  PHASES.forEach((_, p) => {
    css += `.ph${p}{opacity:${p === 2 ? 1 : 0};animation:ph${p} 13s ease infinite}@keyframes ph${p}{${vis(p)}}\n`
  })
  css += `.cut,.cutbar{animation:ph2 13s ease infinite}\n`
  css += `.bar{transform-box:fill-box;transform-origin:left center}\n`

  return svg(
    W,
    H,
    css,
    body,
    'Five contributions ranked by win rate. After 10 picks the order is noisy; after 120 it settles; at the end of the quarter the lunar timekeeping library leads at 82% and the town hall entry, at 12%, falls in the bottom quarter that earns nothing.'
  )
}

/* ---------- Figure 4: quality over quantity ---------- */

function quality(narrow) {
  const W = narrow ? 400 : 760
  const k = narrow ? 340 : 500
  const x0 = narrow ? 20 : 230
  const segs = [0.2025, 0.10125, 0.0675, 0.050625]
  const segLabels = ['×1', '×½', '×⅓', '×¼']
  let body = ''
  let css = ''

  // Builder A
  const aY = narrow ? 76 : 40
  if (narrow) {
    body += `<text x="20" y="28" class="h" font-size="19">Builder A</text>`
    body += `<text x="20" y="52" class="muted" font-size="15">1 contribution · won 80% of matchups</text>`
  } else {
    body += `<text x="20" y="${aY + 18}" class="h" font-size="19">Builder A</text>`
    body += `<text x="20" y="${aY + 42}" class="muted" font-size="15">1 contribution, won 80%</text>`
  }
  body += `<rect x="${x0}" y="${aY}" width="${f(0.64 * k)}" height="38" rx="8" fill="url(#bar)" class="grow g0"/>`
  body += `<text x="${x0 + 14}" y="${aY + 25}" font-size="15" class="h fade f0">0.80² = 0.64</text>`
  body += `<text x="${x0 + f(0.64 * k) + 12}" y="${aY + 26}" font-size="18" class="h fade f0" style="font-family:${MONO}">0.64</text>`

  // Builder B
  const bY = narrow ? 228 : 160
  if (narrow) {
    body += `<text x="20" y="${bY - 72}" class="h" font-size="19">Builder B</text>`
    body += `<text x="20" y="${bY - 48}" class="muted" font-size="15">4 contributions · each won 45%</text>`
  } else {
    body += `<text x="20" y="${bY + 18}" class="h" font-size="19">Builder B</text>`
    body += `<text x="20" y="${bY + 42}" class="muted" font-size="15">4 contributions, each 45%</text>`
  }
  const ghostW = f(0.81 * k)
  body += `<g class="fade f5"><rect x="${x0}" y="${bY - 16}" width="${ghostW}" height="8" rx="4" fill="none" stroke="#94a3b8" stroke-dasharray="4 4"/>`
  body += `<text x="${x0 + ghostW}" y="${bY - 24}" text-anchor="end" font-size="13" class="muted">0.81 if all four counted in full</text></g>`
  let x = x0
  segs.forEach((s, i) => {
    const w = f(s * k)
    body += `<rect x="${f(x)}" y="${bY}" width="${w}" height="38" fill="url(#bar)" fill-opacity="${1 - i * 0.18}" stroke="#0b1226" stroke-width="2" class="grow g${i + 1}"/>`
    // Alternate rows so the labels under the narrow segments don't collide.
    body += `<text x="${f(x + w / 2)}" y="${bY + (i % 2 ? 78 : 60)}" text-anchor="middle" font-size="14" class="muted fade f${i + 1}">${segLabels[i]}</text>`
    x += s * k
  })
  body += `<text x="${f(x) + 12}" y="${bY + 26}" font-size="18" class="h fade f4" style="font-family:${MONO}">0.42</text>`

  const fy = narrow ? bY + 126 : bY + 130
  body += `<text x="20" y="${fy}" class="mono" style="fill:#94a3b8;letter-spacing:.1em">SCORE = WIN RATE²</text>`
  body += `<text x="20" y="${fy + 22}" class="mono" style="fill:#94a3b8;letter-spacing:.1em">BEST ENTRY ×1 · NEXT ×½ · THEN ×⅓ …</text>`
  const H = fy + 40

  // Timeline (8.5s): A grows, then B's entries one by one, then the ghost.
  const grow = [
    [4, 18],
    [24, 32],
    [34, 40],
    [42, 47],
    [49, 54],
  ]
  grow.forEach(([a, b], i) => {
    css += `.g${i}{animation:grow${i} 8.5s ease-out infinite}@keyframes grow${i}{0%,${a}%{transform:scaleX(0);opacity:1}${b}%,92%{transform:scaleX(1);opacity:1}96%,100%{transform:scaleX(1);opacity:0}}\n`
    css += `.f${i}{animation:fade${i} 8.5s ease infinite}@keyframes fade${i}{0%,${b}%{opacity:0}${b + 4}%,92%{opacity:1}96%,100%{opacity:0}}\n`
  })
  css += `.f5{animation:fade5 8.5s ease infinite}@keyframes fade5{0%,60%{opacity:0}66%,92%{opacity:1}96%,100%{opacity:0}}\n`
  css += `.grow{transform-box:fill-box;transform-origin:left center}\n`

  return svg(
    W,
    H,
    css,
    body,
    'Builder A has one contribution that won 80% of its matchups, worth 0.64. Builder B has four that each won 45%, worth 0.20, 0.10, 0.07 and 0.05, for 0.42 in total. Counted in full they would have been 0.81.'
  )
}

/* ---------- Hero (static, rendered to JPEG) ---------- */

function hero() {
  const W = 1280
  const H = 720
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
<radialGradient id="bg" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#1b2550"/><stop offset=".55" stop-color="#0b1026"/><stop offset="1" stop-color="#04060f"/></radialGradient>
<linearGradient id="bar" x1="0" x2="1"><stop offset="0" stop-color="${BLUE}"/><stop offset="1" stop-color="${PURPLE}"/></linearGradient>
<radialGradient id="halo"><stop offset="0" stop-color="${BLUE}" stop-opacity=".6"/><stop offset="1" stop-color="${BLUE}" stop-opacity="0"/></radialGradient>
<radialGradient id="core"><stop offset="0" stop-color="#c4b5fd" stop-opacity=".55"/><stop offset="1" stop-color="#c4b5fd" stop-opacity="0"/></radialGradient>
<filter id="soft"><feGaussianBlur stdDeviation="14"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>`
  // Stars, deterministic.
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 220; i++) {
    s += `<circle cx="${f(rand() * W)}" cy="${f(rand() * H)}" r="${f(rand() * 1.4 + 0.3)}" fill="#fff" opacity="${f(rand() * 0.6 + 0.15)}"/>`
  }
  const cx = 640
  const cy = 360
  const nodes = ring(cx, cy, 285, 24)
  for (let i = 0; i < 24; i++) {
    for (const step of [5, 9, 11]) {
      const j = (i + step) % 24
      if (i < j || step === 11) {
        const [x1, y1] = nodes[i]
        const [x2, y2] = nodes[j]
        const o = step === 11 ? 0.28 : 0.1
        s += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${PURPLE}" stroke-opacity="${o}" stroke-width="1.5"/>`
      }
    }
  }
  s += `<circle cx="${cx}" cy="${cy}" r="285" fill="none" stroke="${BLUE}" stroke-opacity=".18"/>`
  nodes.forEach(([x, y], i) => {
    s += `<circle cx="${f(x)}" cy="${f(y)}" r="26" fill="url(#halo)" opacity="${i % 3 === 0 ? 1 : 0.5}"/>`
    s += `<circle cx="${f(x)}" cy="${f(y)}" r="7" fill="${i % 4 === 0 ? PURPLE : BLUE}"/>`
  })
  s += `<circle cx="${cx}" cy="${cy}" r="230" fill="url(#core)" opacity=".35"/>`
  // Two cards facing off.
  const cardAt = (x, picked) => {
    let c = `<g>`
    if (picked) c += `<rect x="${x - 8}" y="232" width="236" height="272" rx="24" fill="${BLUE}" opacity=".45" filter="url(#soft)"/>`
    c += `<rect x="${x}" y="240" width="220" height="256" rx="20" fill="#0f172a" stroke="${picked ? BLUE : '#ffffff'}" stroke-opacity="${picked ? 1 : 0.18}" stroke-width="${picked ? 3 : 1.5}"/>`
    c += `<rect x="${x + 24}" y="270" width="70" height="12" rx="6" fill="${BLUE}" opacity=".7"/>`
    c += `<rect x="${x + 24}" y="300" width="172" height="16" rx="8" fill="#fff" opacity=".9"/>`
    c += `<rect x="${x + 24}" y="326" width="140" height="16" rx="8" fill="#fff" opacity=".9"/>`
    c += `<rect x="${x + 24}" y="360" width="160" height="10" rx="5" fill="#94a3b8" opacity=".6"/>`
    c += `<rect x="${x + 24}" y="380" width="120" height="10" rx="5" fill="#94a3b8" opacity=".6"/>`
    c += `<line x1="${x + 24}" x2="${x + 196}" y1="425" y2="425" stroke="#fff" stroke-opacity=".1"/>`
    c += `<circle cx="${x + 42}" cy="460" r="16" fill="${picked ? 'url(#bar)' : '#1e293b'}" stroke="#fff" stroke-opacity=".2"/>`
    c += `<rect x="${x + 70}" y="454" width="96" height="12" rx="6" fill="#94a3b8" opacity=".5"/>`
    return c + `</g>`
  }
  s += cardAt(cx - 260, true)
  s += cardAt(cx + 40, false)
  s += `<circle cx="${cx}" cy="368" r="30" fill="#0b1226" stroke="#fff" stroke-opacity=".3" stroke-width="1.5"/>`
  s += `<path d="M${cx - 10} ${360} l7 16 l7 -16 M${cx + 13} ${361} q-6 -3 -9 2 q0 5 7 6 q7 2 1 8 q-4 3 -9 -1" fill="none" stroke="#93c5fd" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`
  s += `</svg>`
  return s
}

write('who-decides.svg', whoDecides(false))
write('who-decides-narrow.svg', whoDecides(true))
write('matchup.svg', matchup(false))
write('matchup-narrow.svg', matchup(true))
write('standings.svg', standings(false))
write('standings-narrow.svg', standings(true))
write('quality.svg', quality(false))
write('quality-narrow.svg', quality(true))

sharp(Buffer.from(hero()))
  .jpeg({ quality: 84, mozjpeg: true })
  .toFile(path.join(OUT, 'hero.jpg'))
  .then((info) => console.log(`hero.jpg ${info.width}x${info.height} ${info.size} bytes`))
