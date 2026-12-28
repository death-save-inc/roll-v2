import { createRoot } from 'react-dom/client'

import { Controller } from './modules/controller.js'
import { Config } from './modules/lib/config.js'
import { App } from './src/App'
import { loadInitialState } from './src/store/playerStore'
import { saveRoster, toScenePlayer } from './src/store/rosterStorage'

const loadingScreen = document.getElementById('loading-screen')!

async function start() {
  await Config.load()
  const initialState = loadInitialState()
  const roster = [initialState.dungeonMaster, ...initialState.players].map(toScenePlayer)
  await document.fonts.load('24px "Jacquard 12"')
  const controller = new Controller()
  const dungeon = await controller.init(roster)
  controller.start()
  const initialSaveFailed = !saveRoster(roster)

  createRoot(document.getElementById('root')!).render(
    <App
      initialState={initialState}
      initialSaveFailed={initialSaveFailed}
      syncRoster={(players) => dungeon.setRoster(players)}
    />,
  )
  loadingScreen.remove()
}

start().catch((error) => {
  console.error('Game startup failed', error)
  loadingScreen.querySelector('.loading-screen__title')!.textContent = 'Couldn’t load'
  loadingScreen.querySelector<HTMLElement>('.loading-screen__message')!.hidden = false
})
