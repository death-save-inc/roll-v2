import { type ReactNode, useEffect, useRef } from 'react'

import { usePlayerStore } from '../store/playerStore'

interface ModalProps {
  title: string
  children: ReactNode
}

const baseClasses =
  'bg-surface absolute top-0 bottom-0 left-0 right-0 w-full h-screen m-0 p-0 border-0 color-unset overflow-hidden z-(--z-modal) pointer-events-auto '

const titleClasses = 'absolute left-6 top-6 text-5xl text-secondary sm:text-8xl font-charted'

const modalContentClasses = 'h-full w-full overflow-y-auto pt-24 sm:pt-36'

const Modal = ({ title, children }: ModalProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { state } = usePlayerStore()

  useEffect(() => {
    if (state.modalOpen) {
      dialogRef.current?.focus()
    }
  }, [state.modalOpen])

  if (!state.modalOpen) return null

  return (
    <dialog
      aria-labelledby="roster-title"
      className={baseClasses}
      ref={dialogRef}
      open
      tabIndex={-1}
    >
      <h1 id="roster-title" className={titleClasses}>
        {title}
      </h1>
      <div className={modalContentClasses}>{children}</div>
    </dialog>
  )
}

export default Modal
