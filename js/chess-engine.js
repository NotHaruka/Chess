/* Chess rules and move generation. Board indexes: a8 = 0, h1 = 63. */
(function (root) {
  "use strict";
  const FILES = "abcdefgh";
  const KNIGHT = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  const KING = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  const ROOK = [[-1,0],[1,0],[0,-1],[0,1]];
  const BISHOP = [[-1,-1],[-1,1],[1,-1],[1,1]];
  const VALUES = { P:100, N:320, B:330, R:500, Q:900, K:0 };
  const inside = (r,c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const opposite = c => c === "w" ? "b" : "w";
  const squareName = i => FILES[i & 7] + (8 - (i >> 3));

  function initialState() {
    const board = Array(64).fill(null), back = "RNBQKBNR";
    for (let c=0;c<8;c++) {
      board[c] = "b"+back[c]; board[8+c] = "bP";
      board[48+c] = "wP"; board[56+c] = "w"+back[c];
    }
    return { board, powers:Array(64).fill(null), powerUsed:Array(64).fill(false), origins:board.map((p,i)=>p?i:null), shieldTurns:Array(64).fill(0), frozen:Array(64).fill(false), capturedPieces:{w:[],b:[]}, momentumPending:null, turn:"w", castling:{wK:true,wQ:true,bK:true,bQ:true}, ep:-1, halfmove:0, fullmove:1 };
  }
  function fromFEN(fen) {
    const [placement,turn,rights,ep,half,full] = fen.trim().split(/\s+/);
    const board = Array(64).fill(null);
    placement.split("/").forEach((rank,r) => {
      let c=0;
      for (const ch of rank) {
        if (/\d/.test(ch)) c += Number(ch);
        else { board[r*8+c] = (ch===ch.toUpperCase()?"w":"b")+ch.toUpperCase(); c++; }
      }
    });
    return {board,powers:Array(64).fill(null),powerUsed:Array(64).fill(false),origins:board.map((p,i)=>p?i:null),shieldTurns:Array(64).fill(0),frozen:Array(64).fill(false),capturedPieces:{w:[],b:[]},momentumPending:null,turn,castling:{wK:rights.includes("K"),wQ:rights.includes("Q"),bK:rights.includes("k"),bQ:rights.includes("q")},ep:ep==="-"?-1:(8-Number(ep[1]))*8+FILES.indexOf(ep[0]),halfmove:Number(half||0),fullmove:Number(full||1)};
  }
  function kingSquare(board,color) { return board.indexOf(color+"K"); }

  function isAttacked(board,sq,by,powers=[],powerUsed=[]) {
    if (sq < 0) return false;
    const r=sq>>3,c=sq&7, pawnRow=r+(by==="w"?1:-1);
    for (const dc of [-1,1]) if (inside(pawnRow,c+dc)&&board[pawnRow*8+c+dc]===by+"P") return true;
    for (const [dr,dc] of KNIGHT) if (inside(r+dr,c+dc)&&board[(r+dr)*8+c+dc]===by+"N") return true;
    for (const [dr,dc] of KING) if (inside(r+dr,c+dc)&&board[(r+dr)*8+c+dc]===by+"K") return true;
    for (const [dirs,pieces] of [[ROOK,["R","Q"]],[BISHOP,["B","Q"]]]) {
      for (const [dr,dc] of dirs) {
        let rr=r+dr,cc=c+dc;
        while (inside(rr,cc)) {
          const p=board[rr*8+cc];
          if (p) { if (p[0]===by&&pieces.includes(p[1])) return true; break; }
          rr+=dr; cc+=dc;
        }
      }
    }
    // Powered pieces also attack their extra movement squares, including protected destinations.
    for(let from=0;from<64;from++){
      const piece=board[from]; if(!piece||piece[0]!==by) continue;
      const power=powers[from],type=piece[1],fr=from>>3,fc=from&7,dr=(sq>>3)-fr,dc=(sq&7)-fc;
      if(power==="squire"&&type==="N"&&Math.abs(dr)+Math.abs(dc)===1)return true;
      if(power==="sidewinder"&&type==="B"&&Math.abs(dr)+Math.abs(dc)===1)return true;
      if(power==="cornerstone"&&type==="R"&&Math.abs(dr)===1&&Math.abs(dc)===1)return true;
      if(power==="camel-leap"&&type==="N"&&[[3,1],[1,3]].some(([a,b])=>Math.abs(dr)===a&&Math.abs(dc)===b))return true;
      if(power==="long-step"&&type==="K"&&[0,2].includes(Math.abs(dr))&&[0,2].includes(Math.abs(dc))&&(dr!==0||dc!==0)){
        const mr=fr+Math.sign(dr),mc=fc+Math.sign(dc);
        if(!board[mr*8+mc])return true;
      }
      if((power==="phase"||power==="vault")&&!(powerUsed||[])[from]&&(type==="R"||type==="B")){
        const aligned=type==="R"?(dr===0||dc===0):(Math.abs(dr)===Math.abs(dc));
        if(aligned&&(dr!==0||dc!==0)){
          const sr=Math.sign(dr),sc=Math.sign(dc);let rr=fr+sr,cc=fc+sc,crossed=false,clear=true;
          while(rr!==(sq>>3)||cc!==(sq&7)){
            const blocker=board[rr*8+cc];
            if(blocker){if(!crossed&&(power==="vault"||blocker[0]===by))crossed=true;else{clear=false;break;}}
            rr+=sr;cc+=sc;
          }
          if(clear&&crossed)return true;
        }
      }
      if(power==="long-bow"&&type==="B"&&Math.abs(dr)===Math.abs(dc)&&dr!==0){
        const stepR=Math.sign(dr),stepC=Math.sign(dc);let rr=fr+stepR,cc=fc+stepC,clear=true;
        while(rr!==(sq>>3)&&cc!==(sq&7)){const blocker=board[rr*8+cc];if(blocker&&!(blocker[0]!==by&&blocker[1]==="P")){clear=false;break;}rr+=stepR;cc+=stepC;}
        if(clear)return true;
      }
      if(power==="sidestep"&&type==="P"&&dr===0&&Math.abs(dc)===1)return true;
      if(power==="backstabber"&&type==="P"&&dr===(by==="w"?1:-1)&&Math.abs(dc)===1)return true;
    }
    return false;
  }
  function pseudoMoves(state,from) {
    const b=state.board,p=b[from]; if (!p) return [];
    const color=p[0],type=p[1],r=from>>3,c=from&7,out=[];
    const power=(state.powers||[])[from];
    if(state.momentumPending&&state.momentumPending.from!==from)return [];
    const add=(to,extra={})=>out.push({from,to,...extra});
    if (type==="P") {
      const d=color==="w"?-1:1, nr=r+d;
      const addPawn=(to,extra={})=>{
        if ((to>>3)===0||(to>>3)===7) for (const promo of ["Q","R","B","N"]) add(to,{...extra,promo});
        else add(to,extra);
      };
      if (inside(nr,c)&&!b[nr*8+c]) {
        addPawn(nr*8+c);
        const start=color==="w"?6:1;
        if (r===start&&!b[(r+2*d)*8+c]) add((r+2*d)*8+c);
      }
      for (const dc of [-1,1]) if (inside(nr,c+dc)) {
        const to=nr*8+c+dc;
        if (b[to]&&b[to][0]!==color) addPawn(to);
        else if (to===state.ep) add(to,{enPassant:true});
      }
    } else if (type==="N"||type==="K") {
      for (const [dr,dc] of (type==="N"?KNIGHT:KING)) {
        const rr=r+dr,cc=c+dc;
        if (inside(rr,cc)) { const to=rr*8+cc; if (!b[to]||b[to][0]!==color) add(to); }
      }
      if (type==="K") {
        const home=color==="w"?60:4,enemy=opposite(color);
        if (from===home&&!isAttacked(b,home,enemy,state.powers,state.powerUsed)) {
          const k=color+"K",q=color+"Q";
          if (state.castling[k]&&!b[home+1]&&!b[home+2]&&b[home+3]===color+"R"&&!isAttacked(b,home+1,enemy,state.powers,state.powerUsed)&&!isAttacked(b,home+2,enemy,state.powers,state.powerUsed)) add(home+2,{castle:"K"});
          if (state.castling[q]&&!b[home-1]&&!b[home-2]&&!b[home-3]&&b[home-4]===color+"R"&&!isAttacked(b,home-1,enemy,state.powers,state.powerUsed)&&!isAttacked(b,home-2,enemy,state.powers,state.powerUsed)) add(home-2,{castle:"Q"});
        }
      }
    } else {
      const dirs=type==="R"?ROOK:type==="B"?BISHOP:ROOK.concat(BISHOP);
      for (const [dr,dc] of dirs) {
        let rr=r+dr,cc=c+dc;
        while (inside(rr,cc)) {
          const to=rr*8+cc;
          if (b[to]) { if (b[to][0]!==color) add(to); break; }
          add(to); rr+=dr; cc+=dc;
        }
      }
      if((state.powers||[])[from]==="long-bow"&&type==="B"){
        for(const [dr,dc] of BISHOP){let rr=r+dr,cc=c+dc;
          while(inside(rr,cc)){const to=rr*8+cc,block=b[to];
            if(!block){if(!out.some(m=>m.to===to))add(to,{powerMove:true});}
            else if(block[0]!==color&&block[1]==="P"){if(!out.some(m=>m.to===to))add(to,{powerMove:true});}
            else {if(block[0]!==color&&!out.some(m=>m.to===to))add(to,{powerMove:true});break;}
            if(block&&block[1]!=="P")break;
            rr+=dr;cc+=dc;
          }
        }
      }
    }

    // Active abilities are special moves and still pass through king-safety validation.
    const activeUsed=(state.powerUsed||[])[from]===true;
    if(!activeUsed&&power==="bulwark"&&(type==="R"||type==="B"))out.push({from,to:from,ability:"bulwark"});
    if(!activeUsed&&power==="freeze"&&(type==="B"||type==="Q")){
      for(const [dr,dc] of KING){const rr=r+dr,cc=c+dc;if(inside(rr,cc)){const to=rr*8+cc;if(b[to]&&b[to][0]!==color)out.push({from,to,ability:"freeze"});}}
    }
    if(!activeUsed&&power==="reinforce"&&type==="R"&&(state.capturedPieces?.[color]||[]).includes("P")){
      const row=color==="w"?6:1;for(let file=0;file<8;file++){const to=row*8+file;if(!b[to])out.push({from,to,ability:"reinforce"});}
    }
    if(!activeUsed&&power==="rally"&&type==="R")out.push({from,to:from,ability:"rally"});
    if(!activeUsed&&power==="resurrect"&&type==="Q"&&(state.capturedPieces?.[color]||[]).some(x=>x!=="P")){
      const row=color==="w"?7:0;for(let file=0;file<8;file++){const to=row*8+file;if(!b[to])out.push({from,to,ability:"resurrect"});}
    }
    if(!activeUsed&&power==="swap"&&type==="N"){
      for(let to=0;to<64;to++)if(b[to]&&b[to][0]===color&&b[to][1]!=="K"&&!(b[to][1]==="P"&&((to>>3)===0||(to>>3)===7)))out.push({from,to,ability:"swap"});
    }
    if(!activeUsed&&power==="escape-hatch"&&type==="K"){
      for(const [dr,dc] of KNIGHT){const rr=r+dr,cc=c+dc;if(inside(rr,cc)){const to=rr*8+cc;if(!b[to]||b[to][0]!==color)out.push({from,to,ability:"escape-hatch"});}}
    }
    if(!activeUsed&&power==="retreat"&&type!=="K"){
      const to=(state.origins||[])[from];
      if(Number.isInteger(to)&&to!==from&&!b[to])out.push({from,to,ability:"retreat"});
    }
    if(!activeUsed&&power==="teleport"&&(type==="B"||type==="N")){
      for(let to=0;to<64;to++)if(!b[to]&&((color==="w"&&(to>>3)>=4)||(color==="b"&&(to>>3)<=3)))out.push({from,to,ability:"teleport"});
    }
    if(!activeUsed&&power==="disarm"&&type==="N"){
      for(const [dr,dc] of KNIGHT){const rr=r+dr,cc=c+dc;if(inside(rr,cc)){const to=rr*8+cc;if(b[to]&&b[to][0]!==color)out.push({from,to,ability:"disarm"});}}
    }

    // Phase and Vault are one-use slide modifiers; the crossed piece is never captured.
    const used=(state.powerUsed||[])[from]===true;
    if(!used&&(power==="phase"||power==="vault")&&(type==="R"||type==="B")){
      const dirs=type==="R"?ROOK:type==="B"?BISHOP:ROOK.concat(BISHOP);
      for(const [dr,dc] of dirs){
        let rr=r+dr,cc=c+dc,crossed=false;
        while(inside(rr,cc)){
          const to=rr*8+cc,block=b[to];
          if(!block){if(crossed)add(to,{powerUse:true,via:crossed});rr+=dr;cc+=dc;continue;}
          if(!crossed&&(power==="vault"||block[0]===color)){crossed=to;rr+=dr;cc+=dc;continue;}
          if(block[0]!==color&&crossed)add(to,{powerUse:true,via:crossed});
          break;
        }
      }
    }
    // Passive power-up movement additions; all moves still pass through king-safety validation.
    const addPower=to=>{if(inside(to>>3,to&7)&&(!b[to]||b[to][0]!==color))add(to,{powerMove:true});};
    if(power==="sidestep"&&type==="P")for(const dc of [-1,1])if(inside(r,c+dc)&&!b[r*8+c+dc])addPower(r*8+c+dc);
    if(power==="backstabber"&&type==="P")for(const dc of [-1,1]){const rr=r+(color==="w"?1:-1),cc=c+dc;if(inside(rr,cc)){const to=rr*8+cc;if(b[to]&&b[to][0]!==color)addPower(to);}}
    if(power==="sprinter"&&type==="P"){const d=color==="w"?-1:1,extraRank=color==="w"?5:2,mid=(r+d)*8+c,to=(r+2*d)*8+c;if(r===extraRank&&inside(r+2*d,c)&&!b[mid]&&!b[to])add(to,{powerMove:true,doubleStep:true});}
    if((power==="squire"&&type==="N")||(power==="sidewinder"&&type==="B"))for(const [dr,dc] of ROOK){const rr=r+dr,cc=c+dc;if(inside(rr,cc))addPower(rr*8+cc);}
    if(power==="cornerstone"&&type==="R")for(const [dr,dc] of BISHOP){const rr=r+dr,cc=c+dc;if(inside(rr,cc))addPower(rr*8+cc);}
    if(power==="camel-leap"&&type==="N")for(const [dr,dc] of [[-3,-1],[-3,1],[-1,-3],[-1,3],[1,-3],[1,3],[3,-1],[3,1]]){const rr=r+dr,cc=c+dc;if(inside(rr,cc))addPower(rr*8+cc);}
    if(power==="long-step"&&type==="K")for(const [dr,dc] of KING){const rr=r+2*dr,cc=c+2*dc,mr=r+dr,mc=c+dc;if(inside(rr,cc)&&!b[mr*8+mc])addPower(rr*8+cc);}
    if(power==="early-bloom"&&type==="P"){const target=color==="w"?1:6;for(let i=out.length-1;i>=0;i--){const m=out[i];if((m.to>>3)===target&&!m.promo){out.splice(i,1);for(const promo of ["Q","R","B","N"])out.push({...m,promo});}}}
    if(state.momentumPending)return out.filter(m=>!b[m.to]&&!m.enPassant&&!m.castle&&!m.ability);
    return out;
  }
  function makeMove(state,move) {
    const board=state.board.slice(),piece=board[move.from],color=piece[0];
    const powers=(state.powers||Array(64).fill(null)).slice();
    const powerUsed=(state.powerUsed||Array(64).fill(false)).slice();
    const origins=(state.origins||state.board.map((p,i)=>p?i:null)).slice();
    const shieldTurns=(state.shieldTurns||Array(64).fill(0)).slice();
    const frozen=(state.frozen||Array(64).fill(false)).slice();
    const capturedPieces={w:[...(state.capturedPieces?.w||[])],b:[...(state.capturedPieces?.b||[])]};
    const finishAbility=(extra={})=>{
      // Each enemy move advances the three-turn Bulwark duration.
      for(let sq=0;sq<64;sq++)if(board[sq]&&board[sq][0]!==color&&shieldTurns[sq]>0)shieldTurns[sq]=Math.max(0,shieldTurns[sq]-1);
      // A frozen piece is disabled for exactly its owner's next turn.
      for(let sq=0;sq<64;sq++)if(board[sq]&&board[sq][0]===color)frozen[sq]=false;
      return {...state,board,powers,powerUsed,origins,shieldTurns,frozen,capturedPieces,turn:opposite(color),ep:-1,halfmove:state.halfmove+1,fullmove:state.fullmove+(color==="b"?1:0),captured:null,...extra};
    };
    if(move.ability==="bulwark"){shieldTurns[move.from]=3;powerUsed[move.from]=true;return finishAbility();}
    if(move.ability==="freeze"){frozen[move.to]=true;powerUsed[move.from]=true;return finishAbility();}
    if(move.ability==="reinforce"){
      const index=capturedPieces[color].lastIndexOf("P");if(index<0)return state;
      capturedPieces[color].splice(index,1);board[move.to]=color+"P";powers[move.to]=null;powerUsed[move.from]=true;origins[move.to]=move.to;
      return finishAbility();
    }
    if(move.ability==="rally"){
      const updates=[];
      for(let sq=0;sq<64;sq++)if(board[sq]===color+"P"&&!frozen[sq]){
        const to=sq+(color==="w"?-8:8),last=color==="w"?0:7;
        if((to>>3)!==last&&!board[to])updates.push([sq,to]);
      }
      for(const [fromSq,to] of updates){board[to]=board[fromSq];board[fromSq]=null;powers[to]=powers[fromSq];powers[fromSq]=null;powerUsed[to]=powerUsed[fromSq];powerUsed[fromSq]=false;origins[to]=origins[fromSq];origins[fromSq]=null;shieldTurns[to]=shieldTurns[fromSq];shieldTurns[fromSq]=0;}
      powerUsed[move.from]=true;return finishAbility();
    }
    if(move.ability==="resurrect"){
      let index=-1;for(let i=capturedPieces[color].length-1;i>=0;i--)if(capturedPieces[color][i]!=="P"){index=i;break;}
      if(index<0)return state;const revived=capturedPieces[color].splice(index,1)[0];
      board[move.to]=color+revived;powers[move.to]=null;powerUsed[move.from]=true;origins[move.to]=move.to;
      return finishAbility();
    }
    if(move.ability==="swap"){
      const target=board[move.to],targetPower=powers[move.to],targetUsed=powerUsed[move.to],targetOrigin=origins[move.to];
      const targetShield=shieldTurns[move.to],targetFrozen=frozen[move.to];
      board[move.to]=piece;board[move.from]=target;
      powers[move.to]=powers[move.from];powers[move.from]=targetPower;
      powerUsed[move.to]=true;powerUsed[move.from]=targetUsed;
      origins[move.to]=origins[move.from];origins[move.from]=targetOrigin;
      shieldTurns[move.to]=shieldTurns[move.from];shieldTurns[move.from]=targetShield;
      frozen[move.to]=frozen[move.from];frozen[move.from]=targetFrozen;
      const castling={...state.castling},rookRights={56:"wQ",63:"wK",0:"bQ",7:"bK"};
      if(rookRights[move.to])castling[rookRights[move.to]]=false;
      return finishAbility({castling});
    }
    if(move.ability==="disarm"){
      powers[move.to]=null;powerUsed[move.from]=true;
      return finishAbility();
    }
    let captured=board[move.to];
    const captureSquare=move.enPassant?move.to+(color==="w"?8:-8):move.to;
    const capturedPower=powers[captureSquare],capturedOrigin=origins[captureSquare],capturingPiece=piece;
    const movingPower=powers[move.from],movingPowerUsed=powerUsed[move.from]===true;
    board[move.to]=move.promo?color+move.promo:piece; board[move.from]=null;
    powers[move.to]=move.promo?null:powers[move.from]; powerUsed[move.to]=move.promo?false:(powerUsed[move.from]||!!move.powerUse||!!move.ability); origins[move.to]=origins[move.from];powers[move.from]=null; powerUsed[move.from]=false;origins[move.from]=null;shieldTurns[move.to]=0;shieldTurns[move.from]=0;
    if (move.enPassant) { const capSq=move.to+(color==="w"?8:-8); captured=board[capSq]; board[capSq]=null; powers[capSq]=null;powerUsed[capSq]=false;origins[capSq]=null; }
    if (move.castle==="K") { board[move.to-1]=board[move.to+1]; board[move.to+1]=null; powers[move.to-1]=powers[move.to+1]; powerUsed[move.to-1]=powerUsed[move.to+1];origins[move.to-1]=origins[move.to+1];origins[move.to+1]=null; powers[move.to+1]=null;powerUsed[move.to+1]=false; }
    if (move.castle==="Q") { board[move.to+1]=board[move.to-2]; board[move.to-2]=null; powers[move.to+1]=powers[move.to-2]; powerUsed[move.to+1]=powerUsed[move.to-2];origins[move.to+1]=origins[move.to-2];origins[move.to-2]=null; powers[move.to-2]=null;powerUsed[move.to-2]=false; }
    const castling={...state.castling};
    if (piece[1]==="K") { castling[color+"K"]=false; castling[color+"Q"]=false; }
    const rookRights={56:"wQ",63:"wK",0:"bQ",7:"bK"};
    if (rookRights[move.from]) castling[rookRights[move.from]]=false;
    if (rookRights[move.to]) castling[rookRights[move.to]]=false;
    let phoenixReturned=false;
    if(captured&&capturedPower==="phoenix"&&Number.isInteger(capturedOrigin)&&!board[capturedOrigin]){
      board[capturedOrigin]=captured;powers[capturedOrigin]="phoenix";powerUsed[capturedOrigin]=true;origins[capturedOrigin]=capturedOrigin;phoenixReturned=true;
    }
    if(captured){
      if(!phoenixReturned)capturedPieces[color].push(captured[1]);origins[move.to]=origins[move.from];
      if(capturedPower==="booby-trap"&&capturingPiece[1]!=="K"){
        board[move.to]=null;powers[move.to]=null;powerUsed[move.to]=false;origins[move.to]=null;shieldTurns[move.to]=0;
        capturedPieces[opposite(color)].push(capturingPiece[1]);
      }else if(capturedPower==="retaliate"){
        // The capturer is frozen on its owner's next turn.
        frozen[move.to]=true;
      }
    }
    for(let sq=0;sq<64;sq++)if(board[sq]&&board[sq][0]===color)frozen[sq]=false;
    if(captured&&capturedPower==="retaliate")frozen[move.to]=true;
    for(let sq=0;sq<64;sq++)if(board[sq]&&board[sq][0]!==color&&shieldTurns[sq]>0)shieldTurns[sq]=Math.max(0,shieldTurns[sq]-1);
    let momentumPending=null,nextTurn=opposite(color);
    if(state.momentumPending){
      momentumPending=null;
    }else if(captured&&movingPower==="momentum"&&!movingPowerUsed&&board[move.to]===capturingPiece&&!frozen[move.to]){
      powerUsed[move.to]=true;momentumPending={from:move.to,color};nextTurn=color;
    }
    const result={board,powers,powerUsed,origins,shieldTurns,frozen,capturedPieces,momentumPending,turn:nextTurn,castling,ep:piece[1]==="P"&&(move.doubleStep||Math.abs(move.to-move.from)===16)?(move.from+move.to)>>1:-1,halfmove:state.momentumPending?state.halfmove:(piece[1]==="P"||captured?0:state.halfmove+1),fullmove:state.fullmove+(color==="b"&&nextTurn!=="b"?1:0),captured:phoenixReturned?null:captured};
    if(momentumPending&&!legalMovesFrom(result,move.to).length){result.momentumPending=null;result.turn=opposite(color);}
    return result;
  }
  function canBeCaptured(state,target,attacker) {
    const victim=state.board[target]; if(!victim||!attacker)return true;
    if((state.shieldTurns||[])[target]>0)return false;
    const power=(state.powers||[])[target],type=victim[1],color=victim[0],ar=attacker[1];
    if(power==="booby-trap"&&ar==="K")return false;
    if(power==="steady-hooves"&&type==="N"&&ar==="P")return false;
    if(power==="ironclad"&&type==="R"&&(ar==="N"||ar==="B"))return false;
    if(power==="regent"&&type==="Q"&&ar==="P")return false;
    if(power==="phalanx"&&type==="P"){
      const row=target>>3,col=target&7;
      if([col-1,col+1].some(c=>c>=0&&c<8&&state.board[row*8+c]===color+"P"))return false;
    }
    if(ar==="P"){
      for(let sq=0;sq<64;sq++)if(state.board[sq]===color+"K"&&(state.powers||[])[sq]==="bodyguard"){
        if(Math.max(Math.abs((sq>>3)-(target>>3)),Math.abs((sq&7)-(target&7)))===1)return false;
      }
    }
    return true;
  }
  function legalMovesFrom(state,from) {
    const piece=state.board[from]; if (!piece) return [];
    if((state.frozen||[])[from])return [];
    if(state.momentumPending&&state.momentumPending.from!==from)return [];
    return pseudoMoves(state,from).filter(m=>{
      const capturedSquare=m.enPassant?m.to+(piece[0]==="w"?8:-8):m.to;
      if(state.board[capturedSquare]&&!m.ability&&!canBeCaptured(state,capturedSquare,piece))return false;
      const next=makeMove(state,m);
      return !isAttacked(next.board,kingSquare(next.board,piece[0]),opposite(piece[0]),next.powers,next.powerUsed);
    });
  }
  function legalMoves(state) {
    const out=[];
    for (let i=0;i<64;i++) if (state.board[i]&&state.board[i][0]===state.turn) out.push(...legalMovesFrom(state,i));
    return out;
  }
  function inCheck(state,color=state.turn) { return isAttacked(state.board,kingSquare(state.board,color),opposite(color),state.powers,state.powerUsed); }
  function perft(state,depth) {
    if (depth===0) return 1;
    const moves=legalMoves(state);
    if (depth===1) return moves.length;
    let nodes=0;
    for (const m of moves) nodes+=perft(makeMove(state,m),depth-1);
    return nodes;
  }
  function insufficientMaterial(board,powers=[]) {
    if((powers||[]).some(Boolean))return false;
    const pieces=board.map((p,i)=>p?{p,i}:null).filter(x=>x&&x.p[1]!=="K");
    if (!pieces.length) return true;
    if (pieces.some(x=>["P","R","Q"].includes(x.p[1]))) return false;
    if (pieces.length===1) return true;
    // Two knights cannot checkmate a lone king; this is also a dead position.
    if (pieces.length===2 && pieces.every(x=>x.p[1]==="N" && x.p[0]===pieces[0].p[0])) return true;
    if (pieces.every(x=>x.p[1]==="B")) {
      const colors=new Set(pieces.map(x=>((x.i>>3)+(x.i&7))%2));
      return colors.size===1;
    }
    return false;
  }
  function evaluate(state) {
    let score=0;
    for (let i=0;i<64;i++) {
      const p=state.board[i]; if (!p) continue;
      const r=i>>3,c=i&7,center=7-(Math.abs(3.5-r)+Math.abs(3.5-c));
      let v=VALUES[p[1]];
      if ("NB".includes(p[1])) v+=center*5;
      if (p[1]==="P") v+=(p[0]==="w"?6-r:r-1)*6;
      score += p[0]==="w"?v:-v;
    }
    return state.turn==="w"?score:-score;
  }
  function orderMoves(state,moves) {
    return moves.sort((a,b)=>{
      const score=m=>((state.board[m.to]?10*VALUES[state.board[m.to][1]]-VALUES[state.board[m.from][1]]/10:0)+(m.promo?800:0));
      return score(b)-score(a);
    });
  }
  function searchBest(state,maxDepth,maxMs) {
    const deadline = Number(maxMs)>0 ? Date.now()+Number(maxMs) : Infinity;
    const STOP = {};
    function checkTime() { if (Date.now()>=deadline) throw STOP; }
    function negamax(s,d,alpha,beta) {
      checkTime();
      const moves=legalMoves(s);
      if (!moves.length) return inCheck(s)?-100000-d:0;
      if (d===0) return evaluate(s);
      let best=-Infinity;
      for (const m of orderMoves(s,moves)) {
        const next=makeMove(s,m);
        const score=next.turn===s.turn?negamax(next,d-1,alpha,beta):-negamax(next,d-1,-beta,-alpha);
        if (score>best) best=score;
        if (score>alpha) alpha=score;
        if (alpha>=beta) break;
      }
      return best;
    }
    const rootMoves=orderMoves(state,legalMoves(state));
    let bestMove=rootMoves[0]||null;
    for (let depth=1;depth<=maxDepth;depth++) {
      let alpha=-Infinity,best=-Infinity,iterationBest=bestMove;
      try {
        for (const m of rootMoves) {
          checkTime();
          const next=makeMove(state,m);
          const score=next.turn===state.turn?negamax(next,depth-1,alpha,Infinity):-negamax(next,depth-1,-Infinity,-alpha);
          if (score>best) {best=score;iterationBest=m;}
          if (score>alpha) alpha=score;
        }
        bestMove=iterationBest;
      } catch (error) {
        if (error!==STOP) throw error;
        break;
      }
    }
    return bestMove;
  }
  function selfTest() {
    const start=initialState(), kiwi=fromFEN("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1");
    const expectedStart=[20,400,8902,197281],expectedKiwi=[48,2039,97862];
    const actualStart=expectedStart.map((_,i)=>perft(start,i+1));
    const actualKiwi=expectedKiwi.map((_,i)=>perft(kiwi,i+1));
    return {passed:actualStart.every((n,i)=>n===expectedStart[i])&&actualKiwi.every((n,i)=>n===expectedKiwi[i]),start:{expected:expectedStart,actual:actualStart},kiwipete:{expected:expectedKiwi,actual:actualKiwi}};
  }
  const POWER_CATALOG = {
    sprinter:{name:"Sprinter",pieces:["P"],kind:"passive",strength:"mild",rule:"May double-step from its starting rank or one rank ahead."},
    sidestep:{name:"Sidestep",pieces:["P"],kind:"passive",strength:"mild",rule:"May move one square sideways into an empty square."},
    backstabber:{name:"Backstabber",pieces:["P"],kind:"passive",strength:"medium",rule:"May capture diagonally backward."},
    squire:{name:"Squire",pieces:["N"],kind:"passive",strength:"medium",rule:"May also move one square orthogonally."},
    sidewinder:{name:"Sidewinder",pieces:["B"],kind:"passive",strength:"medium",rule:"May also move one square orthogonally."},
    cornerstone:{name:"Cornerstone",pieces:["R"],kind:"passive",strength:"medium",rule:"May also move one square diagonally."},
    "camel-leap":{name:"Camel Leap",pieces:["N"],kind:"passive",strength:"medium",rule:"May also jump three squares by one."},
    "long-bow":{name:"Long Bow",pieces:["B"],kind:"passive",strength:"medium",rule:"May slide through enemy pawns."},
    "early-bloom":{name:"Early Bloom",pieces:["P"],kind:"passive",strength:"medium",rule:"Promotes one rank early."},
    "long-step":{name:"Long Step",pieces:["K"],kind:"passive",strength:"strong",rule:"May move two squares in a straight or diagonal direction."},
    phase:{name:"Phase",pieces:["R","B"],kind:"move-modifier",strength:"medium",rule:"Once per game, slide through exactly one friendly piece."},
    vault:{name:"Vault",pieces:["R","B"],kind:"move-modifier",strength:"medium",rule:"Once per game, slide over exactly one piece of either color."},
    phalanx:{name:"Phalanx",pieces:["P"],kind:"passive",strength:"medium",rule:"Cannot be captured while beside a friendly pawn."},
    "steady-hooves":{name:"Steady Hooves",pieces:["N"],kind:"passive",strength:"mild",rule:"Cannot be captured by pawns."},
    ironclad:{name:"Ironclad",pieces:["R"],kind:"passive",strength:"medium",rule:"Cannot be captured by knights or bishops."},
    regent:{name:"Regent",pieces:["Q"],kind:"passive",strength:"mild",rule:"Cannot be captured by pawns."},
    bodyguard:{name:"Bodyguard",pieces:["K"],kind:"passive",strength:"medium",rule:"Protects adjacent friendly pieces from pawn captures."},
    momentum:{name:"Momentum",pieces:["N"],kind:"compound-move",strength:"strong",rule:"Once per game, after this knight captures, it may move again immediately without capturing. Both moves count as one turn."},
    bulwark:{name:"Bulwark",pieces:["R","B"],kind:"active",strength:"medium",rule:"Once per game, this piece cannot be captured until it moves or three enemy turns pass."},
    reinforce:{name:"Reinforce",pieces:["R"],kind:"active",strength:"medium",rule:"Once per game, place one of your captured pawns on an empty square of your second rank."},
    freeze:{name:"Freeze",pieces:["B","Q"],kind:"active",strength:"strong",rule:"Once per game, freeze an adjacent enemy piece for its owner's next turn. It still gives check."},
    rally:{name:"Rally",pieces:["R"],kind:"active",strength:"strong",rule:"Once per game, advance every pawn with an empty square ahead by one square; pawns reaching the last rank stay put."},
    resurrect:{name:"Resurrect",pieces:["Q"],kind:"active",strength:"strong",rule:"Once per game, return your most recently captured non-pawn piece to an empty square on your back rank."},
    "booby-trap":{name:"Booby Trap",pieces:["P","N"],kind:"triggered",strength:"medium",rule:"When captured, it also removes the capturing piece, unless that piece is a king."},
    retaliate:{name:"Retaliate",pieces:["R"],kind:"triggered",strength:"medium",rule:"When captured, the capturing piece cannot move on its owner's next turn."},
    phoenix:{name:"Phoenix",pieces:["P","N"],kind:"triggered",strength:"medium",rule:"The first time it is captured, it returns to its starting square if that square is empty."},
    swap:{name:"Swap",pieces:["N"],kind:"active",strength:"medium",rule:"Once per game, switch places with any friendly piece except the king. A pawn cannot be swapped onto its last rank."},
    "escape-hatch":{name:"Escape Hatch",pieces:["K"],kind:"active",strength:"medium",rule:"Once per game, move like a knight to an empty or enemy square."},
    retreat:{name:"Retreat",pieces:["P","N","B","R","Q"],kind:"active",strength:"mild",rule:"Once per game, return this piece to its starting square if empty."},
    teleport:{name:"Teleport",pieces:["B","N"],kind:"active",strength:"strong",rule:"Once per game, move to any empty square on your own half."},
    disarm:{name:"Disarm",pieces:["N"],kind:"active",strength:"medium",rule:"Once per game, permanently remove the power from an enemy piece a knight's move away."}
  };
  root.ChessRules={initialState,fromFEN,squareName,opposite,isAttacked,pseudoMoves,makeMove,legalMovesFrom,legalMoves,inCheck,perft,insufficientMaterial,searchBest,selfTest,canBeCaptured,POWER_CATALOG};
})(typeof self!=="undefined"?self:(typeof window!=="undefined"?window:globalThis));
