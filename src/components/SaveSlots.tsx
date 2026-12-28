import { type FormEvent, useEffect, useRef, useState } from 'react'

import { LocalStorageManager } from '../../modules/lib/manage-local-storage.js'

export default function SaveSlots({ onClose }: { onClose: () => void }) {
  const storage = LocalStorageManager.getInstance()
  const [slots, setSlots] = useState(() => Object.keys(storage.slots ?? {}))
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  function createSlot(event: FormEvent) {
    event.preventDefault()
    const slot = name.trim()
    if (
      !slot ||
      slot === 'active' ||
      Object.hasOwn(Object.prototype, slot) ||
      slots.includes(slot)
    ) {
      setError('Enter a unique save name.')
      return
    }

    storage.createSlot(slot)
    setSlots(Object.keys(storage.slots ?? {}))
    setName('')
    setError('')
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="save-slots-title"
      onCancel={onClose}
      className="backdrop:bg-black/65 m-auto max-h-[85vh] w-[min(90vw,32rem)] overflow-auto border border-primary bg-surface p-6 text-2xl text-content"
    >
      <div className="flex items-center justify-between gap-4">
        <h2 id="save-slots-title" className="text-4xl text-primary">
          Save slots
        </h2>
        <button type="button" onClick={onClose} className="cursor-pointer">
          Close
        </button>
      </div>
      <ul className="my-4 space-y-3">
        {slots.map((slot) => (
          <li
            key={slot}
            className="flex flex-wrap items-center gap-x-4 border-b border-outline pb-2"
          >
            <span className="mr-auto break-all">{slot}</span>
            {slot === storage.saveSlotName ? (
              <span>Current</span>
            ) : (
              <>
                <button
                  type="button"
                  className="cursor-pointer text-primary"
                  onClick={async () => {
                    await storage.setCurrentSlot(slot)
                    window.location.reload()
                  }}
                >
                  Load
                </button>
                <button
                  type="button"
                  className="cursor-pointer"
                  onClick={async () => {
                    if (!window.confirm(`Delete save “${slot}”?`)) return
                    await storage.deleteSlot(slot)
                    setSlots(Object.keys(storage.slots ?? {}))
                  }}
                >
                  Delete
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="flex flex-wrap items-end gap-3" onSubmit={createSlot}>
        <label className="flex grow flex-col">
          New save name
          <input
            className="min-w-0 border border-outline px-2"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <button className="cursor-pointer bg-primary px-3 text-primary-inverse" type="submit">
          Create
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-2">
          {error}
        </p>
      )}
    </dialog>
  )
}
