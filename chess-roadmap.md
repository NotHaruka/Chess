# Chess Game Roadmap

Implementation status for the chess page. The feature phases below have been implemented; the remaining browser release checks are listed in Phase 7.

## Where we are now

- Full rules: check, checkmate, stalemate, castling, en passant, promotion, fifty-move rule, insufficient material
- Computer opponent (Easy, Medium, Hard) or a second player on the same screen
- Slide and capture animations, red glow on capturable pieces, last-move and check highlights
- Move list, captured pieces, undo, flip board, new game
- Single self-contained HTML file

The move generator and clock helpers are covered by automated tests in GitHub Actions. Full browser smoke-testing remains documented in `docs/manual-smoke-test.md`.

## Requested features

1. Timers (blitz, long games, and so on)
2. Premoves
3. Automatic board rotation when two people share a screen
4. Color palettes
5. Sound effects
6. Visual effects

## Constraints that shape the design

- **No sound files.** The page can only load scripts and fonts from a short list of hosts, so sounds must be generated in the browser with the Web Audio API.
- **The computer freezes the page while it thinks.** This is fine without clocks, but a running clock would stop ticking during a Hard move. The engine must move off the main thread first (or search in short slices).
- **Settings need to persist.** Palette, volume and flip mode should survive a reload using `localStorage`, wrapped in try/catch because it can be unavailable.
- **Use a multi-file structure.** The project owner approved splitting the app into HTML, CSS, and JavaScript files for readability. Keep rules, worker/search, UI, and styling separate.

---

## Phase 0: Foundation (do first)

Completed on `main`. The project is split into `index.html`, `css/`, and `js/`; the original `chess.html` is retained as a compatibility redirect.

**Why:** every later feature depends on a trustworthy rules engine and a responsive page.

- [x] Add a perft self-test for the move generator (counts of positions reached at a given depth). Known values: start position gives 20, 400, 8,902, 197,281 at depths 1 to 4. The "Kiwipete" position gives 48, 2,039, 97,862 at depths 1 to 3. Any mismatch means a rules bug.
- [x] Move the computer search into a Web Worker, or split it into time-boxed slices if workers are blocked on the hosted page. Test this early.
- [x] Add a settings object (`mode`, `side`, `level`, `timeControl`, `flipMode`, `palette`, `volume`, `fxLevel`) and one settings panel.
- [x] Render squares in a fixed order and flip the board with CSS instead of re-indexing the squares. This makes the rotation animation in Phase 4 possible. Slide animations must then account for the rotation.

**Done:** the perft regression suite passes in GitHub Actions, and the computer search runs in a Web Worker rather than on the UI thread. The hosted page still needs a quick manual browser smoke-test after deployment.

---

## Phase 1: Palettes

**Design:** a set of named themes, each a group of CSS variables, applied by a `data-palette` attribute on the page.

| Palette | Board | Notes |
|---|---|---|
| Sage (current) | pale sage and teal | default |
| Walnut | cream and brown | classic wood feel |
| Ice | white and steel blue | cool, high contrast |
| Slate | light grey and charcoal | muted |
| Rose | blush and plum | |
| High contrast | white and near-black | for low vision |
| Color-blind safe | blue and orange accents | no red/green reliance |

Each palette sets: light square, dark square, selection, last-move tint, move dot, capture glow, check glow, page background, panel, and piece fill and outline for both colors.

- [x] Palette picker with live swatches in the settings panel
- [x] Separate light, dark and system theme choice for the page chrome
- [x] Optional piece style choice (solid, outlined) using the current glyphs
- [x] Save the choice

**Implemented:** all seven palettes, live swatches, page theme modes, piece styles, and persisted choices are available. Browser visual review remains on the release checklist.

---

## Phase 2: Timers

**Time controls** (minutes + increment seconds):

| Category | Presets |
|---|---|
| Bullet | 1+0, 2+1 |
| Blitz | 3+0, 3+2, 5+0 |
| Rapid | 10+0, 10+5, 15+10 |
| Classical | 30+0, 60+0 |
| Custom | any minutes and increment |
| Untimed | no clocks |

**Rules to implement**

- White's clock starts after White's first move is made, as on chess.com. Black's starts after Black's first reply.
- Increment is added after each completed move.
- Flag fall ends the game as a loss on time, except when the opponent has no way to checkmate, which is a draw.
- Clocks use timestamps (`performance.now()`), not tick counting, so a throttled background tab cannot drift.
- Display tenths of a second under 10 seconds. Flash the clock red under 10 seconds.
- Undo restores the clock times from before the undone move. In computer games it restores both players' times.
- Clocks pause during the promotion chooser only if that matches the chosen rules (decision below).

**UI:** a clock above and below the board (opponent top, you bottom), with the side to move highlighted. On narrow screens clocks sit directly above and below the board.

**Computer opponent and clocks:** the computer also has a clock. Give it a thinking budget based on its time left (for example, remaining time divided by 30, plus most of the increment) and an upper cap per level, so Easy plays quickly and Hard uses its time. Use iterative deepening so it can stop on time with a valid move.

- [x] Time control picker and custom entry
- [x] Clock component and flag-fall handling
- [x] Engine time management
- [x] Low-time warning (visual now, sound in Phase 3)

**Implemented:** timestamp-based clocks, increments, timeout handling, engine budgets, low-time warnings, and clock snapshots for undo are in place. Validate a full 1+0 game in the browser using the manual checklist.

---

## Phase 3: Sound effects

Generated live with Web Audio. No files.

| Event | Sound idea |
|---|---|
| Move | short wooden tap (noise burst through a band-pass filter plus a low sine thump) |
| Capture | sharper, louder tap with a second thump |
| Castle | two taps in quick succession |
| Check | brighter two-note alert |
| Promotion | rising chime |
| Premove set | soft click |
| Illegal move | muted low buzz |
| Game start | gentle two-note |
| Win / lose / draw | short rising, falling and neutral phrases |
| Low time | quiet tick each second under 10 seconds |

- [x] Create the audio context on the first click or tap (browsers block it earlier)
- [x] Volume slider and mute, saved with settings
- [x] Vary pitch slightly per move so repeats do not sound mechanical
- [x] Optional vibration on mobile for captures and check

**Implemented:** generated Web Audio cues cover the listed events; volume zero mutes the page, and capture/check vibration is optional where supported.

---

## Phase 4: Board rotation for two players

**Modes** (setting: Flip mode)

| Mode | Behaviour |
|---|---|
| Off | board stays put |
| Auto | after each move, the board rotates so the side to move is at the bottom (two-player games only) |
| Follow my side | in computer games, always shows your color at the bottom (current behaviour) |

**Details**

- Rotate with a smooth CSS turn (about 0.5 s), pausing input until it finishes.
- Keep pieces upright by turning them the opposite way during the rotation, and flip the coordinate labels with the board.
- Slide animations must be computed in the board's own frame so they do not play backwards.
- Swap the clocks and captured-piece rows so the side at the bottom always owns the bottom clock.
- Optional "tabletop" layout: the top player's clock and labels appear upside down so two people can sit on opposite sides of a tablet.
- Keep the manual Flip button, which overrides Auto until the next move.

**Implemented:** Auto rotation is available in two-player mode, the board uses CSS rotation with upright pieces and coordinate labels, clocks follow the bottom side, and slide animations use board-relative screen coordinates. Tabletop mode remains optional and is not included.

---

## Phase 5: Premoves

**Behaviour**

- While it is the opponent's turn, you can select one of your pieces and click a destination. The move is queued instead of played.
- The queued move shows in blue (source and destination squares plus an arrow).
- When it becomes your turn, the premove plays instantly if it is legal. If it is not legal any more (piece captured, king would be in check), it is dropped silently with a soft sound.
- Right-click, Escape, or clicking the piece again cancels it. Only one premove at first. Multi-move queues come later.
- Premoves use pseudo-legal movement (ignoring checks) because the position will change before they run.
- Promotion premoves auto-promote to a queen at first, with a setting to choose.

**Where it applies:** computer games only. In a shared-screen game there is no opponent turn to premove during.

**Note:** premoves matter most in timed games against a fast computer. Add a setting for a minimum computer reply time (for example 0.3 to 1.5 s) so there is a window to premove.

- [x] Queue storage and validation on turn change
- [x] Blue highlight and arrow
- [x] Cancel paths and sounds
- [x] Clear the premove on undo, new game, or game end

**Implemented:** one pseudo-legal premove can be queued against the computer, validated on turn change, auto-queened, cancelled by right-click/Escape/source click, and safely discarded if its piece is captured.

---

## Phase 6: Visual effects

Intensity setting: Off, Subtle, Full. Everything also turns off when the device requests reduced motion.

| Moment | Effect |
|---|---|
| Piece lands | tiny squash-and-settle |
| Capture | small particle burst in the capturing color |
| Check | pulsing glow on the king |
| Castle | brief shine along the king and rook path |
| Promotion | sparkle ring around the new piece |
| Illegal move | quick shake of the piece |
| Low time | clock pulse |
| Checkmate | king topples, board dims, result banner slides in |
| Win | confetti for a win against the computer |
| Draw | calm banner, no confetti |

Implementation: a transparent canvas laid over the board for particles, and the Web Animations API for pieces and squares. Cap the particle count so low-end phones stay smooth.

**Implemented:** capture particles, check glow, castle flash, promotion ring, illegal-move shake, low-time pulse, checkmate finish, and win confetti are intensity-controlled and reduced-motion-aware. Particle counts are capped; phone frame-rate review remains manual.

---

## Phase 7: Polish and release checks

- [ ] Layout checks from 360 px wide phones to desktop
- [x] Keyboard focus visible everywhere, including the settings panel
- [x] Screen-reader announcements for moves, check and game end
- [x] Settings reset button
- [ ] Full game test pass: castling both sides, en passant, promotion with each piece, stalemate, a timeout, an undo during clocks, a premove cancelled by capture

---

## Suggested improvements beyond the request

Ranked by value for effort.

1. **Threefold repetition.** The one major draw rule still missing. Needs a position key (board, side to move, castling rights, en passant).
2. **Stronger engine.** Iterative deepening, quiescence search (stops it misjudging mid-capture positions), a transposition table, king-safety and mobility terms, and a small opening book. This also makes time management work.
3. **Drag and drop** alongside click-to-move, with the piece following the pointer.
4. **Resign and draw offer** buttons, with a confirmation step.
5. **Move list navigation.** Click a move or use the arrow keys to review earlier positions, then return to the live game.
6. **Save and resume.** Store the current game in `localStorage` so a refresh does not lose it.
7. **FEN and PGN.** Copy a game or position out, paste one in. Useful for sharing and for testing.
8. **Right-click arrows and square marks** for analysis, as on chess.com.
9. **Hint and evaluation bar** (optional, off by default) driven by the same engine.
10. **Accessible highlights.** Do not rely on red alone: the capture glow can also carry a small corner mark in the color-blind palette.
11. **Game result screen** with move count, time used and a rematch button that swaps colors.
12. **Puzzles or a daily challenge,** reusing the engine to verify solutions.

---

## Decisions needed

1. **Opening clock rule:** start White's clock after the first move (chess.com style), or from the moment the game begins?
2. **Premove depth:** one premove only, or a queue?
3. **Piece art:** keep text glyphs, or draw custom SVG pieces (needs care so any artwork is original or properly licensed)?
4. **Computer with clocks:** should Easy be allowed to run out of time, or should it always move fast?
5. **Auto-flip on mobile:** rotate the board only, or also rotate the clock and labels for a tabletop layout?
6. **Scope:** build everything, or stop after Phases 1 to 5 and treat effects as optional?

## Suggested order and rough effort

| Phase | Effort |
|---|---|
| 0 Foundation | medium (worker + tests are the risky parts) |
| 1 Palettes | small |
| 2 Timers | medium |
| 3 Sound | small to medium |
| 4 Rotation | medium |
| 5 Premoves | medium |
| 6 Effects | medium |
| 7 Polish | small |

Palettes and sound can be built in parallel with timers once Phase 0 is done.
