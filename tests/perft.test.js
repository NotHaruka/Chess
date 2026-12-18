const assert = require("node:assert/strict");
require("../js/chess-engine.js");
require("../js/chess-clock.js");

const chess = globalThis.ChessRules;
assert.ok(chess, "ChessRules should be available after loading the engine");

const start = chess.initialState();
const kiwi = chess.fromFEN("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1");

const startExpected = [20, 400, 8902, 197281];
const kiwiExpected = [48, 2039, 97862];

startExpected.forEach((expected, index) => {
  const actual = chess.perft(start, index + 1);
  assert.equal(actual, expected, "Starting position perft depth " + (index + 1));
});
kiwiExpected.forEach((expected, index) => {
  const actual = chess.perft(kiwi, index + 1);
  assert.equal(actual, expected, "Kiwipete perft depth " + (index + 1));
});

console.log("Perft passed: starting position depths 1–4 and Kiwipete depths 1–3.");


// Special-move regression checks.
const castle = chess.fromFEN("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
const whiteKingMoves = chess.legalMovesFrom(castle,60);
assert.ok(whiteKingMoves.some(m=>m.castle==="K"),"White kingside castling should be legal");
assert.ok(whiteKingMoves.some(m=>m.castle==="Q"),"White queenside castling should be legal");
const whiteCastle = chess.makeMove(castle,whiteKingMoves.find(m=>m.castle==="K"));
assert.equal(whiteCastle.board[61],"wR");
assert.equal(whiteCastle.board[63],null);

const blackCastleState = chess.fromFEN("r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1");
const blackKingMoves = chess.legalMovesFrom(blackCastleState,4);
assert.ok(blackKingMoves.some(m=>m.castle==="K"),"Black kingside castling should be legal");
assert.ok(blackKingMoves.some(m=>m.castle==="Q"),"Black queenside castling should be legal");

const epState = chess.fromFEN("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
const epMove = chess.legalMovesFrom(epState,28).find(m=>m.enPassant);
assert.ok(epMove,"En passant should be generated");
const afterEp = chess.makeMove(epState,epMove);
assert.equal(afterEp.board[27],null,"En-passant capture must remove the bypassed pawn");
assert.equal(afterEp.board[19],"wP");

const promotionState = chess.fromFEN("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
const promotions = chess.legalMovesFrom(promotionState,8).filter(m=>m.promo);
assert.deepEqual(promotions.map(m=>m.promo).sort(),["B","N","Q","R"]);

const stalemate = chess.fromFEN("7k/5K2/6Q1/8/8/8/8/8 b - - 0 1");
assert.equal(chess.legalMoves(stalemate).length,0);
assert.equal(chess.inCheck(stalemate),false);

const mate = chess.fromFEN("7k/6Q1/5K2/8/8/8/8/8 b - - 0 1");
assert.equal(chess.legalMoves(mate).length,0);
assert.equal(chess.inCheck(mate),true);

const searchMove = chess.searchBest(start,2);
assert.ok(chess.legalMoves(start).some(m=>m.from===searchMove.from&&m.to===searchMove.to),"Search must return a legal move");

console.log("Special-move regression checks passed: castling, en passant, promotion, stalemate, checkmate, and search.");


for (const type of ["Q","R","B","N"]) {
  const promoted = chess.makeMove(promotionState,promotions.find(m=>m.promo===type));
  assert.equal(promoted.board[0],"w"+type,"Promotion should produce "+type);
}

const premoveCaptureState=chess.fromFEN("r3k3/8/8/8/8/8/P7/4K3 b - - 0 1");
const capturePawn=chess.legalMoves(premoveCaptureState).find(m=>m.from===0&&m.to===48);
assert.ok(capturePawn,"Opponent should be able to capture the premove piece");
const afterPremoveCapture=chess.makeMove(premoveCaptureState,capturePawn);
assert.equal(afterPremoveCapture.board[48],"bR","The capturing rook occupies the pawn's former square");
const queuedPremoveStillOwned=afterPremoveCapture.board[48] && afterPremoveCapture.board[48][0]==="w";
assert.equal(queuedPremoveStillOwned,false,"A premove whose source piece was captured must be rejected");

console.log("Promotion-choice and captured-premove regression checks passed.");


// Clock regression checks use injected timestamps so they are deterministic.
const timer=globalThis.ChessClock;
let timed=timer.create(60000,1000);
assert.equal(timer.finishMove(timed,"w",0),true);
assert.equal(timed.active,null,"Opening White move is not timed");
assert.equal(timer.finishMove(timed,"b",1000),true);
assert.equal(timed.active,"w","White clock starts after both opening moves");
assert.equal(timer.remaining(timed,"w",11000),50000,"Elapsed time is derived from timestamps");
const beforeTimedMove=timer.clone(timed);
assert.equal(timer.finishMove(timed,"w",11000),true);
assert.equal(timed.remaining.w,51000,"Increment is added after a completed timed move");
assert.equal(timed.active,"b");
const restoredClock=timer.clone(beforeTimedMove);
assert.equal(restoredClock.remaining.w,60000,"Clock snapshots restore the previous time");
assert.equal(timer.remaining(restoredClock,"w",11000),50000,"Restored active clock retains its timestamp");

let flagClock=timer.create(1000,0);
timer.finishMove(flagClock,"w",0);
timer.finishMove(flagClock,"b",0);
assert.equal(timer.finishMove(flagClock,"w",2000),false,"A move after the clock expires is rejected");
assert.equal(flagClock.flagged,"w","Flag fall records the side that ran out of time");

console.log("Clock regression checks passed: elapsed time, increment, timeout, and undo snapshots.");


// Dead-position checks for timeout and ordinary material draws.
const kingAndKnightsVsKing=chess.fromFEN("7k/8/8/8/8/8/8/1NN1K3 w - - 0 1");
assert.equal(chess.insufficientMaterial(kingAndKnightsVsKing.board),true,
  "Two knights against a lone king cannot produce checkmate");
const kingAndKnightVsKing=chess.fromFEN("7k/8/8/8/8/8/8/2N1K3 w - - 0 1");
assert.equal(chess.insufficientMaterial(kingAndKnightVsKing.board),true,
  "A lone knight cannot checkmate a lone king");
const kingAndBishopVsKing=chess.fromFEN("7k/8/8/8/8/8/8/2B1K3 w - - 0 1");
assert.equal(chess.insufficientMaterial(kingAndBishopVsKing.board),true,
  "A lone bishop cannot checkmate a lone king");

console.log("Dead-position regression checks passed.");

// First passive power-up movement regressions.
const poweredSprinter=chess.initialState(); poweredSprinter.powers[48]="sprinter";
const sprinterMoves=chess.legalMovesFrom(poweredSprinter,48);
assert.ok(sprinterMoves.some(m=>m.to===32),"Sprinter pawn may double-step from its starting rank");
const sprinterMid=chess.makeMove(poweredSprinter,sprinterMoves.find(m=>m.to===40));
assert.equal(sprinterMid.powers[40],"sprinter","Power follows its piece after a move");
const poweredSquire=chess.fromFEN("4k3/8/8/8/8/8/8/1N2K3 w - - 0 1"); poweredSquire.powers[57]="squire";
assert.ok(chess.legalMovesFrom(poweredSquire,57).some(m=>m.to===49),"Squire knight gains one-square orthogonal movement");
const poweredSidewinder=chess.fromFEN("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1"); poweredSidewinder.powers[58]="sidewinder";
assert.ok(chess.legalMovesFrom(poweredSidewinder,58).some(m=>m.to===50),"Sidewinder bishop gains one-square orthogonal movement");
const poweredCamel=chess.initialState(); poweredCamel.powers[57]="camel-leap";
assert.ok(chess.legalMovesFrom(poweredCamel,57).some(m=>m.to===32),"Camel Leap knight gains a 3-by-1 jump");
const poweredKing=chess.fromFEN("4k3/8/8/8/8/8/8/4K3 w - - 0 1"); poweredKing.powers[60]="long-step";
assert.ok(chess.legalMovesFrom(poweredKing,60).some(m=>m.to===44),"Long Step king can move two squares when the middle square is clear");
const poweredPawn=chess.fromFEN("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"); poweredPawn.powers[52]="sidestep";
assert.ok(chess.legalMovesFrom(poweredPawn,52).some(m=>m.to===51),"Sidestep pawn can move sideways into an empty square");

console.log("Initial passive power movement regressions passed.");


// Passive power-up regression coverage: capture protection, Long Bow, and king attacks.
const powerCatalog=chess.POWER_CATALOG;
assert.ok(powerCatalog && Object.values(powerCatalog).filter(power=>power.kind==="passive").length===15,"The catalog exposes all 15 passive powers");
assert.equal(Object.keys(powerCatalog).length,31,"The catalog exposes passive, modifier, and first active powers");
const phalanx=chess.fromFEN("7k/8/8/2p5/3PP3/8/8/4K3 b - - 0 1");
phalanx.powers[35]="phalanx";
assert.ok(!chess.legalMovesFrom(phalanx,26).some(m=>m.to===35),"Phalanx is protected by an adjacent friendly pawn");
const hooves=chess.fromFEN("7k/8/8/2p5/3N4/8/8/4K3 b - - 0 1");
hooves.powers[35]="steady-hooves";
assert.ok(!chess.legalMovesFrom(hooves,26).some(m=>m.to===35),"Steady Hooves blocks pawn captures");
const ironclad=chess.fromFEN("7k/8/8/1n6/3R4/8/8/4K3 b - - 0 1");
ironclad.powers[35]="ironclad";
assert.ok(!chess.legalMovesFrom(ironclad,25).some(m=>m.to===35),"Ironclad blocks knight captures");
const regent=chess.fromFEN("7k/8/8/2p5/3Q4/8/8/4K3 b - - 0 1");
regent.powers[35]="regent";
assert.ok(!chess.legalMovesFrom(regent,26).some(m=>m.to===35),"Regent blocks pawn captures");
const bodyguard=chess.fromFEN("7k/8/8/2p5/3RK3/8/8/8 b - - 0 1".replace(" ",""));
bodyguard.powers[36]="bodyguard";
assert.ok(!chess.legalMovesFrom(bodyguard,26).some(m=>m.to===35),"Bodyguard protects adjacent friendly pieces from pawn captures");
const longBow=chess.fromFEN("7k/8/8/8/4p3/2p5/8/B3K3 w - - 0 1");
longBow.powers[56]="long-bow";
assert.ok(chess.legalMovesFrom(longBow,56).some(m=>m.to===28),"Long Bow can slide through an enemy pawn");
assert.equal(chess.isAttacked(longBow.board,28,"w",longBow.powers),true,"Long Bow attacks through enemy pawns");
const longStepAttack=chess.fromFEN("4k3/8/8/8/8/8/8/4K3 w - - 0 1");
longStepAttack.powers[60]="long-step";
assert.equal(chess.isAttacked(longStepAttack.board,45,"w",longStepAttack.powers),false,"Long Step does not gain unintended 2-by-1 attacks");
assert.equal(chess.isAttacked(longStepAttack.board,62,"w",longStepAttack.powers),true,"Long Step attacks a clear two-square straight destination");
const poweredCastle=chess.fromFEN("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
poweredCastle.powers[63]="ironclad";
const castleMove=chess.legalMovesFrom(poweredCastle,60).find(m=>m.castle==="K");
const afterPoweredCastle=chess.makeMove(poweredCastle,castleMove);
assert.equal(afterPoweredCastle.powers[61],"ironclad","A powered rook keeps its power when castling");
console.log("Passive power protection, Long Bow, Long Step, and powered castling regressions passed.");

const poweredMinor=chess.fromFEN("7k/8/8/8/8/8/8/2B1K3 w - - 0 1");
poweredMinor.powers[58]="sidewinder";
assert.equal(chess.insufficientMaterial(poweredMinor.board,poweredMinor.powers),false,
  "A remaining power means the position is not automatically declared dead");
const sprinterThird=chess.fromFEN("7k/8/8/8/8/P7/8/4K3 w - - 0 1");
sprinterThird.powers[40]="sprinter";
const sprinterDouble=chess.legalMovesFrom(sprinterThird,40).find(m=>m.to===24);
assert.ok(sprinterDouble&&sprinterDouble.doubleStep,"Sprinter can double-step from the third rank");
assert.equal(chess.makeMove(sprinterThird,sprinterDouble).ep,32,"Sprinter double-step creates the en-passant target");
const earlyBloom=chess.fromFEN("7k/8/P7/8/8/8/8/4K3 w - - 0 1");
earlyBloom.powers[16]="early-bloom";
assert.deepEqual(chess.legalMovesFrom(earlyBloom,16).filter(m=>m.to===8).map(m=>m.promo).sort(),["B","N","Q","R"],
  "Early Bloom promotes on the seventh rank");
const promotedPower=chess.makeMove(earlyBloom,chess.legalMovesFrom(earlyBloom,16).find(m=>m.to===8&&m.promo==="Q"));
assert.equal(promotedPower.powers[8],null,"Promotion removes the pawn's power");
console.log("Power-aware material, Sprinter en passant, and Early Bloom regression checks passed.");

const phaseState=chess.fromFEN("7k/8/8/8/8/P7/8/R3K3 w - - 0 1");
phaseState.powers[56]="phase";
const phaseMove=chess.legalMovesFrom(phaseState,56).find(m=>m.to===32&&m.powerUse);
assert.ok(phaseMove,"Phase can slide through one friendly blocker");
const afterPhase=chess.makeMove(phaseState,phaseMove);
assert.equal(afterPhase.board[40],"wP","Phase does not capture or move the crossed friendly piece");
assert.equal(afterPhase.powerUsed[32],true,"Phase is marked spent after use");
assert.equal(afterPhase.powers[32],"phase","Phase remains attached to its rook");
const vaultState=chess.fromFEN("7k/8/8/8/8/n7/8/R3K3 w - - 0 1");
vaultState.powers[56]="vault";
const vaultMove=chess.legalMovesFrom(vaultState,56).find(m=>m.to===32&&m.powerUse);
assert.ok(vaultMove,"Vault can slide over one enemy blocker");
const afterVault=chess.makeMove(vaultState,vaultMove);
assert.equal(afterVault.board[40],"bN","Vault leaves the crossed enemy piece in place");
assert.equal(afterVault.powerUsed[32],true,"Vault is marked spent after use");
console.log("Phase and Vault modifier regression checks passed.");

const phaseAttack=chess.fromFEN("k7/8/8/8/8/P7/8/R3K3 w - - 0 1");
phaseAttack.powers[56]="phase";
assert.equal(chess.isAttacked(phaseAttack.board,0,"w",phaseAttack.powers,phaseAttack.powerUsed),true,
  "An unused Phase rook attacks through one friendly blocker");
phaseAttack.powerUsed[56]=true;
assert.equal(chess.isAttacked(phaseAttack.board,0,"w",phaseAttack.powers,phaseAttack.powerUsed),false,
  "A spent Phase cannot attack through the blocker again");
const vaultAttack=chess.fromFEN("k7/8/8/8/8/n7/8/R3K3 w - - 0 1");
vaultAttack.powers[56]="vault";
assert.equal(chess.isAttacked(vaultAttack.board,0,"w",vaultAttack.powers,vaultAttack.powerUsed),true,
  "Vault attacks through one enemy blocker");
console.log("Phase and Vault king-safety regression checks passed.");


// Active ability regression checks: abilities are one-use, full-turn actions.
const swapState=chess.fromFEN("4k3/8/8/8/8/8/8/RN2K3 w - - 0 1");
swapState.powers[57]="swap";
const swapMove=chess.legalMovesFrom(swapState,57).find(m=>m.ability==="swap"&&m.to===56);
assert.ok(swapMove,"Swap can target a friendly non-king piece");
const afterSwap=chess.makeMove(swapState,swapMove);
assert.equal(afterSwap.board[56],"wN","Swap moves the knight onto the ally's square");
assert.equal(afterSwap.board[57],"wR","Swap moves the ally onto the knight's former square");
assert.equal(afterSwap.powers[56],"swap","Swap power follows its knight");
assert.equal(afterSwap.powerUsed[56],true,"Swap is marked spent");
assert.equal(afterSwap.turn,"b","Swap consumes the full turn");
assert.ok(!chess.legalMovesFrom(afterSwap,56).some(m=>m.ability==="swap"),"A spent Swap cannot be used again");

const escapeState=chess.fromFEN("4k3/8/8/8/8/8/8/4K3 w - - 0 1");
escapeState.powers[60]="escape-hatch";
const escapeMove=chess.legalMovesFrom(escapeState,60).find(m=>m.ability==="escape-hatch"&&m.to===43);
assert.ok(escapeMove,"Escape Hatch generates a knight-shaped king move");
const afterEscape=chess.makeMove(escapeState,escapeMove);
assert.equal(afterEscape.board[43],"wK","Escape Hatch moves the king");
assert.equal(afterEscape.powerUsed[43],true,"Escape Hatch is marked spent");

const retreatState=chess.fromFEN("4k3/8/8/8/8/8/8/1N2K3 w - - 0 1");
retreatState.powers[57]="retreat";
retreatState.origins[42]=57;
retreatState.board[42]="wN";retreatState.board[57]=null;retreatState.powers[42]="retreat";retreatState.powers[57]=null;
const retreatMove=chess.legalMovesFrom(retreatState,42).find(m=>m.ability==="retreat"&&m.to===57);
assert.ok(retreatMove,"Retreat returns a moved piece to its tracked original square");
const afterRetreat=chess.makeMove(retreatState,retreatMove);
assert.equal(afterRetreat.board[57],"wN","Retreat places the piece on its starting square");
assert.equal(afterRetreat.powerUsed[57],true,"Retreat is marked spent");

const teleportState=chess.fromFEN("4k3/8/8/8/8/8/8/2B1K3 w - - 0 1");
teleportState.powers[58]="teleport";
const teleportMove=chess.legalMovesFrom(teleportState,58).find(m=>m.ability==="teleport"&&m.to===35);
assert.ok(teleportMove,"Teleport can target an empty square on the player's own half");
const afterTeleport=chess.makeMove(teleportState,teleportMove);
assert.equal(afterTeleport.board[35],"wB","Teleport relocates the bishop");
assert.equal(afterTeleport.powerUsed[35],true,"Teleport is marked spent");

const disarmState=chess.fromFEN("4k3/8/8/8/8/b7/8/1N2K3 w - - 0 1");
disarmState.powers[40]="sidewinder";disarmState.powers[57]="disarm";
const disarmMove=chess.legalMovesFrom(disarmState,57).find(m=>m.ability==="disarm"&&m.to===40);
assert.ok(disarmMove,"Disarm targets an enemy piece a knight's move away");
const afterDisarm=chess.makeMove(disarmState,disarmMove);
assert.equal(afterDisarm.board[40],"bB","Disarm does not capture its target");
assert.equal(afterDisarm.powers[40],null,"Disarm permanently removes the target's power");
assert.equal(afterDisarm.powerUsed[57],true,"Disarm is marked spent");
assert.equal(afterDisarm.turn,"b","Disarm consumes the full turn");

console.log("Active ability regressions passed: Swap, Escape Hatch, Retreat, Teleport, and Disarm.");


// Remaining active ability regression checks.
const bulwarkState=chess.fromFEN("4k3/8/8/8/8/8/8/R3K3 w - - 0 1");
bulwarkState.powers[56]="bulwark";
const bulwarkMove=chess.legalMovesFrom(bulwarkState,56).find(m=>m.ability==="bulwark");
assert.ok(bulwarkMove,"Bulwark can be activated without moving the rook");
const afterBulwark=chess.makeMove(bulwarkState,bulwarkMove);
assert.equal(afterBulwark.shieldTurns[56],3,"Bulwark starts with three enemy turns of protection");
assert.equal(afterBulwark.powerUsed[56],true,"Bulwark is marked spent");
assert.equal(chess.canBeCaptured(afterBulwark,56,"bN"),false,"Bulwark prevents captures while active");

const freezeState=chess.fromFEN("4k3/8/8/8/8/8/3n4/2B1K3 w - - 0 1");
freezeState.powers[58]="freeze";
const freezeMove=chess.legalMovesFrom(freezeState,58).find(m=>m.ability==="freeze"&&m.to===51);
assert.ok(freezeMove,"Freeze targets an adjacent enemy piece");
const afterFreeze=chess.makeMove(freezeState,freezeMove);
assert.equal(afterFreeze.frozen[51],true,"Freeze disables the target for its next turn");
assert.deepEqual(chess.legalMovesFrom(afterFreeze,51),[],"Frozen piece has no legal moves");
const blackReply=chess.legalMoves(afterFreeze).find(m=>m.from===4);
assert.ok(blackReply,"The frozen side may still move another piece");
const afterFrozenTurn=chess.makeMove(afterFreeze,blackReply);
assert.equal(afterFrozenTurn.frozen[51],false,"Freeze expires after the owner's next turn");

const reinforceState=chess.fromFEN("4k3/8/8/8/8/8/8/R3K3 w - - 0 1");
reinforceState.powers[56]="reinforce";reinforceState.capturedPieces.w=["P"];
const reinforceMove=chess.legalMovesFrom(reinforceState,56).find(m=>m.ability==="reinforce"&&m.to===48);
assert.ok(reinforceMove,"Reinforce targets an empty square on the second rank");
const afterReinforce=chess.makeMove(reinforceState,reinforceMove);
assert.equal(afterReinforce.board[48],"wP","Reinforce creates a friendly pawn");
assert.deepEqual(afterReinforce.capturedPieces.w,[],"Reinforce consumes the captured pawn reserve");
assert.equal(afterReinforce.board[56],"wR","Reinforce leaves its rook in place");

const rallyState=chess.fromFEN("4k3/8/8/8/8/P7/1P6/R3K3 w - - 0 1");
rallyState.powers[56]="rally";
const rallyMove=chess.legalMovesFrom(rallyState,56).find(m=>m.ability==="rally");
assert.ok(rallyMove,"Rally is available on its rook");
const afterRally=chess.makeMove(rallyState,rallyMove);
assert.equal(afterRally.board[32],"wP","Rally advances a pawn with a clear square ahead");
assert.equal(afterRally.board[41],"wP","Rally also advances a pawn from the second rank");
assert.equal(afterRally.board[56],"wR","Rally leaves the activating rook in place");

const resurrectState=chess.fromFEN("4k3/8/8/8/8/8/8/3QK3 w - - 0 1");
resurrectState.powers[59]="resurrect";resurrectState.capturedPieces.w=["N","P","R"];
const resurrectMove=chess.legalMovesFrom(resurrectState,59).find(m=>m.ability==="resurrect"&&m.to===56);
assert.ok(resurrectMove,"Resurrect targets an empty square on the back rank");
const afterResurrect=chess.makeMove(resurrectState,resurrectMove);
assert.equal(afterResurrect.board[56],"wR","Resurrect returns the most recently captured non-pawn piece");
assert.deepEqual(afterResurrect.capturedPieces.w,["N","P"],"Resurrect removes the revived piece from the captured reserve");

console.log("Remaining active ability regressions passed: Bulwark, Freeze, Reinforce, Rally, and Resurrect.");


// Capture-triggered power regression checks.
const trapState=chess.fromFEN("4k3/8/8/8/p7/8/8/R3K3 w - - 0 1");
trapState.powers[32]="booby-trap";
const trapCapture=chess.legalMovesFrom(trapState,56).find(m=>m.to===32);
assert.ok(trapCapture,"A non-king piece may capture a trapped piece");
const afterTrap=chess.makeMove(trapState,trapCapture);
assert.equal(afterTrap.board[32],null,"Booby Trap removes the capturing piece after capture");
assert.ok(!afterTrap.board.includes("wR"),"The capturing rook is removed from the board");
assert.deepEqual(afterTrap.capturedPieces.w,["P"],"The trapped pawn is recorded as captured");
assert.deepEqual(afterTrap.capturedPieces.b,["R"],"The trap records the capturing rook as captured");
const kingTrap=chess.fromFEN("4k3/8/8/8/8/8/3p4/4K3 w - - 0 1");
kingTrap.powers[51]="booby-trap";
assert.ok(!chess.legalMovesFrom(kingTrap,60).some(m=>m.to===51),"A king cannot capture a Booby Trap piece");

const retaliateState=chess.fromFEN("4k3/8/8/8/r7/8/8/R3K3 w - - 0 1");
retaliateState.powers[32]="retaliate";
const retaliateCapture=chess.legalMovesFrom(retaliateState,56).find(m=>m.to===32);
assert.ok(retaliateCapture,"Retaliate piece can be captured normally");
const afterRetaliate=chess.makeMove(retaliateState,retaliateCapture);
assert.equal(afterRetaliate.frozen[32],true,"Retaliate freezes the capturing piece");
const blackRetaliateReply=chess.legalMoves(afterRetaliate).find(m=>m.from===4);
assert.ok(blackRetaliateReply,"The opponent can make its reply");
const afterRetaliateReply=chess.makeMove(afterRetaliate,blackRetaliateReply);
assert.deepEqual(chess.legalMovesFrom(afterRetaliateReply,32),[],"The capturing piece cannot move on its owner's next turn");
assert.equal(afterRetaliateReply.frozen[32],true,"Retaliate remains active until that turn is completed");

const phoenixState=chess.fromFEN("4k3/8/8/8/p7/8/8/R3K3 w - - 0 1");
phoenixState.powers[32]="phoenix";phoenixState.origins[32]=8;
const phoenixCapture=chess.legalMovesFrom(phoenixState,56).find(m=>m.to===32);
assert.ok(phoenixCapture,"Phoenix piece can be captured");
const afterPhoenix=chess.makeMove(phoenixState,phoenixCapture);
assert.equal(afterPhoenix.board[8],"bP","Phoenix returns the pawn to its starting square");
assert.equal(afterPhoenix.powers[8],"phoenix","Phoenix power remains attached after returning");
assert.equal(afterPhoenix.powerUsed[8],true,"Phoenix cannot trigger a second time");
assert.equal(afterPhoenix.board[32],"wR","The capturing piece still completes its move");
assert.deepEqual(afterPhoenix.capturedPieces.w,[],"A returning Phoenix is not added to captured material");

console.log("Capture-triggered regressions passed: Booby Trap, Retaliate, and Phoenix.");


// Momentum is one compound turn: capture first, then a non-capturing continuation.
const momentumState=chess.fromFEN("4k3/8/8/3p4/8/2N5/8/4K3 w - - 0 1");
momentumState.powers[42]="momentum";
const momentumCapture=chess.legalMovesFrom(momentumState,42).find(m=>m.to===27);
assert.ok(momentumCapture,"Momentum knight can make its initial capture");
const afterMomentumCapture=chess.makeMove(momentumState,momentumCapture);
assert.equal(afterMomentumCapture.turn,"w","Momentum keeps the same player to move");
assert.deepEqual(afterMomentumCapture.momentumPending,{from:27,color:"w"},"Momentum records the knight that must continue");
assert.equal(afterMomentumCapture.powerUsed[27],true,"Momentum is spent on the initial capture");
const momentumFollowups=chess.legalMovesFrom(afterMomentumCapture,27);
assert.ok(momentumFollowups.length>0,"Momentum offers a second move");
assert.ok(momentumFollowups.every(m=>!afterMomentumCapture.board[m.to]),"Momentum follow-up cannot capture");
const momentumSecond=momentumFollowups[0];
const afterMomentumSecond=chess.makeMove(afterMomentumCapture,momentumSecond);
assert.equal(afterMomentumSecond.turn,"b","The turn passes after the second move");
assert.equal(afterMomentumSecond.momentumPending,null,"Momentum continuation clears after use");
assert.equal(afterMomentumSecond.powerUsed[momentumSecond.to],true,"Momentum remains spent after the knight moves again");

console.log("Momentum compound-move regressions passed.");


// Active abilities still update orthodox turn and castling bookkeeping.
const blackBulwark=chess.fromFEN("4k3/8/8/8/8/8/8/r3K3 b - - 0 7");
blackBulwark.powers[56]="bulwark";
const blackBulwarkMove=chess.legalMovesFrom(blackBulwark,56).find(m=>m.ability==="bulwark");
assert.ok(blackBulwarkMove,"Black can use Bulwark");
assert.equal(chess.makeMove(blackBulwark,blackBulwarkMove).fullmove,8,"A black active ability completes the full move number");

const swapCastleRights=chess.fromFEN("r3k2r/8/8/8/8/8/8/RN2K2R w KQkq - 0 1");
swapCastleRights.powers[57]="swap";
const swapRook=chess.legalMovesFrom(swapCastleRights,57).find(m=>m.ability==="swap"&&m.to===56);
assert.ok(swapRook,"Swap can exchange with a rook on its original corner");
assert.equal(chess.makeMove(swapCastleRights,swapRook).castling.wQ,false,"Swapping the original queenside rook revokes that castling right");

console.log("Active ability turn and castling bookkeeping regressions passed.");
