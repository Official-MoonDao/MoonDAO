/** Draws every character once, with a soft glow, to be stamped by the GPU. */
export function buildAtlas(chars: string[]) {
  const cell = 64
  const cols = 16
  const rows = Math.ceil(chars.length / cols)
  const canvas = document.createElement('canvas')
  canvas.width = cols * cell
  canvas.height = rows * cell
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d canvas')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  ctx.font = '600 44px ui-monospace, SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", monospace'
  chars.forEach((char, i) => {
    const x = ((i % cols) + 0.5) * cell
    const y = (Math.floor(i / cols) + 0.5) * cell + 2
    ctx.shadowColor = 'rgba(255, 255, 255, 0.6)'
    ctx.shadowBlur = 9
    ctx.fillText(char, x, y)
    ctx.shadowBlur = 0
    ctx.fillText(char, x, y)
  })
  return { canvas, cols, rows }
}
