import { useEffect, useRef, useState } from 'react'

import { off, on } from '../eventbus'
import { type PlayerState } from '../store/playerStore'
import { saveRoster, toScenePlayer } from '../store/rosterStorage'
import { type Player } from '../types/player'

export type SyncRoster = (roster: ReturnType<typeof toScenePlayer>[]) => Promise<void>

interface Options {
  state: PlayerState
  setResults: (results: Player[]) => void
  syncRoster: SyncRoster
  initialSaveFailed: boolean
}

interface SceneResult {
  uuid: string
  roll: number
  reroll: number | null
}

export function useEventBridge({ state, setResults, syncRoster, initialSaveFailed }: Options) {
  const { dungeonMaster, players } = state
  const applied = useRef({ dungeonMaster, players })
  const pending = useRef(Promise.resolve())
  const [rolling, setRolling] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncFailed, setSyncFailed] = useState(false)
  const [saveFailed, setSaveFailed] = useState(initialSaveFailed)

  useEffect(() => {
    const onBusy = () => setRolling(true)
    const onFinished = () => setRolling(false)

    on('roll:busy', onBusy)
    on('roll:finished', onFinished)
    return () => {
      off('roll:busy', onBusy)
      off('roll:finished', onFinished)
    }
  }, [])

  useEffect(() => {
    if (
      rolling ||
      (applied.current.dungeonMaster === dungeonMaster && applied.current.players === players)
    )
      return
    const roster = [dungeonMaster, ...players].map(toScenePlayer)
    let obsolete = false
    setSyncing(true)

    pending.current = pending.current.then(async () => {
      if (obsolete) return
      try {
        await syncRoster(roster)
        applied.current = { dungeonMaster, players }
        if (!obsolete) {
          setSaveFailed(!saveRoster(roster))
          setSyncFailed(false)
        }
      } catch (error) {
        console.error('Failed to sync roster', error)
        if (!obsolete) setSyncFailed(true)
      } finally {
        if (!obsolete) setSyncing(false)
      }
    })

    return () => {
      obsolete = true
    }
  }, [dungeonMaster, players, rolling, syncRoster])

  useEffect(() => {
    const onRollComplete = (results: SceneResult[]) => {
      const byId = new Map([dungeonMaster, ...players].map((player) => [player.id, player]))
      setResults(
        results.flatMap(({ uuid, roll, reroll }) => {
          const player = byId.get(uuid)
          return player ? [{ ...player, roll, reroll }] : []
        }),
      )
    }

    on('roll:complete', onRollComplete)
    return () => off('roll:complete', onRollComplete)
  }, [dungeonMaster, players, setResults])

  const unsynced =
    applied.current.dungeonMaster !== dungeonMaster || applied.current.players !== players
  return {
    rolling,
    rollDisabled: rolling || syncing || unsynced || syncFailed,
    syncFailed,
    saveFailed,
  }
}
