import Head from 'next/head'
import { useEffect } from 'react'

// Hidden reveal states only apply once this runs, so the page reads complete
// without JS and under reduced motion.
const MOTION_FLAG_SCRIPT =
  "try{if(window.matchMedia('(prefers-reduced-motion: no-preference)').matches){document.documentElement.classList.add('ch-motion')}}catch(e){}"

/** Fonts and the motion flag for pages in the homepage's print style. */
export default function PrintHead() {
  // The same flag as MOTION_FLAG_SCRIPT, for client-side navigations.
  useEffect(() => {
    if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return
    document.documentElement.classList.add('ch-motion')
  }, [])

  return (
    <Head>
      <script dangerouslySetInnerHTML={{ __html: MOTION_FLAG_SCRIPT }} />
      <link
        rel="preload"
        as="font"
        type="font/woff2"
        href="/fonts/citizen-home/BricolageGrotesque-Variable.woff2"
        crossOrigin="anonymous"
      />
      <link
        rel="preload"
        as="font"
        type="font/woff2"
        href="/fonts/citizen-home/InstrumentSans-Variable.woff2"
        crossOrigin="anonymous"
      />
    </Head>
  )
}
