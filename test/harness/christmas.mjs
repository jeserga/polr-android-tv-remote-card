import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import puppeteer from "puppeteer";

const browser = await puppeteer.launch({headless:true,executablePath:process.env.PUPPETEER_EXECUTABLE_PATH || "/usr/bin/chromium",args:["--allow-file-access-from-files"]});
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(resolve("test/harness/index.html")).href);
  await page.waitForFunction(()=>document.title==="ready");
  const calls = await page.evaluate(async () => {
    const card = document.createElement("polr-christmas-lights");
    card.config = {tree:"switch.tree",crib:"switch.crib",nightly:"automation.night",timer:"timer.lights"};
    const calls = [];
    card.hass = {states:{
      "switch.tree":{state:"off"}, "switch.crib":{state:"on"},
      "automation.night":{state:"on"}, "timer.lights":{state:"idle"}
    },callService:(...args)=>calls.push(args)};
    document.body.replaceChildren(card);
    await card.updateComplete;
    const find = s=>card.shadowRoot.querySelector(s);
    async function click(s) {
      find(s).click();
      await card.updateComplete;
    }
    if (find(".options")) throw Error("Initially expanded");
    await click('[aria-pressed=false]');
    await click('[aria-pressed=true]');
    await click(".expand");
    await click(".night");
    await click(".options button[aria-expanded]");
    await click("form .row button");
    await click(".start");
    card.hass = {...card.hass,states:{"timer.lights":{state:"active",attributes:{finishes_at:new Date().toISOString()}}}};
    await card.updateComplete;
    if (!find("[aria-pressed]").disabled) throw Error("Offline plug enabled");
    await click(".options .row button");
    return calls;
  });
  assert.deepEqual(calls,[
    ["switch","turn_on",{entity_id:"switch.tree"}],
    ["switch","turn_off",{entity_id:"switch.crib"}],
    ["automation","turn_off",{entity_id:"automation.night"}],
    ["timer","start",{entity_id:"timer.lights",duration:900}],
    ["timer","cancel",{entity_id:"timer.lights"}]
  ]);
} finally { await browser.close(); }
