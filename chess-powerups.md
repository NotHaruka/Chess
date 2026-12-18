# Chess Power-Ups: Design and Build Guide

Before the match starts, each player chooses power-ups for some of their pieces. Power-ups are free: there is no budget and no cost. Then the game plays as normal chess, with those pieces breaking the usual rules in a specific, limited way.

This document is the design reference for the prototype. The passive set and Phase/Vault are already implemented. Active abilities are being added in tested batches; see the implementation status below.

## Implementation status

Implemented in the current game: all 15 passive powers, Phase, Vault, all 10 active abilities, Momentum, and all three capture-triggered powers. Grace passives are not yet implemented. Lancer remains intentionally excluded because the design notes flag it as potentially dominant. Do not treat a catalog entry as complete until its effect and regression tests are present.

## 1. Goals and non-goals

**Goals**

- Players make interesting choices before move one.
- Power-ups change tactics without making the game a coin flip.
- Check, checkmate, stalemate and the rest of normal chess keep working with powers on the board.
- The computer opponent can choose power-ups, play against them, and play with them.
- Every power-up can be understood from one sentence.
- Keep it simple: this is a prototype.
- Every other match, both players get a free Grace passive that helps whoever is behind survive or turn the game around (section 4A).

**Non-goals**

- Online play or matchmaking (not planned)
- Point budgets, costs or any in-game economy
- Power-ups that are earned or found during a match
- Custom power-ups made by players

## 2. Core rules of the mode

| Rule | Default | Why |
|---|---|---|
| Cost | free | prototype, keep it simple |
| One power per piece | yes | keeps pieces readable |
| Max powered pieces | 4 per player (setting) | with no cost, this cap is what keeps the board readable and balanced |
| Max copies of one power | 2 per player (setting) | stops "give every pawn Sprinter" |
| King | only the king powers in the catalog | king safety is fragile |
| Draft type | blind: both choose in secret, then reveal | fair, fast, and suits a computer opponent |
| Power loss | a piece loses its power when captured | simple |
| Promotion | the new piece has no power | avoids stacking surprises |
| Grace passive | one per player on every second match | comeback help, see section 4A |

All defaults live in one settings object so they are easy to change after playtesting. Setting both caps to "unlimited" gives a free-for-all mode.

## 3. Power-up types

| Type | How it works | Example |
|---|---|---|
| **Passive** | always on, changes how the piece moves | Sidewinder |
| **Active** | used once per game, costs your whole turn | Swap |
| **Move-modifier** | used once per game as part of a normal move | Phase |
| **Triggered** | fires automatically when something happens | Booby Trap |
| **Compound move** | a normal move that grants a second part in the same turn | Momentum |
| **Grace passive** | belongs to the player, not a piece; wakes up when you are in trouble | Lifeline |

Build passive powers first. They only touch move generation. Active and triggered powers need new move types and extra state.

## 4. Starter catalog

With no cost to hold the strong powers back, each power carries a **Strength** note (Mild, Medium, Strong). Strong ones are the first candidates to weaken after playtesting (section 11).

### Passive

| Name | Piece | Strength | Rule |
|---|---|---|---|
| Sprinter | Pawn | Mild | May double-step from its 2nd or 3rd rank (from its starting rank or one step ahead). Cannot jump pieces. Any double-step creates an en passant target. |
| Sidestep | Pawn | Mild | May also move one square sideways to an empty square. |
| Backstabber | Pawn | Medium | May also capture diagonally backward. |
| Squire | Knight | Medium | May also move one square straight in any of the four directions. |
| Sidewinder | Bishop | Medium | May also move one square straight in any of the four directions. |
| Cornerstone | Rook | Medium | May also move one square diagonally. |
| Phalanx | Pawn | Medium | Cannot be captured while a friendly pawn stands directly beside it on the same rank. It still attacks squares and gives check normally. |
| Early Bloom | Pawn | Medium | Promotes one rank early, on reaching its 7th rank. |
| Camel Leap | Knight | Medium | May also jump three squares one way and one square the other. |
| Steady Hooves | Knight | Mild | Cannot be captured by pawns. |
| Long Bow | Bishop | Medium | Enemy pawns do not block its slides. It may still stop on an enemy pawn to capture it. |
| Ironclad | Rook | Medium | Cannot be captured by knights or bishops. |
| Regent | Queen | Mild | Cannot be captured by pawns. |
| Bodyguard | King | Medium | Friendly pieces on squares next to the king cannot be captured by pawns. |
| Long Step | King | **Strong** | May also move two squares in any straight or diagonal direction, if the middle square is empty and the destination is safe. |
| Lancer | Queen | **Strong** | May also jump like a knight. This is the very strong "amazon" piece. With no cost it will likely dominate, so consider weakening it (for example, knight jumps only, no captures) or removing it. |

### Active (once per game, uses the whole turn)

| Name | Piece | Strength | Rule |
|---|---|---|---|
| Swap | Knight | Medium | Switch places with any friendly piece except the king. A pawn cannot be swapped onto its last rank. |
| Bulwark | Rook or Bishop | Medium | This piece cannot be captured until it moves or until three enemy turns have passed. |
| Reinforce | Rook | Medium | Put one of your captured pawns on any empty square of your second rank. |
| Freeze | Bishop or Queen | Strong | Choose an adjacent enemy piece. It cannot move on its owner's next turn. It still gives check. |
| Escape Hatch | King | Medium | The king makes one knight-shaped move to an empty or enemy square, as long as it ends out of check. |
| Retreat | Any piece except the king | Mild | Send this piece back to its starting square if that square is empty. |
| Teleport | Bishop or Knight | **Strong** | Move this piece to any empty square on your own half of the board (your first four ranks). |
| Rally | Rook | **Strong** | Every one of your pawns with an empty square straight ahead moves forward one square. Pawns that would reach the last rank stay put. |
| Resurrect | Queen | **Strong** | Return your most recently captured non-pawn piece to any empty square on your back rank. |
| Disarm | Knight | Medium | Choose an enemy piece a knight's move away. It permanently loses its power-up. |

### Move-modifier

| Name | Piece | Strength | Rule |
|---|---|---|---|
| Phase | Rook or Bishop | Medium | Once per game, a normal slide may pass through exactly one friendly piece. |
| Vault | Rook or Bishop | Medium | Once per game, a normal slide may pass over exactly one piece of either color. It never captures the piece it passes over. |
| Momentum | Knight | **Strong** | Once per game, after this piece makes a capture it may move again at once, without capturing. Both parts count as one turn. |

### Triggered (build last)

| Name | Piece | Strength | Rule |
|---|---|---|---|
| Booby Trap | Pawn or Knight | Medium | When captured, it also removes the capturing piece, unless that piece is a king. A king cannot capture a trapped piece. |
| Retaliate | Rook | Medium | When captured, the capturing piece cannot move on its owner's next turn. |
| Phoenix | Pawn or Knight | Medium | The first time it is captured, it returns to its starting square if that square is empty. If not, it is captured normally. |

### Suggested first release

Build in this order, because each group needs more from the engine than the one before:

| Group | Powers | Engine work |
|---|---|---|
| A. Movement only | Sprinter, Sidestep, Backstabber, Squire, Sidewinder, Cornerstone, Camel Leap, Long Bow, Early Bloom, Long Step | extra moves only |
| B. Capture protection | Phalanx, Steady Hooves, Ironclad, Regent, Bodyguard | a `canBeCaptured` filter |
| C. Single abilities | Swap, Escape Hatch, Retreat, Teleport, Disarm, Resurrect, Reinforce, Rally, Bulwark, Freeze | ability moves and spent flags |
| D. Compound and modified moves | Phase, Vault, Momentum | two-part moves and path rules |
| E. Triggered | Booby Trap, Retaliate, Phoenix | capture hooks |

Add Lancer only after deciding how to tame it.

## 4A. Grace passives (comeback mechanic)

On every second match (matches 2, 4, 6 and so on), both players automatically get one **Grace passive**. It is separate from the power-ups they pick. It belongs to the player, not to a piece, and it stays dormant until the player is in trouble. Then it gives a way to survive or turn the game around. The window during which an effect stays active after it triggers is the **grace period**.

### Rules

| Rule | Default |
|---|---|
| When | every second match of the session (2, 4, 6, ...) |
| Who | both players, one Grace passive each |
| Cost and caps | free, and it does not use a powered-piece slot |
| How dealt | each player is offered 3 random Grace passives and picks 1 in secret (setting: one random, or the same for both) |
| Activation | dormant until its trigger is met, then armed (used once) or active (for its duration) |
| Visibility | revealed with the power-up reveal, with its status always shown in the side panel |
| Earliest trigger | not before each side has made 8 moves, so it cannot be set off by early sacrifices |

**Material count** used by the triggers: pawn 1, knight 3, bishop 3, rook 5, queen 9. "Behind by X" means your opponent's material minus yours, checked at the start of your turn. The leader's Grace passive usually stays dormant, which is the point.

### Catalog

| Name | Helps with | Trigger | Effect | Lasts |
|---|---|---|---|---|
| Lifeline | survive | you are checkmated by a single checking piece | the checking piece is removed from the board and the game continues | once |
| Last Stand | survive | you have 4 or fewer pieces left, king included | your king may also move two squares in any direction, if the middle square is empty | rest of the game |
| Reserve Pawn | overturn | you are behind by 3 or more | a new pawn appears on an empty square of your second rank | once |
| Fast Track | overturn | you have no queen | your pawns promote one rank early | while you have no queen |
| Retribution | overturn | you recapture on the square where your piece was just captured | you move again at once, without capturing | once |
| Take-back | overturn | you are behind by 3 or more | you may undo your last move and your opponent's reply | once |
| Grace Seconds | survive (timed games) | your clock drops to 10 seconds | 15 seconds are added to your clock | once |

In untimed games, Grace Seconds is left out of the deal.

### Match counter

- A session counter, `matchNo`, goes up by one each time a match starts, including rematches.
- It is kept in memory and saved to `localStorage` when that is available. A "Reset match counter" button goes in settings.
- Undo, flipping the board and changing palettes never change the counter.
- When the counter is even, the start screen shows "Grace match: both players get a Grace passive" before the deal.

### Deal screen

Shown after the power-up draft on even-numbered matches.

```
+--------------------------------------------------+
|  Grace match: pick one Grace passive             |
+----------------+----------------+----------------+
|   Lifeline     |  Reserve Pawn  |   Take-back    |
|   survive      |  overturn      |   overturn     |
|   Once, when   |  Once, when    |  Once, when    |
|   mated by one |  behind by 3   |  behind by 3   |
|   piece...     |  or more...    |  or more...    |
+----------------+----------------+----------------+
|  [ Random ]                          [ Ready ]   |
+--------------------------------------------------+
```

### In-game presentation

- A Grace panel in the side panel for each player shows the name and a status chip: Dormant (grey), Ready (gold pulse when it can be used), Active (turns left), Spent.
- When a trigger fires, a short gold glow runs around that player's panel, a sound plays, and a one-line message appears ("Lifeline saved you").
- Passives that need a choice (Take-back) show a button in the panel. Others apply automatically.

### Computer opponent

- The computer deals itself the same way. Easy picks at random. Medium and Hard prefer Lifeline and Reserve Pawn.
- The search already sees Lifeline and Retribution through normal move generation.
- The computer never uses Take-back in the first version.

## 5. The draft screen

Shown after the player picks a mode and before the first move.

```
+--------------------------------------------------+
|  Choose your power-ups          Powered: 2 of 4  |
+------------------------------+-------------------+
|                              |  Knight powers    |
|    [your pieces on board]    |  Squire           |
|    tap a piece to select     |  Swap             |
|                              |                   |
|    powered pieces glow       |  [ Add Swap ]     |
+------------------------------+-------------------+
|  Chosen: Sprinter (a-pawn), Squire (Nb1)         |
|  [ Clear ]  [ Random ]  [ Ready ]                |
+--------------------------------------------------+
```

- Tap one of your pieces to see only the powers that fit it, each with a one-line rule and its Strength note.
- Powers that hit the copy cap or the powered-piece cap are greyed with the reason.
- Show the powered-piece count (for example "2 of 4") at all times.
- "Ready" locks the choice. In a blind draft on a shared screen, show a "pass the device" screen between players so each pick stays hidden.
- Offer presets so first-time players are not stuck: "Pawn storm", "Fortress", "Wild".
- In a computer game, the computer drafts while the player drafts. Both sets are revealed together with a short animation.

## 6. In-game presentation

- Powered pieces carry a small badge in the corner of the square and a colored ring. Use a power accent color from the palette so it is consistent across themes.
- Tapping a powered piece shows a small card: name, type, rule, and used or ready.
- Active abilities appear as a button in the side panel for the selected piece. Used abilities show as spent.
- Ability targets use a distinct highlight (for example violet), so they are not confused with normal moves (dots) or captures (red glow).
- The move list marks power use, for example `N*` for an ability or `Bf4~` for a Phase move. Add a legend under the list.
- Screen readers announce the power in the square description: "e4, white pawn, Sprinter".

## 7. Engine changes

This is the riskiest part. The current engine assumes standard movement everywhere.

### 7.1 State

Add per-piece state next to the board array.

```js
// state.pw[sq] is null or { id: "swap", used: false, timer: 0 }
state = { b, pw, turn, cast, ep, half, captured: { w: [], b: [] } }
```

When a piece moves, its `pw` entry moves with it. When a piece is captured, its entry is deleted (and the captured piece is added to `captured` for Reinforce).

### 7.2 Power definitions

One table, so adding a power never means editing the generator:

```js
POWERS = {
  sidewinder: {
    name: "Sidewinder", pieces: ["B"], strength: "medium", kind: "passive",
    extraMoves(state, from) { /* return pseudo-legal moves */ },
    extraAttacks(state, from) { /* squares this piece attacks */ }
  },
  swap: {
    name: "Swap", pieces: ["N"], strength: "medium", kind: "active",
    abilityMoves(state, from) { /* return {type:"ability", ...} moves */ },
    apply(state, move) { /* return new state */ }
  }
}
```

Hooks the engine calls: `extraMoves`, `extraAttacks`, `canBeCaptured` (capture protection such as Phalanx or Ironclad), `promotionRank` (Early Bloom, Fast Track), `abilityMoves`, `apply`, `onCaptured`, `onTurnStart` (also where Grace triggers are checked), and `onCheckmate` (Lifeline).

Grace state lives on the game state next to `pw`:

```js
state.grace = { w: { id: "lifeline", status: "dormant", turnsLeft: 0 }, b: { ... } }
```

The match counter lives outside the game state, because undo must not change it.

### 7.3 Check detection must know about powers

The current `attacked()` function only checks standard attack patterns. With powers, a powered piece can attack squares it normally could not. Two ways to fix this:

1. Add `extraAttacks` so `attacked()` also asks every enemy powered piece.
2. Or replace `attacked()` with "generate enemy pseudo-moves and see if any hit the square". Simpler and always correct, but slower.

Recommended: option 1 for speed, with option 2 kept as a slow reference used by the tests in section 10.

### 7.4 Move legality

Keep the existing rule: apply the move to a copy, then reject it if your king is attacked. Every power, including abilities, goes through this same filter. This is what keeps check and pins correct.

### 7.5 Move objects

Extend the move object rather than replacing it:

```js
{ from, to, promo, ep, castle,        // existing
  power: "phase", via: sq,            // move-modifier
  ability: "swap", target: sq }       // active ability
```

### 7.6 Rules that must be updated

- **En passant:** Sprinter double-steps must set the en passant square correctly, including from the 3rd rank.
- **Castling:** a powered rook or king can still castle. Castling still needs empty squares, no check, and no attacked path squares, computed with powers included.
- **Insufficient material:** a bare minor piece with a power may be able to mate. Only declare this draw when no powers remain on the board.
- **Stalemate and checkmate:** Freeze can leave a side with no legal moves. Treat that by the normal rule (no legal move and in check means checkmate, otherwise stalemate).
- **Fifty-move rule:** an ability that does not capture or move a pawn still counts toward the 50 moves.
- **Repetition (when added):** the position key must include `pw` states and timers.
- **Promotion:** a Swap must never put a pawn on its last rank.
- **Undo:** states are stored in full, so `pw` and `grace` are restored automatically.
- **Capture protection:** protected pieces still attack squares and still give check. Only the capture move is removed. A king cannot capture a protected piece, and a protected piece's square still counts as attacked for king safety.
- **Compound moves** (Momentum, Retribution): both parts are one turn. The mover's king must be safe after the final part, and the turn passes only once. Build this once and share it.
- **Checkmate with Lifeline:** when a side has no legal move and is in check, test for a usable Lifeline before declaring checkmate. It only works against a single checking piece.

## 8. Computer opponent

**Choosing power-ups**

- Generate every loadout that fits the caps.
- Score each loadout by the estimated strength of its powers, plus bonuses for pieces that are well placed to use them, such as Sprinter on center pawns.
- Easy: pick a random loadout, often with fewer powered pieces. Medium: pick from the top third. Hard: pick the top-scoring loadout with a little randomness.
- Because power-ups are free, add a setting "Computer power-ups: same as me / none / random" so the player can handicap either side.

**Playing**

- The search already uses `allLegal`, so powered moves appear automatically.
- Add a small bonus per unused ability to the evaluation so the computer does not waste abilities.
- Add a bonus for active abilities that win material, since a quiet search may undervalue them.
- Powers raise the branching factor. If Hard becomes too slow, reduce depth when more than four powers are in play, or lean on the Web Worker and iterative deepening from the main roadmap.

## 9. Fit with the rest of the roadmap

| Feature | Impact |
|---|---|
| Move generator rewrite (Phase 0) | Do power-ups after this. Both change the same code, and perft must still pass with no powers. |
| Timers | Abilities cost a turn but not extra time. Draft happens before clocks start. Grace Seconds adds time at the 10-second mark. |
| Premoves | Allow premoves of normal moves only. Abilities cannot be premoved. |
| Palettes | Add `--power-accent`, `--power-ring`, `--ability-target` and `--grace-accent` tokens to each palette. |
| Sound | Add: draft confirm, ability use, power reveal, Grace trigger. |
| Visual effects | One short effect per power (swirl for Swap, ripple for Phase, frost for Freeze). |
| Board rotation | Badges and rings rotate with the pieces so they stay upright. |

## 10. Testing

- **Regression:** with no powers, perft must give the same counts as before (start position: 20, 400, 8,902, 197,281).
- **Per-power tests:** for each power, a hand-built position with the expected list of legal moves.
- **Legality property:** after every generated move in thousands of random playouts, the mover's king is not in check.
- **Undo property:** playing a move then undoing it returns an identical state, including `pw`.
- **Fuzz:** random drafts played out by the engine at depth 1, many times, checking for errors and that every game terminates.
- **Attack reference:** compare the fast `attacked()` against the slow pseudo-move version on random positions.
- **Grace triggers:** test the boundaries (behind by exactly 2 and exactly 3), durations counting down, the 8-move minimum, and that Grace state is restored by undo.
- **Lifeline:** works against one checking piece, does not work against double check, and is never used in stalemate.
- **Compound moves:** Momentum and Retribution leave the king safe, pass the turn once, and undo as a single unit.
- **Match counter:** Grace appears on matches 2, 4, 6 and not on 1, 3, 5, and undo does not change the count.

## 11. Balance without costs

Since nothing is paid for, balance comes from the rules of each power and the two caps, not from prices.

1. Start with the Strength notes above and the caps (4 powered pieces, 2 copies).
2. Build a self-play harness: Medium versus Medium, random legal loadouts, colors swapped, a few hundred games per test.
3. **Power versus nothing:** one side gets a single power, the other gets none. A good power wins somewhat more than half (for example 52 to 60 percent). Under 50 percent means the power is useless. Over about 65 percent means it is too strong.
4. **Power versus power:** play each power against each other power. No power should beat the field by a wide margin.
5. Fix problems by editing the power itself (narrow its range, limit it to non-captures, add a once-per-game limit), tightening the caps, or removing it. Lancer and Freeze are the first suspects.
6. Treat these numbers as a guide. The computer is not a human, so adjust after real play.
7. **Grace passives:** measure the comeback rate, meaning how often the side that was behind by 3 or more at move 20 goes on to win or draw. Compare grace matches with normal ones. Grace should lift that rate noticeably (aim for roughly 1.5 to 2 times the normal rate) without making it pointless to be ahead.

## 12. Build plan

| Step | Work | Done when |
|---|---|---|
| 0 | Add `pw` and `captured` to the state. Rewrite `attacked()` to be power-aware. No visible change. | Perft unchanged. |
| 1 | `POWERS` table, passive hooks, and 3 starter passives (Sprinter, Sidewinder, Squire). Hard-coded loadout for testing. | Tests for each pass. |
| 2 | Draft screen: caps, tap-a-piece flow, presets, blind reveal. | Two players can draft and start a game. |
| 3 | In-game badges, power cards, and move-list notation. | A player can read every power in play. |
| 4 | Remaining passives. | All passive tests pass. |
| 5 | Active abilities: ability moves, button, target highlight, spent state. Add Swap, Escape Hatch. | Abilities work through undo, check and stalemate. |
| 6 | Move-modifier powers (Phase) and timed powers (Bulwark, Freeze). | Edge-case tests pass. |
| 7 | Computer drafting and evaluation. | Hard stays responsive. |
| 8 | Sounds and effects for each power. | Every power has feedback. |
| 9 | Balance pass with the self-play harness. | No power is useless or dominant. |
| 10 | Triggered powers (Booby Trap, Retaliate, Phoenix). | King and trap interaction is tested. |
| 11 | Group B (capture protection) and the rest of group A. | Tests for every power pass. |
| 12 | Compound moves (Momentum, Vault), built so Retribution can reuse them. | One-turn behavior and undo verified. |
| 13 | Grace system: match counter, deal screen, side panel, triggers, Lifeline, Last Stand, Reserve Pawn, Fast Track. | Grace matches run from start to finish. |
| 14 | Retribution, Take-back, Grace Seconds (needs timers), computer handling of Grace, comeback-rate balance pass. | Comeback rate is inside the target. |

## 13. Decisions needed

1. **Caps:** keep "4 powered pieces, 2 copies" as defaults, or leave the prototype fully unlimited?
2. **Draft style:** blind (secret, then reveal), open (both see each other), or alternating picks?
3. **King powers:** allow them, or keep the king plain?
4. **Active abilities:** should they use your whole turn (current plan), or be free extras attached to a move?
5. **Lancer:** keep the full queen-plus-knight version, weaken it, or leave it out?
6. **Power persistence:** keep the same loadout for a rematch, or redraft every game?
7. **Random mode:** include a "random power-ups" option as well as choosing?
8. **Single-device two-player:** use a "pass the device" screen between picks so choices stay hidden?
9. **Meaning of "every other match":** assumed to be every second game of a session (2, 4, 6, ...). Should it instead depend on the score, for example the player who lost the last match gets it?
10. **Grace dealing:** each player picks one of 3 random options (assumed), gets one at random, or both get the same one?
11. **Grace trigger strength:** is "behind by 3 or more" the right gap, or should it be stricter or looser?
12. **Take-back:** keep it as a Grace passive, or drop it because the normal Undo button already exists? It matters most if Undo is turned off in competitive play.

## 14. Risks

- **Rules bugs:** powers multiply edge cases. Mitigation: the legality filter in 7.4, the property tests in section 10, and building passives before abilities.
- **Balance:** with no cost, some powers will dominate. Mitigation: Strength notes, the caps, and the harness in section 11.
- **Readability:** too many badges confuse players. Mitigation: the powered-piece cap and the power cards.
- **Computer strength:** Hard may slow down or play abilities badly. Mitigation: the evaluation bonuses in section 8 and a depth cap.
- **Scope:** the full catalog is large. Ship the passive set first and treat the rest as updates.
- **Grace exploits:** a player could sacrifice material to unlock a trigger. Mitigation: triggers need a real material deficit, most are once per game, and none can fire before move 8.
- **Compound moves:** two-part moves are easy to get wrong with check, undo and notation. Mitigation: one shared mechanism, tested before several powers depend on it.
- **Long Step king:** it changes king safety everywhere. Mitigation: playtest it early and cut it if it breaks mating attacks.
