import type { CitizenVoice } from 'const/citizenHomeContent'
import Image from 'next/image'
import { useState } from 'react'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import s from './Sections.module.css'

/** A Citizen's profile photo, or their first initial when there is none or it fails to load. */
export default function VoicePhoto({ voice, image }: { voice: CitizenVoice; image?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={s.voicePhoto}>
      {image && !failed ? (
        <Image
          src={getIPFSGateway(image)}
          alt={voice.name}
          width={160}
          height={160}
          className={s.voiceImg}
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden>{voice.name[0]}</span>
      )}
    </span>
  )
}
