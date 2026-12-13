import {LitElement, html, css, nothing} from "lit";
import {customElement, property, state} from "lit/decorators.js";
import type {HomeAssistant} from "./kit/types";

@customElement("polr-christmas-lights")
export class ChristmasLights extends LitElement {
  @property({attribute:false}) hass!: HomeAssistant;
  @property({attribute:false}) config!: {tree:string; crib:string; nightly:string; timer:string};
  @state() private open = false;
  @state() private editing = false;
  @state() private values = ["00","30","00"];
  @state() private pending = false;
  @state() private error = "";

  private async send(id:string, action:string, data:Record<string,unknown> = {}) {
    if (this.pending) return;
    this.pending = true;
    this.error = "";
    try {
      await this.hass.callService(id.split(".")[0],action,{entity_id:id,...data});
      if (action === "start") this.editing = false;
    } catch {
      this.error = "No se pudo completar la acción. Comprueba la conexión.";
    } finally {
      this.pending = false;
    }
  }

  private plug(id:string, name:string, icon:string) {
    const status = this.hass.states[id]?.state;
    const on = status === "on", offline = !on && status !== "off";
    return html`<button aria-pressed=${on} ?disabled=${offline || this.pending}
      @click=${()=>this.send(id,on?"turn_off":"turn_on")}>
      <span aria-hidden="true">${icon}</span>${name}
      ${offline ? html`<ha-icon title="Sin conexión" aria-label="Sin conexión" icon="mdi:cloud-off-outline"></ha-icon>` : html`<i></i>`}
    </button>`;
  }

  private picker() {
    const seconds = +this.values[0]*3600 + +this.values[1]*60 + +this.values[2];
    const valid = seconds > 0 && this.values.every((v,i)=>/^\d{1,2}$/.test(v) && (!i || +v<60));
    return html`<form @submit=${(e:Event)=>{
      e.preventDefault();
      if (valid) void this.send(this.config.timer,"start",{duration:seconds});
    }}>
      <div class="row">${["Horas","Minutos","Segundos"].map((unit,i)=>html`
        <label>${unit}<input aria-label=${unit} inputmode="numeric" maxlength="2"
          .value=${this.values[i]} @focus=${(e:Event)=>(e.target as HTMLInputElement).select()}
          @input=${(e:Event)=>{const a=[...this.values];a[i]=(e.target as HTMLInputElement).value;this.values=a;}}></label>`)}</div>
      <div class="row">${[15,30,60,120].map(m=>html`<button type="button" @click=${()=>{
        this.values=[String(Math.floor(m/60)).padStart(2,"0"),String(m%60).padStart(2,"0"),"00"];
      }}>${m<60?m+" min":m/60+" h"}</button>`)}</div>
      <button class="start" ?disabled=${!valid||this.pending}>Iniciar cuenta atrás</button>
    </form>`;
  }

  protected override render() {
    if (!this.hass || !this.config) return nothing;
    const {tree,crib,nightly,timer} = this.config;
    const night = this.hass.states[nightly]?.state;
    const clock = this.hass.states[timer];
    const active = clock?.state === "active";
    return html`<ha-card>
      <div class="row">${this.plug(tree,"Árbol","🎄")}${this.plug(crib,"Belén","🌠")}
        <button class="expand" aria-label="Opciones de apagado" aria-expanded=${this.open}
          @click=${()=>{this.open=!this.open;this.editing=false;}}>
          <ha-icon icon=${this.open?"mdi:chevron-up":active?"mdi:timer-outline":"mdi:chevron-down"}></ha-icon>
        </button>
      </div>
      ${this.open?html`<div class="options">
        <button class="night" role="switch" aria-checked=${night==="on"}
          ?disabled=${this.pending || !["on","off"].includes(night)}
          @click=${()=>this.send(nightly,night==="on"?"turn_off":"turn_on")}>
          Apagar ambas a las 01:00<b></b>
        </button>
        ${active?html`<div class="row">Apagado a las ${new Date(clock.attributes.finishes_at).toLocaleTimeString("es-ES",{timeZone:"Europe/Madrid"})}
          <button ?disabled=${this.pending} @click=${()=>this.send(timer,"cancel")}>Cancelar</button></div>`:nothing}
        <button aria-expanded=${this.editing} ?disabled=${!["active","idle"].includes(clock?.state)}
          @click=${()=>{this.editing=!this.editing;}}><ha-icon icon="mdi:timer-outline"></ha-icon>Apagar en tiempo</button>
        ${this.editing?this.picker():nothing}
      </div>`:nothing}
      ${this.error?html`<div role="alert">${this.error}</div>`:nothing}
    </ha-card>`;
  }

  static override styles = css`
    :host{display:block;min-width:0}
    ha-card{display:block;border-radius:18px;padding:3px;background:linear-gradient(110deg,#124638,#12332f 55%,#552737);color:#fff8e6}
    .row{display:flex;align-items:center;gap:4px}
    button,input{font:inherit;color:inherit;min-width:0;border:0;border-radius:13px;background:#ffffff12;text-align:center}
    button{min-height:42px;display:flex;align-items:center;justify-content:center;flex:1;gap:7px;cursor:pointer;font-weight:600;touch-action:manipulation}
    button:disabled{opacity:.68;cursor:default}
    button:hover:enabled{box-shadow:inset 0 0 0 1px #ffdc8d}
    span{font-size:21px}
    i{width:7px;height:7px;border-radius:50%;background:#a5bab4}
    [aria-pressed=true]{background:#ffdf99;color:#382709}
    [aria-pressed=true] i{background:#087448;box-shadow:0 0 0 3px #08744822}
    ha-icon{--mdc-icon-size:18px}
    .expand{flex:0 0 44px;background:transparent;color:#ffe1a0;--mdc-icon-size:23px}
    .options,form{display:grid;gap:8px;padding:6px}
    .night{justify-content:space-between;padding:0 12px;background:none}
    b{background:#ffffff55;width:40px;padding:3px;border-radius:20px}
    b:after{content:"";display:block;width:18px;height:18px;background:white;border-radius:50%}
    [aria-checked=true] b{background:#ffda8c}
    [aria-checked=true] b:after{transform:translateX(22px);background:#173b30}
    label{flex:1;min-width:0;text-align:center;color:#ffdf99;font-size:13px}
    input{box-sizing:border-box;width:100%;height:44px;font-size:22px;color:white;margin-top:4px}
    .start{background:#ffdf99;color:#382709}
    [role=alert]{padding:8px}
  `;
}
