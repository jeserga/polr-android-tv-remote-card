import type { HassEntity } from "./kit/types";

interface Panel {
  entity: string;
  name: string;
}

interface Preset {
  name: string;
  kelvin: number;
}

export interface LightPanelsConfig {
  title?: string;
  group: string;
  lock: string;
  panels: [Panel, Panel];
  presets: Preset[];
  kelvin_step?: number;
}

export function validateLightPanels(config: LightPanelsConfig): void {
  if (
    !config || typeof config.group !== "string" || !config.group.startsWith("light.") ||
    typeof config.lock !== "string" || !config.lock.startsWith("input_boolean.") ||
    !Array.isArray(config.panels) || config.panels.length !== 2 ||
    !config.panels.every(panel => typeof panel?.entity === "string" && panel.entity.startsWith("light.") && typeof panel.name === "string" && panel.name.trim()) ||
    new Set([config.group, ...config.panels.map(panel => panel.entity)]).size !== 3 ||
    !Array.isArray(config.presets) || !config.presets.length ||
    !config.presets.every(preset => typeof preset?.name === "string" && preset.name.trim() && Number.isInteger(preset.kelvin) && preset.kelvin > 0) ||
    (config.kelvin_step !== undefined && !(Number.isInteger(config.kelvin_step) && config.kelvin_step > 0))
  ) {
    throw new Error("light_panels requiere un grupo de luces, un bloqueo, dos paneles y preajustes de temperatura válidos.");
  }
}

function available(entity: HassEntity | undefined): boolean {
  return entity?.state === "on" || entity?.state === "off";
}

function temperature(entity: HassEntity | undefined): number | undefined {
  const value = entity?.attributes.color_temp_kelvin;
  return entity?.state === "on" && entity.attributes.color_mode === "color_temp" &&
    typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function panelView(config: LightPanelsConfig, states: Record<string, HassEntity>, selected: number) {
  const mode = states[config.lock]?.state;
  const together = mode === "on";
  const modeKnown = together || mode === "off";
  const target = together ? config.group : config.panels[selected]?.entity;
  const entity = states[target];
  const members = together ? config.panels.map(panel => states[panel.entity]) : [entity];
  const online = members.filter(available).length;
  const enabled = modeKnown && available(entity) && online > 0;
  const onCount = members.filter(member => member?.state === "on").length;
  const min = entity?.attributes.min_color_temp_kelvin ?? 2700;
  const max = entity?.attributes.max_color_temp_kelvin ?? 6500;
  const step = config.kelvin_step ?? 1;
  const detent = (kelvin: number) => Math.round((kelvin - min) / step);
  const values = members.map(temperature).filter((value): value is number => value !== undefined);
  const mixed = new Set(values.map(detent)).size > 1;
  const white = values.length === members.length && values.length > 0;
  const active = enabled && white && !mixed
    ? config.presets.findIndex(preset => detent(preset.kelvin) === detent(values[0]))
    : -1;
  let status: string;
  if (!modeKnown) status = "Bloqueo sin conexión";
  else if (!enabled) status = "Sin conexión";
  else if (online < members.length) status = "1 de 2 disponibles";
  else if (!together) status = onCount ? "Encendido" : "Apagado";
  else if (onCount === 0) status = "Ambos apagados";
  else status = onCount === 2 ? "Ambos encendidos" : "1 de 2 encendidos";
  const brightness = entity?.attributes.brightness;
  return {
    target, together, modeKnown, enabled, status, mixed, active, min, max, step,
    isOn: enabled && entity.state === "on",
    brightness: enabled && onCount && typeof brightness === "number"
      ? Math.max(1, Math.round(brightness * 100 / 255)) : undefined,
    kelvin: enabled && !mixed && values.length ? values[0] : undefined,
    sliderKelvin: temperature(entity) ?? values[0] ?? Math.round((min + max) / 2),
  };
}
