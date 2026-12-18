/* Search runs off the UI thread so clocks and interactions remain responsive. */
importScripts("chess-engine.js");
self.onmessage = function (event) {
  const {id, state, level} = event.data;
  try {
    const move = ChessRules.searchBest(state, Math.max(1, Math.min(5, Number(level)||1)));
    self.postMessage({id, move});
  } catch (error) {
    self.postMessage({id, error: error.message || String(error)});
  }
};