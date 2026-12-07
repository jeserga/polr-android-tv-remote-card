import test from "node:test";
import assert from "node:assert/strict";
import {panelView, validateLightPanels} from "./.build/light-panels-model.mjs";

const config = {
  group: "light.pair", lock: "input_boolean.link",
  panels: [{entity: "light.a", name: "Panel 1"}, {entity: "light.b", name: "Panel 2"}],
  kelvin_step: 38,
  presets: [{name:"Cálido",kelvin:4000},{name:"Neutra",kelvin:4900},{name:"Día / Fría",kelvin:5500}]
};
function light(state="on", kelvin=3992, mode="color_temp") {
  return {state, attributes:{brightness:128, min_color_temp_kelvin:2700, max_color_temp_kelvin:6500, color_temp_kelvin:kelvin, color_mode:mode}};
}
function states(first=light(), second=light(), lock="on", group=light()) {
  return {"input_boolean.link":{state:lock}, "light.pair":group, "light.a":first,"light.b":second};
}

test("configuration requires distinct lights, a helper and valid presets", () => {
  validateLightPanels(config);
  for (const patch of [{group:"light.a"}, {lock:"switch.link"}, {panels:[]}, {presets:null}, {presets:[{name:"A",kelvin:-1}]}, {kelvin_step:0}]) {
    assert.throws(()=>validateLightPanels({...config,...patch}),/light_panels/);
  }
  validateLightPanels({...config,kelvin_step:undefined});
});

for (const [index, raw] of [3992,4904,5512].entries()) {
  test("requested and reported values select " + config.presets[index].name, () => {
    const v=panelView(config,states(light("on",raw),light("on",config.presets[index].kelvin)),1);
    assert.deepEqual([v.target,v.active,v.mixed,v.brightness,v.status],["light.pair",index,false,50,"Ambos encendidos"]);
    assert.equal(v.kelvin,raw);
  });
}

test("a group average cannot select a preset for different whites", () => {
  const v=panelView(config,states(light("on",4296),light("on",5512),"on",light("on",4904)),0);
  assert.equal(v.active,-1);
  assert.equal(v.kelvin,undefined);
  assert.equal(v.sliderKelvin,4904);
  assert.equal(v.mixed,true);
});

test("incomplete, off, color and unavailable groups", () => {
  for(const [a,b,g,status,enabled] of [
    [light(),light("off"),light(),"1 de 2 encendidos",true],
    [light("off"),light("off"),light("off"),"Ambos apagados",true],
    [light(),light("on",3992,"hs"),light(),"Ambos encendidos",true],
    [light(),light("unavailable"),light(),"1 de 2 disponibles",true],
    [light("unavailable"),light("unknown"),light("unavailable"),"Sin conexión",false],
  ]) {
    const v=panelView(config,states(a,b,"on",g),0);
    assert.deepEqual([v.active,v.status,v.enabled],[-1,status,enabled]);
  }
});

test("individual target and telemetry follow the chosen member", () => {
  const s=states(light("on",5512),light("off"),"off");
  let v=panelView(config,s,0);
  assert.deepEqual([v.target,v.status,v.active,v.kelvin],["light.a","Encendido",2,5512]);
  v=panelView(config,s,1);
  assert.deepEqual([v.target,v.status,v.active,v.brightness],["light.b","Apagado",-1,undefined]);
  delete s["light.b"];
  assert.equal(panelView(config,s,1).enabled,false);
  assert.equal(panelView(config,s,0).enabled,true);
});

test("no control is enabled for missing or unknown routing", () => {
  for(const lock of ["unknown","unavailable"]) {
    const v=panelView(config,states(light(),light(),lock),0);
    assert.deepEqual([v.modeKnown,v.enabled,v.active,v.status],[false,false,-1,"Bloqueo sin conexión"]);
  }
  assert.equal(panelView(config,{},0).enabled,false);
});

test("devices without a configured step match their exact readings", () => {
  const c={...config,kelvin_step:undefined};
  assert.equal(panelView(c,states(),0).active,-1);
  const s=states(light("on",4000),light("on",4000));
  assert.equal(panelView(c,s,0).active,0);
  const raw={state:"on",attributes:{color_mode:"hs"}};
  assert.equal(panelView(c,states(raw,raw,"off"),0).brightness,undefined);
  assert.equal(panelView(c,states(raw,raw,"off"),0).kelvin,undefined);
});
