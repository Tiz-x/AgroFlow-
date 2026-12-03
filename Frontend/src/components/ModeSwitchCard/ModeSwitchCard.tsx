import type { ReactNode } from 'react'
import { RiArrowRightLine } from 'react-icons/ri'
import styles from './ModeSwitchCard.module.css'

interface Chip {
  icon: ReactNode
  label: string
}

interface Props {
  title: string
  text: string
  buttonLabel: string
  onClick: () => void
  chips?: Chip[]
  compact?: boolean
  loading?: boolean
}

export function ModeSwitchCard({
  title, text, buttonLabel, onClick, chips, compact, loading,
}: Props) {
  return (
    <div className={`${styles.card} ${compact ? styles.compact : ''}`}>
      <div className={styles.title}>{title}</div>
      <div className={styles.text}>{text}</div>
      {chips && chips.length > 0 && (
        <div className={styles.chips}>
          {chips.map((c) => (
            <span key={c.label}>{c.icon} {c.label}</span>
          ))}
        </div>
      )}
      <button className={styles.btn} onClick={onClick} disabled={loading}>
        {loading ? 'Switching...' : <>{buttonLabel} <RiArrowRightLine size={14} /></>}
      </button>
    </div>
  )
}