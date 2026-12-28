export const EventBus = {
    events: {},

    on(event, listener) {
        if (!this.events[event]) {
            this.events[event] = [];
        }
        this.events[event].push(listener);
    },

    off(event, listener) {
        if (!this.events[event]) return;
        this.events[event] = this.events[event].filter(l => l !== listener);
    },

    emit(event, payload = undefined) {
        if (!this.events[event]) return [];
        const results = this.events[event].map(listener => listener(payload));
        console.log(`Event emitted: ${event}`, payload);
        return results;
    }
};