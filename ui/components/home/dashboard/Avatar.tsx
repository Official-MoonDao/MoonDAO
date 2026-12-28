import Image from 'next/image'
import { useState } from 'react'
import type { Face } from '@/lib/dashboard/types'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import d from './Dashboard.module.css'

/** Someone's picture, or their initial when there isn't one or it won't load. */
export default function Avatar({ face, size = 44 }: { face: Face; size?: number }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={d.avatar} style={{ width: size, height: size }} aria-hidden>
      {face.image && !failed ? (
        <Image
          src={getIPFSGateway(face.image)}
          alt=""
          width={size}
          height={size}
          onError={() => setFailed(true)}
        />
      ) : (
        face.name[0]?.toUpperCase()
      )}
    </span>
  )
}
