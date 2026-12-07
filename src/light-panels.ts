import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import { live } from "lit/directives/live.js";
import { fireEvent, type HomeAssistant } from "./kit/types";
import { panelView, type LightPanelsConfig } from "./light-panels-model";

type Control = "brightness" | "kelvin";
type View = ReturnType<typeof panelView>;

@customElement("polr-light-panels")
class LightPanels extends LitElement {
  @property({attribute: false}) hass!: HomeAssistant;
  @property({attribute: false}) config!: LightPanelsConfig;
  @state() private selected = 0;
  @state() private pending = false;
  @state() private requestedMode?: string;
  @state() private draft?: {target: string; control: Control; value: number};
  @state() private error = "";
  private timer?: ReturnType<typeof setTimeout>;

  private get view() {
    return panelView(this.config, this.hass.states, this.selected);
  }

  protected override willUpdate() {
    if (!this.config || !this.hass) return;
    if (this.requestedMode === this.hass.states[this.config.lock]?.state) {
      this.requestedMode = undefined;
      clearTimeout(this.timer);
    }
    if (this.draft && (this.draft.target !== this.view.target || !this.view.enabled)) this.draft = undefined;
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this.timer);
    this.requestedMode = undefined;
  }

  private async setMode(together: boolean) {
    const view = this.view;
    if (this.pending || this.requestedMode || !view.modeKnown || together === view.together) return;
    const mode = together ? "on" : "off";
    this.requestedMode = mode;
    this.error = "";
    this.draft = undefined;
    this.timer = setTimeout(() => {
      if (this.requestedMode === mode) {
        this.requestedMode = undefined;
        this.error = "No se ha confirmado el cambio de modo.";
      }
    }, 5000);
    try {
      await this.hass.callService("input_boolean", together ? "turn_on" : "turn_off", {entity_id: this.config.lock});
    } catch (error) {
      clearTimeout(this.timer);
      this.requestedMode = undefined;
      this.error = error instanceof Error ? error.message : "No se pudo cambiar el modo.";
    }
  }

  private choose(index: number) {
    this.selected = index;
    this.draft = undefined;
    this.error = "";
  }

  private async light(target: string, service: string, data: Record<string, number> = {}) {
    const current = this.view;
    if (this.pending || this.requestedMode || !current.enabled || current.target !== target) return;
    this.pending = true;
    this.error = "";
    try {
      await this.hass.callService("light", service, {entity_id: target, ...data});
    } catch (error) {
      this.error = error instanceof Error ? error.message : "No se pudo ajustar la luz.";
    } finally {
      this.pending = false;
      this.draft = undefined;
    }
  }

  private slider(view: View, control: Control, disabled: boolean) {
    const brightness = control === "brightness";
    const label = brightness ? "Brillo" : "Temperatura";
    const unit = brightness ? " %" : " K";
    const current = brightness ? view.brightness : view.kelvin;
    const draft = this.draft?.target === view.target && this.draft.control === control ? this.draft.value : undefined;
    const value = draft ?? current;
    const display = value === undefined ? (!brightness && view.mixed ? "Temperaturas distintas" : "—") : value + unit;
    return html`<label class="control">
      <span class="caption"><span>${label}</span><output>${display}</output></span>
      <input class=${control} type="range" aria-label=${label} aria-valuetext=${display}
        style=${brightness ? "--fill:" + ((value ?? 1) - 1) * 100 / 99 + "%" : nothing}
        min=${brightness ? 1 : view.min} max=${brightness ? 100 : view.max} step=${brightness ? 1 : view.step}
        .value=${live(String(value ?? (brightness ? 1 : view.sliderKelvin)))} ?disabled=${disabled}
        @input=${(event: Event) => {this.draft = {target: view.target, control, value: (event.target as HTMLInputElement).valueAsNumber};}}
        @pointercancel=${() => {this.draft = undefined;}}
        @change=${(event: Event) => {void this.light(view.target, "turn_on", {
          [brightness ? "brightness_pct" : "color_temp_kelvin"]: (event.target as HTMLInputElement).valueAsNumber
        });}}>
    </label>`;
  }

  protected override render() {
    if (!this.config || !this.hass) return nothing;
    const view = this.view;
    const busy = this.pending || !!this.requestedMode;
    const disabled = busy || !view.enabled;
    const title = this.config.title ?? "Paneles de luz";
    const targetName = view.together ? "ambos paneles" : this.config.panels[this.selected].name;
    const powerLabel = (view.isOn ? "Apagar " : "Encender ") + targetName;
    return html`<ha-card>
      <header>
        <button class="details" aria-label=${"Más información sobre " + targetName} ?disabled=${!view.modeKnown}
          @click=${() => fireEvent(this, "hass-more-info", {entityId: view.target})}>
          <ha-icon class="fixture" icon="mdi:ceiling-light-multiple"></ha-icon>
          <span><strong>${title}</strong><small>${view.status}</small></span>
        </button>
        <button class="power" aria-label=${powerLabel} title=${powerLabel} aria-pressed=${String(view.isOn)}
          ?disabled=${disabled} @click=${() => this.light(view.target, view.isOn ? "turn_off" : "turn_on")}>
          <ha-icon icon="mdi:power"></ha-icon>
        </button>
      </header>
      <div class="segments" role="group" aria-label="Modo de ajuste">
        ${[true, false].map(together => html`<button aria-pressed=${String(view.modeKnown && view.together === together)}
          ?disabled=${busy || !view.modeKnown} @click=${() => this.setMode(together)}>
          <ha-icon icon=${together ? "mdi:link-variant" : "mdi:link-variant-off"}></ha-icon>${together ? "Juntos" : "Separados"}
        </button>`)}
      </div>
      ${view.modeKnown && !view.together ? html`<div class="individual" role="group" aria-label="Panel que se ajusta">
        ${this.config.panels.map((panel, index) => html`<button aria-pressed=${String(index === this.selected)}
          ?disabled=${busy} @click=${() => this.choose(index)}>${panel.name}</button>`)}
      </div>` : nothing}
      ${keyed(view.target, html`<div class="sliders">
        ${this.slider(view, "brightness", disabled)}${this.slider(view, "kelvin", disabled)}
      </div>`)}
      <div class="presets" role="group" aria-label="Preajustes de temperatura">
        ${this.config.presets.map((preset, index) => html`<button aria-pressed=${String(view.active === index)}
          ?disabled=${disabled || preset.kelvin < view.min || preset.kelvin > view.max}
          @click=${() => this.light(view.target, "turn_on", {color_temp_kelvin: preset.kelvin})}>
          <span>${preset.name}</span><small>${preset.kelvin} K</small>
          ${view.active === index ? html`<ha-icon class="check" icon="mdi:check" aria-hidden="true"></ha-icon>` : nothing}
        </button>`)}
      </div>
      ${this.error ? html`<div class="error" role="alert">${this.error}</div>` : nothing}
    </ha-card>`;
  }

  static override styles = css`
    :host {display:block; min-width:0; color:var(--primary-text-color)}
    * {box-sizing:border-box}
    ha-card {display:block; padding:12px; border-radius:18px; color:inherit}
    header, .caption {display:flex; align-items:center; justify-content:space-between; gap:8px}
    header {margin-bottom:8px}
    button, input {font:inherit; color:inherit}
    button {border:0; min-height:44px; cursor:pointer; touch-action:manipulation; background:var(--secondary-background-color, var(--card-background-color)); border-radius:11px}
    button:disabled, input:disabled {opacity:.5; cursor:default}
    button:focus-visible, input:focus-visible {outline:2px solid var(--primary-color); outline-offset:2px}
    ha-icon {--mdc-icon-size:20px; flex:none}
    .details {display:flex; align-items:center; gap:10px; min-width:0; padding:0; text-align:start; background:transparent}
    .details strong, small {display:block}
    .details strong {font-size:16px; line-height:1.35}
    small {color:var(--secondary-text-color); font-size:12px; line-height:1.4}
    .fixture {--mdc-icon-size:24px}
    .power {width:44px; flex:none; border-radius:50%}
    button[aria-pressed=true] {background:color-mix(in srgb, var(--primary-color) 14%, var(--card-background-color)); color:var(--primary-text-color)}
    .power[aria-pressed=true] {color:var(--primary-color)}
    .segments, .individual, .presets {display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:4px}
    .segments {border-radius:13px; padding:3px; background:var(--secondary-background-color,var(--divider-color))}
    .segments button, .individual button {display:flex; justify-content:center; align-items:center; gap:6px; background:transparent; font-size:13px; padding:0 6px}
    .segments button[aria-pressed=true] {background:var(--ha-card-background,var(--card-background-color)); box-shadow:0 1px 3px #0002; font-weight:650}
    .individual {gap:8px; margin-top:6px}
    .individual button {border:1px solid var(--divider-color)}
    .individual button[aria-pressed=true], .presets button[aria-pressed=true] {border-color:var(--primary-color); background:color-mix(in srgb,var(--primary-color) 11%,var(--card-background-color)); font-weight:650}
    .sliders {margin:14px 0 4px; display:grid; gap:2px}
    .control {display:block; min-width:0}
    .caption {font-size:13px; font-weight:550; line-height:18px}
    output {font-size:12px; font-weight:500; color:var(--secondary-text-color); font-variant-numeric:tabular-nums}
    input[type=range] {display:block; width:100%; min-width:0; height:44px; margin:0; padding:0 1px; border:0; background:transparent; accent-color:var(--primary-color); cursor:pointer}
    input[type=range] {appearance:none}
    .brightness {--track:linear-gradient(to right,var(--primary-color) var(--fill),var(--divider-color) var(--fill))}
    .kelvin {--track:linear-gradient(to right,#cf9358,#e6d9bb,#acc8df)}
    input[type=range]::-webkit-slider-runnable-track {height:7px; border-radius:7px; background:var(--track)}
    input[type=range]::-moz-range-track {height:7px; border-radius:7px; background:var(--track)}
    input[type=range]::-webkit-slider-thumb {appearance:none; width:18px; height:18px; margin-top:-5.5px; background:var(--primary-color); border:2px solid var(--card-background-color); border-radius:50%; box-shadow:0 0 0 1px var(--secondary-text-color)}
    input[type=range]::-moz-range-thumb {width:14px; height:14px; background:var(--primary-color); border:2px solid var(--card-background-color); border-radius:50%}
    .presets {grid-template-columns:repeat(auto-fit,minmax(min(78px,100%),1fr)); gap:6px}
    .presets button {position:relative; min-width:0; min-height:50px; border:1px solid var(--divider-color); padding:4px 10px; font-size:13px; line-height:17px}
    .presets button span {display:block}
    .check {position:absolute; right:3px; top:3px; --mdc-icon-size:13px; color:var(--primary-text-color)}
    .error {margin-top:8px; color:var(--error-color); font-size:13px}
    @media(min-width:900px) {ha-card {padding:14px 18px}}
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "polr-light-panels": LightPanels;
  }
}
