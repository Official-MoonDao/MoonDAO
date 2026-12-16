#!/usr/bin/env ts-node
/**
 * Benchmark AI portrait generation latency, cost, and likeness across:
 *   1. Comfy.icu (current production baseline — InstantID + Juggernaut XL Lightning)
 *   2. FLUX.2 Klein 4B (~$0.015 per reference-based portrait via BFL API or fal.ai)
 *   3. Gemini 3.1 Flash Image (~$0.067 per 1K output + input tokens via Google Gemini API)
 *
 * Target: median generation time < 5s, with side-by-side human likeness review
 * (`likeness-review.html`) before switching production defaults.
 *
 * Usage:
 *   yarn benchmark:portraits --inputs ./path/to/reference-photos --runs 3
 *   yarn benchmark:portraits --inputs ./face1.jpg,./face2.png --providers flux2-klein-4b,gemini-3.1-flash-image --blind
 *   yarn benchmark:portraits --inputs ./face1.jpg --dry-run
 *
 * Environment variables (only needed for providers you benchmark live):
 *   COMFYICU_API_KEY       (+ optional COMFYICU_WORKFLOW_ID)
 *   BFL_API_KEY or FAL_KEY (+ optional FLUX2_KLEIN_ENDPOINT)
 *   GEMINI_API_KEY         (+ optional GEMINI_IMAGE_MODEL, default gemini-3.1-flash-image-preview)
 */

import fs from 'fs'
import path from 'path'
import {
  ALL_PORTRAIT_PROVIDER_IDS,
  buildLikenessReviewHtml,
  CITIZEN_REFERENCE_EDIT_PROMPT,
  computeProviderStats,
  formatBenchmarkSummaryTable,
  parseProviderIds,
  PORTRAIT_PROVIDERS,
  TARGET_MEDIAN_GENERATION_MS,
  type BenchmarkSample,
  type PortraitProviderId,
} from '../lib/image-generator/portraitBenchmark'

interface CliArgs {
  inputs: string[]
  providers: PortraitProviderId[]
  runs: number
  outDir: string
  blind: boolean
  dryRun: boolean
  help: boolean
}

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp'])

function parseCliArgs(argv: string[]): CliArgs {
  let rawInputs = ''
  let rawProviders = ''
  let runs = 3
  let outDir = path.resolve(process.cwd(), 'tmp/portrait-benchmark')
  let blind = false
  let dryRun = false
  let help = false

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      help = true
    } else if (arg === '--blind') {
      blind = true
    } else if (arg === '--dry-run') {
      dryRun = true
    } else if (arg === '--inputs' && argv[i + 1]) {
      rawInputs = argv[++i]
    } else if (arg === '--providers' && argv[i + 1]) {
      rawProviders = argv[++i]
    } else if (arg === '--runs' && argv[i + 1]) {
      runs = Math.max(1, Number(argv[++i]) || 1)
    } else if (arg === '--out' && argv[i + 1]) {
      outDir = path.resolve(process.cwd(), argv[++i])
    }
  }

  const providers = parseProviderIds(rawProviders)
  const inputs = resolveInputFiles(rawInputs)

  return { inputs, providers, runs, outDir, blind, dryRun, help }
}

function resolveInputFiles(rawInputs: string): string[] {
  if (!rawInputs.trim()) return []
  const resolved: string[] = []

  for (const entry of rawInputs.split(',').map((s) => s.trim()).filter(Boolean)) {
    const abs = path.resolve(process.cwd(), entry)
    if (!fs.existsSync(abs)) {
      throw new Error(`Input path does not exist: ${entry}`)
    }
    const stat = fs.statSync(abs)
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(abs).sort()) {
        const ext = path.extname(child).toLowerCase()
        if (IMAGE_EXTENSIONS.has(ext)) {
          resolved.push(path.join(abs, child))
        }
      }
    } else {
      resolved.push(abs)
    }
  }

  return resolved
}

function guessMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.png') return 'image/png'
  if (ext === '.webp') return 'image/webp'
  return 'image/jpeg'
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchImageBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Failed to download output image (${res.status}) from ${url}`)
  }
  const arrayBuf = await res.arrayBuffer()
  return Buffer.from(arrayBuf)
}

async function runComfyIcu(
  imageBuffer: Buffer,
  mimeType: string
): Promise<{ buffer: Buffer; submitMs: number }> {
  const apiKey = process.env.COMFYICU_API_KEY
  if (!apiKey) {
    throw new Error('Missing COMFYICU_API_KEY')
  }

  const workflowId = process.env.COMFYICU_WORKFLOW_ID || 'i7x1_b4T75Y1G5Q4Q_Q3E'
  const base64DataUrl = `data:${mimeType};base64,${imageBuffer.toString('base64')}`
  const randomSeed = Math.floor(Math.random() * 1_000_000_000_000_000)

  const submitStart = performance.now()
  const submitRes = await fetch(`https://comfy.icu/api/v1/workflows/${workflowId}/runs`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      workflow_id: workflowId,
      accelerator: 'L40S',
      files: { '/input/face.png': base64DataUrl },
      prompt: {
        '3': {
          inputs: {
            seed: randomSeed,
            steps: 6,
            cfg: 2.0,
            sampler_name: 'dpmpp_sde',
            scheduler: 'karras',
            denoise: 1,
            model: ['60', 0],
            positive: ['60', 1],
            negative: ['60', 2],
            latent_image: ['5', 0],
          },
          class_type: 'KSampler',
        },
        '4': {
          inputs: { ckpt_name: 'Juggernaut_RunDiffusionPhoto2_Lightning_4Steps.safetensors' },
          class_type: 'CheckpointLoaderSimple',
        },
        '5': { inputs: { width: 1016, height: 1016, batch_size: 1 }, class_type: 'EmptyLatentImage' },
        '8': { inputs: { samples: ['3', 0], vae: ['4', 2] }, class_type: 'VAEDecode' },
        '9': { inputs: { filename_prefix: 'ComfyUI', images: ['8', 0] }, class_type: 'SaveImage' },
        '11': { inputs: { instantid_file: 'ip-adapter.bin' }, class_type: 'InstantIDModelLoader' },
        '13': { inputs: { image: 'face.png', upload: 'image' }, class_type: 'LoadImage' },
        '16': {
          inputs: { control_net_name: 'control_instant_id_sdxl.safetensors' },
          class_type: 'ControlNetLoader',
        },
        '38': { inputs: { provider: 'CPU' }, class_type: 'InstantIDFaceAnalysis' },
        '39': {
          inputs: { clip: ['4', 1], text: CITIZEN_REFERENCE_EDIT_PROMPT },
          class_type: 'CLIPTextEncode',
        },
        '40': {
          inputs: {
            clip: ['4', 1],
            text: '(watermark:2.5), text, logo, helmet, space helmet, visor, glasses, sunglasses, full body, wide shot, low light',
          },
          class_type: 'CLIPTextEncode',
        },
        '60': {
          inputs: {
            image: ['13', 0],
            model: ['4', 0],
            end_at: 1,
            weight: 0.85,
            negative: ['40', 0],
            positive: ['39', 0],
            start_at: 0,
            instantid: ['11', 0],
            control_net: ['16', 0],
            insightface: ['38', 0],
          },
          class_type: 'ApplyInstantID',
        },
      },
    }),
  })

  if (!submitRes.ok) {
    throw new Error(`Comfy.icu submit failed (${submitRes.status}): ${await submitRes.text()}`)
  }

  const submitData = (await submitRes.json()) as { id?: string }
  const submitMs = performance.now() - submitStart
  if (!submitData.id) {
    throw new Error('Comfy.icu response missing run id')
  }

  const pollDeadline = Date.now() + 180_000
  while (Date.now() < pollDeadline) {
    const statusRes = await fetch(
      `https://comfy.icu/api/v1/workflows/${workflowId}/runs/${submitData.id}`,
      {
        headers: {
          accept: 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
      }
    )
    if (!statusRes.ok) {
      throw new Error(`Comfy.icu status failed (${statusRes.status})`)
    }
    const statusData = (await statusRes.json()) as {
      status?: string
      output?: Array<{ url?: string }>
      error?: string
    }
    if (statusData.status === 'COMPLETED') {
      const outputUrl = statusData.output?.[0]?.url
      if (!outputUrl) throw new Error('Comfy.icu completed without output image URL')
      return { buffer: await fetchImageBuffer(outputUrl), submitMs }
    }
    if (statusData.status === 'ERROR' || statusData.status === 'FAILED') {
      throw new Error(`Comfy.icu run failed: ${statusData.error || statusData.status}`)
    }
    await sleep(1000)
  }

  throw new Error('Comfy.icu timed out after 180s')
}

async function runFlux2Klein4B(
  imageBuffer: Buffer,
  mimeType: string
): Promise<{ buffer: Buffer; submitMs: number }> {
  const bflKey = process.env.BFL_API_KEY
  const falKey = process.env.FAL_KEY
  const base64Raw = imageBuffer.toString('base64')
  const dataUrl = `data:${mimeType};base64,${base64Raw}`

  if (bflKey) {
    const endpoint = process.env.FLUX2_KLEIN_ENDPOINT || 'https://api.bfl.ai/v1/flux-2-klein-4b'
    const submitStart = performance.now()
    const submitRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-key': bflKey,
      },
      body: JSON.stringify({
        prompt: CITIZEN_REFERENCE_EDIT_PROMPT,
        input_image: base64Raw,
        width: 1024,
        height: 1024,
        output_format: 'png',
      }),
    })
    if (!submitRes.ok) {
      throw new Error(`BFL FLUX.2 Klein submit failed (${submitRes.status}): ${await submitRes.text()}`)
    }
    const submitData = (await submitRes.json()) as { polling_url?: string; id?: string }
    const submitMs = performance.now() - submitStart
    const pollingUrl =
      submitData.polling_url ||
      (submitData.id ? `https://api.bfl.ai/v1/get_result?id=${encodeURIComponent(submitData.id)}` : '')
    if (!pollingUrl) {
      throw new Error('BFL FLUX.2 Klein response missing polling_url/id')
    }

    const deadline = Date.now() + 90_000
    while (Date.now() < deadline) {
      const pollRes = await fetch(pollingUrl, {
        headers: { 'x-key': bflKey },
      })
      if (!pollRes.ok) {
        throw new Error(`BFL FLUX.2 Klein poll failed (${pollRes.status})`)
      }
      const pollData = (await pollRes.json()) as {
        status?: string
        result?: { sample?: string }
      }
      if (pollData.status === 'Ready' && pollData.result?.sample) {
        return { buffer: await fetchImageBuffer(pollData.result.sample), submitMs }
      }
      if (pollData.status === 'Error' || pollData.status === 'Request Moderated') {
        throw new Error(`BFL FLUX.2 Klein failed: ${pollData.status}`)
      }
      await sleep(250)
    }

    throw new Error('BFL FLUX.2 Klein timed out after 90s')
  }

  if (falKey) {
    const endpoint =
      process.env.FLUX2_KLEIN_ENDPOINT || 'https://fal.run/fal-ai/flux-2/klein/4b/base/edit'
    const submitStart = performance.now()
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Key ${falKey}`,
      },
      body: JSON.stringify({
        prompt: CITIZEN_REFERENCE_EDIT_PROMPT,
        image_urls: [dataUrl],
        image_size: 'square_hd',
        output_format: 'png',
      }),
    })
    const submitMs = performance.now() - submitStart
    if (!res.ok) {
      throw new Error(`fal.ai FLUX.2 Klein failed (${res.status}): ${await res.text()}`)
    }
    const data = (await res.json()) as { images?: Array<{ url?: string }> }
    const outputUrl = data.images?.[0]?.url
    if (!outputUrl) {
      throw new Error('fal.ai FLUX.2 Klein response missing images[0].url')
    }
    return { buffer: await fetchImageBuffer(outputUrl), submitMs }
  }

  throw new Error('Missing BFL_API_KEY or FAL_KEY for FLUX.2 Klein 4B')
}

async function runGemini31FlashImage(
  imageBuffer: Buffer,
  mimeType: string
): Promise<{ buffer: Buffer; submitMs: number }> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('Missing GEMINI_API_KEY')
  }

  const model = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image-preview'
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`

  const submitStart = performance.now()
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: CITIZEN_REFERENCE_EDIT_PROMPT },
            {
              inlineData: {
                mimeType,
                data: imageBuffer.toString('base64'),
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: {
          aspectRatio: '1:1',
          imageSize: '1K',
        },
      },
    }),
  })
  const submitMs = performance.now() - submitStart

  if (!res.ok) {
    throw new Error(`Gemini 3.1 Flash Image failed (${res.status}): ${await res.text()}`)
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }>
      }
    }>
  }

  const imagePart = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)
  if (!imagePart?.inlineData?.data) {
    throw new Error('Gemini 3.1 Flash Image returned no image data')
  }

  return { buffer: Buffer.from(imagePart.inlineData.data, 'base64'), submitMs }
}

async function runProvider(
  providerId: PortraitProviderId,
  imageBuffer: Buffer,
  mimeType: string
): Promise<{ buffer: Buffer; submitMs: number }> {
  switch (providerId) {
    case 'comfyicu':
      return runComfyIcu(imageBuffer, mimeType)
    case 'flux2-klein-4b':
      return runFlux2Klein4B(imageBuffer, mimeType)
    case 'gemini-3.1-flash-image':
      return runGemini31FlashImage(imageBuffer, mimeType)
  }
}

function printHelp() {
  console.log(`
MoonDAO AI Portrait Provider Benchmark & Likeness Testing Harness

Usage:
  yarn benchmark:portraits --inputs <dir-or-comma-files> [options]

Options:
  --inputs <paths>      Directory of reference photos or comma-separated file paths (required unless --dry-run)
  --providers <list>    Comma-separated list: ${ALL_PORTRAIT_PROVIDER_IDS.join(', ')}
                        (default: all three)
  --runs <N>            Runs per subject per provider (default: 3)
  --out <dir>           Output folder for images, results.json, and likeness-review.html
                        (default: tmp/portrait-benchmark)
  --blind               Start likeness-review.html in blind mode (hides provider names while scoring)
  --dry-run             Validate setup, print cost estimate, and generate sample review HTML without API calls
  --help                Show this help

Target SLA:
  Median generation latency < ${(TARGET_MEDIAN_GENERATION_MS / 1000).toFixed(1)}s + real human likeness verification before switching defaults.
`)
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2))
  if (args.help) {
    printHelp()
    return
  }

  if (args.inputs.length === 0 && !args.dryRun) {
    console.error('Error: pass --inputs <dir-or-files> (or --dry-run to validate setup).\n')
    printHelp()
    process.exit(1)
  }

  fs.mkdirSync(args.outDir, { recursive: true })
  const refsDir = path.join(args.outDir, 'references')
  fs.mkdirSync(refsDir, { recursive: true })

  const subjects =
    args.inputs.length > 0
      ? args.inputs.map((absPath, idx) => {
          const base = path.basename(absPath)
          const subjectId = `subject-${idx + 1}-${base.replace(/[^a-zA-Z0-9_-]/g, '_')}`
          const copiedRel = path.join('references', `${subjectId}${path.extname(absPath)}`)
          fs.copyFileSync(absPath, path.join(args.outDir, copiedRel))
          return {
            absPath,
            subjectId,
            subjectFileName: base,
            referenceRelativePath: copiedRel,
          }
        })
      : [
          {
            absPath: '',
            subjectId: 'dry-run-subject-1',
            subjectFileName: 'sample-portrait.jpg',
            referenceRelativePath: '',
          },
        ]

  console.log('MoonDAO Citizen Portrait Benchmark')
  console.log(`- Providers: ${args.providers.join(', ')}`)
  console.log(`- Subjects: ${subjects.length} | Runs/subject/provider: ${args.runs}`)
  console.log(`- Median target: < ${(TARGET_MEDIAN_GENERATION_MS / 1000).toFixed(1)}s`)
  console.log(`- Output dir: ${args.outDir}`)
  if (args.dryRun) {
    console.log('- Mode: DRY RUN (no paid API calls)\n')
  } else {
    console.log('')
  }

  const samples: BenchmarkSample[] = []

  for (const providerId of args.providers) {
    const providerDir = path.join(args.outDir, 'images', providerId)
    fs.mkdirSync(providerDir, { recursive: true })
    const cfg = PORTRAIT_PROVIDERS[providerId]

    for (const subject of subjects) {
      const imageBuffer = subject.absPath ? fs.readFileSync(subject.absPath) : Buffer.alloc(0)
      const mimeType = subject.absPath ? guessMimeType(subject.absPath) : 'image/jpeg'

      for (let runIndex = 1; runIndex <= args.runs; runIndex++) {
        if (args.dryRun) {
          samples.push({
            providerId,
            subjectId: subject.subjectId,
            subjectFileName: subject.subjectFileName,
            runIndex,
            ok: false,
            totalMs: 0,
            dryRun: true,
            error: `Dry run (${cfg.costNotes})`,
          })
          continue
        }

        const start = performance.now()
        try {
          const { buffer, submitMs } = await runProvider(providerId, imageBuffer, mimeType)
          const totalMs = Math.round(performance.now() - start)
          const outRel = path.join('images', providerId, `${subject.subjectId}-run${runIndex}.png`)
          fs.writeFileSync(path.join(args.outDir, outRel), buffer)
          console.log(
            `[OK] ${providerId} | ${subject.subjectFileName} run ${runIndex}/${args.runs} -> ${(totalMs / 1000).toFixed(2)}s`
          )
          samples.push({
            providerId,
            subjectId: subject.subjectId,
            subjectFileName: subject.subjectFileName,
            runIndex,
            ok: true,
            totalMs,
            submitMs: Math.round(submitMs),
            outputRelativePath: outRel,
            outputBytes: buffer.length,
          })
        } catch (err: any) {
          const totalMs = Math.round(performance.now() - start)
          const message = err instanceof Error ? err.message : String(err)
          console.error(
            `[FAIL] ${providerId} | ${subject.subjectFileName} run ${runIndex}/${args.runs} (${(totalMs / 1000).toFixed(2)}s): ${message}`
          )
          samples.push({
            providerId,
            subjectId: subject.subjectId,
            subjectFileName: subject.subjectFileName,
            runIndex,
            ok: false,
            totalMs,
            error: message,
          })
        }
      }
    }
  }

  const summaries = args.providers.map((id) =>
    computeProviderStats(id, samples, TARGET_MEDIAN_GENERATION_MS)
  )

  const resultsJsonPath = path.join(args.outDir, 'results.json')
  const likenessHtmlPath = path.join(args.outDir, 'likeness-review.html')
  const generatedAtIso = new Date().toISOString()

  fs.writeFileSync(
    resultsJsonPath,
    JSON.stringify(
      {
        generatedAtIso,
        targetMedianMs: TARGET_MEDIAN_GENERATION_MS,
        summaries,
        samples,
      },
      null,
      2
    )
  )

  fs.writeFileSync(
    likenessHtmlPath,
    buildLikenessReviewHtml({
      generatedAtIso,
      targetMedianMs: TARGET_MEDIAN_GENERATION_MS,
      blindByDefault: args.blind,
      subjects: subjects.map(({ subjectId, subjectFileName, referenceRelativePath }) => ({
        subjectId,
        subjectFileName,
        referenceRelativePath,
      })),
      summaries,
      samples,
    })
  )

  console.log('\n' + formatBenchmarkSummaryTable(summaries))
  console.log(`\nSaved JSON report: ${resultsJsonPath}`)
  console.log(`Saved visual likeness review sheet: ${likenessHtmlPath}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
