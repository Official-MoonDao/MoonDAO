import { ReactNode } from 'react'
import Backdrop from '@/components/home/citizen/Backdrop'
import home from '@/components/home/citizen/CitizenHome.module.css'
import scene from '@/components/not-found/NotFound.module.css'
import { NoticeFooter } from './NoticeFooter'

type MessagePageProps = {
  title: string
  /** One or two sentences. */
  text: ReactNode
  /** Links, the main one first: that one is a button, the others plain links. */
  actions?: ReactNode
  /** A form, or anything else between the text and the links. */
  children?: ReactNode
}

/** A whole page with one thing to say, such as "check your email". Same scene as the 404 page. */
export default function MessagePage({ title, text, actions, children }: MessagePageProps) {
  return (
    <>
      <div className={home.root}>
        <section className={`${home.print} ${scene.scene}`}>
          <Backdrop src="/assets/home-print/earthrise.webp" focus="68% 40%" priority>
            <div className={scene.shade} />
          </Backdrop>
          <div className={home.wrap}>
            <h1 className={home.display}>{title}</h1>
            <p className={`${home.lead} ${scene.lead}`}>{text}</p>
            {children}
            {actions && <div className={scene.links}>{actions}</div>}
          </div>
        </section>
      </div>
      <NoticeFooter isFullwidth />
    </>
  )
}
