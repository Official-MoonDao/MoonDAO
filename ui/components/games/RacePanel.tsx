/** The real race with the chain read for its live odds. Loaded only once a run has ended. */
import { useContext, useMemo } from 'react'
import { useDePrizeGoalOdds } from '@/lib/deprize/useDePrizeGoalOdds'
import { raceLeaders, readRace, type LiveOdds } from '@/lib/games/raceOdds'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import RaceView from './RaceView'

export type RacePanelProps = {
  goalId: string
  question: string
  /** An entrant to show whatever its place, under the name players know it by. */
  follow?: { projectId: string; name: string }
  onOpen: () => void
}

export default function RacePanel({ goalId, question, follow, onOpen }: RacePanelProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const live = useDePrizeGoalOdds(selectedChain, goalId) as LiveOdds
  const { projectId, name } = follow ?? {}
  const reading = useMemo(
    () => readRace(goalId, live, projectId && name ? { [projectId]: name } : {}),
    [goalId, live, projectId, name]
  )
  const place = reading.rows.findIndex((r) => r.id === projectId) + 1

  return (
    <RaceView
      goalId={goalId}
      question={place > 0 ? `${question} ${standing(place)}` : question}
      reading={reading}
      rows={raceLeaders(reading.rows, projectId)}
      highlightId={projectId}
      checking={live?.loading}
      onOpen={onOpen}
    />
  )
}

function standing(place: number): string {
  if (place === 1) return 'Right now it leads.'
  return `Right now it is number ${place}.`
}
