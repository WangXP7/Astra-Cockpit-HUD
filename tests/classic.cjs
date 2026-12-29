'use strict';
// No changes to the original HUD. Exercise controls on a fresh local or public page.
const assert=require('node:assert/strict'),{chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path');
(async()=>{
  const root=process.argv[2]||pathToFileURL(path.resolve(__dirname,'../index.html')).href;
  const url=new URL(root.startsWith('file:')?'classic/index.html':'classic/',root).href;
  const browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
  try{
    const p=await browser.newPage({viewport:{width:1920,height:1080}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    p.setDefaultTimeout(14000);
    await p.goto(url,{timeout:60000});
    assert.match(await p.title(),/ASTRA/);
    const button=selector=>p.locator(selector).click();
    const text=selector=>p.locator(selector).textContent();
    async function mode(key,value){
      await p.keyboard.press(key);
      assert.equal(await p.locator('[data-mode="'+value+'"]').getAttribute('aria-selected'),'true')
    }
    await mode('2','navigation');await button('[data-route="1"]');
    assert.match(await text('#destination'),/AURORA/);
    await mode('3','tactical');await p.keyboard.press('r');
    assert(await p.locator('#scan').isDisabled());
    await mode('4','engineering');await button('#diagnostic');await button('[data-power="combat"]');
    assert.deepEqual(await Promise.all(['eng','shd','wpn'].map(k=>text('#'+k+'-value'))),['25','40','35']);
    await p.waitForFunction(()=>!document.querySelector('#scan').disabled&&!document.querySelector('#diagnostic').disabled);
    assert.match(await text('#diagnostic-status'),/12/);assert.match(await text('[data-contact="2"]'),/SURVEY PROBE/);
    await mode('1','flight');await p.keyboard.press('a');await button('#jump');
    assert(!(await p.locator('#jump').isDisabled()));
    await p.keyboard.press('a');const fuel=Number(await text('#fuel-value'));await button('#jump');
    assert(await p.locator('#jump').isDisabled());
    await p.waitForFunction(()=>document.querySelector('#jump-status').textContent.includes('已抵达'));
    assert.equal(Number(await text('#fuel-value')),fuel-4);assert.equal(await text('#target-distance'),'0');
    await mode('2','navigation');await button('[data-route="2"]');
    assert(!(await p.locator('#jump').isDisabled()));assert.match(await text('#destination'),/OUTER RIM/);
    assert.deepEqual(errors,[]);console.log('PASS classic',url,'four displays, scan, power, diagnostics, blocked jump, arrival, new waypoint')
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
