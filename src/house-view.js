import {assetPath,ART_PLACEMENTS} from './house-layered-art.js';
import {TASKS,HOUSE_CHAPTERS,HOUSE_EXPANSIONS,houseChapterProgress,accessibleHouseAreas,nextHouseExpansion,available,nextRepairMission,beginRepair,finishRepair,decorate,homeComplete,clears} from './puzzle/house.js';
import {balance} from './puzzle/progress.js';
import {SCENES,renderHouseScene,designOptions} from './house-scenes.js';
// All exits share the room rail. Keep navigation away from the furniture
// targets in the illustration, particularly around the hall and kitchen.
const roomPaths={
 exterior:'M2 11 12 3l10 8M5 9v11h14V9M10 20v-7h4v7M17 7V4h2v5',
 entry:'M5 21V9a7 7 0 0 1 14 0v12M3 21h18M14 13h1M9 6l3 3 3-3',
 living:'M5 11V8q0-3 3-3h8q3 0 3 3v3M3 18v-6a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v6H3Zm3 0v2m12-2v2',
 kitchen:'M3 9h18l-2 9H5L3 9Zm-2 2h2m18 0h2M5 6h14m-9 0V4h4v2M7 21h10',
 bedroom:'M2 4v16M2 15h20M22 20v-7q0-3-3-3h-8v5M5 10a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z',
 garden:'M12 21V10M12 21Q3 21 3 14q7 0 9 7Zm0 0q9 0 9-7-7 0-9 7ZM6 4v4a6 5 0 0 0 12 0V4l-3 2-3-4-3 4Z'
};
function roomButton([id,name],current){
 const back=id==='exterior'&&current!==id;
 return `<button type="button" ${id==='exterior'?'data-scene-to="exterior"':`data-area="${id}"`} ${back?'class="scene-back" aria-label="外観に戻る"':''} aria-pressed="${current===id}">
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${roomPaths[id]}"/></svg>
  ${id==='exterior'?'外観':name}</button>`;
}
function thumbnail(task,i){
 const sample={home:{done:{[task.id]:true},styles:{[task.id]:i}}};
 return `<img src="${assetPath(sample,task.id)}" alt="" width="74" height="56" loading="lazy" decoding="async"/>`;
}

const objectTargets=Object.fromEntries(Object.entries(ART_PLACEMENTS).map(([scene,rs])=>[scene,TASKS.filter(t=>t.area===(scene==='exterior'?'entry':scene)).map(t=>({id:t.id,x:(rs[t.slot][0]+rs[t.slot][2]/2)/4.8,y:(rs[t.slot][1]+rs[t.slot][3]/2)/5.4}))]));
objectTargets.exterior[1]={id:'home-entry-1',x:73,y:66};
objectTargets.exterior[2]={id:'home-entry-2',x:61,y:47};
objectTargets.entry[1]={id:'home-entry-1',x:79,y:51};
objectTargets.living[0]={id:'ice-crane',x:79,y:92};
// Keep the 44px repair control beside the small shelf, where it cannot hide damage.
objectTargets.living[2]={id:'home-living-2',x:91,y:66};
objectTargets.bedroom[1]={id:'home-bedroom-1',x:85,y:29};
function repairDetail(save,scene,task){
 const caption=save.home.pending===task.id?'修復中…':save.home.done[task.id]?designOptions(task)[save.home.styles[task.id]??0].name:'修復前';
 return `<figure class="repair-preview" id="preview-${task.id}"><svg class="repair-detail" viewBox="0 0 160 142" style="--detail-ratio:${160/142}" role="img" aria-label="${task.label}の現在の見た目"><image href="${assetPath(save,task.id)}" x="0" y="0" width="160" height="142" preserveAspectRatio="xMidYMid meet"/></svg><figcaption>${caption}</figcaption></figure>`;
}

// Keep keyboard order consistent with the painted page. Previewing a design
// never confirms the repair, and the only spend button comes after the choices.
function repairCard(task,scene,save,display,mission,selected,previews){
 const {id,cost,label}=task;
 const {done,styles,pending}=save.home;
 const canRepair=available(save,task);
 const enough=balance(save.progress)>=cost;
 const previewing=selected===id&&Object.hasOwn(previews,id);
 const style=previews[id]??styles[id]??0;
 const canChoose=!pending&&(done[id]||mission.task?.id===id);
 const status=done[id]?'完成 · もよう替えできます':pending===id?'建設中…':
  !canRepair?`${task.at}面クリア後${task.requires.length?'・前の修復が必要':''}`:
  enough?'星を使って修復できます':'パズルで星を集めよう';
 return `<article class="repair ${done[id]?'finished':''} ${selected===id?'selected':''}" id="repair-${id}">
   <div class="repair-line"><b>${done[id]?'<span class="repair-check">✓</span> ':''}${label}</b><small>${status}</small></div>
   ${repairDetail(previewing?display:save,scene,task)}
   ${previewing?`<figure class="design-house-preview">${isolatedScene(display,scene,'design-preview')}<figcaption>確認中・未保存</figcaption></figure>`:''}
   ${canChoose?`<div class="swatches" aria-label="${label}のデザイン">
    ${designOptions(task).map((choice,i)=>`<button data-style="${id}" data-choice="${i}" aria-label="${choice.name}：${choice.material}" aria-pressed="${style===i}">
      ${thumbnail(task,i)}<b>${choice.name}</b><small>${choice.material}</small>
      <span class="choice-tick" aria-hidden="true">✓</span></button>`).join('')}
   </div>
   <p class="design-preview-note">${done[id]?'もよう替えに星は使いません。':!canRepair||!enough?'今はデザインの確認だけできるよ。':'気に入ったら「直す」を押そう。'}</p>
   ${done[id]?`<button data-apply-style="${id}" type="button">このデザインにする</button>`:''}`:''}
   ${done[id]?'':`<button data-repair="${id}" ${!canRepair||pending||!enough?'disabled':''}>★ ${cost}　直す</button>`}
  </article>`;
}

// The whole room is the reward, not only the third repaired object.
// SVG definitions are namespaced because both pictures coexist with the live
// house SVG. Strip noninteractive data attributes so global UI selectors
// keep targeting the real house, never the miniature comparison.
function isolatedScene(save,scene,prefix){
 return renderHouseScene(save,scene)
  .replace(/\sid="([^"]+)"/g,(_,id)=>` id="${prefix}-${id}"`)
  .replace(/url\(#([^)]*)\)/g,(_,id)=>`url(#${prefix}-${id})`)
  .replace(/\s(?:href|xlink:href)="#([^"]+)"/g,(_,id)=>` href="#${prefix}-${id}"`)
  .replace(/\sdata-[\w-]+="[^"]*"/g,'')
  .replace('<svg ','<svg aria-hidden="true" focusable="false" ');
}
function completedRoomSnapshot(save,chapter,phase,view='card'){
 const snapshot=structuredClone(save);
 if(phase==='before')for(const task of TASKS.filter(t=>t.area===chapter.id)){
  delete snapshot.home.done[task.id];
  delete snapshot.home.styles[task.id];
 }
 const prefix=`compare-${chapter.id}-${phase}-${view}`;
 return isolatedScene(snapshot,chapter.id==='entry'?'exterior':chapter.id,prefix);
}
function roomCompletionHtml(chapter,task,save,nextAction){
 const before=completedRoomSnapshot(save,chapter,'before');
 const after=completedRoomSnapshot(save,chapter,'after');
 const message=chapter.id==='entry'
  ?'ボロボロだった家が、こんなにあたたかい姿に。'
  :chapter.id==='garden'
   ?'最後の一か所まで、ていねいに直せたね。'
   :'3か所の修復で、部屋が生まれかわった！';
 return `<section class='house-room-celebration' role='status' aria-label='エリアの修復完成'>
  <span class='eyebrow'>✦ 3か所の修復が完了</span>
  <h2 id='house-room-celebration-title'>${chapter.name}が完成！</h2>
  <p class='house-room-reveal-note'>${message}</p>
  <div class='house-room-comparison' aria-label='${chapter.name}全体の修復前後'>
   <figure class='house-room-snapshot' data-phase='before'><button class='house-room-snapshot-open' type='button' data-comparison-open='before' aria-label='修復前の家を拡大して比較'><div class='house-room-snapshot-art'>${before}</div><span class='house-room-zoom-label' aria-hidden='true'>拡大</span></button><figcaption>修復まえ</figcaption></figure>
   <span class='house-room-arrow' aria-hidden='true'>→</span>
   <figure class='house-room-snapshot' data-phase='after'><button class='house-room-snapshot-open' type='button' data-comparison-open='after' aria-label='完成した家を拡大して比較'><div class='house-room-snapshot-art'>${after}</div><span class='house-room-zoom-label' aria-hidden='true'>拡大</span></button><figcaption>完成！</figcaption></figure>
  </div>
  <button id='house-room-celebration-next' class='primary' type='button'>${nextAction==='enter'?'玄関から家に入る':nextAction==='open'?'次の部屋を見に行く':nextAction==='locked'?'パズルでエリアをひらく':'家をながめる'}</button>
  <dialog id='house-room-detail-dialog' aria-label='${chapter.name}の修復前後を拡大して比較'>
   <div class='house-room-detail-panel'>
    <header class='house-room-detail-header'><strong>${chapter.name}のビフォーアフター</strong><button type='button' data-detail-close aria-label='拡大比較を閉じる'>閉じる ×</button></header>
    <div class='house-room-detail-art' aria-label='拡大した家の画像'></div>
    <div class='house-room-detail-switch' role='group' aria-label='比較する家の状態'>
      <button type='button' data-detail-phase='before' aria-pressed='false'>修復まえ</button>
      <button type='button' data-detail-phase='after' aria-pressed='false'>完成！</button>
    </div>
   </div>
  </dialog>
 </section>`;
}
export function createHouseView({element,getSave,setSave,onPlay,onComplete,onError}){
 let current='exterior',timer,selected=null,lastScene=null,menuOpen=false,guidedMode=false,roomCelebration=null,previousAreas=null,justOpenedArea=null,recentlyCompleted=null,navigation=0,frame=0,previewStyles={},comparison=null,showBefore=false,repairBefore=null,transitionBefore=null;
 async function ready(art){const paths=[...new Set([...art.matchAll(/href="([^"]+)"/g)].map(m=>m[1]))];await Promise.all(paths.map(path=>new Promise((resolve,reject)=>{const image=new Image();image.onload=resolve;image.onerror=()=>reject(new Error(`画像を読み込めません: ${path}`));image.src=path;if(image.complete){if(image.naturalWidth>0)resolve();else reject(new Error(`画像を読み込めません: ${path}`));}})));}
 const area=()=>current==='exterior'?'entry':current;
 async function navigate(id){if(id===current)return;if(!accessibleHouseAreas(getSave()).includes(id))return;const ticket=++navigation;const world=element.querySelector('.house-world');world?.setAttribute('aria-busy','true');try{await ready(renderHouseScene(getSave(),id));}catch(error){if(ticket===navigation){world?.setAttribute('aria-busy','false');onError(error);}return;}if(ticket!==navigation)return;current=id;comparison=null;showBefore=false;previewStyles={};selected=null;menuOpen=false;guidedMode=false;roomCelebration=null;if(id!=='exterior')justOpenedArea=null;render();element.querySelector('#scene-heading')?.focus({preventScroll:true});element.scrollIntoView({block:'start',behavior:'instant'});}
 function openMenu(id=null,asGuided=false){showBefore=false;comparison=null;previewStyles={};selected=id;menuOpen=true;guidedMode=asGuided;render();const target=element.querySelector(id?`#repair-${id}`:'.restoration-sheet');target?.scrollIntoView({block:'nearest',behavior:'instant'});(element.querySelector(id?`[data-style="${id}"][aria-pressed=true]`:'#close-repairs')??element.querySelector('#close-repairs'))?.focus({preventScroll:true});}
 function render(){
 const s=getSave(),done=s.home.done,count=clears(s),sceneName=SCENES.find(([id])=>id===current)[1],tasks=TASKS.filter(t=>t.area===area()),mission=nextRepairMission(s),entered=lastScene!==current;
 const chapters=houseChapterProgress(s),activeChapter=chapters.find(ch=>ch.id===mission.task?.area)??chapters.at(-1),roomsComplete=chapters.filter(ch=>ch.complete).length;
 const visibleAreas=accessibleHouseAreas(s),expansion=nextHouseExpansion(s);
 const newArea=previousAreas?visibleAreas.find(id=>!previousAreas.includes(id)):null;
 if(newArea)justOpenedArea=newArea;
 previousAreas=visibleAreas;
 // The locked hall is still today's *exterior* repair location. Hide future
 // rooms, not the three visible jobs on the front wall/door/lamp.
 const exteriorJob=mission.task?.area==='entry'&&current==='exterior';
 const hiddenGoal=Boolean(mission.task&&!exteriorJob&&!visibleAreas.includes(mission.task.area));
 const missionDescription=mission.state==='complete'?'これからは、好きなだけもよう替えしよう！':
   mission.state==='building'?'修復中。完成すると家の景色が変わるよ。':
   mission.state==='stages'?`ステージ${mission.task.at}まであと${mission.missingStages}面。修復には★${mission.task.cost}個。`:
   mission.state==='stars'?`必要な星は${mission.task.cost}個。あと${mission.missingStars}個で直せるよ！`:
   mission.state==='ready'?`星${mission.task.cost}個で直せるよ。デザインを選ぼう。`:
   '先に前の修復を完成させよう。';
 // A single button launches the stage when the next job needs stars or progress.
 const playIsMission=['stages','stars','previous'].includes(mission.state);
 const playLabel=count===50?'もう一度遊ぶ':`ステージ ${count+1} へ`;
 const shownTasks=guidedMode&&mission.task?.area===area()?[mission.task]:tasks;
 const roomFinished=tasks.every(t=>done[t.id]);
 const completedChapter=roomCelebration&&chapters.find(ch=>ch.id===roomCelebration.area&&ch.complete);
 const completedTask=completedChapter&&TASKS.find(t=>t.id===roomCelebration.taskId);
 // Transient feedback is consumed once per actual completed repair. The
 // saved house and artwork are never modified to store this visual effect.
 const freshRepair=recentlyCompleted&&TASKS.find(t=>t.id===recentlyCompleted&&done[t.id]);
 const repairMarker=freshRepair&&objectTargets[current]?.find(target=>target.id===freshRepair.id);
 recentlyCompleted=null;
 const display=structuredClone(s);
 const previewTask=selected&&TASKS.find(t=>t.id===selected);
 if(menuOpen&&previewTask&&Object.hasOwn(previewStyles,selected)){
  display.home.done[selected]=true;display.home.styles[selected]=previewStyles[selected];
 }
 const compareSave=comparison?.scene===current?comparison.before:null;
 const worldArt=showBefore&&compareSave?isolatedScene(compareSave,current,'history'):renderHouseScene(display,current);
 const transition=transitionBefore;transitionBefore=null;
 lastScene=current;
 element.dataset.scene=current;element.dataset.repairMenu=String(menuOpen);element.dataset.missionState=mission.state;
 element.innerHTML=`<div class="home-view"><div class="home-bar"><div><span class="eyebrow">第1章　トリケンの家</span><h1 id="scene-heading" tabindex="-1">${sceneName}</h1></div><strong aria-label="家づくりの星">★ <span id="home-balance">${balance(s.progress)}</span></strong></div>
 <div class="house-world ${entered?'scene-enter':''}" ${current==='exterior'&&justOpenedArea?`data-growth-reveal="${justOpenedArea}"`:''}>${worldArt}${transition?`<div class="house-repair-transition" aria-hidden="true">${isolatedScene(transition,current,'repair-transition')}</div>`:''}
 ${(showBefore?[]:objectTargets[current]??[]).filter(target=>roomFinished||mission.task?.id===target.id).map(target=>{const t=TASKS.find(t=>t.id===target.id);return `<button class="object-target ${done[t.id]?'refit':'fix'}" data-edit-object="${t.id}" style="--x:${target.x}%;--y:${target.y}%" aria-label="${t.label}：修復・デザイン変更"><span aria-hidden="true">${done[t.id]?'✎':'＋'}</span></button>`;}).join('')}
 ${s.home.pending?'<div class="repair-status" role="status"><i></i> 家を修復中…</div>':''}
 ${repairMarker?`<div class="house-repair-reveal" data-task-id="${freshRepair.id}" style="--x:${repairMarker.x}%;--y:${repairMarker.y}%" aria-hidden="true"><span aria-hidden="true">✧</span><b>できた！</b></div>`:''}
 <span class="scene-counter">${showBefore?'最初の家':`<span id="house-mission-progress">${mission.doneCount} / ${mission.total}</span> <small>修復</small>`}</span></div>
 <nav class="room-tabs" aria-label="家のシーン">${SCENES.filter(([id])=>visibleAreas.includes(id)).map(scene=>roomButton(scene,current)).join('')}</nav>
 </div>
 <div class="home-journal">
 <section id="home-repairs" class="restoration-sheet" aria-labelledby="repair-title" ${menuOpen?'':'hidden'}><div class="repair-heading"><div><span class="eyebrow">${current==='exterior'?'WELCOME HOME':'MAKE YOURSELF AT HOME'}</span><h2 id="repair-title">${current==='exterior'?'玄関から、家をあたたかく。':`${sceneName}を整えよう`}</h2></div><button id="close-repairs" aria-label="修復メニューを閉じて家を眺める">閉じる ×</button></div>
 <p class="home-copy">${area()==='entry'?'扉・外壁・玄関灯は、家の中でも変わるよ。': 'ひとつ直すたび、ここが好きになる。'} 好きなデザインを選ぼう。完成後の変更は無料だよ。</p>
 <div id="repair-tasks">${menuOpen?shownTasks.map(task=>repairCard(task,current,s,display,mission,selected,previewStyles)).join(''):''}</div>
 </section>
 <div class="house-compare-tools" aria-label="修復前後の比較">
 ${TASKS.some(t=>done[t.id])?`<button id="house-history" type="button" aria-pressed="${comparison?.kind==='initial'}">最初とくらべる</button>`:''}
 ${compareSave?`<button id="house-compare-toggle" type="button" aria-pressed="${showBefore}">${showBefore?'今の家を見る':'修復まえを見る'}</button><span role="status">${showBefore?(comparison.kind==='initial'?'最初の家':'今回の修復まえ'):'今の家'}</span>`:''}
 </div>
 ${justOpenedArea?`<div id="house-area-unlocked" class="house-area-unlocked" role="status"><span>✦ 新しいエリア「${SCENES.find(([id])=>id===justOpenedArea)?.[1]}」がひらいた！</span>${current==='exterior'&&!completedTask?'<button id="house-growth-enter" type="button">新しい部屋へ ›</button>':''}</div>`:''}
 <div class="house-expansion-meter" aria-label="家のエリア拡張">
  <span id="house-area-count">ひろがったエリア ${visibleAreas.length-1} / 5</span>
  <span class="house-expansion-dots" aria-hidden="true">${HOUSE_EXPANSIONS.map(e=>visibleAreas.includes(e.area)?'<i class="unlocked"></i>':'<i></i>').join('')}</span>
  ${expansion&&expansion.previousDone&&expansion.missingStages>0?`<small id="house-next-expansion">あと${expansion.missingStages}面で新しいエリアがひらく！</small>`:''}
 </div>
 <section class="house-mission" aria-label="次の家づくりミッション">
  <div class='house-mission-top'><span class='eyebrow'>第${HOUSE_CHAPTERS.findIndex(ch=>ch.id===activeChapter.id)+1}話 · ${hiddenGoal?'???':activeChapter.name}</span><span class='house-mission-totals'><b id='house-mission-room-progress'>${activeChapter.doneCount} / 3</b><small id='house-mission-rooms'>${roomsComplete} / 5 エリア完成</small></span></div>
  <div class="house-mission-meter" role="progressbar" aria-label="このエリアの修復達成数" aria-valuemin="0" aria-valuemax="3" aria-valuenow="${activeChapter.doneCount}"><span style="width:${activeChapter.doneCount/3*100}%"></span></div>
  <p class='house-mission-story'>${hiddenGoal?'この先に、まだ見ぬエリアがあるよ。':mission.state==='complete'?'みんなのおかげで、あたたかな家に戻ったよ！':activeChapter.doneCount===0?activeChapter.intro:activeChapter.goal+'。'}</p>
  <h2 id="house-mission-title">${hiddenGoal?'つぎのエリアを見つけよう！':mission.task?`つぎは「${mission.task.label}」`:'トリケンの家、完成！'}</h2>
  <p id="house-mission-copy" role="status">${missionDescription}</p>
  ${mission.state==='ready'?'<button id="house-mission-next" class="primary" type="button">この場所を直す</button>':''}
 </section>
 ${completedTask?roomCompletionHtml(completedChapter,completedTask,s,completedChapter.id==='entry'?'enter':!mission.task?null:visibleAreas.includes(mission.task.area)?'open':'locked'):''}
 <div class="home-bottom">
  <button id="repair-menu" aria-expanded="${menuOpen}" aria-controls="home-repairs"><small>${sceneName}</small>修復・もよう替え</button>
  <button class="primary" id="play-next"><span ${playIsMission?'id="house-mission-next"':''}><small>${count} / 50 クリア</small>${playLabel}</span></button>
 </div>
</div>`;
 const token=++frame,world=element.querySelector('.house-world');world.dataset.artReady='false';ready(world.innerHTML).then(()=>{if(frame===token&&world.isConnected)world.dataset.artReady='true';}).catch(error=>{if(frame===token&&world.isConnected){world.dataset.artReady='error';console.error('House art load failed',error);}});
 const detailDialog=element.querySelector('#house-room-detail-dialog');
 if(detailDialog&&completedChapter){
  const detailArt=detailDialog.querySelector('.house-room-detail-art');
  const selectDetailPhase=phase=>{
   detailArt.innerHTML=completedRoomSnapshot(getSave(),completedChapter,phase,'detail');
   detailDialog.dataset.phase=phase;
   detailDialog.querySelectorAll('[data-detail-phase]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.detailPhase===phase)));
  };
  element.querySelectorAll('[data-comparison-open]').forEach(b=>b.onclick=()=>{
   selectDetailPhase(b.dataset.comparisonOpen);
   detailDialog.showModal();
  });
  detailDialog.querySelectorAll('[data-detail-phase]').forEach(b=>b.onclick=()=>selectDetailPhase(b.dataset.detailPhase));
  detailDialog.querySelector('[data-detail-close]').onclick=()=>detailDialog.close();
  detailDialog.onclick=e=>{if(e.target===detailDialog)detailDialog.close();};
 }
 const celebrationNext=element.querySelector('#house-room-celebration-next');
 if(celebrationNext)celebrationNext.onclick=()=>{
  if(completedChapter?.id==='entry'){
   roomCelebration=null;
   void navigate('entry');
   return;
  }
  roomCelebration=null;
  const nextRoom=nextRepairMission(getSave()).task?.area;
  if(nextRoom&&accessibleHouseAreas(getSave()).includes(nextRoom)&&nextRoom!==current)void navigate(justOpenedArea===nextRoom?'exterior':nextRoom);
  else if(nextRoom&&!accessibleHouseAreas(getSave()).includes(nextRoom)){render();onPlay();}
  else render();
 };
 const growthEnter=element.querySelector('#house-growth-enter');
 if(growthEnter)growthEnter.onclick=()=>{const destination=justOpenedArea; if(destination&&accessibleHouseAreas(getSave()).includes(destination))void navigate(destination);};
 const missionButton=element.querySelector('button#house-mission-next');
 if(missionButton)missionButton.onclick=async()=>{
  // Entry's three repair jobs belong outside. The door itself unlocks only
  // after all three are done; guide repairs without going through that door.
  const target=mission.task.area==='entry'&&!accessibleHouseAreas(getSave()).includes('entry')?'exterior':mission.task.area;
  await navigate(target);
  // A failed image load or interrupted room switch must not open the wrong
  // repair screen. Navigate safely before displaying the guided repair.
  if(!element.isConnected||current!==target)return;
  // Navigation can change the view; independently recheck the save after it.
  const now=nextRepairMission(getSave());
  if(now.state==='ready'&&now.task?.id===mission.task.id)openMenu(mission.task.id,true);
 };
 element.querySelector('#play-next').onclick=onPlay;
 element.querySelector('#repair-menu').onclick=()=>{if(menuOpen){menuOpen=false;guidedMode=false;render();element.querySelector('#repair-menu').focus();}else openMenu();};
 element.querySelector('#close-repairs').onclick=()=>{menuOpen=false;guidedMode=false;render();element.querySelector('#repair-menu').focus({preventScroll:true});element.scrollIntoView({block:'start',behavior:'instant'});};
 element.querySelectorAll('[data-area],[data-room],[data-scene-to]').forEach(b=>{const go=()=>navigate(b.dataset.area??b.dataset.room??b.dataset.sceneTo);b.onclick=go;if(b.tagName!=='BUTTON')b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}};});
 element.querySelector('#house-history')?.addEventListener('click',()=>{
  const before=structuredClone(getSave());before.home.done={};before.home.styles={};before.home.pending=null;before.progress.completed={};
  comparison={scene:current,before,kind:'initial'};showBefore=true;menuOpen=false;render();
 });
 element.querySelector('#house-compare-toggle')?.addEventListener('click',()=>{showBefore=!showBefore;render();});
 element.querySelectorAll('[data-repair]').forEach(b=>b.onclick=()=>{try{
  selected=b.dataset.repair;const before=structuredClone(getSave());
  const next=beginRepair(getSave(),selected,previewStyles[selected]);setSave(next);repairBefore=before;comparison=null;showBefore=false;render();resume();
 }catch(e){onError(e);}});
 element.querySelectorAll('[data-style]').forEach(b=>b.onclick=()=>{selected=b.dataset.style;previewStyles[selected]=Number(b.dataset.choice);const top=window.scrollY;render();element.querySelector(`[data-style="${selected}"][data-choice="${b.dataset.choice}"]`)?.focus({preventScroll:true});window.scrollTo(0,top);});
 element.querySelectorAll('[data-apply-style]').forEach(b=>b.onclick=()=>{try{
  selected=b.dataset.applyStyle;setSave(decorate(getSave(),selected,previewStyles[selected]??getSave().home.styles[selected]??0));previewStyles={};render();
 }catch(e){onError(e);}});
 element.querySelectorAll('[data-object],[data-edit-object]').forEach(b=>b.onclick=e=>{e.stopPropagation();openMenu(b.dataset.editObject??b.dataset.object);});
 element.querySelector('.restoration-sheet').onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();menuOpen=false;guidedMode=false;render();element.querySelector('#repair-menu').focus();}};
 if(homeComplete(s)&&!s.home.completionSeen&&!roomCelebration){const n=structuredClone(s);n.home.completionSeen=true;setSave(n);onComplete();}
 }
 function resume(){
  if(timer)clearTimeout(timer);
  if(getSave().home.pending)timer=setTimeout(()=>{
   try{
    const pendingId=getSave().home.pending;
    const finished=finishRepair(getSave());
    setSave(finished);
    recentlyCompleted=pendingId;
    const before=repairBefore??structuredClone(finished);
    if(!repairBefore){delete before.home.done[pendingId];before.home.pending=null;}
    comparison={scene:current,before,kind:'repair'};showBefore=false;transitionBefore=before;repairBefore=null;previewStyles={};

    const task=TASKS.find(t=>t.id===pendingId);
    if(task?.slot===2&&TASKS.filter(t=>t.area===task.area).every(t=>finished.home.done[t.id])){
     roomCelebration={area:task.area,taskId:task.id};
     guidedMode=false;menuOpen=false;selected=null;
    }else if(guidedMode){guidedMode=false;menuOpen=false;selected=null;}
    render();
    if(roomCelebration&&!homeComplete(finished)){
     element.querySelector('.house-room-celebration')?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
   }catch(e){onError(e);}
  },matchMedia('(prefers-reduced-motion: reduce)').matches?0:1000);
 }
 return {render,resume,renderHome(){++navigation;current='exterior';comparison=null;showBefore=false;previewStyles={};selected=null;menuOpen=false;guidedMode=false;roomCelebration=null;render();}};
}
