import { EventBus } from '../modules/lib/eventbus.js'

export const on = EventBus.on.bind(EventBus)
export const off = EventBus.off.bind(EventBus)
export const emit = EventBus.emit.bind(EventBus)
