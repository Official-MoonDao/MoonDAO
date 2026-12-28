import { getMissionDescription, getMissionTagline } from 'const/missionMilestones'
import { createContext, useContext } from 'react'
import { missionPreviewParagraphs } from '@/lib/mission/missionPreview'
import IPFSRenderer from '@/components/layout/IPFSRenderer'
import type { Mission } from '@/components/mission/MissionCard'

/** `next/dynamic` gives its loading component no props, so the mission comes from here. */
export const MissionPreviewContext = createContext<Mission | null>(null)

/**
 * What a mission page shows until the payment code loads: the title, artwork
 * and story. It carries no amounts or buttons, because those need live data.
 */
export default function MissionPreview() {
  const mission = useContext(MissionPreviewContext)
  if (!mission) return null

  const tagline = getMissionTagline(mission.id, mission.metadata?.tagline)
  const story = missionPreviewParagraphs(
    getMissionDescription(mission.id, mission.metadata?.description)
  )

  return (
    <div
      data-testid="mission-preview"
      aria-busy="true"
      className="w-full min-h-screen bg-[#090d21] px-5 md:px-8 lg:px-12 pt-6 lg:pt-8 pb-10"
    >
      <div className="w-full max-w-[1200px] mx-auto flex flex-col gap-6 lg:gap-8">
        <div className="space-y-2">
          <h1 className="font-heading font-semibold leading-tight tracking-tight text-white text-[22px] sm:text-4xl lg:text-5xl">
            {mission.metadata?.name}
          </h1>
          {tagline && (
            <p className="text-base sm:text-lg text-gray-300 leading-relaxed max-w-3xl">
              {tagline}
            </p>
          )}
        </div>
        {mission.metadata?.logoUri && (
          <div className="relative h-40 sm:h-52 lg:h-[420px] w-full rounded-2xl border border-white/10 overflow-hidden">
            <IPFSRenderer
              src={mission.metadata.logoUri}
              fillContainer
              priority
              className="object-contain bg-[#090d21]"
              height={640}
              width={640}
              alt=""
              sizes="(max-width: 1024px) 100vw, 1200px"
            />
          </div>
        )}
        <div className="max-w-3xl space-y-4 text-lg text-gray-300 leading-relaxed">
          {story.map((paragraph, i) => (
            <p key={i}>{paragraph}</p>
          ))}
        </div>
      </div>
    </div>
  )
}
