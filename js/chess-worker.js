/* Search and perft checks run off the UI thread. */
importScripts("chess-engine.js");
self.onmessage = function (event) {
  const {id, state, level, type, timeBudget} = event.data;
  try {
    if (type === "selftest") {
      self.postMessage({id,test:ChessRules.selfTest()});
      return;
    }
    if (type === "cancel") return;
    const move = ChessRules.searchBest(state, Math.max(1, Math.min(5, Number(level)||1)), timeBudget);
    self.postMessage({id, move});
  } catch (error) {
    self.postMessage({id, error: error.message || String(error)});
  }
};