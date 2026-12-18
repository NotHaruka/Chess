(function () {
  "use strict";
  const R = window.ChessRules;
  const GLYPHS = {K:"♚",Q:"♛",R:"♜",B:"♝",N:"♞",P:"♟︎"};
  const NAMES = {K:"king",Q:"queen",R:"rook",B:"bishop",N:"knight",P:"pawn"};
  const $ = id => document.getElementById(id);
  const DEFAULT_SETTINGS = {
    mode:"cpu", side:"w", level:2, timeControl:"untimed",
    flipMode:"follow", palette:"sage", volume:0.5, fxLevel:"subtle", theme:"system"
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
  let audioContext = null;

  function saveSettings() {
    try { localStorage.setItem("chess-settings", JSON.stringify(settings)); } catch (_) {}
  }
  function applySettings() {
    document.documentElement.dataset.theme = settings.theme === "system" ? "" : settings.theme;
    $("mode").value = settings.mode; $("side").value = settings.side;
    $("level").value = String(settings.level); $("flipMode").value = settings.flipMode;
    $("palette").value = settings.palette; $("volume").value = settings.volume;
    $("fxLevel").value = settings.fxLevel; $("theme").value = settings.theme;
    $("side").disabled = settings.mode !== "cpu";
    $("level").disabled = settings.mode !== "cpu";
  }
  function current() { return states[states.length-1]; }
  function humanTurn() { return settings.mode === "two" || current().turn === settings.side; }
  function gameResult(state) {
    const legal = R.legalMoves(state), check = R.inCheck(state);
    if (!legal.length) return check
      ? {over:true,text:"Checkmate. "+(state.turn==="w"?"Black":"White")+" wins."}
      : {over:true,text:"Stalemate. The game is a draw."};
    if (state.halfmove >= 100) return {over:true,text:"Draw by the fifty-move rule."};
    if (R.insufficientMaterial(state.board)) return {over:true,text:"Draw. Neither side has enough material to checkmate."};
    return {over:false,text:(check?"Check. ":"")+(state.turn==="w"?"White":"Black")+" to move."};
  }
  function notation(before, move, after) {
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
    states = [R.initialState()]; moves = []; selected = null; targets = []; lastMove = null;
    flipped = settings.mode === "cpu" && settings.flipMode === "follow" && settings.side === "b";
    render(); requestComputerMove();
  }
  function movePiece(move) {
    const before = current(), after = R.makeMove(before, move);
    const san = notation(before, move, after);
    moves.push({move:{...move},san,captured:after.captured,by:before.turn});
    states.push(after); lastMove = move; selected = null; targets = []; pendingPromotion = null;
    playMoveSound(after.captured ? "capture" : "move");
    if (settings.mode === "cpu" && settings.flipMode === "follow") flipped = settings.side === "b";
    render(); requestComputerMove();
  }
  function playMoveSound(kind) {
    if (settings.volume <= 0) return;
    try {
      audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === "suspended") audioContext.resume();
      const osc = audioContext.createOscillator(), gain = audioContext.createGain();
      osc.type = "sine"; osc.frequency.value = kind === "capture" ? 180 : 260;
      gain.gain.setValueAtTime(settings.volume * 0.07, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.07);
      osc.connect(gain); gain.connect(audioContext.destination);
      osc.start(); osc.stop(audioContext.currentTime + 0.08);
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
        if (data.id !== gameId) return;
        thinking = false;
        if (data.error) { $("status").textContent = "Engine error: "+data.error; return; }
        if (data.move) movePiece(data.move);
      };
      worker.onerror = () => { thinking = false; $("status").textContent = "The computer worker encountered an error."; };
    }
    thinking = true; $("status").textContent = "Computer is thinking…";
    worker.postMessage({id:gameId,state,level:settings.level});
  }
  function onSquare(index) {
    const state = current();
    if (thinking || pendingPromotion || !humanTurn() || gameResult(state).over) return;
    if (selected !== null) {
      const matching = targets.filter(m => m.to === index);
      if (matching.length) {
        if (matching[0].promo) { pendingPromotion = matching; render(); return; }
        movePiece(matching[0]); return;
      }
    }
    if (state.board[index] && state.board[index][0] === state.turn && index !== selected) {
      selected = index; targets = R.legalMovesFrom(state,index);
    } else { selected = null; targets = []; }
    render();
  }
  function render() {
    const state = current(), result = gameResult(state), board = $("board");
    board.classList.toggle("flipped",flipped);
    board.innerHTML = "";
    const checkedKing = R.inCheck(state) ? state.board.indexOf(state.turn+"K") : -1;
    for (let index=0;index<64;index++) {
      const piece = state.board[index], row=index>>3, col=index&7;
      const square = document.createElement("button");
      square.type = "button";
      let cls = "sq"+((row+col)%2?" d":"");
      if (index===selected) cls += " sel";
      if (lastMove && (index===lastMove.from || index===lastMove.to)) cls += " last";
      if (index===checkedKing) cls += " chk";
      if (targets.some(m=>m.to===index)) cls += piece || targets.some(m=>m.to===index&&m.enPassant) ? " cap" : " mv";
      square.className = cls; square.dataset.square = String(index);
      square.setAttribute("aria-label",R.squareName(index)+(piece?", "+(piece[0]==="w"?"white ":"black ")+NAMES[piece[1]]:", empty"));
      if (piece) {
        const span=document.createElement("span"); span.className="pc "+piece[0]; span.textContent=GLYPHS[piece[1]]; square.appendChild(span);
      }
      if (col===0) { const coord=document.createElement("span"); coord.className="coord r"; coord.textContent=8-row; square.appendChild(coord); }
      if (row===7) { const coord=document.createElement("span"); coord.className="coord f"; coord.textContent="abcdefgh"[col]; square.appendChild(coord); }
      square.addEventListener("click",()=>onSquare(index));
      board.appendChild(square);
    }
    $("status").textContent = thinking ? "Computer is thinking…" : result.text;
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
    for (let i=0;i<moves.length;i+=2) {
      const li=document.createElement("li"), num=document.createElement("i"), white=document.createElement("span"), black=document.createElement("span");
      num.textContent=(Math.floor(i/2)+1)+"."; white.textContent=moves[i].san; black.textContent=moves[i+1]?moves[i+1].san:"";
      li.append(num,white,black); list.appendChild(li);
    }
    list.scrollTop=list.scrollHeight; $("undo").disabled=!moves.length||thinking;
  }
  function undo() {
    if (!moves.length || thinking) return;
    gameId++;
    states.pop(); moves.pop();
    if (settings.mode==="cpu" && moves.length && current().turn!==settings.side) { states.pop(); moves.pop(); }
    selected=null; targets=[]; pendingPromotion=null; lastMove=moves.length?moves[moves.length-1].move:null;
    render(); requestComputerMove();
  }
  function bindSettings() {
    for (const [id,key,convert] of [
      ["mode","mode",v=>v],["side","side",v=>v],["level","level",Number],
      ["flipMode","flipMode",v=>v],["palette","palette",v=>v],
      ["volume","volume",Number],["fxLevel","fxLevel",v=>v],["theme","theme",v=>v]
    ]) $(id).addEventListener("change",event=>{
      settings[key]=convert(event.target.value); saveSettings(); applySettings();
      if (key==="mode"||key==="side"||key==="level"||key==="flipMode") resetGame();
    });
    $("undo").addEventListener("click",undo);
    $("flip").addEventListener("click",()=>{flipped=!flipped;render();});
    $("new").addEventListener("click",resetGame);
  }
  function runSelfTest() {
    const testWorker = new Worker("js/chess-worker.js");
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
  applySettings(); bindSettings(); resetGame();
  setTimeout(runSelfTest,250);
})();