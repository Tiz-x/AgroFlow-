import styles from './ConfirmModal.module.css'

interface ConfirmModalProps {
  isOpen: boolean
  title: string
  message: string
  onConfirm: () => void
  onCancel: () => void
  isDanger?: boolean 
}

export function ConfirmModal({ 
  isOpen, 
  title, 
  message, 
  onConfirm, 
  onCancel,
  isDanger = false // <-- Default to false
}: ConfirmModalProps) {
  if (!isOpen) return null

  return (
    <div className={styles.overlay} onClick={onCancel}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <h3 className={styles.title}>{title}</h3>
        <p className={styles.message}>{message}</p>
        <div className={styles.buttons}>
          <button className={styles.cancelBtn} onClick={onCancel}>Cancel</button>
          
          {/* Conditionally apply the danger class */}
          <button 
            className={`${styles.confirmBtn} ${isDanger ? styles.dangerBtn : ''}`} 
            onClick={onConfirm}
          >
            Confirm
          </button>
          
        </div>
      </div>
    </div>
  )
}