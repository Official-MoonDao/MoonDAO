/**
 * The approaches comparison for the Night Shift launch post. Registers itself
 * on FIGURES in lunar-night-figures.js; run it through that script:
 *
 *   node scripts/updates/lunar-night-figures.js approaches
 *
 * Every value here is as published by the organization named. "Not published"
 * means exactly that; do not fill a gap with an estimate.
 */
const { FIGURES, page, stars, AMBER, GREEN, BLUE, SLATE } = require('./lunar-night-figures.js')

const VIOLET = '#a78bfa'

const GROUPS = [
  {
    name: 'Americium decay heat',
    note: 'Steady for decades. Fuel can be bought under contract.',
    color: AMBER,
    icon: 'atom',
    systems: [
      {
        name: 'Zeno Power Harmonia',
        how: 'Stirling engine',
        out: 'Not published',
        status: 'Design review passed, April 2026',
      },
      {
        name: 'Perpetual Atomics',
        how: 'Thermoelectrics',
        out: '10 W from 200 W of heat',
        status: 'Fueled heater core, April 2026',
      },
    ],
  },
  {
    name: 'Chemical reaction',
    note: 'No radioactive material. Reactants run down.',
    color: GREEN,
    icon: 'flame',
    systems: [
      {
        name: 'Voyager NITE',
        how: 'Metal oxidation and a fuel cell',
        out: '0 to 20+ W, claimed',
        status: 'No update found since 2023',
      },
    ],
  },
  {
    name: 'Stored electricity',
    note: 'Charged by day, drained by night.',
    color: BLUE,
    icon: 'cell',
    systems: [
      {
        name: 'Venturi Space battery',
        how: 'Battery pack',
        out: 'Set by pack size',
        status: 'First flight planned January 2027',
      },
    ],
  },
  {
    name: 'State isotope programs',
    note: 'Proven in flight. Fuel is not for sale.',
    color: VIOLET,
    icon: 'flag',
    systems: [
      {
        name: 'CNNC',
        how: 'Plutonium-238 generator',
        out: 'Not officially published',
        status: 'Working on Chang’e 4 since 2019',
      },
      {
        name: 'Rosatom',
        how: 'Plutonium-238 heater units',
        out: 'Heat only, so far',
        status: 'Flown on Chang’e 3 and 4',
      },
      {
        name: 'ISRO and BARC',
        how: 'Americium-241 heater units',
        out: 'Heat only',
        status: 'Reported flown in lunar orbit, 2023',
      },
    ],
  },
]

function icon(kind, c, s = 44) {
  const a = `fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`
  const inner = {
    atom: `<circle cx="22" cy="22" r="3.6" fill="${c}"/><ellipse cx="22" cy="22" rx="18" ry="7" ${a}/><ellipse cx="22" cy="22" rx="18" ry="7" transform="rotate(60 22 22)" ${a}/><ellipse cx="22" cy="22" rx="18" ry="7" transform="rotate(120 22 22)" ${a}/>`,
    flame: `<path d="M22 4c2 8 11 11 11 21a11 11 0 0 1-22 0c0-5 3-7 4-11 2 3 3 4 4 4 1-4 1-9 3-14z" ${a}/><path d="M22 38a5 5 0 0 0 5-5c0-3-3-4-5-8-2 4-5 5-5 8a5 5 0 0 0 5 5z" fill="${c}" opacity=".55"/>`,
    cell: `<rect x="5" y="12" width="30" height="20" rx="3" ${a}/><path d="M39 18v8" ${a}/><rect x="9" y="16" width="7" height="12" fill="${c}"/><rect x="18" y="16" width="7" height="12" fill="${c}" opacity=".55"/>`,
    flag: `<path d="M9 40V5" ${a}/><path d="M9 7h24l-5 8 5 8H9" ${a}/>`,
  }[kind]
  return `<svg width="${s}" height="${s}" viewBox="0 0 44 44">${inner}</svg>`
}

function approaches() {
  const css = `
.cols{position:absolute;left:40px;right:40px;top:92px;display:grid;grid-template-columns:38px 1.25fr 1.2fr 1.15fr 1.5fr;column-gap:16px;font-size:12px;color:#64748b}
.g{position:absolute;left:40px;right:40px;border-radius:12px;background:linear-gradient(#0d1329,#101a3f);border-left:5px solid var(--c)}
.gh{display:flex;align-items:center;gap:14px;padding:14px 18px 10px}
.gh .n{font-size:21px;color:var(--c)}
.gh .t{font-size:15.5px;color:${SLATE};margin-left:auto;text-align:right}
.row{display:grid;grid-template-columns:20px 1.25fr 1.2fr 1.15fr 1.5fr;column-gap:16px;align-items:center;height:46px;padding:0 18px;border-top:1px solid rgba(148,163,184,.16);font-size:16.5px;color:#cbd5e1}
.row .nm{font-weight:700;color:#fff;font-size:17.5px}
.row .dot{width:9px;height:9px;border-radius:50%;background:var(--c)}
.row .np{color:#64748b}`
  const HEAD = 62
  const ROW = 46
  const GAP = 14
  let y = 122
  const blocks = GROUPS.map((g) => {
    const h = HEAD + g.systems.length * ROW + 4
    const html = `<div class="g" style="top:${y}px;height:${h}px;--c:${g.color}">
<div class="gh">${icon(g.icon, g.color, 36)}<div class="n h">${g.name}</div><div class="t">${g.note}</div></div>
${g.systems
  .map(
    (s) =>
      `<div class="row"><div class="dot"></div><div class="nm">${s.name}</div><div>${s.how}</div><div class="${/^Not/.test(s.out) ? 'np' : ''}">${s.out}</div><div>${s.status}</div></div>`
  )
  .join('')}
</div>`
    y += h + GAP
    return html
  }).join('')
  const H = y + 26
  const wide =
    stars(1040, H, 46, 11) +
    `<div class="kicker mono">Four ways to make power in the dark</div>
<div class="cols mono"><div></div><div>System</div><div>Converter</div><div>Electrical output</div><div>Where it stands</div></div>` +
    blocks

  const ncss = `
.kicker{left:30px;top:32px;font-size:16px}
.g{position:absolute;left:30px;right:30px;border-radius:14px;background:linear-gradient(#0d1329,#101a3f);border-left:6px solid var(--c)}
.gh{display:flex;align-items:center;gap:16px;padding:20px 22px 4px}
.gh .n{font-size:27px;color:var(--c);line-height:1.1}
.gt{padding:6px 22px 16px;font-size:21px;color:${SLATE}}
.sys{padding:16px 22px 18px;border-top:1px solid rgba(148,163,184,.18)}
.sys .nm{font-weight:700;color:#fff;font-size:25px}
.kv{display:grid;grid-template-columns:150px 1fr;column-gap:12px;margin-top:8px;font-size:21px;color:#cbd5e1;line-height:1.3}
.kv .k{font-family:'Roboto Mono',monospace;font-size:13.5px;letter-spacing:.18em;text-transform:uppercase;color:#64748b;padding-top:6px}
.kv .np{color:#64748b}`
  const NHEAD = 122
  const NSYS = 158
  let ny = 80
  const nblocks = GROUPS.map((g) => {
    const h = NHEAD + g.systems.length * NSYS
    const html = `<div class="g" style="top:${ny}px;height:${h}px;--c:${g.color}">
<div class="gh">${icon(g.icon, g.color, 42)}<div class="n h">${g.name}</div></div>
<div class="gt">${g.note}</div>
${g.systems
  .map(
    (s) =>
      `<div class="sys"><div class="nm">${s.name}</div><div class="kv"><div class="k">Converter</div><div>${s.how}</div><div class="k">Output</div><div class="${/^Not/.test(s.out) ? 'np' : ''}">${s.out}</div><div class="k">Status</div><div>${s.status}</div></div></div>`
  )
  .join('')}
</div>`
    ny += h + 18
    return html
  }).join('')
  const NH = ny + 14
  const narrow = stars(800, NH, 50, 13) + `<div class="kicker mono">Four ways to make power in the dark</div>` + nblocks
  return [
    { file: 'approaches.jpg', w: 1040, h: H, html: page(1040, H, css, wide) },
    { file: 'approaches-narrow.jpg', w: 800, h: NH, html: page(800, NH, ncss, narrow) },
  ]
}

FIGURES.approaches = approaches
