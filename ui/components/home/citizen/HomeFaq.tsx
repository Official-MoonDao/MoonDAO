import { HOME_FAQ, type FaqItem } from 'const/citizenHomeContent'
import { useEffect, useId, useState } from 'react'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function HomeFaq({ items = HOME_FAQ }: { items?: FaqItem[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const baseId = useId()

  useEffect(() => {
    const openLinked = () => {
      const linked = items.findIndex(({ id }) => id && `#${id}` === window.location.hash)
      if (linked >= 0) setOpen(linked)
    }
    openLinked()
    window.addEventListener('hashchange', openLinked)
    return () => window.removeEventListener('hashchange', openLinked)
  }, [items])

  return (
    <section className={`${s.section} ${s.faqGround} ${styles.print}`} aria-labelledby="faq-title">
      <div className={`${styles.wrap} ${s.faq}`}>
        <Reveal>
          <h2
            id="faq-title"
            className={styles.title}
            style={{ fontSize: 'clamp(2rem, 3.4vw, 3.25rem)' }}
          >
            Before you join.
          </h2>
        </Reveal>
        <div className={s.faqList}>
          {items.map((item, i) => {
            const isOpen = open === i
            const panelId = `${baseId}-panel-${i}`
            const buttonId = `${baseId}-button-${i}`
            return (
              <div key={item.question} id={item.id} className={s.faqItem}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    className={s.faqButton}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpen(isOpen ? null : i)}
                  >
                    {item.question}
                    <span className={s.faqIcon} aria-hidden />
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  className={s.faqPanel}
                  data-open={isOpen}
                >
                  <div className={s.faqInner}>
                    <p className={s.faqAnswer} aria-hidden={!isOpen}>
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
