import { usePlayerStore } from '../store/playerStore'
import Button from './Button'
import NumberInput from './NumberInput'

interface NavigationProps {
  rolling: boolean
  rollDisabled: boolean
  savesDisabled: boolean
  onRoll: () => void
  onEdit: () => void
  onSaves: () => void
  onSettings: () => void
}

const Navigation = ({
  rolling,
  rollDisabled,
  savesDisabled,
  onRoll,
  onEdit,
  onSaves,
  onSettings,
}: NavigationProps) => {
  const { state, closeModal, updateDM } = usePlayerStore()
  const { modalOpen, hasRolled } = state
  const rollLabel = rolling
    ? 'Rolling…'
    : hasRolled && !modalOpen
      ? 'Reroll'
      : 'Roll for initiative'
  const editState = rolling ? 'disabled' : 'default'

  return (
    <nav className="pointer-events-none fixed right-0 bottom-0 left-0 z-(--z-navigation) flex flex-wrap items-center justify-center gap-2 p-4 sm:gap-4 sm:p-8">
      <Button
        label={modalOpen ? 'Close' : 'Edit'}
        handleClick={modalOpen ? closeModal : onEdit}
        state={editState}
      />
      <Button
        label={rollLabel}
        handleClick={onRoll}
        state={rollDisabled ? 'disabled' : 'default'}
      />
      <fieldset disabled={rolling} className="pointer-events-auto">
        <NumberInput
          value={state.dungeonMaster.modifier}
          label="DM Modifier"
          onChange={(v) => updateDM({ modifier: v })}
        />
      </fieldset>
      {!modalOpen && (
        <>
          <Button
            label="Saves"
            handleClick={onSaves}
            state={savesDisabled ? 'disabled' : 'default'}
          />
          <Button label="Settings" handleClick={onSettings} />
        </>
      )}
    </nav>
  )
}

export default Navigation
