import type { PortraitModel } from './astronautPortrait'

/**
 * Lets a preview deployment time candidate models with `?model=<id>`. To remove
 * it, delete this file and its one use in pages/api/image-gen/portrait.ts.
 */
const CANDIDATES: PortraitModel[] = [
  { id: 'google/gemini-3.1-flash-image', transport: 'edits' },
  { id: 'google/gemini-3.1-flash-lite-image', transport: 'chat' },
  { id: 'openai/gpt-image-2', transport: 'edits' },
  { id: 'bfl/flux-kontext-pro', transport: 'edits' },
  { id: 'bfl/flux-3-image-klein', transport: 'edits' },
  { id: 'spacexai/grok-imagine-image', transport: 'edits' },
]

/** One model and no fallback, so the timing belongs to the model that was asked for. */
export function previewModelOverride(
  requested: unknown,
  vercelEnv: string | undefined
): PortraitModel[] | undefined {
  if (vercelEnv === 'production') return undefined
  const match = CANDIDATES.find((model) => model.id === requested)
  return match && [match]
}
