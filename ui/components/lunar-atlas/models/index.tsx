// Every machine built from the parts kit, and how it stands on the base.
//
// `build` and `sizeM` (its largest dimension, in metres) come from the model files; what
// is here is about the ground: how far each machine reaches from its own middle, what it
// brought with it, and who is at work round it.
import { Machine, type Kit } from '../hardwareKit'
import { BASE } from './base'
import { LANDERS } from './landers'
import { POWER } from './power'
import { ROVERS } from './rovers'
import { SCOUTS } from './scouts'

export type MachineSpec = { build: (k: Kit) => void; sizeM: number }

export const MACHINES: Record<string, MachineSpec> = {
  ...SCOUTS,
  ...LANDERS,
  ...ROVERS,
  ...BASE,
  ...POWER,
}

/** Machines that stand beside another: what the lander set down, in its frame, metres. */
const BESIDE: Record<string, { id: string; at: [number, number]; turn: number }[]> = {
  // VIPER rides to the Moon on a Blue Moon MK1 (NASA's delivery order of September 2025).
  'blue-origin-blue-moon-mk1': [{ id: 'blue-origin-viper', at: [5.1, 2.2], turn: 0.5 }],
}

/**
 * Where a crew is at work: middle of the beat and its radius, metres. Four at NASA's end
 * of the block, the size of an Artemis crew, and two at ILRS.
 */
export const CREW: Record<string, { at: [number, number]; radiusM: number }[]> = {
  'nasa-artemis-base-camp': [
    { at: [11.6, 3.4], radiusM: 1.4 },
    { at: [9.4, -3.2], radiusM: 1.2 },
  ],
  'thales-mph': [{ at: [6.6, 1.2], radiusM: 1 }],
  'im-moon-racer': [{ at: [1.2, 3.4], radiusM: 0.8 }],
  ilrs: [
    { at: [11.4, 3.2], radiusM: 1.2 },
    { at: [10.6, -4.2], radiusM: 1.4 },
  ],
}

/** `alone` leaves out what stands beside it, for a scene that places that itself. */
export function MachineModel({ id, alone }: { id: string; alone?: boolean }) {
  const spec = MACHINES[id]
  return (
    <>
      <Machine name={id} build={spec.build} />
      {(alone ? [] : BESIDE[id] ?? []).map((b) => (
        <group key={b.id} position={[b.at[0], 0, b.at[1]]} rotation={[0, b.turn, 0]}>
          <Machine name={b.id} build={MACHINES[b.id].build} />
        </group>
      ))}
    </>
  )
}
