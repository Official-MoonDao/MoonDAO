import NextHead from 'next/head'
import type { ReactNode } from 'react'
import type { PrizeArtwork } from '@/lib/deprize/presentation'
import Backdrop from '@/components/home/citizen/Backdrop'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import p from './Prize.module.css'

const FONTS = ['BricolageGrotesque-Variable', 'InstrumentSans-Variable']

/** Frame for every prize page: artwork behind the header, the content, the footer. */
export default function PrizeShell({
  artwork,
  header,
  children,
}: {
  artwork: PrizeArtwork
  header: ReactNode
  children?: ReactNode
}) {
  return (
    <>
      <NextHead>
        {FONTS.map((font) => (
          <link
            key={font}
            rel="preload"
            as="font"
            type="font/woff2"
            href={`/fonts/citizen-home/${font}.woff2`}
            crossOrigin="anonymous"
          />
        ))}
      </NextHead>
      <div className={`${home.root} ${p.page}`}>
        <header className={`${p.header} ${home.print}`}>
          <Backdrop src={artwork.src} focus={artwork.focus} priority>
            <div className={p.shade} />
          </Backdrop>
          <div className={home.wrap}>{header}</div>
        </header>
        <div className={`${home.wrap} ${p.content}`}>{children}</div>
      </div>
      <NoticeFooter isFullwidth />
    </>
  )
}
