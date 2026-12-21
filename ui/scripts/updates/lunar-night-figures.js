/**
 * Draws the hero image and the diagrams for
 * content/updates/2026-12-21-survive-the-lunar-night.md.
 *
 *   node scripts/updates/lunar-night-figures.js [name ...]
 *
 * Each figure is an HTML page rendered in headless Chromium (Playwright) at 2x
 * and saved as JPEG, once at desktop width and once at phone width. Pass one or
 * more figure names to redraw only those.
 */
const fs = require('fs')
const path = require('path')
const sharp = require('sharp')
const { chromium } = require('@playwright/test')

const OUT = path.join(__dirname, '..', '..', 'public', 'assets', 'updates', 'lunar-night')
fs.mkdirSync(OUT, { recursive: true })

const AMBER = '#fbbf24'
const GREEN = '#34d399'
const BLUE = '#60a5fa'
const RED = '#f87171'
const SLATE = '#94a3b8'
const BG = '#060a16'

/* Deterministic star field so a redraw does not move every star. */
function stars(w, h, n, seed = 7) {
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  let out = ''
  for (let i = 0; i < n; i++) {
    const x = (rnd() * w).toFixed(1)
    const y = (rnd() * h).toFixed(1)
    const r = (0.5 + rnd() * 1.1).toFixed(2)
    const o = (0.25 + rnd() * 0.5).toFixed(2)
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="#cbd5e1" opacity="${o}"/>`
  }
  return `<svg class="stars" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${out}</svg>`
}

const page = (w, h, css, body) => `<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@125,600;125,700;125,800&family=Lato:wght@400;700&family=Roboto+Mono:wght@400;500&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${w}px;height:${h}px;background:${BG};overflow:hidden}
body{position:relative;font-family:Lato,system-ui,sans-serif;color:#e2e8f0}
.stars{position:absolute;inset:0}
.mono{font-family:'Roboto Mono',monospace;letter-spacing:.22em;text-transform:uppercase}
.kicker{position:absolute;left:40px;top:40px;font-size:15px;color:#64748b;letter-spacing:.34em}
.h{font-family:Archivo,sans-serif;font-stretch:125%;font-weight:800;color:#fff}
.pill{display:inline-block;font-family:'Roboto Mono',monospace;font-size:12.5px;letter-spacing:.2em;text-transform:uppercase;padding:6px 13px;border-radius:999px;border:1.5px solid}
.pill.live{color:${GREEN};border-color:${GREEN};background:rgba(52,211,153,.1)}
.pill.new{color:${AMBER};border-color:${AMBER};background:rgba(251,191,36,.1)}
.badge{display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;background:${AMBER};color:#0b1020;font-family:Archivo,sans-serif;font-stretch:125%;font-weight:800;font-size:17px;flex:none}
${css}
</style></head><body>${body}</body></html>`

/* ------------------------------------------------------------------ hero */

function hero() {
  const W = 1600
  const H = 900
  const horizon = 600
  const body = `
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="position:absolute;inset:0">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#02040b"/><stop offset=".75" stop-color="#050a1a"/><stop offset="1" stop-color="#0a1330"/>
    </linearGradient>
    <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#10172b"/><stop offset=".35" stop-color="#0a0f1f"/><stop offset="1" stop-color="#04060d"/>
    </linearGradient>
    <radialGradient id="dawn" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#fff3d6" stop-opacity=".95"/><stop offset=".25" stop-color="#fdba74" stop-opacity=".45"/>
      <stop offset=".6" stop-color="#60a5fa" stop-opacity=".12"/><stop offset="1" stop-color="#60a5fa" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fde68a" stop-opacity="0"/><stop offset=".45" stop-color="#fde68a" stop-opacity=".25"/>
      <stop offset=".8" stop-color="#fff7e0"/><stop offset=".93" stop-color="#fde68a" stop-opacity=".5"/><stop offset="1" stop-color="#fde68a" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="lamp" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#ffd27a" stop-opacity=".95"/><stop offset=".3" stop-color="#f59e0b" stop-opacity=".4"/><stop offset="1" stop-color="#f59e0b" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="pool" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#f59e0b" stop-opacity=".42"/><stop offset=".55" stop-color="#b45309" stop-opacity=".14"/><stop offset="1" stop-color="#b45309" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="hull" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#0d1322"/><stop offset=".55" stop-color="#141c30"/><stop offset="1" stop-color="#27324d"/>
    </linearGradient>
    <clipPath id="above"><rect x="0" y="0" width="${W}" height="${horizon + 6}"/></clipPath>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <!-- sunrise: a glow tucked behind the limb, and a thin lit line on the horizon -->
  <g clip-path="url(#above)"><ellipse cx="1240" cy="${horizon + 8}" rx="600" ry="95" fill="url(#dawn)"/></g>
  <!-- ground -->
  <path d="M0 ${horizon + 14} Q 800 ${horizon - 22} ${W} ${horizon + 10} L ${W} ${H} L 0 ${H} Z" fill="url(#ground)"/>
  <path d="M700 ${horizon - 5} Q 1180 ${horizon - 15} ${W} ${horizon + 10}" stroke="url(#rim)" stroke-width="3" fill="none"/>
  <!-- distant relief -->
  <path d="M0 ${horizon + 14} Q 120 ${horizon - 16} 250 ${horizon + 6} Q 330 ${horizon - 4} 420 ${horizon + 4} L 420 ${horizon + 30} L 0 ${horizon + 30}Z" fill="#0c1222"/>
  <!-- craters and rocks, barely lit -->
  <g fill="none" stroke="#1b2540" stroke-width="2">
    <ellipse cx="330" cy="742" rx="150" ry="20"/><ellipse cx="1290" cy="770" rx="210" ry="26"/>
    <ellipse cx="1040" cy="668" rx="70" ry="8"/><ellipse cx="520" cy="660" rx="46" ry="6"/>
  </g>
  <g fill="#0f1628"><ellipse cx="610" cy="720" rx="16" ry="7"/><ellipse cx="1010" cy="748" rx="22" ry="9"/><ellipse cx="1130" cy="712" rx="9" ry="4"/><ellipse cx="455" cy="700" rx="8" ry="3.5"/></g>
  <!-- warm pool of light on the regolith -->
  <ellipse cx="800" cy="712" rx="380" ry="58" fill="url(#pool)"/>
  <!-- lander -->
  <g transform="translate(800 705) scale(1.45) translate(-800 -705)">
    <!-- legs -->
    <g stroke="#27324d" stroke-width="7" stroke-linecap="round" fill="none">
      <path d="M720 610 L 664 700"/><path d="M880 610 L 936 700"/>
      <path d="M738 640 L 690 668" stroke-width="4"/><path d="M862 640 L 910 668" stroke-width="4"/>
    </g>
    <g fill="#27324d"><rect x="642" y="698" width="46" height="7" rx="3.5"/><rect x="912" y="698" width="46" height="7" rx="3.5"/></g>
    <!-- engine bell -->
    <path d="M778 650 L 822 650 L 836 682 L 764 682 Z" fill="#0b101d" stroke="#1e2942" stroke-width="2"/>
    <!-- body -->
    <path d="M706 560 L 728 524 L 872 524 L 894 560 L 894 650 L 706 650 Z" fill="url(#hull)" stroke="#2b3756" stroke-width="2"/>
    <path d="M706 560 L 894 560" stroke="#2b3756" stroke-width="2"/>
    <!-- sunrise catching the right edge -->
    <path d="M894 560 L 894 650" stroke="#fde68a" stroke-width="2.5" opacity=".75"/>
    <path d="M872 524 L 894 560" stroke="#fde68a" stroke-width="2" opacity=".5"/>
    <!-- folded solar panels, dark -->
    <rect x="596" y="566" width="104" height="54" rx="3" fill="#0a0f1c" stroke="#1e2942" stroke-width="2"/>
    <rect x="900" y="566" width="104" height="54" rx="3" fill="#0d1424" stroke="#2b3756" stroke-width="2"/>
    <g stroke="#1e2942" stroke-width="1.5"><path d="M631 566v54M665 566v54M935 566v54M969 566v54"/></g>
    <!-- mast -->
    <path d="M800 524 L 800 468" stroke="#2b3756" stroke-width="4"/><circle cx="800" cy="464" r="6" fill="#2b3756"/>
    <!-- the one light still on -->
    <circle cx="800" cy="604" r="78" fill="url(#lamp)"/>
    <rect x="780" y="590" width="40" height="28" rx="5" fill="#ffd98a"/>
    <rect x="780" y="590" width="40" height="28" rx="5" fill="none" stroke="#fff3d6" stroke-width="1.5"/>
  </g>
</svg>
${stars(W, 560, 170, 11)}`
  return [{ file: 'hero.jpg', w: W, h: H, scale: 1, quality: 86, html: page(W, H, '', body) }]
}

/* ------------------------------------------------------ capability ladder */

const RUNGS = [
  { n: 0, name: 'Touchdown', bar: 'Land upright and keep working', state: 'live' },
  { n: 1, name: 'First Tracks', bar: 'Leave the lander and drive 10 meters', state: 'live' },
  { n: 2, name: 'Water Ice', bar: 'Confirm water ice from the lunar surface', state: 'live' },
  { n: 3, name: 'Night Shift', bar: 'Survive the lunar night', state: 'new' },
]
const pill = (state) =>
  state === 'new'
    ? `<span class="pill new">New · now open</span>`
    : `<span class="pill live">Live on Arbitrum</span>`

function ladder() {
  const css = `
.step{position:absolute;width:240px;bottom:42px;background:linear-gradient(#0d1329,#111c45);border-top:4px solid ${GREEN}}
.step.new{border-top-color:${AMBER};box-shadow:0 -6px 26px -4px rgba(251,191,36,.55), 0 0 30px -6px rgba(251,191,36,.35)}
.step .pill{position:absolute;left:14px;top:20px}
.step .num{position:absolute;left:18px;bottom:6px;font-size:66px;color:#27336a;line-height:1}
.txt{position:absolute;width:200px}
.txt .r{font-size:13.5px;color:${SLATE};letter-spacing:.24em}
.txt .n{font-size:25px;margin-top:9px;line-height:1.1}
.txt .n.new{color:${AMBER}}
.txt .b{font-size:17.5px;color:${SLATE};margin-top:11px;line-height:1.22}
.base{position:absolute;left:40px;right:40px;bottom:40px;height:3px;background:#334155}`
  const tops = [362, 292, 222, 152]
  const H = 525
  const wide =
    stars(1040, H, 40, 5) +
    `<div class="kicker mono">The capability ladder</div>` +
    RUNGS.map((r, i) => {
      const x = 40 + i * 240
      const top = tops[i]
      return `<div class="txt" style="left:${x + 14}px;top:${top - 122}px"><div class="r mono">Rung ${r.n}</div><div class="n h ${r.state === 'new' ? 'new' : ''}">${r.name}</div><div class="b">${r.bar}</div></div>
<div class="step ${r.state === 'new' ? 'new' : ''}" style="left:${x}px;height:${H - 42 - top}px">${pill(r.state)}<div class="num h">${r.n}</div></div>`
    }).join('') +
    `<div class="base"></div>`

  const ncss = `
.card{position:absolute;right:30px;height:181px;border-radius:14px;background:linear-gradient(#0d1329,#111c45);border-left:5px solid ${GREEN}}
.card.new{border-left-color:${AMBER};box-shadow:0 0 34px -8px rgba(251,191,36,.5)}
.card .num{position:absolute;left:26px;top:28px;font-size:76px;color:#27336a;line-height:1}
.card .t{position:absolute;left:100px;top:24px;right:16px}
.card .r{font-size:15px;color:${SLATE};letter-spacing:.24em}
.card .n{font-size:32px;margin-top:8px;line-height:1.1}
.card .n.new{color:${AMBER}}
.card .b{font-size:21.5px;color:${SLATE};margin-top:9px}
.card .pill{margin-top:13px;font-size:14px}
.kicker{left:30px;top:32px}`
  const narrow =
    stars(800, 887, 40, 9) +
    `<div class="kicker mono">The capability ladder</div>` +
    RUNGS.map(
      (r, i) =>
        `<div class="card ${r.state === 'new' ? 'new' : ''}" style="left:${30 + i * 40}px;top:${75 + i * 196}px"><div class="num h">${r.n}</div><div class="t"><div class="r mono">Rung ${r.n}</div><div class="n h ${r.state === 'new' ? 'new' : ''}">${r.name}</div><div class="b">${r.bar}</div>${pill(r.state)}</div></div>`
    ).join('')
  return [
    { file: 'capability-ladder.jpg', w: 1040, h: H, html: page(1040, H, css, wide) },
    { file: 'capability-ladder-narrow.jpg', w: 800, h: 887, html: page(800, 887, ncss, narrow) },
  ]
}

/* --------------------------------------------------------- qualifying run */

const TESTS = [
  ['Unplugged', 'Nothing crosses the chamber wall into the article except data.'],
  ['Lunar-night conditions', 'Vacuum at or below 1×10⁻⁵ torr and a shroud at or below 100 K, throughout.'],
  ['Ten watts, every hour', 'At least 10.0 W of electricity over every rolling 60 minutes, for 354 hours.'],
  ['No fade', 'Mean power in the last hour is at least 98% of the first hour.'],
  ['Size on the record', 'The article’s mass and the volume it occupies are published.'],
  ['Independent meters', 'The verifier’s own calibrated sensors, installed on day 0 and collected on day 15.'],
  ['Buyable energy', 'An invoice or a published price for the fuel or stored energy used.'],
]

function chamberScene(w, h, narrow) {
  // Coordinates are for a 960×400 scene; the narrow scene is 740×470.
  const cx = w / 2
  const cw = narrow ? 470 : 520
  const ch = narrow ? 250 : 250
  const x0 = cx - cw / 2 + (narrow ? 0 : -40)
  const y0 = narrow ? 110 : 80
  const b = (n, x, y) =>
    `<g transform="translate(${x},${y})"><circle r="17" fill="${AMBER}"/><text y="6" text-anchor="middle" font-family="Archivo" font-weight="800" font-size="17" fill="#0b1020" style="font-stretch:125%">${n}</text></g>`
  const mono = (t, x, y, fill = SLATE, anchor = 'start', size = 12.5) =>
    `<text x="${x}" y="${y}" fill="${fill}" font-family="Roboto Mono" font-size="${size}" letter-spacing="2.6" text-anchor="${anchor}">${t}</text>`
  const ax = x0 + cw / 2
  const ay = y0 + ch / 2 + 8
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <radialGradient id="warm"><stop offset="0" stop-color="#f59e0b" stop-opacity=".5"/><stop offset="1" stop-color="#f59e0b" stop-opacity="0"/></radialGradient>
    <linearGradient id="cold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1b3a"/><stop offset="1" stop-color="#0a1430"/></linearGradient>
  </defs>
  <!-- chamber wall -->
  <rect x="${x0}" y="${y0}" width="${cw}" height="${ch}" rx="${ch / 2}" fill="#0c1226" stroke="#475569" stroke-width="6"/>
  <!-- cold shroud -->
  <rect x="${x0 + 20}" y="${y0 + 20}" width="${cw - 40}" height="${ch - 40}" rx="${(ch - 40) / 2}" fill="url(#cold)" stroke="${BLUE}" stroke-width="2.5" stroke-dasharray="2 7" stroke-linecap="round"/>
  ${mono('COLD SHROUD ≤ 100 K', ax, y0 + 50, BLUE, 'middle')}
  ${mono('VACUUM ≤ 1×10⁻⁵ TORR', ax, y0 + ch - 38, '#7dd3fc', 'middle')}
  <!-- the article -->
  <circle cx="${ax}" cy="${ay}" r="80" fill="url(#warm)"/>
  <rect x="${ax - 58}" y="${ay - 34}" width="116" height="62" rx="7" fill="#3b2a0f" stroke="${AMBER}" stroke-width="2.5"/>
  <path d="M${ax - 58} ${ay - 12} h116" stroke="${AMBER}" stroke-width="1.5" opacity=".6"/>
  <text x="${ax}" y="${ay + 14}" text-anchor="middle" font-family="Archivo" font-weight="800" font-size="19" fill="#fde68a" style="font-stretch:125%">≥ 10.0 W</text>
  <!-- data line out through the wall -->
  <path d="M${ax + 58} ${ay - 4} H ${x0 + cw + (narrow ? 26 : 70)}" stroke="${AMBER}" stroke-width="2" stroke-dasharray="6 6" fill="none"/>
  <path d="M${x0 + cw + (narrow ? 26 : 70)} ${ay - 4} l-10 -6 v12z" fill="${AMBER}"/>
  ${narrow ? mono('DATA ONLY', x0 + cw + 34, ay - 22, AMBER, 'start', 11.5) : mono('DATA ONLY', x0 + cw + 84, ay, AMBER)}
  <!-- no power in -->
  <g transform="translate(${x0 - (narrow ? 62 : 104)},${ay - 4})">
    <path d="M0 0 h${narrow ? 44 : 76}" stroke="#64748b" stroke-width="3"/>
    <rect x="-26" y="-11" width="26" height="22" rx="4" fill="none" stroke="#64748b" stroke-width="3"/>
    <path d="M-36 -6 h10 M-36 6 h10" stroke="#64748b" stroke-width="3"/>
    <path d="M${narrow ? 4 : 18} -20 l36 40 M${narrow ? 40 : 54} -20 l-36 40" stroke="${RED}" stroke-width="4" stroke-linecap="round"/>
  </g>
  ${narrow ? mono('NO POWER IN', x0 - 112, ay - 44, RED, 'start', 11) : mono('NO POWER, HEAT OR FUEL IN', x0 - 150, ay - 42, RED)}
  <!-- clock -->
  <g transform="translate(${narrow ? w - 78 : w - 120},${narrow ? 56 : 70})">
    <circle r="30" fill="none" stroke="${SLATE}" stroke-width="2.5"/><path d="M0 -18 V0 L13 9" stroke="${SLATE}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  </g>
  ${mono('354 HOURS', narrow ? w - 78 : w - 120, narrow ? 112 : 126, '#e2e8f0', 'middle')}
  ${mono('DAY 0 · WEIGHED AND SEALED', narrow ? 24 : 40, narrow ? 46 : 46, SLATE)}
  ${mono('DAY 15 · SEALS CHECKED, FILES COLLECTED', narrow ? 24 : 40, h - 26, SLATE)}
  ${b(1, x0 - (narrow ? 16 : 36), ay - 4 + 44)}
  ${b(2, x0 + 64, y0 + 22)}
  ${b(3, ax - 84, ay - 30)}
  ${b(4, ax + 84, ay + 34)}
  ${b(5, narrow ? 40 : 56, narrow ? 76 : 80)}
  ${b(6, x0 + cw + (narrow ? 10 : 46), ay - 4 + 40)}
  ${b(7, ax - 84, ay + 36)}
</svg>`
}

function qualifying() {
  const css = `
.scene{position:absolute;left:40px;right:40px;top:84px;border-radius:26px;background:linear-gradient(#0a1030,#0c1124);overflow:hidden}
.rows{position:absolute;left:40px;right:40px}
.row{display:flex;align-items:center;gap:17px;border:1px solid #1e293b;border-radius:16px;background:#0a0f1e;padding:0 18px;margin-bottom:9px}
.row .n{font-size:17.5px;width:250px;flex:none}
.row .d{font-size:16.5px;color:${SLATE};line-height:1.3}`
  const rows = (h) =>
    TESTS.map(
      ([n, d], i) =>
        `<div class="row" style="height:${h}px"><div class="badge">${i + 1}</div><div class="n h">${n}</div><div class="d">${d}</div></div>`
    ).join('')
  const H = 84 + 400 + 18 + 7 * 67 + 30
  const wide =
    stars(1040, H, 50, 3) +
    `<div class="kicker mono">A qualifying run · seven tests, all required</div>
<div class="scene" style="height:400px">${chamberScene(960, 400, false)}</div>
<div class="rows" style="top:${84 + 400 + 18}px">${rows(58)}</div>`

  const ncss =
    css +
    `.kicker{left:30px;top:30px;font-size:13.5px;letter-spacing:.28em}
.scene{left:30px;right:30px;top:70px}
.rows{left:30px;right:30px}
.row{align-items:flex-start;padding:15px 18px;height:auto!important}
.row .n{width:auto;font-size:19px}
.row .d{font-size:18.5px;margin-top:6px}
.row .c{flex:1}`
  const nrows = TESTS.map(
    ([n, d], i) =>
      `<div class="row"><div class="badge">${i + 1}</div><div class="c"><div class="n h">${n}</div><div class="d">${d}</div></div></div>`
  ).join('')
  const NH = 70 + 470 + 18 + 7 * 92 + 8
  const narrow =
    stars(800, NH, 50, 4) +
    `<div class="kicker mono">A qualifying run · seven tests</div>
<div class="scene" style="height:470px">${chamberScene(740, 470, true)}</div>
<div class="rows" style="top:${70 + 470 + 18}px">${nrows}</div>`
  return [
    { file: 'qualifying-run.jpg', w: 1040, h: H, html: page(1040, H, css, wide) },
    { file: 'qualifying-run-narrow.jpg', w: 800, h: NH, html: page(800, NH, ncss, narrow), fit: true },
  ]
}

const FIGURES = { hero, ladder, qualifying }
module.exports = { FIGURES, page, stars, AMBER, GREEN, BLUE, RED, SLATE }

async function main() {
  // Later figure files register themselves on FIGURES before this runs.
  try {
    require('./lunar-night-figures-data.js')
  } catch (e) {
    if (e.code !== 'MODULE_NOT_FOUND') throw e
  }
  const want = process.argv.slice(2)
  const names = want.length ? want : Object.keys(FIGURES)
  const browser = await chromium.launch()
  for (const name of names) {
    for (const fig of FIGURES[name]()) {
      const scale = fig.scale || 2
      const ctx = await browser.newContext({
        viewport: { width: fig.w, height: fig.h },
        deviceScaleFactor: scale,
      })
      const p = await ctx.newPage()
      await p.setContent(fig.html, { waitUntil: 'networkidle' })
      await p.evaluate(() => document.fonts.ready)
      const png = await p.screenshot({ fullPage: !!fig.fit })
      await ctx.close()
      const file = path.join(OUT, fig.file)
      await sharp(png).jpeg({ quality: fig.quality || 84, mozjpeg: true }).toFile(file)
      const m = await sharp(file).metadata()
      console.log(fig.file, `${m.width}x${m.height}`, `${Math.round(fs.statSync(file).size / 1024)} KB`)
    }
  }
  await browser.close()
}

if (require.main === module) main()
