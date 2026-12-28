import type { CitizenVoice } from 'const/citizenHomeContent'
import Image from 'next/image'
import s from './Sections.module.css'

export default function VoicePhoto({ voice }: { voice: CitizenVoice }) {
  return (
    <Image src={voice.image} alt={voice.name} width={160} height={160} className={s.voicePhoto} />
  )
}
