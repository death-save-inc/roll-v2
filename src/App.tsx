import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'

import Modal from './components/Modal'
import Navigation from './components/Navigation'
import PlayerSetup from './components/PlayerSetup'
import SaveSlots from './components/SaveSlots'
import { emit, off, on } from './eventbus'
import { type SyncRoster, useEventBridge } from './hooks/useEventBridge'
import { useKeyBindings } from './hooks/useKeyBindings'
import { PlayerProvider, type PlayerState, usePlayerStore } from './store/playerStore'

interface AppProps {
  initialState: PlayerState
  initialSaveFailed: boolean
  syncRoster: SyncRoster
}

function AppContent({ syncRoster, initialSaveFailed }: Omit<AppProps, 'initialState'>) {
  const { state, setResults, openModal, closeModal, updateDM } = usePlayerStore()
  const { rolling, rollDisabled, syncFailed, saveFailed } = useEventBridge({
    state,
    setResults,
    syncRoster,
    initialSaveFailed,
  })
  const [savesOpen, setSavesOpen] = useState(false)
  const focusedPlayer = useRef<string>(undefined)

  useEffect(() => {
    const editPlayer = (id: string) => {
      if (rolling) return
      focusedPlayer.current = id
      openModal()
    }
    on('player:editRequested', editPlayer)
    return () => off('player:editRequested', editPlayer)
  }, [openModal, rolling])

  useEffect(() => {
    if (state.modalOpen && focusedPlayer.current) {
      document.getElementById(`name-${focusedPlayer.current}`)?.focus()
      focusedPlayer.current = undefined
    }
  }, [state.modalOpen])

  const handleRoll = useCallback(() => {
    if (rollDisabled) return
    closeModal()
    emit('spell:cast')
  }, [closeModal, rollDisabled])

  const handleEdit = useCallback(() => {
    if (!rolling) openModal()
  }, [openModal, rolling])

  const handleDMModifier = useCallback(
    (delta: number) => {
      if (!rolling) updateDM({ modifier: state.dungeonMaster.modifier + delta })
    },
    [rolling, updateDM, state.dungeonMaster.modifier],
  )

  useKeyBindings({
    onRoll: handleRoll,
    onOpenModal: handleEdit,
    onCloseModal: closeModal,
    onDMModifier: handleDMModifier,
  })

  return (
    <>
      <Navigation
        rolling={rolling}
        rollDisabled={rollDisabled}
        savesDisabled={rollDisabled && !syncFailed}
        onRoll={handleRoll}
        onEdit={handleEdit}
        onSaves={() => {
          closeModal()
          setSavesOpen(true)
        }}
        onSettings={() => {
          closeModal()
          emit('settings:toggle')
        }}
      />
      {(syncFailed || saveFailed) && (
        <p
          role="status"
          className="fixed top-4 right-4 z-(--z-navigation) bg-surface px-4 py-2 text-content"
        >
          {syncFailed
            ? 'Could not update the scene. Edit the roster to retry.'
            : 'Could not save this roster.'}
        </p>
      )}
      <Modal title="Heroes & Allies">
        <PlayerSetup />
      </Modal>
      {savesOpen && <SaveSlots onClose={() => setSavesOpen(false)} />}
    </>
  )
}

export function App({ initialState, ...props }: AppProps) {
  return (
    <StrictMode>
      <PlayerProvider initialState={initialState}>
        <AppContent {...props} />
      </PlayerProvider>
    </StrictMode>
  )
}
