import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import puppeteer from "puppeteer";

const folder = resolve("test/harness/shots-home-shortcuts");
mkdirSync(folder,{recursive:true});
const browser = await puppeteer.launch({headless:true,executablePath:process.env.PUPPETEER_EXECUTABLE_PATH || "/usr/bin/chromium",args:["--no-sandbox","--allow-file-access-from-files"]});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(pathToFileURL(resolve("test/harness/index.html")).href);
  await page.waitForFunction(()=>document.title==="ready");
  await page.evaluate(async () => {
    document.body.replaceChildren();
    document.body.style.padding="0";
    const meta=document.createElement("meta");
    meta.name="viewport";meta.content="width=device-width, initial-scale=1";document.head.append(meta);
    const cfg={title:"Paneles del salón",group:"light.pair",lock:"input_boolean.link",
      panels:[{name:"Panel 1",entity:"light.a"},{name:"Panel 2",entity:"light.b"}],
      kelvin_step:38,presets:[{name:"Cálido",kelvin:4000},{name:"Neutra",kelvin:4900},{name:"Día / Fría",kelvin:5500}]};
    const bulb=(temperature)=>({state:"on",attributes:{brightness:128,color_mode:"color_temp",color_temp_kelvin:temperature,min_color_temp_kelvin:2700,max_color_temp_kelvin:6500}});
    window.calls=[];
    window.home=document.createElement("polr-home-summary-card");
    home.setConfig({light_panels:cfg});
    home.hass={states:{"input_boolean.link":{state:"on"},"light.pair":bulb(3992),"light.a":bulb(3992),"light.b":bulb(3992)},callService:async(domain,service,data)=>{
      calls.push({domain,service,data});
      if(window.failNext) {window.failNext=false;throw Error("Prueba de conexión");}
    }};
    document.body.append(home);
    await home.updateComplete;
    window.panels=home.shadowRoot.querySelector("polr-light-panels");
    await panels.updateComplete;
    window.refresh=async (patch) => {
      home.hass={...home.hass,states:{...home.hass.states,...patch}};
      await home.updateComplete;await panels.updateComplete;
    };
    window.button=(name)=>[...panels.shadowRoot.querySelectorAll("button")].find(b=>b.getAttribute("aria-label")===name||b.textContent.trim().startsWith(name));
  });
  const click=async name=>{const el=await page.evaluateHandle(n=>button(n),name);await el.click();await el.dispose();};
  const calls=()=>page.evaluate(()=>window.calls);
  const pressed=name=>page.evaluate(n=>button(n).getAttribute("aria-pressed"),name);
  assert.equal(await pressed("Cálido"),"true");
  for (const [name,kelvin] of [["Cálido",4000],["Neutra",4900],["Día / Fría",5500]]) {
    await click(name);
    assert.deepEqual((await calls()).at(-1),{domain:"light",service:"turn_on",data:{entity_id:"light.pair",color_temp_kelvin:kelvin}});
  }
  await click("Separados");
  assert.deepEqual((await calls()).at(-1),{domain:"input_boolean",service:"turn_off",data:{entity_id:"input_boolean.link"}});
  assert.equal(await page.evaluate(()=>button("Neutra").disabled),true);
  await page.evaluate(()=>refresh({"input_boolean.link":{state:"off"}}));
  assert.equal(await pressed("Panel 1"),"true");
  const count=(await calls()).length;
  await click("Panel 2");
  assert.equal((await calls()).length,count);
  await click("Neutra");
  assert.deepEqual((await calls()).at(-1).data,{entity_id:"light.b",color_temp_kelvin:4900});
  await click("Apagar Panel 2");
  assert.deepEqual((await calls()).at(-1),{domain:"light",service:"turn_off",data:{entity_id:"light.b"}});
  await page.evaluate(()=>refresh({"light.b":{...home.hass.states["light.b"],state:"off"}}));
  await click("Encender Panel 2");
  assert.equal((await calls()).at(-1).service,"turn_on");

  for(const [label,value,key] of [["Brillo",23,"brightness_pct"],["Temperatura",5512,"color_temp_kelvin"]]){
    const before=(await calls()).length;
    const draft=await page.evaluate(async(label,value)=>{
      const input=panels.shadowRoot.querySelector('input[aria-label="'+label+'"]');
      input.value=String(value);input.dispatchEvent(new Event("input"));await panels.updateComplete;
      return input.closest("label").querySelector("output").textContent;
    },label,value);
    assert.equal(draft,value+(label==="Brillo"?" %":" K"));
    assert.equal((await calls()).length,before);
    await page.evaluate(label=>panels.shadowRoot.querySelector('input[aria-label="'+label+'"]').dispatchEvent(new Event("change")),label);
    assert.deepEqual((await calls()).at(-1).data,{entity_id:"light.b",[key]:value});
  }
  await page.evaluate(()=>{window.failNext=true;});await click("Cálido");
  assert.match(await page.evaluate(()=>panels.shadowRoot.querySelector('[role="alert"]').textContent),/conexión/);
  await page.evaluate(()=>refresh({"light.b":{...home.hass.states["light.b"],state:"unavailable"}}));
  assert.equal(await page.evaluate(()=>button("Cálido").disabled),true);
  await click("Panel 1");
  assert.equal(await page.evaluate(()=>button("Cálido").disabled),false);
  await click("Día / Fría");assert.deepEqual((await calls()).at(-1).data,{entity_id:"light.a",color_temp_kelvin:5500});
  await page.evaluate(()=>refresh({"input_boolean.link":{state:"on"},"light.b":{...home.hass.states["light.a"],attributes:{...home.hass.states["light.a"].attributes,color_temp_kelvin:5512}}}));
  assert.equal(await pressed("Neutra"),"false");
  assert.equal(await page.evaluate(()=>panels.shadowRoot.querySelector("input.kelvin").closest("label").querySelector("output").textContent),"Temperaturas distintas");
  await page.evaluate(()=>refresh({"input_boolean.link":{state:"off"},"light.b":home.hass.states["light.a"]}));
  for(const width of [360,393,899,900,1440]) {
    await page.setViewport({width,height:1000,deviceScaleFactor:1});
    for(const dark of [false,true]) {
      await page.evaluate(d=>document.body.classList.toggle("dark",d),dark);
      const m=await page.evaluate(()=>{
        const rect=el=>el.getBoundingClientRect();
        const tv=rect(home.shadowRoot.querySelector(".tv")),weather=rect(home.shadowRoot.querySelector(".weather")),card=rect(panels);
        const controls=[...panels.shadowRoot.querySelectorAll("button,input")].map(el=>[rect(el).width,rect(el).height]);
        return {tvX:tv.left,tvW:tv.width,tvB:tv.bottom,x:card.left,y:card.top,w:card.width,b:card.bottom,weatherX:weather.left,weatherY:weather.top,
          overflow:document.documentElement.scrollWidth>innerWidth||panels.scrollWidth>panels.clientWidth+1,controls};
      });
      assert.equal(m.overflow,false);
      assert(Math.abs(m.tvX-m.x)<1&&Math.abs(m.tvW-m.w)<1&&m.y>=m.tvB);
      assert(width>=900 ? m.weatherX>m.x && m.weatherY<m.y : m.weatherY>=m.b);
      assert(m.controls.every(([w,h])=>w>=44 && h>=44));
      if(width===393||width===1440) await page.screenshot({path:folder+"/panels-"+width+(dark?"-dark":"-light")+".png",fullPage:true});
    }
  }
  await page.evaluate(()=>button("Panel 2").focus());await page.keyboard.press("Space");
  assert.equal(await pressed("Panel 2"),"true");
  await page.evaluate(async()=>{home.setConfig({});await home.updateComplete;});
  assert.equal(await page.evaluate(()=>home.shadowRoot.querySelector("polr-light-panels")),null);
  assert.deepEqual(errors,[]);
  console.log("Paired lights passed service routing, brightness, temperature, external updates, offline and mixed states, keyboard, themes and five viewport widths.");
} finally {
  await browser.close();
}
