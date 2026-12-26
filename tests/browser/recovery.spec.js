import { slideByBoard } from "./tap-target.js";
import {test,expect} from '@playwright/test';
for (const failure of ['constructor','postMessage','error','invalid','timeout']) {
 test(`CPU safely recovers from ${failure}`, async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(failure=>{
   window.Worker=class {
    constructor(){if(failure==='constructor')throw Error('fixture constructor failure');}
    postMessage(data){
     if(failure==='postMessage')throw Error('fixture send failure');
     if(failure==='error')setTimeout(()=>this.onerror?.({}),20);
     if(failure==='invalid')setTimeout(()=>this.onmessage?.({data:{id:data.id,action:{wall:{wall:99,to:-1},dir:9}}}),20);
    }
    terminate(){}
   };
  },failure);
  await page.goto('/match-lab.html');
  for(let turn=0;turn<3;turn++){
   await expect(page.locator('#skip')).toBeEnabled();
   await page.locator('#skip').click();
   await slideByBoard(page);
   await expect(page.locator('#turnCount')).toHaveText(`${turn*2+3}手目`,{timeout:15000});
  }
  expect(errors).toEqual([]);
 });
}
test('reset terminates thinking worker; a late reply cannot alter a new local game',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{
  window.terminated=0;
  window.Worker=class {
   postMessage(data){const handler=this.onmessage;setTimeout(()=>handler?.({data:{id:data.id,action:{wall:null,dir:0}}}),1200);}
   terminate(){window.terminated++;}
  };
 });
 await page.goto('/match-lab.html');
 await page.locator('#skip').click();await slideByBoard(page);
 await expect(page.locator('#phaseTitle')).toContainText('CPUが考えています');
 await page.locator('#localMode').click();await page.locator('#start').click();
 await expect(page.locator('#turnCount')).toHaveText('1手目');
 await page.waitForTimeout(1500);
 await expect(page.locator('#turnCount')).toHaveText('1手目');
 expect(await page.evaluate(()=>window.terminated)).toBeGreaterThan(0);
 await expect(page.locator('#phaseTitle')).toContainText('プレイヤー1');expect(errors).toEqual([]);
});
test('cancelled setup does not change active difficulty or rematch configuration',async({page})=>{
 await page.goto('/match-lab.html');await page.locator('#settings').click();
 await page.locator('#cpuLevel').selectOption('search');await page.locator('#layout').selectOption('1');await page.locator('#starter').selectOption('1');
 await page.locator('#setupDialog .close').click();
 await expect(page.locator('#scores')).toContainText('CPU（ふつう）');
 await page.locator('#settings').click();
 await expect(page.locator('#cpuLevel')).toHaveValue('greedy');await expect(page.locator('#layout')).toHaveValue('0');await expect(page.locator('#starter')).toHaveValue('0');
});

test('undo keeps match seed; confirmed new match replaces it',async({page})=>{
 await page.addInitScript(()=>{
  let nextSeed=1000;window.cpuRequests=[];
  Object.defineProperty(crypto,'getRandomValues',{value:a=>{a[0]=++nextSeed;return a;}});
  window.Worker=class {postMessage(data){window.cpuRequests.push(data.seed);setTimeout(()=>this.onmessage?.({data:{id:data.id,error:'injected'}}),5);}terminate(){}};
 });
 await page.goto('/match-lab.html');
 const turn=async()=>{await page.locator('#skip').click();await slideByBoard(page);await expect(page.locator('#turnCount')).toHaveText('3手目');};
 await turn();await page.locator('#undo').click();await turn();
 await page.locator('#settings').click();await page.locator('#start').click();await turn();
 expect(await page.evaluate(()=>window.cpuRequests)).toEqual([1001,1001,1002]);
});
