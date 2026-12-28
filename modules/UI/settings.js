import { EventBus } from "../lib/eventbus.js";
import { RENDERING_RANGES } from "../lib/rendering-preferences.js";

export class SettingsButton {
    constructor() {
        this.button = document.createElement("button");
        this.button.textContent = "Settings";
        this.button.classList.add("settings-button");
        this.bindEvents();
    }

    bindEvents() {
        this.button.addEventListener("click", () => {
            EventBus.emit("settings:toggle");
        });
    }

    render() {
        return this.button;
    }
}

export class SettingsUI {
    constructor(rendering) {
        this.refreshControls = [];
        this.element = null;
        this.isOpen = false;
        this.init(rendering);
        this.bindEvents();
    }

    init(rendering) {
        this.createElement();
        this.addSliders('.lighting-controls', rendering, [
            ['ambientLight', 'Ambient Light'],
            ['moonLight', 'Moon Light'],
            ['backgroundLight', 'Background Light'],
            ['exposure', 'Exposure'],
        ]);
        this.addToggle('.bloom-controls', rendering, 'bloom', 'Bloom');
        this.addSliders('.bloom-controls', rendering, [
            ['bloomStrength', 'Bloom Strength'],
            ['bloomThreshold', 'Bloom Threshold'],
            ['bloomRadius', 'Bloom Radius'],
        ]);
        this.addSliders('.retro-controls', rendering, [
            ['printGrade', 'Print Grade', value => value === 0 ? 'Off' : `${value}%`],
            ['ditherAmount', 'Dither Amount', value => `${value}%`],
            ['pixelSize', 'Pixel Size', value => value === 1 ? 'Off' : `${value} px`],
            ['colorSteps', 'Color Steps', value => value < 2 ? 'Off' : String(value)],
        ]);
        for (const [key, label] of [
            ['protectCards', 'Protect card text'],
            ['protectDice', 'Protect dice and numbers'],
            ['protectLabels', 'Protect in-world labels'],
            ['protectOutlines', 'Protect selection outlines'],
        ]) {
            this.addToggle('.protection-controls', rendering, key, label);
        }
        for (const button of this.element.querySelectorAll('[data-rendering-preset]')) {
            button.addEventListener('click', () => {
                const preset = button.dataset.renderingPreset;
                if (preset === 'reset') rendering.resetPreferences();
                else rendering.applyPreset(preset);
                this.refresh();
            });
        }
        this.hide();
    }

    createElement() {
        this.element = document.createElement('div');
        this.element.className = 'settings-panel modal';
        this.element.setAttribute('role', 'dialog');
        this.element.setAttribute('aria-labelledby', 'rendering-settings-title');
        this.element.innerHTML = `
            <div class="settings-content">
                <div class="settings-header">
                    <h2 id="rendering-settings-title">Settings</h2>
                    <button type="button" class="settings-close" aria-label="Close settings">×</button>
                </div>
                <div class="settings-body">
                    <div class="rendering-presets" aria-label="Rendering presets" role="group">
                        <button type="button" data-rendering-preset="courtyard">Courtyard</button>
                        <button type="button" data-rendering-preset="dos">DOS</button>
                        <button type="button" data-rendering-preset="clear">Clear View</button>
                        <button type="button" data-rendering-preset="reset">Reset</button>
                    </div>
                    <div class="settings-section">
                        <h3>Lighting</h3>
                        <div class="lighting-controls"></div>
                    </div>
                    <div class="settings-section">
                        <h3>Bloom</h3>
                        <div class="bloom-controls rendering-controls"></div>
                    </div>
                    <div class="settings-section">
                        <h3>Retro Image</h3>
                        <div class="retro-controls rendering-controls"></div>
                    </div>
                    <div class="settings-section">
                        <h3>Readability</h3>
                        <div class="protection-controls rendering-controls"></div>
                    </div>
                </div>
            </div>
        `;
        this.element.style.display = 'none';
        document.body.appendChild(this.element);
    }

    addSliders(selector, rendering, settings) {
        const parent = this.element.querySelector(selector);
        for (const [key, label, format] of settings) {
            parent.appendChild(this.createSlider(rendering, key, label, format));
        }
    }

    addToggle(selector, rendering, key, label) {
        const container = document.createElement('label');
        container.className = 'rendering-toggle';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.name = key;
        container.append(input, label);
        const refresh = () => { input.checked = rendering.preferences[key]; };
        input.addEventListener('change', () => rendering.updatePreferences({ [key]: input.checked }));
        this.refreshControls.push(refresh);
        refresh();
        this.element.querySelector(selector).append(container);
    }

    createSlider(rendering, key, label, format) {
        const [min, max, step] = RENDERING_RANGES[key];
        const container = document.createElement('label');
        container.className = 'slider-container';
        container.innerHTML = `
            <span class="slider-label">${label}</span>
            <span class="slider-wrapper">
                <input type="range" class="slider" name="${key}" min="${min}" max="${max}" step="${step}">
                <span class="slider-value" aria-hidden="true"></span>
            </span>
        `;

        const slider = container.querySelector('.slider');
        const valueDisplay = container.querySelector('.slider-value');
        const decimals = String(step).split('.')[1]?.length ?? 0;
        const refresh = () => {
            const value = rendering.preferences[key];
            slider.valueAsNumber = value;
            const shown = format ? format(value) : value.toFixed(decimals);
            valueDisplay.textContent = shown;
            slider.setAttribute('aria-valuetext', shown);
        };
        slider.addEventListener('input', () => {
            rendering.updatePreferences({ [key]: slider.valueAsNumber });
            refresh();
        });

        refresh();
        this.refreshControls.push(refresh);
        return container;
    }

    bindEvents() {
        EventBus.on('hud:openSettings', () => this.show());
        EventBus.on('settings:toggle', () => this.toggle());

        this.element.addEventListener('click', (e) => {
            if (e.target === this.element) {
                this.hide();
            }
        });

        const closeBtn = this.element.querySelector('.settings-close');
        closeBtn.addEventListener('click', () => this.hide());
        this.element.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                this.hide();
            }
        });
    }

    refresh() {
        this.refreshControls.forEach(refresh => refresh());
    }

    show() {
        if (this.isOpen) return;
        this.previousFocus = document.activeElement;
        this.refresh();
        this.element.style.display = 'flex';
        this.isOpen = true;
        this.element.querySelector('.settings-close').focus();
    }

    hide() {
        this.element.style.display = 'none';
        this.isOpen = false;
        this.previousFocus?.focus();
        this.previousFocus = null;
    }

    toggle() {
        if (this.isOpen) {
            this.hide();
        } else {
            this.show();
        }
    }
}
