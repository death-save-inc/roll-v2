export const RENDERING_STORAGE_KEY = "rfiv2.rendering.v2";
const LEGACY_RENDERING_STORAGE_KEY = "rfiv2.rendering.v1";

export const RENDERING_RANGES = {
    ambientLight: [0, 30, 0.1],
    moonLight: [0, 10, 0.1],
    backgroundLight: [0, 5, 0.05],
    exposure: [0.1, 3, 0.05],
    bloomStrength: [0, 2, 0.01],
    bloomThreshold: [0, 4, 0.05],
    bloomRadius: [0, 2, 0.05],
    ditherAmount: [0, 100, 1],
    pixelSize: [1, 10, 1],
    colorSteps: [1, 32, 1],
    printGrade: [0, 100, 1],
};

export const DOS_EFFECTS = {
    bloom: true,
    bloomStrength: 0.32,
    bloomThreshold: 1.15,
    bloomRadius: 0.85,
    ditherAmount: 75,
    pixelSize: 3,
    colorSteps: 12,
    printGrade: 0,
};

export const COURTYARD_EFFECTS = {
    bloom: true,
    bloomStrength: 0.18,
    bloomThreshold: 1.25,
    bloomRadius: 0.65,
    ditherAmount: 44,
    pixelSize: 2,
    colorSteps: 17,
    printGrade: 80,
};

export const CLEAR_VIEW_EFFECTS = {
    bloom: false,
    ditherAmount: 0,
    pixelSize: 1,
    colorSteps: 1,
    printGrade: 0,
};

export const DEFAULT_RENDERING = {
    ambientLight: 1.15,
    moonLight: 1.35,
    backgroundLight: 0.35,
    exposure: 0.85,
    ...COURTYARD_EFFECTS,
    protectCards: true,
    protectDice: true,
    protectLabels: true,
    protectOutlines: true,
};

export function renderingPreferences(values) {
    const preferences = { ...DEFAULT_RENDERING };
    for (const [key, fallback] of Object.entries(DEFAULT_RENDERING)) {
        const value = values?.[key];
        if (typeof fallback === "boolean") {
            if (typeof value === "boolean") preferences[key] = value;
        } else if (Number.isFinite(value)) {
            const [min, max, step] = RENDERING_RANGES[key];
            const clamped = Math.min(max, Math.max(min, value));
            preferences[key] = Number((Math.round(clamped / step) * step).toFixed(2));
        }
    }
    return preferences;
}

export function loadRenderingPreferences() {
    try {
        const saved = localStorage.getItem(RENDERING_STORAGE_KEY);
        if (saved !== null) return renderingPreferences(JSON.parse(saved));

        const legacy = JSON.parse(localStorage.getItem(LEGACY_RENDERING_STORAGE_KEY));
        if (!legacy) return renderingPreferences();
        const previousDefaults = {
            ambientLight: 1.8,
            moonLight: 1.6,
            backgroundLight: 0.45,
            exposure: 1,
            ...DOS_EFFECTS,
        };
        const overrides = Object.fromEntries(Object.entries(legacy).filter(([key, value]) =>
            !Object.hasOwn(previousDefaults, key) || value !== previousDefaults[key]));
        // A saved Clear View preset also needs to opt out of the new grade.
        if (legacy.bloom === false && legacy.pixelSize === 1 && legacy.colorSteps === 1 && legacy.ditherAmount === 0) {
            overrides.printGrade = 0;
        }
        return renderingPreferences(overrides);
    } catch {
        return renderingPreferences();
    }
}

export function saveRenderingPreferences(preferences) {
    try {
        localStorage.setItem(RENDERING_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
        // Live controls still work if storage is unavailable.
    }
}
