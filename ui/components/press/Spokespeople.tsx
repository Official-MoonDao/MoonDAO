import type { Spokesperson } from '@/lib/press/press-data'
import DirectoryImage from '../directory/DirectoryImage'
import styles from './Press.module.css'

export default function Spokespeople({ people }: { people: Spokesperson[] }) {
  return (
    <ul className={styles.people}>
      {people.map((person) => (
        <li key={person.name}>
          <span className={styles.face}>
            <DirectoryImage src={person.image} name={person.name} sizes="6rem" />
          </span>
          <div>
            <h3>{person.name}</h3>
            <p className={styles.role}>{person.role}</p>
            <p>{person.bio}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
