const MRZ_LENGTH = 34

/** The machine-readable line at the foot of a real passport. */
export function passportLine(name: string): string {
  const letters = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]+/g, '<')
    .replace(/^<+|<+$/g, '')
  return `P<MOONDAO<<${letters}`.slice(0, MRZ_LENGTH).padEnd(MRZ_LENGTH, '<')
}
