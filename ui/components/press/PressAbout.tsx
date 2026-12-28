import toast from 'react-hot-toast'
import type { Fact } from '@/lib/press/press-data'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Press.module.css'

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('Copied.')
  } catch {
    toast.error("That didn't copy. Select the text and copy it yourself.")
  }
}

export default function PressAbout({ boilerplate, facts }: { boilerplate: string; facts: Fact[] }) {
  return (
    <>
      <p className={styles.boilerplate}>{boilerplate}</p>
      <button type="button" className={home.ghost} onClick={() => copy(boilerplate)}>
        Copy this text
      </button>
      <dl className={styles.facts}>
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}
