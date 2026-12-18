(function () {
  "use strict";
  const R = window.ChessRules;
  const GLYPHS = {K:"♚",Q:"♛",R:"♜",B:"♝",N:"♞",P:"♟︎"};
  const NAMES = {K:"king",Q:"queen",R:"rook",B:"bishop",N:"knight",P:"pawn"};
  const $ = id => document.getElementById(id);
  const DEFAULT_SETTINGS = {
    mode:"cpu", side:"w", level:2, timeControl:"untimed", customMinutes:5, customIncrement:0,
    flipMode:"follow", palette:"sage", volume:0.5, fxLevel:"subtle", theme:"system", premoveDelay:300, pieceStyle:"outlined", powerMode:false
  };
  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem("chess-settings") || "{}");
      return {...DEFAULT_SETTINGS,...saved};
    } catch (_) { return {...DEFAULT_SETTINGS}; }
  }
  let settings = loadSettings();
  let states = [], moves = [], selected = null, targets = [], pendingPromotion = null;
  let lastMove = null, flipped = false, thinking = false, gameId = 0, worker = null;
  let audioContext = null, clock = null, clockInterval = null, lastLowTick = -1, rotationLock = false;
  let premove = null, premoveSelection = null, premoveTargets = [], thinkingStarted = 0;
  let drafting=false, draftSide="w", draftPass=false, draftSelectedSquare=null, abilityMode=false;
  let draftAssignments=Array(64).fill(null), draftLoadouts={w:null,b:null};

  function saveSettings() {
    try { localStorage.setItem("chess-settings", JSON.stringify(settings)); } catch (_) {}
  }
  function applySettings() {
    document.documentElement.dataset.theme = settings.theme === "system" ? "" : settings.theme;
    document.documentElement.style.colorScheme = settings.theme === "system" ? "light dark" : settings.theme;
    document.documentElement.dataset.palette = settings.palette;
    document.body.dataset.pieceStyle = settings.pieceStyle;
    const swatches=$("palette-swatches"); if(swatches) swatches.innerHTML='<span></span><span></span><span></span>';
    $("mode").value = settings.mode; $("side").value = settings.side;
    $("powerMode").checked = !!settings.powerMode;
    $("level").value = String(settings.level); $("flipMode").value = settings.flipMode;
    $("timeControl").value = settings.timeControl; $("custom-minutes").value = settings.customMinutes;
    $("custom-increment").value = settings.customIncrement; $("custom-time").hidden = settings.timeControl !== "custom";
    $("palette").value = settings.palette; $("volume").value = settings.volume;
    $("fxLevel").value = settings.fxLevel; $("theme").value = settings.theme; $("premoveDelay").value = String(settings.premoveDelay); $("pieceStyle").value=settings.pieceStyle;
    $("side").disabled = settings.mode !== "cpu";
    $("level").disabled = settings.mode !== "cpu";
  }
  function current() { return states[states.length-1]; }
  function timeControlValues() {
    if (settings.timeControl === "untimed") return {baseMs:0,incrementMs:0};
    if (settings.timeControl === "custom") return {baseMs:Math.max(1,Number(settings.customMinutes)||5)*60000,incrementMs:Math.max(0,Number(settings.customIncrement)||0)*1000};
    const [minutes,increment] = settings.timeControl.split("+").map(Number);
    return {baseMs:minutes*60000,incrementMs:increment*1000};
  }
  function newClock() {
    const values=timeControlValues();
    return ChessClock.create(values.baseMs,values.incrementMs);
  }
  function cloneClock(value) { return ChessClock.clone(value); }
  function remainingTime(color) { return ChessClock.remaining(clock,color,performance.now()); }
  function canStillMate(color) {
    return !R.insufficientMaterial(current().board,current().powers);
  }
  function formatClock(ms) {
    const seconds=Math.ceil(ms/1000),minutes=Math.floor(seconds/60),rest=seconds%60;
    if (ms<10000) return (ms/1000).toFixed(1);
    return minutes+":"+String(rest).padStart(2,"0");
  }
  function renderClocks() {
    if (!clock) return;
    const bottom=flipped?"b":"w",top=bottom==="w"?"b":"w";
    for (const [id,color] of [["clock-top",top],["clock-bottom",bottom]]) {
      const el=$(id),remaining=remainingTime(color);
      el.classList.toggle("active",clock.active===color&&!clock.flagged);
      el.classList.toggle("low",clock.active===color&&remaining<10000);
      el.innerHTML='<span class="clock-side">'+(color==="w"?"White":"Black")+'</span><span class="clock-time">'+(clock.baseMs?formatClock(remaining):"—")+'</span>';
    }
  }
  function flagFall(color) {
    if (!clock || (clock.flagged && clock.flagged!==color)) return;
    if (!clock.flagged) ChessClock.flag(clock,color);
    clock.remaining[color]=0; clock.active=null; clock.lastStamp=null;
    thinking=false; gameId++;
    const winner=R.opposite(color);
    playSound(settings.mode==="cpu"?(winner===settings.side?"win":"lose"):"win");
    render();
  }
  function finishClockMove(mover) {
    if (!clock || !clock.baseMs) return true;
    const ok=ChessClock.finishMove(clock,mover,performance.now());
    if (!ok) { flagFall(mover); return false; }
    return true;
  }
  function tickClocks() {
    if (!clock || !clock.active || clock.flagged) return;
    const color=clock.active;
    if (remainingTime(color)<=0) { flagFall(color); return; }
    const seconds=Math.ceil(remainingTime(color)/1000);
    if (seconds<=10 && seconds!==lastLowTick) { lastLowTick=seconds; playSound("lowtime"); }
    if (seconds>10) lastLowTick=-1;
    renderClocks();
  }
  function humanTurn() { return settings.mode === "two" || current().turn === settings.side; }
  function gameResult(state) {
    if (clock && clock.flagged) {
      const winner=R.opposite(clock.flagged);
      return {over:true,text:canStillMate(winner)?(winner==="w"?"White":"Black")+" wins on time.": "Draw on time. The opponent has insufficient mating material."};
    }
    const legal = R.legalMoves(state), check = R.inCheck(state);
    if (!legal.length) return check
      ? {over:true,text:"Checkmate. "+(state.turn==="w"?"Black":"White")+" wins."}
      : {over:true,text:"Stalemate. The game is a draw."};
    if (state.halfmove >= 100) return {over:true,text:"Draw by the fifty-move rule."};
    if (R.insufficientMaterial(state.board,state.powers)) return {over:true,text:"Draw. Neither side has enough material to checkmate."};
    return {over:false,text:state.momentumPending?"Momentum! Move the same knight again without capturing.":(check?"Check. ":"")+(state.turn==="w"?"White":"Black")+" to move."};
  }
  function notation(before, move, after) {
    if(move.ability)return (before.board[move.from][1]+"*"+move.ability+"→"+R.squareName(move.to));
    if (move.castle) return move.castle === "K" ? "O-O" : "O-O-O";
    const piece = before.board[move.from], captured = before.board[move.to] || move.enPassant;
    let text = piece[1] === "P" ? (captured ? R.squareName(move.from)[0] : "") : piece[1];
    if (captured) text += "x";
    text += R.squareName(move.to);
    if (move.promo) text += "="+move.promo;
    if (R.inCheck(after)) text += R.legalMoves(after).length ? "+" : "#";
    return text;
  }
  function resetGame() {
    gameId++; thinking = false; pendingPromotion = null;
    if (worker) worker.postMessage({type:"cancel",id:gameId});
    states = [R.initialState()]; moves = []; selected = null; targets = []; lastMove = null; clock=newClock(); premove=null; premoveSelection=null; premoveTargets=[];
    flipped = settings.mode === "cpu" && settings.flipMode === "follow" && settings.side === "b";
    drafting=false; draftPass=false; draftSelectedSquare=null; draftAssignments=Array(64).fill(null); draftLoadouts={w:null,b:null};
    if(settings.powerMode) startPowerDraft();
    else { render(); requestComputerMove(); }
  }
  function tryPremove() {
    if (!premove || settings.mode!=="cpu" || current().turn!==settings.side) return false;
    const queued=premove; premove=null; premoveSelection=null; premoveTargets=[];
    const sourcePiece=current().board[queued.from];
    if (!sourcePiece || sourcePiece[0]!==settings.side) { playSound("invalid"); render(); return false; }
    const legal=R.legalMovesFrom(current(),queued.from);
    let move=legal.find(m=>m.to===queued.to);
    if (move && move.promo) move=legal.find(m=>m.to===queued.to&&m.promo==="Q");
    if (!move) { playSound("invalid"); render(); return false; }
    playSound("premove"); movePiece(move); return true;
  }
  function movePiece(move) {
    const before = current(), clockBefore=cloneClock(clock), movingPiece=before.board[move.from];
    abilityMode=false;
    const after = R.makeMove(before, move);
    if(after.turn!==before.turn&&!finishClockMove(before.turn))return;
    const san = notation(before, move, after);
    $("move-announcer").textContent=(before.turn==="w"?"White":"Black")+" played "+san+".";
    moves.push({move:{...move},san,captured:after.captured,by:before.turn,clockBefore,momentumStart:!!after.momentumPending,momentumEnd:!!before.momentumPending});
    states.push(after); lastMove = move; selected = after.momentumPending?after.momentumPending.from:null; targets = selected===null?[]:R.legalMovesFrom(after,selected); pendingPromotion = null;
    // A premove selection is only valid while the computer is thinking. Clear it when the turn returns to the human, or stale blue highlights can remain on an empty/moved square.
    if (settings.mode === "cpu" && after.turn === settings.side && !premove) { premoveSelection = null; premoveTargets = []; }
    if (gameResult(after).over && clock) { clock.active=null; clock.lastStamp=null; }
    if (moves.length===1) playSound("start");
    if (move.castle) playSound("castle");
    else if (move.promo) playSound("promotion");
    else playSound(after.captured ? "capture" : "move");
    if (R.inCheck(after)) playSound("check");
    const finished=gameResult(after);
    if (finished.over) {
      premove=null; premoveSelection=null; premoveTargets=[];
      if (finished.text.includes("wins")) {
        const winner=finished.text.includes("White wins")?"w":"b";
        playSound(settings.mode==="cpu"&&winner!==settings.side?"lose":"win");
      } else playSound("draw");
    }
    if (settings.mode === "cpu" && settings.flipMode === "follow") flipped = settings.side === "b";
    if (settings.mode === "two" && settings.flipMode === "auto") {
      flipped = after.turn === "b"; rotationLock=true;
      setTimeout(()=>{rotationLock=false;},460);
    }
    render();
    animateMove(move,movingPiece);
    if (after.captured) spawnBoardEffect(move.to,"capture");
    if (move.promo) {
      const promoted=$("board").querySelector('[data-square="'+move.to+'"]'); if(promoted){promoted.classList.add("promoted");setTimeout(()=>promoted.classList.remove("promoted"),600);}
    }
    if (move.castle) {
      const king=$("board").querySelector('[data-square="'+move.to+'"]'),rookTo=move.castle==="K"?move.to-1:move.to+1;
      const rook=$("board").querySelector('[data-square="'+rookTo+'"]');
      [king,rook].filter(Boolean).forEach(el=>{el.classList.add("castle-flash");setTimeout(()=>el.classList.remove("castle-flash"),450);});
    }
    const winnerColor=finished.text.includes("White wins")?"w":"b";
    if (finished.over && finished.text.includes("wins") && (settings.mode==="two" || winnerColor===settings.side)) spawnBoardEffect(null,"win");
    if (!tryPremove()) requestComputerMove();
  }
  function unlockAudio() {
    try {
      if (!audioContext) {
        const AudioContextClass=window.AudioContext||window.webkitAudioContext;
        if (!AudioContextClass) return;
        audioContext=new AudioContextClass();
      }
      if (audioContext.state==="suspended") audioContext.resume();
    } catch (_) {}
  }
  function playSound(event) {
    if (settings.volume <= 0 || !audioContext) return;
    try {
      if (audioContext.state === "suspended") audioContext.resume();
      const patterns = {
        move:[[260,0,.06,"sine"]],
        capture:[[190,0,.08,"triangle"],[130,.07,.09,"sine"]],
        castle:[[240,0,.05,"sine"],[310,.08,.06,"sine"]],
        check:[[520,0,.08,"triangle"],[660,.1,.1,"triangle"]],
        promotion:[[360,0,.08,"sine"],[480,.1,.08,"sine"],[640,.2,.12,"sine"]],
        start:[[330,0,.08,"sine"],[440,.12,.1,"sine"]],
        win:[[392,0,.1,"sine"],[494,.12,.1,"sine"],[587,.24,.16,"sine"]],
        lose:[[330,0,.12,"triangle"],[247,.16,.2,"triangle"]],
        draw:[[330,0,.1,"sine"],[330,.14,.1,"sine"]],
        lowtime:[[780,0,.035,"square"]], premove:[[420,0,.045,"sine"]], invalid:[[170,0,.09,"triangle"]]
      };
      const now=audioContext.currentTime;
      for (const [frequency,delay,duration,type] of (patterns[event]||patterns.move)) {
        const osc=audioContext.createOscillator(),gain=audioContext.createGain();
        osc.type=type; osc.frequency.value=frequency*(event==="move"||event==="capture"?(.97+Math.random()*.06):1);
        const start=now+delay;
        gain.gain.setValueAtTime(Math.max(.001,settings.volume*.07),start);
        gain.gain.exponentialRampToValueAtTime(.001,start+duration);
        osc.connect(gain); gain.connect(audioContext.destination);
        osc.start(start); osc.stop(start+duration+.01);
      }
      if ((event==="capture"||event==="check") && typeof navigator!=="undefined" && navigator.vibrate) navigator.vibrate(event==="check"?35:20);
    } catch (_) {}
  }
  function requestComputerMove() {
    const state = current(), result = gameResult(state);
    if (settings.mode !== "cpu" || state.turn === settings.side || result.over || pendingPromotion) return;
    if (!worker) {
      try { worker = new Worker("js/chess-worker.js"); }
      catch (_) { $("status").textContent = "Computer engine unavailable. Please use a browser with Web Worker support."; return; }
      worker.onmessage = event => {
        const data = event.data;
        if (data.id !== gameId || (clock && clock.flagged)) return;
        const wait=Math.max(0,Number(settings.premoveDelay||300)-(performance.now()-thinkingStarted));
        setTimeout(()=>{
          if (data.id !== gameId || (clock && clock.flagged)) return;
          thinking = false;
          if (data.error) { $("status").textContent = "Engine error: "+data.error; render(); return; }
          if (data.move) movePiece(data.move);
        },wait);
      };
      worker.onerror = () => {
        if (worker) { worker.terminate(); worker = null; }
        thinking = false;
        $("status").textContent = "The computer worker encountered an error. Start a new game to retry.";
        render();
      };
    }
    thinking = true; thinkingStarted=performance.now(); $("status").textContent = "Computer is thinking…";
    const remaining=clock&&clock.baseMs?remainingTime(state.turn):0;
    const cap=settings.level===3?2500:settings.level===2?900:300;
    const timeBudget=remaining?Math.max(100,Math.min(cap,remaining/30+clock.incrementMs)):0;
    worker.postMessage({id:gameId,state,level:settings.level,timeBudget});
  }
  function onSquare(index) {
    const state = current();
    if(drafting){
      if(draftPass)return;
      const piece=state.board[index];
      if(piece&&piece[0]===draftSide){draftSelectedSquare=index;render();}
      return;
    }
    if (settings.mode==="cpu" && !humanTurn() && !gameResult(state).over) {
      handlePremoveSquare(index,state); return;
    }
    if (thinking || rotationLock || pendingPromotion || !humanTurn() || gameResult(state).over) return;
    if(state.momentumPending&&index!==state.momentumPending.from&&selected===null)return;
    if (selected !== null) {
      const matching = targets.filter(m => m.to === index && (!!m.ability===abilityMode));
      if (matching.length) {
        if (matching[0].promo) { pendingPromotion = matching; render(); return; }
        movePiece(matching[0]); return;
      }
      if (!(state.board[index] && state.board[index][0]===state.turn)) {
        const source=$("board").querySelector('[data-square="'+selected+'"]');
        if (source) { source.classList.add("shake"); setTimeout(()=>source.classList.remove("shake"),260); }
        playSound("invalid");
      }
    }
    if(state.momentumPending&&index!==state.momentumPending.from){render();return;}
    if (state.board[index] && state.board[index][0] === state.turn && index !== selected) {
      selected = index; abilityMode=false; targets = R.legalMovesFrom(state,index);
    } else { selected = null; targets = []; abilityMode=false; }
    render();
  }
  function handlePremoveSquare(index,state) {
    if (premoveSelection===index) { premoveSelection=null; premoveTargets=[]; render(); return; }
    if (premove && premove.from===index) { premove=null; premoveSelection=null; premoveTargets=[]; render(); return; }
    if (premoveSelection!==null) {
      const hit=premoveTargets.find(m=>m.to===index);
      if (hit) { premove={from:premoveSelection,to:index}; premoveSelection=null; premoveTargets=[]; playSound("premove"); render(); return; }
    }
    if (state.board[index] && state.board[index][0]===settings.side) {
      premove=null; premoveSelection=index; premoveTargets=R.pseudoMoves(state,index).filter(m=>!m.ability);
    } else { premoveSelection=null; premoveTargets=[]; }
    render();
  }
  function animateMove(move,piece) {
    if (settings.fxLevel==="off" || !Element.prototype.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (rotationLock) { setTimeout(()=>animateMove(move,piece),470); return; }
    const stage=$("board-stage"),board=$("board"),stageRect=stage.getBoundingClientRect();
    function slide(from,to,moving) {
      const fromEl=board.querySelector('[data-square="'+from+'"]'),toEl=board.querySelector('[data-square="'+to+'"]');
      if (!fromEl||!toEl) return;
      const fr=fromEl.getBoundingClientRect(),tr=toEl.getBoundingClientRect();
      const ghost=document.createElement("span");ghost.className="pc "+moving[0]+" move-ghost";ghost.textContent=GLYPHS[moving[1]];
      ghost.style.left=(fr.left+fr.width/2-stageRect.left)+"px";ghost.style.top=(fr.top+fr.height/2-stageRect.top)+"px";
      stage.appendChild(ghost);
      const destination=toEl.querySelector(".pc");
      if(destination) destination.style.opacity="0";
      const animation=ghost.animate([
        {left:ghost.style.left,top:ghost.style.top},
        {left:(tr.left+tr.width/2-stageRect.left)+"px",top:(tr.top+tr.height/2-stageRect.top)+"px"}
      ],{duration:220,easing:"cubic-bezier(.2,.7,.3,1)"});
      animation.onfinish=()=>{ghost.remove();if(destination)destination.style.opacity="";};
      animation.oncancel=()=>{ghost.remove();if(destination)destination.style.opacity="";};
    }
    slide(move.from,move.to,piece);
    if(move.castle==="K") slide(move.to+1,move.to-1,piece[0]+"R");
    if(move.castle==="Q") slide(move.to-2,move.to+1,piece[0]+"R");
  }
  function spawnBoardEffect(index,kind) {
    if (rotationLock) { setTimeout(()=>spawnBoardEffect(index,kind),470); return; }
    if (settings.fxLevel==="off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas=$("fx-canvas"),stage=$("board-stage"),board=$("board");
    if (!canvas || !stage) return;
    const rect=stage.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
    if (!rect.width || !rect.height) return;
    canvas.width=Math.round(rect.width*dpr); canvas.height=Math.round(rect.height*dpr);
    const ctx=canvas.getContext("2d"); if (!ctx) return;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const square=index===null?null:board.querySelector('[data-square="'+index+'"]');
    const squareRect=square?square.getBoundingClientRect():null;
    const origin=squareRect?{x:squareRect.left-rect.left+squareRect.width/2,y:squareRect.top-rect.top+squareRect.height/2}:{x:rect.width/2,y:rect.height*.22};
    const count=kind==="win"?(settings.fxLevel==="full"?48:22):(settings.fxLevel==="full"?24:10);
    const colors=kind==="win"?["#e9b949","#4b91d1","#dc6b78","#67a982"]:["#e9b949","#f4f0d9","#78a99a"];
    const particles=Array.from({length:count},()=>({x:origin.x,y:origin.y,vx:(Math.random()-.5)*(kind==="win"?5:3.6),vy:(Math.random()-.8)*(kind==="win"?6:4),life:1,size:2+Math.random()*3,color:colors[Math.floor(Math.random()*colors.length)],spin:Math.random()*6}));
    const started=performance.now(),duration=kind==="win"?1100:520;
    function frame(now) {
      const elapsed=now-started,progress=Math.min(1,elapsed/duration);
      ctx.clearRect(0,0,rect.width,rect.height);
      for (const p of particles) {
        p.x+=p.vx; p.y+=p.vy; p.vy+=kind==="win"?.055:.035; p.life=1-progress;
        ctx.globalAlpha=Math.max(0,p.life); ctx.fillStyle=p.color;
        if (kind==="win") { ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.spin+progress*5);ctx.fillRect(-p.size,-p.size/2,p.size*2,p.size);ctx.restore(); }
        else { ctx.beginPath();ctx.arc(p.x,p.y,p.size*p.life,0,Math.PI*2);ctx.fill(); }
      }
      ctx.globalAlpha=1;
      if (progress<1) requestAnimationFrame(frame); else ctx.clearRect(0,0,rect.width,rect.height);
    }
    requestAnimationFrame(frame);
  }

  function startPowerDraft(){
    drafting=true;draftSide=settings.mode==="cpu"?settings.side:"w";draftPass=false;
    draftSelectedSquare=null;draftAssignments=Array(64).fill(null);draftLoadouts={w:null,b:null};
    render();
  }
  function randomLoadout(color){
    const state=R.initialState(),result=Array(64).fill(null),counts={};
    const candidates=[];
    for(let i=0;i<64;i++)if(state.board[i]&&state.board[i][0]===color)candidates.push(i);
    for(let n=0;n<4;n++){
      const available=candidates.filter(sq=>!result[sq]);
      if(!available.length)break;
      const sq=available[Math.floor(Math.random()*available.length)],type=state.board[sq][1];
      const choices=Object.entries(R.POWER_CATALOG).filter(([id,p])=>p.pieces.includes(type)&&(counts[id]||0)<2);
      if(!choices.length)continue;
      const [id]=choices[Math.floor(Math.random()*choices.length)];
      result[sq]=id;counts[id]=(counts[id]||0)+1;
    }
    return result;
  }
  function completePowerDraft(){
    draftLoadouts[draftSide]=draftAssignments.slice();
    if(settings.mode==="two"&&draftSide==="w"){
      draftSide="b";draftAssignments=Array(64).fill(null);draftSelectedSquare=null;draftPass=true;render();return;
    }
    if(settings.mode==="cpu"){
      draftLoadouts[settings.side]=draftAssignments.slice();
      draftLoadouts[R.opposite(settings.side)]=randomLoadout(R.opposite(settings.side));
    }else draftLoadouts.b=draftAssignments.slice();
    const combined=Array(64).fill(null);
    for(const color of ["w","b"])if(draftLoadouts[color])for(let sq=0;sq<64;sq++)if(draftLoadouts[color][sq])combined[sq]=draftLoadouts[color][sq];
    current().powers=combined;drafting=false;draftPass=false;draftSelectedSquare=null;
    render();requestComputerMove();
  }
  function renderPowerDraft(){
    const panel=$("power-draft");if(!panel)return;
    panel.hidden=!drafting;
    panel.classList.toggle("choosing-piece",drafting&&!draftPass&&draftSelectedSquare===null);
    if(!drafting){panel.innerHTML="";return;}
    panel.innerHTML="";
    const dialog=document.createElement("div");dialog.className="power-dialog";
    const heading=document.createElement("h2");heading.id="power-draft-title";heading.textContent=draftPass?"Pass the device":"Choose your power-ups";
    dialog.appendChild(heading);
    if(draftPass){
      const note=document.createElement("p");note.textContent="White's choices are hidden. Give the device to Black, then continue.";dialog.appendChild(note);
      const ready=document.createElement("button");ready.className="act";ready.textContent="I'm ready";ready.addEventListener("click",()=>{draftPass=false;render();});dialog.appendChild(ready);panel.appendChild(dialog);return;
    }
    const count=draftAssignments.filter(Boolean).length;
    const counter=document.createElement("p");counter.textContent=(draftSide==="w"?"White":"Black")+" · Powered pieces: "+count+" of 4";dialog.appendChild(counter);
    const help=document.createElement("p");help.textContent=draftSelectedSquare===null?"Tap one of your highlighted pieces on the board.":"Choose a power for "+R.squareName(draftSelectedSquare)+".";dialog.appendChild(help);
    if(draftSelectedSquare!==null){
      const changePiece=document.createElement("button");changePiece.type="button";changePiece.className="act alt";changePiece.textContent="Choose another piece";changePiece.addEventListener("click",()=>{draftSelectedSquare=null;render();});dialog.appendChild(changePiece);
      const type=current().board[draftSelectedSquare][1],catalog=Object.entries(R.POWER_CATALOG).filter(([,p])=>p.pieces.includes(type));
      const list=document.createElement("div");list.className="power-options";
      for(const [id,power] of catalog){
        const button=document.createElement("button");button.type="button";button.className="power-option";
        const copies=draftAssignments.filter(x=>x===id).length;
        button.disabled=(count>=4&&!draftAssignments[draftSelectedSquare])||(copies>=2&&draftAssignments[draftSelectedSquare]!==id);
        button.innerHTML="<strong>"+power.name+"</strong><small>"+power.rule+"</small><em>"+power.strength+" · "+power.kind+"</em>";
        button.addEventListener("click",()=>{draftAssignments[draftSelectedSquare]=id;render();});
        list.appendChild(button);
      }
      dialog.appendChild(list);
      if(draftAssignments[draftSelectedSquare]){
        const remove=document.createElement("button");remove.className="act alt";remove.textContent="Remove power";remove.addEventListener("click",()=>{draftAssignments[draftSelectedSquare]=null;render();});dialog.appendChild(remove);
      }
    }
    const actions=document.createElement("div");actions.className="power-actions";
    const random=document.createElement("button");random.className="act alt";random.textContent="Random";random.addEventListener("click",()=>{draftAssignments=randomLoadout(draftSide);render();});
    const clear=document.createElement("button");clear.className="act alt";clear.textContent="Clear";clear.addEventListener("click",()=>{draftAssignments=Array(64).fill(null);render();});
    const ready=document.createElement("button");ready.className="act";ready.textContent="Ready";ready.addEventListener("click",completePowerDraft);
    actions.append(random,clear,ready);dialog.appendChild(actions);
    panel.appendChild(dialog);
  }
  function renderPowerActions(){
    const panel=$("power-actions");if(!panel)return;panel.innerHTML="";
    if(selected===null)return;
    const state=current(),power=(state.powers||[])[selected],definition=R.POWER_CATALOG[power];
    if(!definition||definition.kind!=="active")return;
    const used=(state.powerUsed||[])[selected]===true;
    const button=document.createElement("button");button.type="button";button.className="act"+(abilityMode?" active":"");
    button.disabled=used;button.textContent=used?definition.name+" · Spent":(abilityMode?"Cancel "+definition.name:"Use "+definition.name);
    button.setAttribute("aria-pressed",String(abilityMode));
    button.addEventListener("click",()=>{abilityMode=!abilityMode;targets=R.legalMovesFrom(current(),selected);render();});
    panel.appendChild(button);
    const note=document.createElement("small");note.textContent=used?"This ability has already been used.":definition.rule;
    panel.appendChild(note);
  }
  function render() {
    document.body.dataset.fx=settings.fxLevel;
    const state = current(), result = gameResult(state), board = $("board");
    document.body.classList.toggle("game-over",result.over);
    board.classList.toggle("flipped",flipped);
    board.innerHTML = "";
    const checkedKing = R.inCheck(state) ? state.board.indexOf(state.turn+"K") : -1;
    for (let index=0;index<64;index++) {
      const piece = state.board[index], row=index>>3, col=index&7;
      const square = document.createElement("button");
      square.type = "button";
      let cls = "sq"+((row+col)%2?" d":"");
      if (index===selected) cls += " sel";
      if (drafting && piece && piece[0]===draftSide) cls += " draft-piece";
      if (drafting && draftSelectedSquare===index) cls += " draft-sel";
      if (drafting && draftSelectedSquare===index) cls += " draft-sel";
      if (premoveSelection===index || (premove&&(premove.from===index||premove.to===index))) cls += " pre";
      if (premoveTargets.some(m=>m.to===index) || (premove&&premove.to===index)) cls += " pre-target";
      if (lastMove && (index===lastMove.from || index===lastMove.to)) cls += " last";
      if (index===checkedKing) cls += " chk"+(result.over&&result.text.includes("Checkmate")?" toppled":"");
      const visibleTargets=abilityMode?targets.filter(m=>m.ability):targets.filter(m=>!m.ability);
      if (visibleTargets.some(m=>m.to===index)) cls += abilityMode ? " ability-target" : (piece || visibleTargets.some(m=>m.to===index&&m.enPassant) ? " cap" : " mv");
      square.className = cls; square.dataset.square = String(index);
      square.setAttribute("aria-label",R.squareName(index)+(piece?", "+(piece[0]==="w"?"white ":"black ")+NAMES[piece[1]]:", empty"));
      if (piece) {
        const span=document.createElement("span"); span.className="pc "+piece[0]; span.textContent=GLYPHS[piece[1]]; square.appendChild(span);
        const power=(state.powers||[])[index];
        if(power){const badge=document.createElement("span");badge.className="power-badge";badge.textContent=R.POWER_CATALOG[power]?.name?.slice(0,2)||"★";square.appendChild(badge);}
      }
      if (col===0) { const coord=document.createElement("span"); coord.className="coord r"; coord.textContent=8-row; square.appendChild(coord); }
      if (row===7) { const coord=document.createElement("span"); coord.className="coord f"; coord.textContent="abcdefgh"[col]; square.appendChild(coord); }
      square.addEventListener("click",()=>onSquare(index));
      board.appendChild(square);
    }
    const arrow=$("premove-arrow");
    if (premove && arrow) {
      const stageRect=$("board-stage").getBoundingClientRect();
      const fromRect=board.querySelector('[data-square="'+premove.from+'"]').getBoundingClientRect();
      const toRect=board.querySelector('[data-square="'+premove.to+'"]').getBoundingClientRect();
      const x1=fromRect.left+fromRect.width/2-stageRect.left,y1=fromRect.top+fromRect.height/2-stageRect.top;
      const x2=toRect.left+toRect.width/2-stageRect.left,y2=toRect.top+toRect.height/2-stageRect.top;
      arrow.style.display="block";arrow.style.left=x1+"px";arrow.style.top=y1+"px";
      arrow.style.width=Math.hypot(x2-x1,y2-y1)+"px";arrow.style.transform="rotate("+Math.atan2(y2-y1,x2-x1)+"rad)";
    } else if (arrow) arrow.style.display="none";
    $("status").textContent = drafting ? (draftPass ? "Pass the device to the other player." : "Choose power-ups for "+(draftSide==="w"?"White":"Black")+".") : thinking ? "Computer is thinking…" : result.text;
    $("status").className = result.over ? "over" : "";
    const promo=$("promo"), promoRow=$("promoRow");
    if (pendingPromotion) {
      promo.className="on"; promoRow.innerHTML="";
      for (const type of ["Q","R","B","N"]) {
        const button=document.createElement("button"); button.type="button"; button.textContent=GLYPHS[type];
        button.setAttribute("aria-label","Promote to "+NAMES[type]);
        button.addEventListener("click",()=>movePiece(pendingPromotion.find(m=>m.promo===type)));
        promoRow.appendChild(button);
      }
    } else promo.className="";
    $("capW").textContent=moves.filter(m=>m.captured&&m.by==="w").map(m=>GLYPHS[m.captured[1]]).join(" ");
    $("capB").textContent=moves.filter(m=>m.captured&&m.by==="b").map(m=>GLYPHS[m.captured[1]]).join(" ");
    const list=$("moves"); list.innerHTML="";
    if (!moves.length) { const li=document.createElement("li"); li.className="empty"; li.textContent="No moves yet. White starts."; list.appendChild(li); }
    const moveRows=[];
    for(const entry of moves){
      const side=entry.by;
      let row=moveRows[moveRows.length-1];
      if(entry.momentumEnd&&row){row[side]=(row[side]||"")+" "+entry.san;continue;}
      if(side==="w"||!row||row.black) {row={white:"",black:""};moveRows.push(row);}
      row[side]=entry.san;
    }
    for(let i=0;i<moveRows.length;i++){
      const li=document.createElement("li"),num=document.createElement("i"),white=document.createElement("span"),black=document.createElement("span");
      num.textContent=(i+1)+".";white.textContent=moveRows[i].white;black.textContent=moveRows[i].black;
      li.append(num,white,black);list.appendChild(li);
    }
    list.scrollTop=list.scrollHeight; $("undo").disabled=!moves.length||thinking;
    renderClocks();
    renderPowerDraft();
    renderPowerActions();
  }
  function undo() {
    if (!moves.length || thinking) return;
    gameId++;
    let popped=moves.pop(); states.pop(); let restore=popped.clockBefore;
    if(popped.momentumEnd&&moves.length&&moves[moves.length-1].momentumStart){popped=moves.pop();states.pop();restore=popped.clockBefore;}
    if (settings.mode==="cpu" && moves.length && current().turn!==settings.side) { popped=moves.pop(); states.pop(); restore=popped.clockBefore; }
    if (restore) clock=cloneClock(restore);
    selected=null; targets=[]; pendingPromotion=null; abilityMode=false; premove=null; premoveSelection=null; premoveTargets=[]; lastMove=moves.length?moves[moves.length-1].move:null;
    render(); requestComputerMove();
  }
  function bindSettings() {
    for (const [id,key,convert] of [
      ["mode","mode",v=>v],["side","side",v=>v],["level","level",Number],["timeControl","timeControl",v=>v],
      ["flipMode","flipMode",v=>v],["palette","palette",v=>v],
      ["volume","volume",Number],["fxLevel","fxLevel",v=>v],["theme","theme",v=>v],["premoveDelay","premoveDelay",Number],["pieceStyle","pieceStyle",v=>v]
    ]) $(id).addEventListener("change",event=>{
      settings[key]=convert(event.target.value); saveSettings(); applySettings();
      if (key==="mode"||key==="side"||key==="level"||key==="flipMode"||key==="timeControl") resetGame();
    });
    $("custom-minutes").addEventListener("change",event=>{settings.customMinutes=Math.max(1,Math.min(180,Number(event.target.value)||5));saveSettings();resetGame();});
    $("custom-increment").addEventListener("change",event=>{settings.customIncrement=Math.max(0,Math.min(60,Number(event.target.value)||0));saveSettings();resetGame();});
    $("reset-settings").addEventListener("click",()=>{settings={...DEFAULT_SETTINGS};saveSettings();applySettings();resetGame();});
    $("powerMode").addEventListener("change",event=>{settings.powerMode=event.target.checked;saveSettings();resetGame();});
    $("board").addEventListener("contextmenu",event=>{event.preventDefault();premove=null;premoveSelection=null;premoveTargets=[];render();});
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&(premove||premoveSelection!==null)){premove=null;premoveSelection=null;premoveTargets=[];render();}});
    $("undo").addEventListener("click",undo);
    $("flip").addEventListener("click",()=>{flipped=!flipped;render();});
    $("new").addEventListener("click",resetGame);
  }
  function runSelfTest() {
    let testWorker;
    try { testWorker = new Worker("js/chess-worker.js"); }
    catch (_) { $("test-result").textContent="Move-generator self-test unavailable in this browser."; return; }
    const testId = "perft-"+Date.now();
    testWorker.onmessage = event => {
      if (event.data.id !== testId) return;
      $("test-result").textContent = event.data.test.passed
        ? "Move generator self-test passed (start position + Kiwipete)."
        : "Move generator self-test FAILED. See console for expected and actual counts.";
      if (!event.data.test.passed) console.error("Chess perft self-test:",event.data.test);
      testWorker.terminate();
    };
    testWorker.onerror = () => { $("test-result").textContent="Could not run move-generator self-test."; testWorker.terminate(); };
    testWorker.postMessage({type:"selftest",id:testId});
  }
  document.addEventListener("pointerdown",unlockAudio,{once:true});
  document.addEventListener("keydown",unlockAudio,{once:true});
  applySettings(); bindSettings(); resetGame();
  if (clockInterval) clearInterval(clockInterval);
  clockInterval=setInterval(tickClocks,100);
  setTimeout(runSelfTest,250);
})();