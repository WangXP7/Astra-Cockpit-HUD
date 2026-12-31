'use strict';
// Clean Playwright profiles only. Browser-created download files are automatically removed on close.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {once}=require('node:events'),assert=require('node:assert/strict');
const {serve}=require('../tools/preview.cjs');
const path=require('node:path');
const current='yiqi.beacon.state';
(async()=>{
  const url=process.argv.slice(2).find(s=>/^http/.test(s)),server=url?null:serve(0);
  if(server)await once(server,'listening');
  let browser;
  try{
    const root=url||'http://127.0.0.1:'+server.address().port+'/';
    browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
    const profile=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce'});
    const errors=[];
    const create=async(ctx=profile)=>{
      const tab=await ctx.newPage();tab.setDefaultTimeout(14000);
      tab.on('pageerror',e=>errors.push(e.message));
      tab.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
      await tab.goto(root,{timeout:60000});
      return tab
    };
    const shot=(p,name)=>process.argv.includes('--capture')&&p.screenshot({path:path.resolve(__dirname,'../docs/evidence/'+name+'.jpg'),type:'jpeg',quality:91});
    const act=(p,k,i='')=>p.locator('[data-do="'+k+'"]'+(i!==''?'[data-id="'+i+'"]':'')).filter({visible:true}).last().click();
    const snap=p=>p.evaluate(()=>YiQiFlight.snapshot());
    const disk=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),current);
    const exportFile=async p=>{
      const [download]=await Promise.all([p.waitForEvent('download'),act(p,'export')]);
      const stream=await download.createReadStream(),pieces=[];
      for await(const part of stream)pieces.push(part);
      const content=Buffer.concat(pieces).toString('utf8');
      await download.delete();return JSON.parse(content);
    };
    const upload=async(p,data)=>{
      await p.locator('#file').setInputFiles({name:'pilot.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
      await act(p,'importOK')
    };
    const a=await create();
    console.log(root,(await snap(a)).version);
    await act(a,'play');await act(a,'start');await a.keyboard.press('r');await a.keyboard.press('p');
    assert.equal((await snap(a)).screen,'pause');
    const checkpoint=(await disk(a)).slots[0].data.t;
    const b=await create();
    assert.equal(await b.locator('#playTitle').innerText(),'继续航行');
    await act(b,'play');await b.keyboard.down('a');await b.waitForTimeout(280);await b.keyboard.up('a');await b.keyboard.press('p');
    const updated=(await disk(b)).slots[0].data.t;assert(updated>checkpoint);
    await a.bringToFront();await a.waitForFunction(()=>YiQiFlight.snapshot().screen==='conflict');
    await a.keyboard.press('Escape');assert.equal((await snap(a)).screen,'conflict');
    await act(a,'home');
    assert.equal((await disk(a)).slots[0].data.t,updated);
    assert.match(await a.evaluate(()=>YiQiSave.warning),/另一个页面/);
    assert.equal(await a.locator('#playTitle').innerText(),'继续航行');
    await b.close();
    await act(a,'play');await a.keyboard.press('p');
    const continued=await snap(a);assert(continued.t>=updated);assert.equal(continued.stats.casts.scan,1);
    await act(a,'settings');const good=await exportFile(a);assert.equal(good.version,4);
    assert.equal(good.slots[0].data.t,continued.t);
    await act(a,'back');await act(a,'home');await act(a,'settings');
    const bad=structuredClone(good);bad.slots[0].data.enemies.push(null);
    const before=await disk(a);await upload(a,bad);
    assert.match(await a.locator('#toast').innerText(),/导入失败/);
    assert.deepEqual(await disk(a),before);
    await act(a,'back');await act(a,'mute');assert.notEqual((await snap(a)).audio.mute,good.profile.settings.mute);
    await act(a,'settings');await upload(a,good);assert.equal((await snap(a)).screen,'home');
    assert.equal((await snap(a)).audio.mute,good.profile.settings.mute);
    assert.equal((await disk(a)).slots[0].data.t,continued.t);
    await a.evaluate(k=>localStorage.setItem(k,'{'),current);await a.reload({timeout:60000});
    assert.match(await a.evaluate(()=>YiQiSave.warning),/已恢复/);
    assert.equal(await a.locator('#playTitle').innerText(),'继续航行');
    await act(a,'play');assert.equal((await snap(a)).stats.casts.scan,1);
    await a.keyboard.press('p');await act(a,'home');assert.equal((await disk(a)).version,4);
    const limited=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    await limited.addInitScript(()=>{Storage.prototype.setItem=function(){throw new DOMException('no storage','QuotaExceededError')}});
    const c=await create(limited);
    await act(c,'play');await act(c,'start');await c.keyboard.press('r');await c.keyboard.press('p');
    assert((await snap(c)).profile.volatile);
    assert.match(await c.locator('#panel').innerText(),/导出存档/);
    await shot(c,'09-volatile');
    const backup=await exportFile(c);assert.equal(backup.slots[0].data.stats.casts.scan,1);
    await act(c,'home');await act(c,'play');assert.equal((await snap(c)).stats.casts.scan,1);
    assert.equal(await disk(c),null);
    await limited.close();
    await act(a,'settings');await upload(a,backup);assert.equal((await disk(a)).slots[0].data.stats.casts.scan,1);
    // Simulate two old completed records, then import a pre-mission save in a different tab.
    const unlocked=structuredClone(backup);
    unlocked.slots[0]=null;
    for(const i of [0,1])unlocked.profile.records[i]={score:4300,stars:3,weapon:0,time:23.45};
    const other=await create();
    const replace=async data=>{await act(other,'settings');await upload(other,data);await a.bringToFront()};
    await replace(unlocked);
    await a.waitForFunction(()=>YiQiFlight.snapshot().profile.next===2);
    await act(a,'logbook');await act(a,'entry',0);await act(a,'replayEntry',0);
    await replace(backup);await a.waitForFunction(()=>YiQiFlight.snapshot().profile.next===0);
    await a.keyboard.press('Escape');assert.equal((await snap(a)).screen,'logbook');
    assert.equal(await a.locator('button.record:enabled').count(),0);
    await act(a,'back');await replace(unlocked);
    await a.waitForFunction(()=>YiQiFlight.snapshot().profile.next===2);
    await act(a,'logbook');await act(a,'entry',1);await act(a,'replayEntry',1);
    await replace(backup);await a.waitForFunction(()=>YiQiFlight.snapshot().screen==='home');
    assert.equal((await snap(a)).profile.next,0);
    // The selected mission is still valid but the slot changed while its brief was open.
    await replace(unlocked);await a.waitForFunction(()=>YiQiFlight.snapshot().profile.next===2);
    await act(a,'map');await act(a,'sector',0);await act(a,'select',0);await replace(backup);
    await a.waitForFunction(()=>YiQiFlight.snapshot().profile.next===0);
    await act(a,'start');assert.equal((await snap(a)).screen,'conflict');
    await act(a,'home');assert.equal((await disk(a)).slots[0].data.stats.casts.scan,1);
    await other.close();console.log('PASS nested history, stale brief and re-locked mission');
    await profile.close();assert.deepEqual(errors,[]);
    console.log('PASS tab conflict, successful refresh, export + invalid and valid import, fallback, quota failure, restore to a second context', {checkpoint,updated,final:continued.t,errors})
  }finally{await browser?.close();server?.close();server?.closeAllConnections()}
})().catch(e=>{console.error(e);process.exitCode=1});
