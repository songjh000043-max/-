import {test} from '@playwright/test';import {open} from './helpers.mjs';
test('folder',async({page})=>{test.setTimeout(240000);await page.setViewportSize({width:+(process.env.AW||1280),height:+(process.env.AH||800)});await open(page);
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles('/home/claude/work/rapid/huge2.json');await page.locator('#modalOK').click();await page.waitForTimeout(4000);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(1000);
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:+(process.env.CPU||1)});
 await page.evaluate(()=>{window.__lt=[];window.__fr=[];let last=performance.now();const f=t=>{if(window.__t0)window.__fr.push([Math.round(t-window.__t0),Math.round(t-last)]);last=t;requestAnimationFrame(f)};requestAnimationFrame(f);new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push([Math.round(e.startTime-(window.__t0||0)),Math.round(e.duration)])}).observe({type:'longtask'})});
 const go=async(sel,want,label)=>{const b=await page.locator(sel).first().boundingBox();await page.evaluate(()=>{window.__lt=[];window.__fr=[];window.__t0=performance.now()});await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
  const t=await page.evaluate(w=>new Promise(res=>{const chk=()=>{if(!!document.querySelector('.folder-back')===w)res(Math.round(performance.now()-window.__t0));else requestAnimationFrame(chk)};chk();setTimeout(()=>res('TO'),5000)}),want);
  await page.waitForTimeout(900);console.log(label,t,'LT',JSON.stringify(await page.evaluate(()=>window.__lt)),'frames>40',JSON.stringify(await page.evaluate(()=>window.__fr.filter(f=>f[1]>40))))};
 if(process.env.PROF){await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:200});await cdp.send('Profiler.start')}
 for(let r=0;r<3;r++){await go('.foldertile .folder-open',true,'open');await go('.folder-back',false,'back')}
 if(process.env.PROF){const {profile}=await cdp.send('Profiler.stop');const self=new Map();const byId=new Map(profile.nodes.map(n=>[n.id,n]));const dt=profile.timeDeltas;profile.samples.forEach((id,i)=>{const n=byId.get(id);const k=n.callFrame.functionName+' '+n.callFrame.url.split('/').pop()+':'+n.callFrame.lineNumber;self.set(k,(self.get(k)||0)+(dt[i]||0))});console.log('PROF',JSON.stringify([...self].sort((a,b)=>b[1]-a[1]).slice(0,18).map(([k,v])=>[k,Math.round(v/1000)])))}
});
