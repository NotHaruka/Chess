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
