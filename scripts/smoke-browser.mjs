import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error'&&!e.location().url.includes('favicon'))errors.push(e.text())});
 await page.goto('http://127.0.0.1:8000/?test=1');
 await page.waitForFunction(()=>window.__gameTest?.state()?.towns?.length===3);
 await page.waitForTimeout(1000);
 assert.equal(await page.evaluate(()=>window.__gameTest.renderer().webgl),true,'native 3D context');
 await page.screenshot({path:'artifacts/overview.png'});
 await page.locator('[data-cat=traffic]').click();await page.locator('[data-tool=info]').click();await page.locator('[data-cat=road]').click();
 const before=await page.evaluate(()=>window.__gameTest.state().roads.length);
 await page.evaluate(()=>{let g=window.__gameTest,s=g.state(),a=s.towns[0],b=s.towns[1];g.send('build',{a,b,type:2,z:0})});
 await page.waitForFunction(n=>window.__gameTest.state().roads.length>n,before);
 await page.locator('#quickStats').click();await page.locator('#chart').waitFor({state:'visible'});await page.screenshot({path:'artifacts/statistics.png'});await page.locator('[data-close=modal]').click();
 await page.locator('#tilt').click();await page.locator('#rotate').click();
 await page.locator('#menuBtn').click();await page.locator('[data-new=sandbox]').click();
 await page.waitForFunction(()=>window.__gameTest.state().mode==='sandbox');
 await page.evaluate(()=>{let g=window.__gameTest,s=g.state();g.send('build',{a:s.towns[0],b:s.towns[1],type:2,z:0});g.send('speed',{value:4})});
 await page.waitForFunction(()=>window.__gameTest.state().vehicles.length>0,undefined,{timeout:25000});
 await page.waitForTimeout(500);await page.screenshot({path:'artifacts/traffic.png'});
 assert.deepEqual(errors,[],'browser errors');
 console.log('3D, simulation, road construction, catalog tabs, statistics, camera and sandbox passed');
}finally{await browser.close()}
