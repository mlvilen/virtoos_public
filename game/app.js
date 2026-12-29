(() => {
  const SUITS=['clubs','diamonds','hearts','spades'];
  const SYMBOL={clubs:'♣',diamonds:'♦',hearts:'♥',spades:'♠'};
  const RED=new Set(['hearts','diamonds']);
  const RANK=['ace','2','3','4','5','6','7','8','9','10','jack','queen','king'];
  const state={stock:[],waste:[],foundations:[[],[],[],[]],tableau:Array.from({length:7},()=>[]),score:0,moves:0,seconds:0,draw:1,sound:true,showTimer:true,started:false,history:[],selected:null,drag:null,lastClick:null,suppressClickUntil:0,hint:null,won:false,autoPlaying:false};
  const $=id=>document.getElementById(id), board=$('board');
  const cardKey=c=>`${c.rank}_of_${c.suit}`;
  let audioCtx=null,timerHandle=null,autoRun=0,winSequence=null,dealRun=0,dealAnimations=[],dealTimers=[];
  function sound(type='tap'){
    if(!state.sound)return;
    try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume();const now=audioCtx.currentTime;
      const osc=audioCtx.createOscillator(),gain=audioCtx.createGain();osc.connect(gain);gain.connect(audioCtx.destination);
      const tones={tap:[220,.035,'triangle'],deal:[560,.05,'sine'],flip:[760,.065,'sine'],foundation:[880,.12,'sine'],error:[145,.08,'square'],win:[660,.35,'sine']};const [freq,dur,wave]=tones[type]||tones.tap;osc.type=wave;osc.frequency.setValueAtTime(freq,now);if(type==='win')osc.frequency.exponentialRampToValueAtTime(990,now+.25);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(type==='win'?.08:.045,now+.008);gain.gain.exponentialRampToValueAtTime(.0001,now+dur);osc.start(now);osc.stop(now+dur+.01);
    }catch(e){}
  }
  function shuffled(){const deck=[];for(const suit of SUITS)for(const rank of RANK)deck.push({suit,rank,up:false});for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}return deck}
  function startTimer(){if(!timerHandle)timerHandle=setInterval(()=>{if(state.started&&!state.won){state.seconds++;$('timer').textContent=fmtTime(state.seconds)}},1000)}
  function fmtTime(s){return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`}
  function newGame(animateDeal=true){stopAutoPlay();stopWinAnimation();stopDealAnimation();state.stock=[];state.waste=[];state.foundations=[[],[],[],[]];state.tableau=Array.from({length:7},()=>[]);state.score=0;state.moves=0;state.seconds=0;state.started=false;state.history=[];state.won=false;state.selected=null;state.lastClick=null;state.hint=null;const deck=shuffled();for(let col=0;col<7;col++){for(let i=0;i<=col;i++){const c=deck.pop();c.up=i===col;state.tableau[col].push(c)}}state.stock=deck;$('gameStatus').textContent='';render();if(animateDeal)dealCards();startTimer();closeMenu();hideModal()}
  function stopDealAnimation(){dealRun++;dealTimers.forEach(clearTimeout);dealTimers=[];dealAnimations.forEach(animation=>animation.cancel());dealAnimations=[];document.body.classList.remove('dealing');document.querySelectorAll('.card.dealing-card').forEach(el=>{el.classList.remove('dealing-card');el.style.opacity='';el.style.transform=''})}
  function dealCards(){
    const run=++dealRun,stockRect=$('stock').getBoundingClientRect(),ordered=[];
    for(let row=0;row<7;row++)for(let col=row;col<7;col++){const card=state.tableau[col][row],el=document.querySelector(`.card[data-source="t${col}"][data-index="${row}"]`);if(card&&el)ordered.push({el,card})}
    if(!ordered.length||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    document.body.classList.add('dealing');sound('deal');
    ordered.forEach(({el},i)=>{
      const rect=el.getBoundingClientRect(),x=stockRect.left-rect.left,y=stockRect.top-rect.top;
      el.classList.add('dealing-card');el.style.opacity='0';
      const animation=el.animate([{transform:`translate3d(${x}px,${y}px,0)`,opacity:0},{transform:'translate3d(0,0,0)',opacity:1}],{duration:230,delay:i*58,easing:'cubic-bezier(.2,.8,.2,1)',fill:'both'});
      dealAnimations.push(animation);animation.finished.then(()=>{if(run===dealRun){el.style.opacity='';el.style.transform='';el.classList.remove('dealing-card')}}).catch(()=>{});
      if(i>0)dealTimers.push(setTimeout(()=>{if(run===dealRun)sound('deal')},i*58));
    });
    dealTimers.push(setTimeout(()=>{if(run===dealRun){document.body.classList.remove('dealing');dealTimers=[];dealAnimations=[]}},ordered.length*58+300));
  }
  function snapshot(){state.history.push(JSON.stringify({stock:state.stock,waste:state.waste,foundations:state.foundations,tableau:state.tableau,score:state.score,moves:state.moves,won:state.won}));if(state.history.length>100)state.history.shift()}
  function undo(){stopAutoPlay();stopWinAnimation();if(!state.history.length)return;const x=JSON.parse(state.history.pop());Object.assign(state,x);state.hint=null;state.selected=null;state.lastClick=null;$('gameStatus').textContent='';render();sound('tap')}
  function face(c){return `<img draggable="false" alt="${c.rank} of ${c.suit}" loading="eager" src="SVG-cards/${cardKey(c)}.svg">`}
  function cardEl(c,source,index,stackOffset=0){
    const el=document.createElement('div');el.className='card'+(c.up?'':' face-down');el.dataset.source=source;el.dataset.index=index;el.dataset.key=cardKey(c);el.setAttribute('role','button');el.setAttribute('aria-label',c.up?`${c.rank} of ${c.suit}`:'Face down card');el.style.top=`${stackOffset}px`;
    if(c.up)el.innerHTML=face(c);else el.innerHTML='<div class="card-back"></div>';
    if(state.selected?.source===source&&index>=state.selected.index)el.classList.add('selected');
    el.addEventListener('pointerdown',onPointerDown);
    el.addEventListener('click',e=>{
      e.stopPropagation();if(performance.now()<state.suppressClickUntil){e.preventDefault();return}
      if(!c.up){if(source.startsWith('t'))flipColumn(+source.slice(1));return}
      if(source.startsWith('f')&&state.selected&&state.selected.source!==source&&moveToFoundation(state.selected.source,state.selected.index,+source.slice(1)))return;
      handleCardClick(source,+index);
    });
    el.addEventListener('dblclick',e=>e.preventDefault());return el;
  }
  function render(){const stock=$('stock'),waste=$('waste'),foundations=$('foundations'),tableau=$('tableau');stock.innerHTML='';stock.classList.toggle('empty-stock',!state.stock.length);stock.setAttribute('aria-label',state.stock.length?'Draw from stock':state.waste.length?'Recycle waste':'Stock empty');if(state.stock.length){const back=document.createElement('div');back.className='card';back.innerHTML='<div class="card-back"></div>';back.style.position='absolute';stock.append(back)}else stock.innerHTML=`<div class="stock-placeholder">${state.waste.length?'<span class="recycle">↻</span>':''}</div>`;
    waste.innerHTML='';const visibleWaste=state.waste.slice(-3);visibleWaste.forEach((c,i)=>{const index=state.waste.length-visibleWaste.length+i,el=cardEl(c,'w',index);el.style.left=`${i*Math.min(18,Math.max(9,tableau.clientWidth/7*.22))}px`;el.style.zIndex=String(i+1);if(i<visibleWaste.length-1)el.style.pointerEvents='none';waste.append(el)})
    foundations.innerHTML='';for(let i=0;i<4;i++){const slot=document.createElement('div');slot.className='card-slot';slot.dataset.foundation=i;slot.innerHTML=`<span class="slot-suit">${SYMBOL[SUITS[i]]}</span>`;slot.addEventListener('pointerup',onFoundationDrop);slot.addEventListener('click',()=>{if(state.selected)moveToFoundation(state.selected.source,state.selected.index,i)});foundations.append(slot);const count=state.won&&winSequence?winSequence.remaining[i]:state.foundations[i].length;if(count){const c=state.foundations[i][count-1];slot.append(cardEl(c,`f${i}`,count-1))}}
    tableau.innerHTML='';const gap=parseFloat(getComputedStyle(tableau).columnGap)||0,cardWidth=(tableau.clientWidth-gap*6)/7,faceDownStep=Math.max(10,Math.round(cardWidth*.15)),faceUpStep=Math.max(16,Math.round(cardWidth*.22));state.tableau.forEach((col,i)=>{const el=document.createElement('div');el.className='column';el.dataset.column=i;el.addEventListener('pointerup',onColumnDrop);el.addEventListener('click',()=>{if(state.selected&&state.tableau[i].length===0)moveCards(state.selected.source,state.selected.index,`t${i}`)});if(!col.length){const slot=document.createElement('div');slot.className='card-slot';slot.style.position='absolute';slot.style.inset='0 auto auto 0';el.append(slot)}let offset=0;col.forEach((c,j)=>{el.append(cardEl(c,`t${i}`,j,offset));offset+=c.up?faceUpStep:faceDownStep});tableau.append(el)});
    $('score').textContent=state.score;$('moves').textContent=state.moves;$('timer').textContent=fmtTime(state.seconds);$('timer').parentElement.style.display=state.showTimer?'':'none';$('undoButton').disabled=!state.history.length;$('drawLabel').textContent=`Draw ${state.draw}`;$('menuDrawLabel').textContent=`Classic Klondike · Draw ${state.draw===1?'one':'three'}`;document.body.classList.toggle('sound-muted',!state.sound);$('soundStatus').textContent=state.sound?'On':'Off';if(state.won)startWinAnimation()}
  function beginMove(){if(!state.started)state.started=true;state.moves++}
  function drawStock(){if(state.stock.length){snapshot();state.hint=null;state.selected=null;const count=Math.min(state.draw,state.stock.length);for(let i=0;i<count;i++){const c=state.stock.pop();c.up=true;state.waste.push(c)}beginMove();sound('deal')}else if(state.waste.length){snapshot();state.selected=null;state.stock=state.waste.reverse().map(c=>({...c,up:false}));state.waste=[];beginMove();state.score=Math.max(0,state.score-20);sound('tap')}else return;render()}
  function canPlaceOnTableau(card,target){if(!target)return card.rank==='king';return target.up&&value(card)===value(target)-1&&RED.has(card.suit)!==RED.has(target.suit)}
  function value(c){return RANK.indexOf(c.rank)+1}
  function removeFrom(source,index){if(source==='w')return state.waste.splice(index);if(source.startsWith('t')){const col=state.tableau[+source.slice(1)],moved=col.splice(index);if(col.length&&!col.at(-1).up){col.at(-1).up=true;state.score+=5;sound('flip')}return moved}if(source.startsWith('f'))return state.foundations[+source.slice(1)].splice(index);return []}
  function addTo(source,cards){if(source.startsWith('t'))state.tableau[+source.slice(1)].push(...cards);else if(source.startsWith('f'))state.foundations[+source.slice(1)].push(...cards);else if(source==='w')state.waste.push(...cards)}
  function pileFor(source){return source==='w'?state.waste:source.startsWith('t')?state.tableau[+source.slice(1)]:source.startsWith('f')?state.foundations[+source.slice(1)]:null}
  function canMove(source,index,target){
    if(source===target||!Number.isInteger(index)||index<0)return false;
    const pile=pileFor(source),dest=pileFor(target),card=pile?.[index];
    if(!card?.up||!dest)return false;
    if((source==='w'||source.startsWith('f'))&&index!==pile.length-1)return false;
    if(target.startsWith('t'))return canPlaceOnTableau(card,dest.at(-1));
    return target.startsWith('f')&&index===pile.length-1&&card.suit===SUITS[+target.slice(1)]&&value(card)===(dest.length?value(dest.at(-1))+1:1);
  }
  function moveCards(source,index,target){
    if(!canMove(source,index,target))return false;
    const moving=pileFor(source).slice(index);snapshot();removeFrom(source,index);addTo(target,moving);beginMove();
    state.score=Math.max(0,state.score+(target.startsWith('f')?10:source.startsWith('f')?-15:source==='w'?5:0));
    state.selected=null;state.lastClick=null;state.hint=null;sound(target.startsWith('f')?'foundation':'tap');checkWin();render();return true;
  }
  function moveToFoundation(source,index,fi){return moveCards(source,index,`f${fi}`)}
  function autoMove(source,index){
    const pile=pileFor(source),card=pile?.[index];if(!card)return;
    const options=[];
    for(let i=0;i<4;i++){const target=`f${i}`;if(canMove(source,index,target))options.push({target,priority:200})}
    for(let i=0;i<7;i++){const target=`t${i}`;if(!canMove(source,index,target))continue;
      const reveals=source.startsWith('t')&&index>0&&!pile[index-1].up;
      const empty=!state.tableau[i].length;
      if(empty&&source.startsWith('t')&&index===0)continue;
      options.push({target,priority:(reveals?100:0)+(empty?30:50)});
    }
    options.sort((a,b)=>b.priority-a.priority);
    state.selected=null;if(options.length)moveCards(source,index,options[0].target);else{render();sound('error')}
  }
  function flipColumn(i){const col=state.tableau[i];if(col?.length&&!col.at(-1).up){snapshot();col.at(-1).up=true;beginMove();state.score+=5;state.hint=null;sound('flip');render()}}
  function onPointerDown(e){
    if(!e.isPrimary||state.drag)return;const el=e.currentTarget;if(el.classList.contains('face-down'))return;
    const source=el.dataset.source,index=+el.dataset.index,pile=pileFor(source);if(!pile?.[index]?.up)return;
    if((source==='w'||source.startsWith('f'))&&index!==pile.length-1)return;
    const nodes=source.startsWith('t')?[...el.parentElement.querySelectorAll(`.card[data-source="${source}"]`)].filter(n=>+n.dataset.index>=index):[el];
    nodes.forEach(n=>n.getAnimations().forEach(a=>a.cancel()));
    state.drag={source,index,elements:nodes,rects:nodes.map(n=>n.getBoundingClientRect()),zIndices:nodes.map(n=>n.style.zIndex),originX:e.clientX,originY:e.clientY,moved:false};
    document.body.classList.add('is-dragging');nodes.forEach(n=>n.classList.add('drag-member'));el.setPointerCapture?.(e.pointerId);
    window.addEventListener('pointermove',onPointerMove,{passive:false});window.addEventListener('pointerup',onPointerUp,{once:true});window.addEventListener('pointercancel',onPointerCancel,{once:true});e.preventDefault();
  }
  function onPointerMove(e){const d=state.drag;if(!d)return;const dx=e.clientX-d.originX,dy=e.clientY-d.originY;if(Math.abs(dx)+Math.abs(dy)>5)d.moved=true;if(!d.moved)return;e.preventDefault();d.elements[0].classList.add('dragging');d.elements.forEach((el,i)=>{el.style.transform=`translate3d(${dx}px,${dy}px,0)`;el.style.zIndex=1000+i})}
  function dropTarget(d,dx,dy){
    const r=d.rects[0],left=r.left+dx,top=r.top+dy,right=left+r.width,bottom=top+r.height;
    let best=null,bestOverlap=0;
    const consider=(target,element)=>{if(!element||!canMove(d.source,d.index,target))return;
      const b=element.getBoundingClientRect(),area=Math.max(0,Math.min(right,b.right)-Math.max(left,b.left))*Math.max(0,Math.min(bottom,b.bottom)-Math.max(top,b.top));
      const overlap=area/(r.width*r.height);if(overlap>=.22&&overlap>bestOverlap){best=target;bestOverlap=overlap}
    };
    document.querySelectorAll('[data-foundation]').forEach(el=>consider(`f${el.dataset.foundation}`,el));
    document.querySelectorAll('.column').forEach(el=>consider(`t${el.dataset.column}`,el.querySelector('.card:last-child')||el.querySelector('.card-slot')));
    return best;
  }
  function snapCards(d,dx,dy){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    d.elements.forEach((old,i)=>{const el=document.querySelector(`.card[data-key="${old.dataset.key}"]`),r=d.rects[i];if(!el||!r)return;
      const dest=el.getBoundingClientRect(),x=r.left+dx-dest.left,y=r.top+dy-dest.top;
      if(Math.abs(x)+Math.abs(y)>1)el.animate([{transform:`translate3d(${x}px,${y}px,0)`},{transform:'translate3d(0,0,0)'}],{duration:140,easing:'cubic-bezier(.2,.8,.2,1)'});
    });
  }
  function finishDrag(e,canceled=false){
    const d=state.drag;if(!d)return;const dx=canceled?0:e.clientX-d.originX,dy=canceled?0:e.clientY-d.originY;
    if(Math.hypot(dx,dy)>5)d.moved=true;const target=!canceled&&d.moved?dropTarget(d,dx,dy):null;
    window.removeEventListener('pointermove',onPointerMove);window.removeEventListener('pointerup',onPointerUp);window.removeEventListener('pointercancel',onPointerCancel);
    d.elements.forEach((el,i)=>{el.style.transform='';el.style.zIndex=d.zIndices[i];el.classList.remove('dragging','drag-member')});state.drag=null;
    void document.body.offsetWidth;document.body.classList.remove('is-dragging');
    if(canceled){render();return}if(!d.moved)return;
    state.suppressClickUntil=performance.now()+100;state.lastClick=null;
    if(!target||!moveCards(d.source,d.index,target)){state.selected=null;render();sound('error')}
    snapCards(d,dx,dy);
  }
  function onPointerUp(e){finishDrag(e,false)}
  function onPointerCancel(e){finishDrag(e,true)}
  function handleCardClick(source,index){
    const key=`${source}:${index}`,now=performance.now();
    if(state.lastClick?.key===key&&now-state.lastClick.time<350){state.lastClick=null;autoMove(source,index);return}
    state.lastClick={key,time:now};
    if(state.selected){const selected=state.selected;if(selected.source===source&&selected.index===index){state.selected=null;render();return}
      if(source.startsWith('t')&&moveCards(selected.source,selected.index,source))return;
    }
    state.selected={source,index};render();
  }
  function onColumnDrop(e){if(!state.drag)return;e.preventDefault()}
  function onFoundationDrop(e){if(!state.drag)return;e.preventDefault()}
  function checkWin(){if(state.foundations.every(f=>f.length===13)){state.won=true;sound('win')}}
  function findHint(){state.hint=null;const sources=[['w',state.waste.length-1,state.waste.at(-1)]];state.tableau.forEach((c,i)=>{if(c.length)sources.push([`t${i}`,c.findIndex(x=>x.up),c.find(x=>x.up)])});for(const [s,i,c]of sources){if(!c)continue;const fi=SUITS.indexOf(c.suit),f=state.foundations[fi];if(value(c)===(f.length?value(f.at(-1))+1:1)){state.hint={source:s,index:i};return state.hint}for(let j=0;j<7;j++)if(s!==`t${j}`&&canPlaceOnTableau(c,state.tableau[j].at(-1))){state.hint={source:s,index:i,target:j};return state.hint}}
    const facedown=state.tableau.findIndex(c=>c.length&&!c.at(-1).up);if(facedown>=0){state.hint={flip:facedown};return state.hint}return null}
  function showHint(){document.querySelectorAll('.hinted').forEach(e=>e.classList.remove('hinted'));const h=findHint();if(!h){sound('error');return}if(h.flip!=null){const el=document.querySelector(`.column[data-column="${h.flip}"] .card:last-child`);el?.classList.add('hinted')}else{const el=document.querySelector(`.card[data-source="${h.source}"][data-index="${h.index}"]`);el?.classList.add('hinted')}sound('tap');setTimeout(()=>document.querySelectorAll('.hinted').forEach(e=>e.classList.remove('hinted')),1100)}
  function showModal(title,body,actions=''){stopAutoPlay();const content=$('modalContent');content.innerHTML=`<h2>${title}</h2>${body}${actions?`<div class="modal-actions">${actions}</div>`:''}`;$('modalBackdrop').classList.add('show')}
  function hideModal(){$('modalBackdrop').classList.remove('show')}
  function positionKey(position){
    const cards=p=>p.map(c=>`${c.up?'':'-'}${cardKey(c)}`);
    return JSON.stringify([cards(position.stock),cards(position.waste),position.foundations.map(cards),position.tableau.map(cards)]);
  }
  function copyPosition(){return {stock:state.stock.slice(),waste:state.waste.slice(),foundations:state.foundations.map(p=>p.slice()),tableau:state.tableau.map(p=>p.slice())}}
  function positionPile(p,source){return source==='w'?p.waste:source[0]==='t'?p.tableau[+source.slice(1)]:p.foundations[+source.slice(1)]}
  function projectedMove(source,index,target){
    const p=copyPosition(),from=positionPile(p,source),moving=from.splice(index);
    if(source[0]==='t'&&from.length&&!from.at(-1).up)from[from.length-1]={...from.at(-1),up:true};
    positionPile(p,target).push(...moving);return positionKey(p);
  }
  function projectedDraw(){
    const p=copyPosition();if(p.stock.length){const n=Math.min(state.draw,p.stock.length);for(let i=0;i<n;i++)p.waste.push({...p.stock.pop(),up:true})}
    else{p.stock=p.waste.reverse().map(c=>({...c,up:false}));p.waste=[]}return positionKey(p);
  }
  function nextAutoStep(seen){
    const sources=[];if(state.waste.length)sources.push(['w',state.waste.length-1]);
    state.tableau.forEach((p,i)=>p.forEach((c,j)=>{if(c.up)sources.push([`t${i}`,j])}));
    const moves=[];for(const [source,index] of sources){
      const pile=pileFor(source);for(let i=0;i<4;i++){const target=`f${i}`;if(canMove(source,index,target))moves.push({source,index,target,priority:1000})}
      for(let i=0;i<7;i++){const target=`t${i}`;if(!canMove(source,index,target))continue;
        const reveals=source[0]==='t'&&index>0&&!pile[index-1].up;
        if(source[0]==='t'&&index===0&&!state.tableau[i].length)continue;
        moves.push({source,index,target,priority:reveals?600:source==='w'?400:200});
      }
    }
    moves.sort((a,b)=>b.priority-a.priority);
    for(const move of moves)if(!seen.has(projectedMove(move.source,move.index,move.target)))return move;
    if((state.stock.length||state.waste.length)&&!seen.has(projectedDraw()))return {draw:true};
    return null;
  }
  function setAutoUI(){
    document.body.classList.toggle('autoplaying',state.autoPlaying);$('autoButton').textContent=state.autoPlaying?'Stop':'Auto';
    $('autoButton').setAttribute('aria-pressed',String(state.autoPlaying));
  }
  function stopAutoPlay(message=''){autoRun++;state.autoPlaying=false;setAutoUI();if(message)$('gameStatus').textContent=message}
  function animateAutoMove(source,index,target){
    const elements=[...document.querySelectorAll(`.card[data-source="${source}"]`)].filter(e=>+e.dataset.index>=index);
    const rects=elements.map(e=>e.getBoundingClientRect());if(moveCards(source,index,target))snapCards({elements,rects},0,0);
  }
  function animateAutoDraw(){
    const stock=$('stock'),from=stock.getBoundingClientRect(),drawing=state.stock.slice(-Math.min(state.draw,state.stock.length)).reverse();
    if(state.stock.length){drawStock();const elements=drawing.map(c=>({dataset:{key:cardKey(c)}}));snapCards({elements,rects:elements.map(()=>from)},0,0)}
    else{const waste=$('waste').querySelector('.card:last-child')?.getBoundingClientRect();drawStock();const back=stock.querySelector('.card');if(waste&&back&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const to=back.getBoundingClientRect();back.animate([{transform:`translate(${waste.left-to.left}px,${waste.top-to.top}px)`},{transform:'none'}],{duration:140,easing:'ease-out'})}}
  }
  async function toggleAutoPlay(){
    if(state.autoPlaying){stopAutoPlay('Auto stopped');return}if(state.won)return;
    state.autoPlaying=true;const run=++autoRun,seen=new Set();state.selected=null;state.lastClick=null;setAutoUI();$('gameStatus').textContent='Auto playing';render();
    while(run===autoRun&&!state.won){
      const key=positionKey(state);seen.add(key);const step=nextAutoStep(seen);if(!step)break;
      if(step.draw)animateAutoDraw();else animateAutoMove(step.source,step.index,step.target);
      await new Promise(resolve=>setTimeout(resolve,220));
    }
    if(run===autoRun)stopAutoPlay(state.won?'Game complete':'No further moves found');
  }
  function stopWinAnimation(){
    if(!winSequence)return;document.body.classList.remove('game-finished');winSequence.timers.forEach(clearTimeout);cancelAnimationFrame(winSequence.frame);winSequence.layer?.remove();winSequence=null;
  }
  function fallingCard(card,rect,layer){
    const el=document.createElement('div');el.className='celebration-card';el.innerHTML=face(card);
    Object.assign(el.style,{left:`${rect.left}px`,top:`${rect.top}px`,width:`${rect.width}px`,height:`${rect.height}px`});layer.append(el);
    const w=rect.width,h=rect.height,maxX=Math.max(0,innerWidth-w),floor=Math.max(0,innerHeight-h);
    let x=rect.left,y=rect.top,vx=(Math.random()<.5?-1:1)*(130+Math.random()*240),vy=-150-Math.random()*180,angle=0;
    const frames=[{transform:'translate(0,0) rotate(0deg)'}],dt=1/40,spin=(Math.random()-.5)*260;
    for(let i=1;i<=100;i++){
      x+=vx*dt;y+=vy*dt;vy+=1050*dt;angle+=spin*dt;
      if(x<0||x>maxX){x=Math.max(0,Math.min(maxX,x));vx*=-1}
      if(y>floor){y=floor;vy=-Math.abs(vy)*.66;vx*=.92}
      frames.push({transform:`translate(${x-rect.left}px,${y-rect.top}px) rotate(${angle}deg)`,offset:i/100});
    }
    const anim=el.animate(frames,{duration:2500,easing:'linear',fill:'forwards'});anim.finished.then(()=>el.remove()).catch(()=>{});
  }
  function confetti(sequence){
    const canvas=document.createElement('canvas');canvas.className='confetti-canvas';sequence.layer.append(canvas);
    const ctx=canvas.getContext('2d');if(!ctx)return;const w=innerWidth,h=innerHeight,dpr=devicePixelRatio||1;
    canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
    const colors=['#ffcf47','#ff617a','#6be5ba','#69a9ff','#f48df4','#ffffff'];
    const particles=Array.from({length:170},()=>({x:w*(.25+Math.random()*.5),y:h*.3,vx:(Math.random()-.5)*650,vy:-180-Math.random()*420,angle:Math.random()*6,spin:(Math.random()-.5)*12,color:colors[Math.floor(Math.random()*colors.length)]}));
    const start=performance.now();let last=start;
    function frame(now){if(winSequence!==sequence)return;const dt=Math.min(.04,(now-last)/1000);last=now;ctx.clearRect(0,0,w,h);
      for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=420*dt;p.vx*=.995;p.angle+=p.spin*dt;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);ctx.fillStyle=p.color;ctx.fillRect(-4,-2,8,4);ctx.restore()}
      if(now-start<3200)sequence.frame=requestAnimationFrame(frame);else{canvas.remove();sequence.layer.remove()}
    }sequence.frame=requestAnimationFrame(frame);
  }
  function startWinAnimation(){
    if(winSequence)return;document.body.classList.add('game-finished');const layer=document.createElement('div');layer.className='celebration-layer';document.body.append(layer);
    const sequence=winSequence={remaining:state.foundations.map(p=>p.length),timers:[],frame:0,layer};
    $('gameStatus').textContent='Game complete';
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){sequence.remaining.fill(0);layer.remove();document.body.classList.remove('game-finished');render();return}
    let n=0;
    for(let depth=12;depth>=0;depth--)for(let i=0;i<4;i++){
      const card=state.foundations[i][depth];if(!card)continue;const delay=n++*55;
      sequence.timers.push(setTimeout(()=>{if(winSequence!==sequence)return;const slot=document.querySelector('[data-foundation="'+i+'"]');if(!slot)return;const rect=slot.getBoundingClientRect();
        fallingCard(card,rect,layer);sequence.remaining[i]=depth;slot.querySelector('.card')?.remove();
        if(depth>0)slot.append(cardEl(state.foundations[i][depth-1],`f${i}`,depth-1));
      },delay));
    }
    sequence.timers.push(setTimeout(()=>{if(winSequence===sequence)confetti(sequence)},n*55+2500));
  }
  function showOptions(){showModal('Game options',`<div class="settings-row"><span>Draw</span><select id="drawSelect"><option value="1" ${state.draw===1?'selected':''}>1 card</option><option value="3" ${state.draw===3?'selected':''}>3 cards</option></select></div><div class="settings-row"><span>Sound effects</span><input id="soundToggle" type="checkbox" ${state.sound?'checked':''}></div><div class="settings-row"><span>Show timer</span><input id="timerToggle" type="checkbox" ${state.showTimer?'checked':''}></div><p>Classic scoring · Vegas-style green felt</p>`,'<button class="primary-action" id="optionsDone">Done</button>');$('drawSelect').onchange=e=>{state.draw=+e.target.value;newGame()};$('soundToggle').onchange=e=>{state.sound=e.target.checked;render()};$('timerToggle').onchange=e=>{state.showTimer=e.target.checked;render()};$('optionsDone').onclick=hideModal}
  function showHelp(){showModal('How to play',`<p>Build four foundations from Ace to King, one suit per pile. On the tableau, stack cards in descending order with alternating colors. Move a King into an empty column.</p><p>Tap the stock to deal ${state.draw===1?'one card':'three cards'}. Move the top waste or foundation card, or any face-up tableau run. Double-click or double-tap a card for the best available move.</p><p>Use <b>Undo</b> to take back a move, or <b>Hint</b> to reveal a possible play.</p>`,'<button class="primary-action" id="helpDone">Got it</button>');$('helpDone').onclick=hideModal}
  function openMenu(){$('sideMenu').classList.add('open');$('sideMenu').setAttribute('aria-hidden','false');$('scrim').classList.add('show')}
  function closeMenu(){$('sideMenu').classList.remove('open');$('sideMenu').setAttribute('aria-hidden','true');$('scrim').classList.remove('show')}
  $('stock').addEventListener('click',drawStock);$('stock').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();drawStock()}});$('newGameTop').onclick=()=>showModal('Start a new game?','<p>Your current progress will be lost.</p>','<button class="secondary" id="keepGame">Keep playing</button><button class="primary-action" id="confirmNew">New game</button>');$('newGameTop').addEventListener('click',()=>{ $('keepGame')?.addEventListener('click',hideModal);$('confirmNew')?.addEventListener('click',()=>{hideModal();newGame()})});$('menuNewGame').onclick=()=>{closeMenu();newGame()};$('menuRestart').onclick=()=>{closeMenu();newGame()};$('undoButton').onclick=undo;$('menuUndo').onclick=()=>{undo();closeMenu()};$('hintButton').onclick=showHint;$('autoButton').onclick=toggleAutoPlay;$('optionsButton').onclick=showOptions;$('settingsButton').onclick=showOptions;$('howToPlay').onclick=showHelp;$('menuHelp').onclick=()=>{closeMenu();showHelp()};$('menuButton').onclick=openMenu;$('closeMenu').onclick=closeMenu;$('scrim').onclick=closeMenu;$('modalClose').onclick=hideModal;$('modalBackdrop').onclick=e=>{if(e.target===$('modalBackdrop'))hideModal()};$('soundButton').onclick=()=>{state.sound=!state.sound;render();sound('tap')};$('menuSound').onclick=()=>{state.sound=!state.sound;render()};$('newGameTop').addEventListener('keydown',()=>{});$('optionsButton').addEventListener('click',()=>{});window.addEventListener('keydown',e=>{if(e.key==='Escape'){hideModal();closeMenu()}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo()}if(e.key.toLowerCase()==='h')showHint()});window.addEventListener('resize',()=>render());
  newGame();
})();
