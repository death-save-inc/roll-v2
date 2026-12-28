

import { EventBus } from "../lib/eventbus.js";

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

function sliderSetting(rendering, key, label, min, max, step = 0.1) {
    return {
        label, min, max, step,
        get: () => rendering[key],
        set: (value) => { rendering[key] = value; },
    };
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
        const setting = (...args) => sliderSetting(rendering, ...args);
        this.addSliders('.lighting-controls', [
            setting('ambientLight', 'Ambient Light', 0, 30),
            setting('moonLight', 'Moon Light', 0, 10),
            setting('backgroundLight', 'Background Light', 0, 5),
        ]);
        this.addSliders('.postprocessing-controls', [
            setting('ditherBias', 'Dither Bias', 0, 0.01, 0.0001),
            setting('colorTolerance', 'Color Tolerance', 0, 0.5),
            setting('pixelSize', 'Pixel Size', 1, 10),
            setting('scanlineStrength', 'Scanline Strength', 0, 1, 0.01),
            setting('scanlineDensity', 'Scanline Density', 0.001, 0.1, 0.001),
        ]);
        this.element.querySelector('.postprocessing-controls').insertAdjacentHTML(
            'beforeend', '<div class="settings-separator"><h4>Bloom Effects</h4></div>'
        );
        this.addSliders('.postprocessing-controls', [
            setting('bloomThreshold', 'Bloom Threshold', 0, 1),
            setting('bloomStrength', 'Bloom Strength', 0, 3),
            setting('bloomRadius', 'Bloom Radius', 0, 2),
        ]);
        this.hide();
    }

    createElement() {
        this.element = document.createElement('div');
        this.element.className = 'settings-panel modal';
        this.element.innerHTML = `
            <div class="settings-content">
                <div class="settings-header">
                    <h2>Settings</h2>
                    <button class="settings-close">×</button>
                </div>
                <div class="settings-body">
                    <div class="settings-section">
                        <h3>Lighting</h3>
                        <div class="lighting-controls"></div>
                    </div>
                    <div class="settings-section">
                        <h3>Post-Processing</h3>
                        <div class="postprocessing-controls"></div>
                    </div>
                </div>
            </div>
        `;
        this.element.style.display = 'none';
        document.body.appendChild(this.element);
    }

    addSliders(selector, settings) {
        const parent = this.element.querySelector(selector);
        for (const setting of settings) {
            parent.appendChild(this.createSlider(setting));
        }
    }

    createSlider({ label, min, max, step, get, set }) {
        const container = document.createElement('label');
        container.className = 'slider-container';
        container.innerHTML = `
            <span class="slider-label">${label}</span>
            <span class="slider-wrapper">
                <input type="range" class="slider" min="${min}" max="${max}" step="${step}">
                <span class="slider-value"></span>
            </span>
        `;

        const slider = container.querySelector('.slider');
        const valueDisplay = container.querySelector('.slider-value');
        const decimals = String(step).split('.')[1]?.length ?? 0;
        const refresh = () => {
            const value = get();
            slider.valueAsNumber = value;
            valueDisplay.textContent = value.toFixed(decimals);
        };
        slider.addEventListener('input', () => {
            set(slider.valueAsNumber);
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
    }

    show() {
        this.refreshControls.forEach((refresh) => refresh());
        this.element.style.display = 'flex';
        this.isOpen = true;
    }

    hide() {
        this.element.style.display = 'none';
        this.isOpen = false;
    }

    toggle() {
        if (this.isOpen) {
            this.hide();
        } else {
            this.show();
        }
    }
}
