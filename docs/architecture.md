# Project structure

The chess app is split into small files so rules, interface code, and styling can be maintained independently.

- `index.html`: page structure and script/style entry points.
- `css/style.css`: board, layout, responsive styling, and theme variables.
- `js/chess-engine.js`: position state, FEN parsing, attacks, legal moves, move application, perft, and search.
- `js/chess-clock.js`: deterministic clock state helpers used by the UI and unit tests.
- `js/chess-worker.js`: runs computer search and perft self-tests away from the UI thread.
- `js/app.js`: settings, board rendering, input, move history, promotion, and worker communication.
- `tests/perft.test.js`: known-position move-generation regression tests.
- `.github/workflows/chess-tests.yml`: runs syntax checks and perft tests on pushes and pull requests.

Run the automated checks locally with:

```bash
npm test
```

The perft suite checks the initial position at depths 1–4 and canonical Kiwipete at depths 1–3. Do not mark a move-generator change complete unless these counts match the reference values.
