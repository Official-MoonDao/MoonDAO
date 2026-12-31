import Head from 'next/head'
import { useEffect, useRef } from 'react'
import { HERO_ART, type HeroArtLayers } from './heroIntro/art'
import hero from './CitizenHero.module.css'

const layers = ({ night, maps, figure }: HeroArtLayers) => JSON.stringify([night, maps, figure])

// Fetches the opening's layers beside the page's code, so it can start as soon as
// that code runs: about a second sooner on a phone. Not for visitors who will get
// the still picture because they asked for less motion or less data. Plain image
// requests, not <link> tags: Next counts the tags in <head>, and adding to them
// from here makes it duplicate some and delete others.
const preloadLayers = (landscape: string) =>
  `try{if(matchMedia('(prefers-reduced-motion: no-preference)').matches&&!(navigator.connection&&navigator.connection.saveData)){(matchMedia('${landscape}').matches?${layers(
    HERO_ART.land
  )}:${layers(HERO_ART.tall)}).forEach(function(src){new Image().src=src})}}catch(e){}`

/**
 * The opening of the homepage: the words write the arrival scene, earthlight
 * turns them into paint, and first light comes over the ridge. Decoration only,
 * loaded on its own and only for visitors who allow motion; everyone else, and
 * anyone whose device can't draw it, gets the finished picture underneath.
 */
export default function HeroIntro({ landscape }: { landscape: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const scene = canvas?.parentElement
    if (!canvas || !scene) return
    if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      scene.dataset.intro = 'still'
      return
    }
    let gone = false
    let stop: (() => void) | undefined
    import('./heroIntro/startIntro')
      .then(({ startIntro }) => {
        if (gone) return
        const words = scene.parentElement?.querySelector<HTMLElement>('[data-hero-words]')
        stop = startIntro(canvas, scene, words ?? null, landscape)
      })
      .catch(() => {
        scene.dataset.intro = 'off'
      })
    return () => {
      gone = true
      stop?.()
    }
  }, [landscape])

  return (
    <>
      <Head>
        <script
          key="hero-intro-layers"
          dangerouslySetInnerHTML={{ __html: preloadLayers(landscape) }}
        />
      </Head>
      <canvas ref={ref} className={hero.intro} data-testid="hero-intro" aria-hidden="true" />
    </>
  )
}
