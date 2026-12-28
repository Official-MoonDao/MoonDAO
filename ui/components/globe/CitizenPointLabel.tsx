import Image from 'next/image'
import { getIPFSGateway } from '@/lib/ipfs/gateway'

type CitizenPointLabelProps = {
  formattedAddress: string
  citizens: any[]
}

// The most faces that fit on one row of the label.
const FACES = 4

/** The card that follows the mouse over a light on the globe. */
export default function CitizenPointLabel({ formattedAddress, citizens }: CitizenPointLabelProps) {
  const more = citizens.length - FACES
  return (
    <div
      className="hidden w-max max-w-[20rem] rounded-xl bg-[#f7f4ff] p-4 text-left text-[#101457] shadow-xl md:block"
      style={{ fontFamily: "'Instrument Sans', system-ui, sans-serif" }}
    >
      <p className="mb-3 text-base font-semibold leading-tight">{formattedAddress}</p>
      <div className="flex gap-3">
        {citizens.slice(0, FACES).map((c: any) => {
          const imageSrc = getIPFSGateway(c.image)
          return (
            <div key={c.id} className="w-[60px]">
              <div className="h-[60px] w-[60px] overflow-hidden rounded-lg bg-[#1a2db4]/20">
                {imageSrc && (
                  <Image
                    className="h-full w-full object-cover"
                    src={imageSrc}
                    alt={c.name}
                    width={60}
                    height={60}
                  />
                )}
              </div>
              <p className="mt-1 break-words text-xs leading-tight">
                {c.name.length > 10 ? c.name.slice(0, 10) + '...' : c.name}
              </p>
            </div>
          )
        })}
      </div>
      {more > 0 && <p className="mt-2 text-sm font-semibold">and {more} more</p>}
    </div>
  )
}
