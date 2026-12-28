import { LocalStorageManager } from '../../modules/lib/manage-local-storage.js'
import { type Player } from '../types/player'

interface ScenePlayer {
  uuid: string
  name: string
  imageSrc: string | null
  modifier: number
  type?: Player['type']
  color?: number
}

export function toScenePlayer(player: Player): ScenePlayer {
  return {
    uuid: player.id,
    name: player.name.trim() || (player.type === 'dm' ? 'Monsters' : 'New Player'),
    imageSrc: player.imgUrl || null,
    modifier: player.modifier,
    type: player.type,
    color: player.color ?? (player.type === 'dm' ? 0xff0000 : 0xff00ff),
  }
}

export function loadRoster(): Player[] {
  try {
    const hasSlots = Object.keys(localStorage).some(
      (key) => key.startsWith('default_') && key !== 'default_active',
    )
    if (!hasSlots) {
      const raw = localStorage.getItem('rfi-players')
      if (raw) {
        const saved = JSON.parse(raw)
        if (saved.dungeonMaster && Array.isArray(saved.players))
          return [saved.dungeonMaster, ...saved.players]
      }
      return []
    }

    const slot = LocalStorageManager.getInstance().getCurrentSave()
    if (!Array.isArray(slot.data?.players)) return []
    return (slot.data.players as ScenePlayer[])
      .filter((record) => typeof record?.uuid === 'string' && typeof record.name === 'string')
      .map((record) => ({
        id: record.uuid,
        name: record.name,
        imgUrl: typeof record.imageSrc === 'string' ? record.imageSrc : '',
        modifier: Number(record.modifier) || 0,
        roll: 0,
        reroll: null,
        type: record.type ?? (record.name === 'Dungeon master' ? 'dm' : 'player'),
        color: record.color,
      }))
  } catch {
    return []
  }
}

export function saveRoster(roster: ScenePlayer[]): boolean {
  try {
    const storage = LocalStorageManager.getInstance()
    return storage.savePlayers(storage.getCurrentSave(), roster)
  } catch (error) {
    console.error('Failed to save roster', error)
    return false
  }
}
