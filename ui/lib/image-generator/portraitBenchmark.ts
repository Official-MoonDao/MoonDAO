export type PortraitProviderId = 'comfyicu' | 'flux2-klein-4b' | 'gemini-3.1-flash-image'

export interface PortraitProviderConfig {
  id: PortraitProviderId
  label: string
  modelLabel: string
  estimatedOutputCostUsd: number
  estimatedInputCostUsd: number
  costNotes: string
  requiredEnvVars: string[]
}

export interface BenchmarkSample {
  providerId: PortraitProviderId
  subjectId: string
  subjectFileName: string
  runIndex: number
  ok: boolean
  totalMs: number
  submitMs?: number
  outputRelativePath?: string
  outputBytes?: number
  error?: string
  dryRun?: boolean
}

export interface ProviderLatencySummary {
  providerId: PortraitProviderId
  label: string
  totalRuns: number
  successCount: number
  failureCount: number
  successRate: number
  minMs: number | null
  medianMs: number | null
  p95Ms: number | null
  maxMs: number | null
  meanMs: number | null
  targetMedianMs: number
  meetsMedianTarget: boolean
  estimatedCostUsdPerPortrait: number
  totalEstimatedCostUsd: number
}

export interface LikenessReportInput {
  generatedAtIso: string
  targetMedianMs: number
  blindByDefault?: boolean
  subjects: Array<{
    subjectId: string
    subjectFileName: string
    referenceRelativePath: string
  }>
  summaries: ProviderLatencySummary[]
  samples: BenchmarkSample[]
}

export const TARGET_MEDIAN_GENERATION_MS = 5000

/**
 * Canonical MoonDAO Citizen portrait prompt for reference-based image editing
 * models (FLUX.2 Klein 4B & Gemini 3.1 Flash Image), aligned with the production
 * Jodorowsky's Dune astronaut spacesuit aesthetic in pages/api/image-gen/citizen-image.ts.
 */
export const CITIZEN_REFERENCE_EDIT_PROMPT = [
  'Create a 1:1 head-and-shoulders astronaut portrait of the exact person in the reference photo,',
  'preserving their true facial identity, facial proportions, eye color, skin tone, and exact hairstyle length and texture.',
  'Tightly cropped at the upper chest so the face and shoulders fill the frame (no lower torso, only one person).',
  'Warm, friendly, natural relaxed expression with evenly well-lit face and flattering soft cinematic key lighting.',
  'Dress the person in a sleek white astronaut spacesuit with a high collar and detailed fabric covering the chest and shoulders,',
  'with no helmet, no visor, no headgear, and no sunglasses.',
  "Render in the painterly style of Jodorowsky's Dune with a surreal watercolor psychedelic cosmic background:",
  'vibrant swirling nebulae in deep purples, blues, pinks, and greens, glowing stars, and ringed planets blending softly around the portrait edges.',
  'No text, no watermarks, no signatures, no logos.',
].join(' ')

export const PORTRAIT_PROVIDERS: Record<PortraitProviderId, PortraitProviderConfig> = {
  comfyicu: {
    id: 'comfyicu',
    label: 'Comfy.icu (Baseline)',
    modelLabel: 'Juggernaut XL Lightning + InstantID (L40S)',
    estimatedOutputCostUsd: 0.025,
    estimatedInputCostUsd: 0,
    costNotes: 'Current production workflow (~$0.02–$0.03/run on L40S depending on cold-start duration)',
    requiredEnvVars: ['COMFYICU_API_KEY'],
  },
  'flux2-klein-4b': {
    id: 'flux2-klein-4b',
    label: 'FLUX.2 Klein 4B',
    modelLabel: 'FLUX.2 Klein 4B (Reference Edit)',
    estimatedOutputCostUsd: 0.015,
    estimatedInputCostUsd: 0,
    costNotes: '~$0.015 per reference-based portrait (1K square)',
    requiredEnvVars: ['BFL_API_KEY or FAL_KEY'],
  },
  'gemini-3.1-flash-image': {
    id: 'gemini-3.1-flash-image',
    label: 'Gemini 3.1 Flash Image',
    modelLabel: 'gemini-3.1-flash-image-preview (1K)',
    estimatedOutputCostUsd: 0.067,
    estimatedInputCostUsd: 0.001,
    costNotes: '~$0.067 per 1K output image plus input image & prompt token costs',
    requiredEnvVars: ['GEMINI_API_KEY'],
  },
}

export const ALL_PORTRAIT_PROVIDER_IDS: PortraitProviderId[] = [
  'comfyicu',
  'flux2-klein-4b',
  'gemini-3.1-flash-image',
]

export function parseProviderIds(raw?: string): PortraitProviderId[] {
  if (!raw || !raw.trim()) return [...ALL_PORTRAIT_PROVIDER_IDS]
  const parsed = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const invalid = parsed.filter((id) => !(id in PORTRAIT_PROVIDERS))
  if (invalid.length > 0) {
    throw new Error(
      `Unknown provider(s): ${invalid.join(', ')}. Valid options: ${ALL_PORTRAIT_PROVIDER_IDS.join(', ')}`
    )
  }

  return Array.from(new Set(parsed)) as PortraitProviderId[]
}

/**
 * Computes an interpolated percentile (0..100) from a pre-sorted ascending array.
 */
export function computePercentile(sortedValues: number[], percentile: number): number | null {
  if (sortedValues.length === 0) return null
  if (sortedValues.length === 1) return sortedValues[0]

  const clampedP = Math.max(0, Math.min(100, percentile))
  const rank = (clampedP / 100) * (sortedValues.length - 1)
  const lower = Math.floor(rank)
  const upper = Math.ceil(rank)
  if (lower === upper) return sortedValues[lower]

  const weight = rank - lower
  return sortedValues[lower] * (1 - weight) + sortedValues[upper] * weight
}

export function computeProviderStats(
  providerId: PortraitProviderId,
  samples: BenchmarkSample[],
  targetMedianMs: number = TARGET_MEDIAN_GENERATION_MS
): ProviderLatencySummary {
  const provider = PORTRAIT_PROVIDERS[providerId]
  const providerSamples = samples.filter((s) => s.providerId === providerId)
  const successes = providerSamples.filter((s) => s.ok && Number.isFinite(s.totalMs) && s.totalMs >= 0)
  const sortedLatencies = successes.map((s) => s.totalMs).sort((a, b) => a - b)

  const totalRuns = providerSamples.length
  const successCount = successes.length
  const failureCount = totalRuns - successCount
  const successRate = totalRuns > 0 ? successCount / totalRuns : 0

  const minMs = sortedLatencies.length > 0 ? sortedLatencies[0] : null
  const maxMs = sortedLatencies.length > 0 ? sortedLatencies[sortedLatencies.length - 1] : null
  const medianMs = computePercentile(sortedLatencies, 50)
  const p95Ms = computePercentile(sortedLatencies, 95)
  const meanMs =
    sortedLatencies.length > 0
      ? sortedLatencies.reduce((sum, ms) => sum + ms, 0) / sortedLatencies.length
      : null

  const estimatedCostUsdPerPortrait =
    provider.estimatedOutputCostUsd + provider.estimatedInputCostUsd
  const billableRuns = providerSamples.filter((s) => !s.dryRun && s.ok).length

  return {
    providerId,
    label: provider.label,
    totalRuns,
    successCount,
    failureCount,
    successRate,
    minMs,
    medianMs,
    p95Ms,
    maxMs,
    meanMs,
    targetMedianMs,
    meetsMedianTarget: medianMs !== null && medianMs < targetMedianMs && successRate >= 0.9,
    estimatedCostUsdPerPortrait,
    totalEstimatedCostUsd: Number((billableRuns * estimatedCostUsdPerPortrait).toFixed(4)),
  }
}

export function formatMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—'
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${(ms / 1000).toFixed(2)}s`
}

export function formatBenchmarkSummaryTable(summaries: ProviderLatencySummary[]): string {
  const header = [
    'Provider',
    'Runs',
    'Success',
    'Median',
    'P95',
    'Min / Max',
    'Est. $/Img',
    '<5s Target',
  ]
  const rows = summaries.map((s) => [
    s.label,
    `${s.successCount}/${s.totalRuns}`,
    `${Math.round(s.successRate * 100)}%`,
    formatMs(s.medianMs),
    formatMs(s.p95Ms),
    `${formatMs(s.minMs)} / ${formatMs(s.maxMs)}`,
    `$${s.estimatedCostUsdPerPortrait.toFixed(3)}`,
    s.medianMs === null ? 'N/A' : s.meetsMedianTarget ? 'PASS' : 'FAIL',
  ])

  const widths = header.map((col, idx) =>
    Math.max(col.length, ...rows.map((r) => r[idx].length))
  )

  const formatRow = (cells: string[]) =>
    '| ' + cells.map((cell, idx) => cell.padEnd(widths[idx])).join(' | ') + ' |'

  const divider = '|-' + widths.map((w) => '-'.repeat(w)).join('-|-') + '-|'

  return [formatRow(header), divider, ...rows.map(formatRow)].join('\n')
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Builds a self-contained side-by-side HTML review sheet for evaluating real
 * human likeness, suit/style fidelity, and artifacts across benchmarked providers
 * before switching the production default.
 */
export function buildLikenessReviewHtml(report: LikenessReportInput): string {
  const providerOrder = report.summaries.map((s) => s.providerId)
  const blindLabels = new Map<PortraitProviderId, string>()
  providerOrder.forEach((id, idx) => {
    blindLabels.set(id, `Provider ${String.fromCharCode(65 + idx)}`)
  })

  const summaryRowsHtml = report.summaries
    .map((s) => {
      const badgeClass =
        s.medianMs === null
          ? 'badge-neutral'
          : s.meetsMedianTarget
            ? 'badge-pass'
            : 'badge-fail'
      const badgeText =
        s.medianMs === null
          ? 'NO DATA'
          : s.meetsMedianTarget
            ? `PASS (<${(s.targetMedianMs / 1000).toFixed(0)}s)`
            : `SLOW (>=${(s.targetMedianMs / 1000).toFixed(0)}s)`
      const blindName = blindLabels.get(s.providerId) || s.providerId

      return `
      <tr data-provider="${escapeHtml(s.providerId)}">
        <td>
          <span class="provider-real">${escapeHtml(s.label)}</span>
          <span class="provider-blind">${escapeHtml(blindName)}</span>
        </td>
        <td>${s.successCount}/${s.totalRuns} (${Math.round(s.successRate * 100)}%)</td>
        <td><strong>${escapeHtml(formatMs(s.medianMs))}</strong></td>
        <td>${escapeHtml(formatMs(s.p95Ms))}</td>
        <td>${escapeHtml(formatMs(s.minMs))} / ${escapeHtml(formatMs(s.maxMs))}</td>
        <td>$${s.estimatedCostUsdPerPortrait.toFixed(3)}</td>
        <td><span class="badge ${badgeClass}">${escapeHtml(badgeText)}</span></td>
        <td class="likeness-avg" data-avg-provider="${escapeHtml(s.providerId)}">—</td>
      </tr>`
    })
    .join('\n')

  const subjectBlocksHtml = report.subjects
    .map((subject) => {
      const cardsHtml = providerOrder
        .map((providerId) => {
          const provider = PORTRAIT_PROVIDERS[providerId]
          const blindName = blindLabels.get(providerId) || providerId
          const sample =
            report.samples.find(
              (s) => s.subjectId === subject.subjectId && s.providerId === providerId && s.ok
            ) ||
            report.samples.find(
              (s) => s.subjectId === subject.subjectId && s.providerId === providerId
            )

          const cardKey = `${subject.subjectId}__${providerId}`
          const imgHtml = sample?.outputRelativePath
            ? `<img src="${escapeHtml(sample.outputRelativePath)}" alt="${escapeHtml(subject.subjectFileName)} output" loading="lazy" />`
            : `<div class="placeholder">${escapeHtml(sample?.error || (sample?.dryRun ? 'Dry run — no image generated' : 'No output'))}</div>`

          return `
          <div class="card" data-provider="${escapeHtml(providerId)}" data-subject="${escapeHtml(subject.subjectId)}">
            <div class="card-header">
              <span class="provider-real">${escapeHtml(provider.label)}</span>
              <span class="provider-blind">${escapeHtml(blindName)}</span>
              <span class="latency-pill">${escapeHtml(sample ? formatMs(sample.totalMs) : '—')}</span>
            </div>
            <div class="img-box">${imgHtml}</div>
            <div class="rubric">
              <label>
                Likeness (1–5)
                <select class="score-input" data-field="likeness" data-key="${escapeHtml(cardKey)}" data-provider="${escapeHtml(providerId)}">
                  <option value="">Rate…</option>
                  <option value="1">1 — Different person</option>
                  <option value="2">2 — Weak resemblance</option>
                  <option value="3">3 — Recognizable</option>
                  <option value="4">4 — Strong likeness</option>
                  <option value="5">5 — Spot-on likeness</option>
                </select>
              </label>
              <label>
                Suit &amp; Cosmic Style (1–5)
                <select class="score-input" data-field="style" data-key="${escapeHtml(cardKey)}" data-provider="${escapeHtml(providerId)}">
                  <option value="">Rate…</option>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                  <option value="5">5</option>
                </select>
              </label>
              <label class="checkbox-row">
                <input type="checkbox" class="score-input" data-field="hasArtifact" data-key="${escapeHtml(cardKey)}" data-provider="${escapeHtml(providerId)}" />
                Major artifact / helmet / text defect
              </label>
            </div>
          </div>`
        })
        .join('\n')

      return `
      <section class="subject-section">
        <h3>Subject: ${escapeHtml(subject.subjectFileName)}</h3>
        <div class="comparison-grid">
          <div class="card ref-card">
            <div class="card-header">
              <span>Reference Photo</span>
              <span class="latency-pill">Input</span>
            </div>
            <div class="img-box">
              <img src="${escapeHtml(subject.referenceRelativePath)}" alt="Reference ${escapeHtml(subject.subjectFileName)}" loading="lazy" />
            </div>
            <p class="ref-caption">Compare face shape, eyes, hair, skin tone, and expression against every candidate.</p>
          </div>
          ${cardsHtml}
        </div>
      </section>`
    })
    .join('\n')

  const initialBodyClass = report.blindByDefault ? 'blind-mode' : ''

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MoonDAO Citizen Portrait Provider Benchmark &amp; Likeness Review</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, system-ui, -apple-system, sans-serif; }
    body { margin: 0; padding: 24px; background: #070b18; color: #e2e8f0; }
    h1, h2, h3 { margin: 0 0 12px; color: #f8fafc; }
    .meta { color: #94a3b8; font-size: 13px; margin-bottom: 20px; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 24px; }
    button { background: #1e293b; color: #f8fafc; border: 1px solid rgba(255,255,255,0.16); border-radius: 10px; padding: 8px 14px; font-size: 13px; cursor: pointer; }
    button:hover { background: #334155; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 32px; font-size: 14px; background: #0f172a; border-radius: 12px; overflow: hidden; }
    th, td { padding: 12px 14px; text-align: left; border-bottom: 1px solid rgba(255,255,255,0.08); }
    th { color: #94a3b8; font-weight: 600; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; }
    .badge { display: inline-block; padding: 3px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .badge-pass { background: rgba(16,185,129,0.2); color: #6ee7b7; }
    .badge-fail { background: rgba(239,68,68,0.2); color: #fca5a5; }
    .badge-neutral { background: rgba(148,163,184,0.2); color: #cbd5e1; }
    .subject-section { margin-bottom: 36px; }
    .comparison-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
    .card { background: #0f172a; border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; }
    .ref-card { border-color: rgba(251,191,36,0.35); }
    .card-header { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; font-size: 13px; font-weight: 600; border-bottom: 1px solid rgba(255,255,255,0.08); }
    .latency-pill { font-size: 12px; font-weight: 500; color: #94a3b8; }
    .img-box { aspect-ratio: 1 / 1; background: #020617; display: flex; align-items: center; justify-content: center; }
    .img-box img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .placeholder { padding: 20px; text-align: center; font-size: 12px; color: #94a3b8; }
    .rubric { padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; font-size: 12px; }
    .rubric label { display: flex; flex-direction: column; gap: 4px; color: #cbd5e1; }
    .rubric select { background: #1e293b; color: #f8fafc; border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; padding: 6px 8px; font-size: 12px; }
    .checkbox-row { flex-direction: row !important; align-items: center; gap: 8px !important; }
    .ref-caption { padding: 12px 14px; margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.5; }
    body .provider-blind { display: none; }
    body.blind-mode .provider-real { display: none; }
    body.blind-mode .provider-blind { display: inline; }
  </style>
</head>
<body class="${initialBodyClass}">
  <h1>MoonDAO Citizen Portrait Benchmark &amp; Likeness Review</h1>
  <p class="meta">Generated ${escapeHtml(report.generatedAtIso)} · Target median latency: &lt; ${(report.targetMedianMs / 1000).toFixed(1)}s · Confirm real likeness before switching production provider.</p>

  <div class="toolbar">
    <button type="button" id="toggle-blind">Toggle Blind Mode (Hide/Show Provider Names)</button>
    <button type="button" id="export-scores">Export Likeness Scores JSON</button>
  </div>

  <table>
    <thead>
      <tr>
        <th>Provider</th>
        <th>Success</th>
        <th>Median</th>
        <th>P95</th>
        <th>Min / Max</th>
        <th>Est. Cost / Portrait</th>
        <th>&lt; ${(report.targetMedianMs / 1000).toFixed(0)}s Target</th>
        <th>Avg Likeness</th>
      </tr>
    </thead>
    <tbody>
      ${summaryRowsHtml}
    </tbody>
  </table>

  ${subjectBlocksHtml}

  <script>
    const scores = {};
    function updateAverages() {
      const byProvider = {};
      document.querySelectorAll('select[data-field="likeness"]').forEach((el) => {
        const provider = el.getAttribute('data-provider');
        const val = Number(el.value);
        if (!byProvider[provider]) byProvider[provider] = [];
        if (val > 0) byProvider[provider].push(val);
      });
      Object.entries(byProvider).forEach(([provider, vals]) => {
        const cell = document.querySelector('[data-avg-provider="' + provider + '"]');
        if (!cell) return;
        if (vals.length === 0) { cell.textContent = '—'; return; }
        const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
        cell.textContent = avg.toFixed(2) + ' / 5 (' + vals.length + ')';
      });
    }
    document.querySelectorAll('.score-input').forEach((el) => {
      el.addEventListener('change', () => {
        const key = el.getAttribute('data-key');
        const field = el.getAttribute('data-field');
        const provider = el.getAttribute('data-provider');
        if (!scores[key]) scores[key] = { provider };
        scores[key][field] = el.type === 'checkbox' ? el.checked : (el.value ? Number(el.value) : null);
        updateAverages();
      });
    });
    document.getElementById('toggle-blind')?.addEventListener('click', () => {
      document.body.classList.toggle('blind-mode');
    });
    document.getElementById('export-scores')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), scores }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'portrait-likeness-scores.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  </script>
</body>
</html>
`
}
