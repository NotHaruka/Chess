const assert = require("node:assert/strict");
require("../js/chess-engine.js");

const chess = globalThis.ChessRules;
assert.ok(chess, "ChessRules should be available after loading the engine");

const start = chess.initialState();
const kiwi = chess.fromFEN("r3k2r/p1ppqpb1/bn2pnp1/2pP4/1p2P3/2N2N2/PPQBBPPP/R3K2R w KQkq - 0 1");

const startExpected = [20, 400, 8902, 197281];
const divide = chess.legalMoves(start).map(move => ({
  move: chess.squareName(move.from) + chess.squareName(move.to),
  nodes: chess.perft(chess.makeMove(start, move), 2)
}));
console.log("Start-position depth-3 divide:", JSON.stringify(divide));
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
