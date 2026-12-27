// The one surface and the few controls everything over the scene is made from.
//
// The scene is a black sky over grey ground, so the furniture is neutral: a flat dark
// panel, white type at three strengths, and a white button for the one thing worth
// doing. Colour is left to mean something, which here is only ever a team's own.
//
// Kept in `components/` so Tailwind's content scan emits the classes.

const EASE = 'ease-[cubic-bezier(0.23,1,0.32,1)]'

export const HUD_PANEL =
  'pointer-events-auto rounded-xl bg-[#101113]/90 ring-1 ring-inset ring-white/[0.08] backdrop-blur-xl'

const BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-[background-color,color,transform] duration-150 ${EASE} active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 motion-reduce:transition-none`

export const HUD_PRIMARY = `${BUTTON} bg-white text-[#101113] hover:bg-white/85`
export const HUD_SECONDARY = `${BUTTON} bg-white/[0.08] text-white hover:bg-white/[0.14]`
export const HUD_QUIET = `${BUTTON} text-white/60 hover:bg-white/[0.08] hover:text-white`

export const HUD_ROW = `w-full rounded-lg text-left transition-colors duration-150 ${EASE} hover:bg-white/[0.07] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white motion-reduce:transition-none`

export const HUD_HEADING = 'text-sm font-semibold text-white'
export const HUD_NOTE = 'text-xs leading-relaxed text-white/50'
export const HUD_LINK =
  'underline decoration-white/25 underline-offset-[3px] transition-colors hover:text-white hover:decoration-white/60'
